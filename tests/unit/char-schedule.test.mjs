import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    toMin, fmt, localParts, addDays, dowOf, normalizeWork, isOvernight, workBlocks, labelDays, statusAt, describeStatus, describeDay, cleanEntries, mergeDay,
    userEntry, daysToGenerate, pruneDays, buildGenerateMessages, parseDays, buildSuggestMessages, parseSuggest, cardOf, memoryText,
    MAX_PAST_DAYS, MAX_TRIES, MAX_ENTRIES, KEEP_DAYS
} from '../../js/core/char-schedule.js';
import { createSchedules, KEY } from '../../js/core/char-schedule-store.js';

const TPE = 480, NYC = -300;
// 某個時區的牆上時間 → 時間戳
const at = (day, hhmm, off = TPE) => { const [y, m, d] = day.split('-').map(Number); const [h, mi] = hhmm.split(':').map(Number); return Date.UTC(y, m - 1, d, h, mi) - off * 60000; };
const WED = '2026-12-02'; // 週三
const office = normalizeWork({ enabled: true, days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' });
const night = normalizeWork({ enabled: true, days: [5], start: '22:00', end: '06:00' }); // 只有週五晚上的夜班

test('toMin／fmt：合法的時間；24:00 可以當結束，其他壞格式回傳 null', () => {
    assert.equal(toMin('09:05'), 545); assert.equal(toMin('9:05'), 545); assert.equal(toMin('24:00'), 1440); assert.equal(toMin('00:00'), 0);
    for (const bad of ['24:01', '25:00', '09:60', '9:5', '', null, undefined, 'abc', '09-00']) assert.equal(toMin(bad), null, String(bad));
    assert.equal(fmt(545), '09:05'); assert.equal(fmt(1440), '24:00');
});

test('時區：同一個瞬間在不同時區是不同的日子；日期加減跨月、跨年、閏年', () => {
    const t = Date.UTC(2026, 11, 1, 16, 30); // UTC 12/1 16:30
    assert.deepEqual(localParts(t, TPE), { day: '2026-12-02', min: 30, dow: 3 });
    assert.deepEqual(localParts(t, NYC), { day: '2026-12-01', min: 11 * 60 + 30, dow: 2 });
    assert.equal(localParts(t, 0).day, '2026-12-01');
    assert.equal(addDays('2026-12-31', 1), '2027-01-01'); assert.equal(addDays('2027-01-01', -1), '2026-12-31');
    assert.equal(addDays('2028-02-28', 1), '2028-02-29'); assert.equal(addDays('2027-02-28', 1), '2027-03-01');
    assert.equal(dowOf('2026-12-02'), 3);
});

test('normalizeWork：沒設或沒啟用 = null（舊角色完全不變）；壞的時間退回預設；星期去重排序', () => {
    for (const raw of [undefined, null, {}, 'x', { enabled: false, days: [1] }, { days: [1] }, { enabled: 1 }]) assert.equal(normalizeWork(raw), null);
    assert.deepEqual(normalizeWork({ enabled: true, days: [5, 1, 1, 9, -1, 'x', 2.5, '3'], start: '10:00', end: '19:30', since: '2026-12-01' }), { days: [1, 3, 5], start: '10:00', end: '19:30', since: '2026-12-01', auto: true });
    assert.deepEqual(normalizeWork({ enabled: true, days: [1], start: 'abc', end: '18:00' }), { days: [1], start: '09:00', end: '18:00', since: '', auto: true });
    assert.deepEqual(normalizeWork({ enabled: true, days: [1], start: '09:00', end: '09:00' }), { days: [1], start: '09:00', end: '18:00', since: '', auto: true });
    assert.deepEqual(normalizeWork({ enabled: true, days: 'x', start: '09:00', end: '18:00', since: 'yesterday' }), { days: [], start: '09:00', end: '18:00', since: '', auto: true });
    assert.equal(isOvernight(office), false); assert.equal(isOvernight(night), true);
});

test('normalizeWork：auto 預設開，明確關掉才關（使用者決定要不要花 API）', () => {
    assert.equal(normalizeWork({ enabled: true, days: [1] }).auto, true);
    assert.equal(normalizeWork({ enabled: true, days: [1], auto: false }).auto, false);
    assert.equal(normalizeWork({ enabled: true, days: [1], auto: 0 }).auto, true);
});

test('上班時段：日班、跨夜班（前一晚的尾巴算在隔天）、休假日', () => {
    assert.deepEqual(workBlocks(office, WED), [[540, 1080]]);
    assert.deepEqual(workBlocks(office, '2026-12-05'), []); // 週六
    assert.deepEqual(workBlocks(night, '2026-12-04'), [[1320, 1440]]); // 週五晚
    assert.deepEqual(workBlocks(night, '2026-12-05'), [[0, 360]]);     // 週六凌晨是週五夜班的尾巴
    assert.deepEqual(workBlocks(night, '2026-12-06'), []);
    assert.deepEqual(workBlocks(null, WED), []);
    assert.equal(labelDays([1, 2, 3, 4, 5]), '週一至週五'); assert.equal(labelDays([6, 0]), '週六、週日'); assert.equal(labelDays([1, 3]), '週一、週三');
    assert.equal(labelDays([]), '沒有固定上班日'); assert.equal(labelDays([0, 1, 2, 3, 4, 5, 6]), '每天'); assert.equal(labelDays([5, 6, 0]), '週五至週日');
});

test('現在的狀態：上班、下班、休假日、睡覺；邊界時間', () => {
    const s = (work, day, hhmm, entries = [], sleep) => statusAt(work, entries, at(day, hhmm), { offsetMin: TPE, sleep });
    assert.equal(s(office, WED, '08:59').state, 'off'); assert.equal(s(office, WED, '09:00').state, 'work');
    assert.equal(s(office, WED, '17:59').state, 'work'); assert.equal(s(office, WED, '18:00').state, 'off');
    assert.equal(s(office, '2026-12-06', '10:00').state, 'rest');
    // 跨夜班：週五 23:00 與週六 05:59 在上班，06:00 下班；週五白天還沒開始
    assert.equal(s(night, '2026-12-04', '23:00').state, 'work'); assert.equal(s(night, '2026-12-05', '05:59').state, 'work');
    assert.equal(s(night, '2026-12-05', '06:00').state, 'off'); assert.equal(s(night, '2026-12-04', '12:00').state, 'off');
    assert.equal(s(night, '2026-12-03', '23:00').state, 'rest');
    // 睡覺：沒行程、不在上班才算；夜班時間不算睡覺
    const sleep = { start: '23:00', end: '07:00' };
    assert.equal(s(office, WED, '02:00', [], sleep).asleep, true); assert.equal(s(office, WED, '23:00', [], sleep).asleep, true); assert.equal(s(office, WED, '07:00', [], sleep).asleep, false);
    assert.equal(s(night, '2026-12-04', '23:30', [], sleep).asleep, false);
    assert.equal(s(office, WED, '02:00', [{ start: '01:00', end: '03:00', title: '加班', kind: 'life' }], sleep).asleep, false);
    // 行程：現在這筆與下一筆（依時間排序，不管存的順序）
    const st = s(office, WED, '12:30', [{ start: '14:00', end: '15:00', title: 'B' }, { start: '12:00', end: '13:00', title: 'A' }]);
    assert.equal(st.entry.title, 'A'); assert.equal(st.next.title, 'B');
});

test('describeStatus：沒設工作時間是空字串；有設就寫出職業、時段、現在與接下來，並提醒不要冷落對方', () => {
    assert.equal(describeStatus({ name: '小林', work: null, entries: [], now: at(WED, '12:00') }), '');
    const entries = [{ start: '12:00', end: '13:00', kind: 'out', title: '買便當', place: '便當店' }, { start: '15:00', end: '17:00', kind: 'work', title: '整理花材', place: '' }];
    const t = describeStatus({ name: '小林', occupation: '花店店員', work: office, entries, now: at(WED, '12:20'), offsetMin: TPE });
    assert.match(t, /小林的現況/); assert.match(t, /花店店員，週一至週五 09:00–18:00/); assert.match(t, /12\/2（週三） 12:20：人在外面：買便當（便當店）/);
    assert.match(t, /接下來：15:00–17:00 整理花材/); assert.match(t, /不要因為忙就敷衍或冷落/);
    assert.match(describeStatus({ name: '小林', work: office, entries: [], now: at(WED, '20:00'), offsetMin: TPE }), /已經下班/);
    assert.match(describeStatus({ name: '小林', work: office, entries: [], now: at(WED, '07:00'), offsetMin: TPE }), /還沒開始上班/);
    assert.match(describeStatus({ name: '小林', work: office, entries: [], now: at('2026-12-06', '12:00'), offsetMin: TPE }), /今天休假/);
    assert.match(describeStatus({ name: '小林', work: night, entries: [], now: at('2026-12-04', '23:00'), offsetMin: TPE }), /22:00–06:00（跨夜，結束在隔天）[\s\S]*在上班時段/);
});

test('describeStatus：夜班開工前（傍晚）是「還沒開始上班」，不是「已經下班」；下班後（隔天上午）也不會說成正在上班', () => {
    const nightShift = normalizeWork({ enabled: true, days: [1, 2, 3, 4, 5], start: '22:00', end: '06:00' }); // 週一到週五晚上的夜班
    assert.match(describeStatus({ name: '小林', work: nightShift, entries: [], now: at(WED, '18:00'), offsetMin: TPE }), /今天還沒開始上班/);
    assert.match(describeStatus({ name: '小林', work: nightShift, entries: [], now: at(WED, '23:00'), offsetMin: TPE }), /在上班時段/);
    assert.doesNotMatch(describeStatus({ name: '小林', work: nightShift, entries: [], now: at(WED, '10:00'), offsetMin: TPE }), /在上班時段/);
    // 週日晚上不上班、週六凌晨沒有前一晚的班尾：整天都是休假
    assert.match(describeStatus({ name: '小林', work: nightShift, entries: [], now: at('2026-12-06', '18:00'), offsetMin: TPE }), /今天休假/);
});

test('describeDay（約會用）：沒設工作時間是空字串；有設就給工作與今天的行程，叫她別說自己正在上班，也不寫「現在」', () => {
    assert.equal(describeDay({ name: '小林', work: null, entries: [], now: at(WED, '20:00') }), '');
    const entries = [{ start: '12:00', end: '13:00', kind: 'out', title: '買便當', place: '便當店' }, { start: '15:00', end: '17:00', kind: 'work', title: '整理花材', place: '' }];
    const t = describeDay({ name: '小林', occupation: '花店店員', work: office, entries, now: at(WED, '20:00'), offsetMin: TPE });
    assert.match(t, /小林今天的日常/); assert.match(t, /花店店員，週一至週五 09:00–18:00/); assert.match(t, /今天是 12\/2（週三），是上班日/);
    assert.match(t, /今天的行程：12:00–13:00 買便當（便當店）；15:00–17:00 整理花材/); assert.match(t, /不要說自己正在上班/);
    assert.ok(!/現在是|正在上班：|人在外面/.test(t));
    assert.match(describeDay({ name: '小林', work: office, entries: [], now: at('2026-12-06', '12:00'), offsetMin: TPE }), /今天是 12\/6（週日），休假/);
    assert.ok(!/今天的行程：/.test(describeDay({ name: '小林', work: office, entries: [], now: at(WED, '12:00'), offsetMin: TPE })));
});

test('cleanEntries：壞資料丟掉、不重疊、夾進一天之內；上班只能在上班時段；超過上限截斷', () => {
    const raw = [
        { start: '13:00', end: '14:00', kind: 'out', title: '午餐', place: '便當店' },
        { start: '09:00', end: '12:00', kind: 'work', title: '整理花材' },
        { start: '11:30', end: '12:30', kind: 'life', title: '與上一筆重疊' },     // 重疊 → 丟
        { start: '19:00', end: '19:05', kind: 'life', title: '太短' },           // 太短 → 丟
        { start: '20:00', end: '21:00', kind: 'work', title: '加班？' },         // 不在上班時段 → 變日常
        { start: 'xx', end: '10:00', title: '壞時間' }, { start: '22:00', end: '25:00', title: '壞結束' },
        { start: '21:00', end: '22:00', kind: 'party', title: '不認識的種類' },  // → 日常
        { start: '23:00', end: '24:00', kind: 'life', title: '睡前' },
        { start: '10:00', end: '11:00', title: '   ' }, null, 'x', 42
    ];
    const out = cleanEntries(raw, { work: office, day: WED });
    assert.deepEqual(out.map(e => [e.start, e.end, e.kind, e.title]), [['09:00', '12:00', 'work', '整理花材'], ['13:00', '14:00', 'out', '午餐'], ['20:00', '21:00', 'life', '加班？'], ['21:00', '22:00', 'life', '不認識的種類'], ['23:00', '24:00', 'life', '睡前']]);
    assert.equal(out[1].place, '便當店'); assert.ok(out.every(e => e.by === 'ai' && e.id.startsWith('ai-')));
    // 休假日不能有「上班」
    assert.equal(cleanEntries([{ start: '09:00', end: '12:00', kind: 'work', title: '上班' }], { work: office, day: '2026-12-06' })[0].kind, 'life');
    // 長標題會截斷；不是陣列也不會壞
    assert.equal(cleanEntries([{ start: '09:00', end: '10:00', title: 'a'.repeat(50) }], { work: office, day: WED })[0].title.length, 14);
    assert.deepEqual(cleanEntries('壞的', { work: office, day: WED }), []);
    assert.deepEqual(cleanEntries(undefined, { work: office, day: WED }), []);
    // 超過 10 筆只留前 10 筆
    const many = Array.from({ length: 20 }, (_, i) => ({ start: fmt(i * 60), end: fmt(i * 60 + 30), title: 't' + i }));
    assert.equal(cleanEntries(many, { work: office, day: WED }).length, MAX_ENTRIES);
    // 使用者指定的行程 AI 要避開
    const fixed = [{ start: '10:00', end: '11:00', title: '看牙醫', by: 'user' }];
    const avoid = cleanEntries([{ start: '09:00', end: '10:30', title: '重疊' }, { start: '11:00', end: '12:00', title: '接著' }], { work: office, day: WED, fixed });
    assert.deepEqual(avoid.map(e => e.title), ['接著']);
    assert.deepEqual(mergeDay(avoid, fixed).map(e => e.title), ['看牙醫', '接著']);
});

test('parseDays：各種壞回覆回傳 null；包在說明文字或 ``` 裡也讀得到；不要的日期被忽略', () => {
    const days = ['2026-12-01', WED];
    const day = (date, extra = {}) => ({ date, report: '今天很忙', entries: [{ start: '09:00', end: '12:00', kind: 'work', title: '工作' }], ...extra });
    for (const bad of ['', '完全不是 JSON', '{壞掉', '{"days": "x"}', '{"days": []}', '[]', 'null', '{"days":[{"date":"2026-12-02","entries":[]}]}', '{"days":[{"date":"2026-12-02","entries":[{"start":"x","end":"y","title":"z"}]}]}', '{"days":[{"date":"1999-01-01","entries":[{"start":"09:00","end":"10:00","title":"a"}]}]}']) assert.equal(parseDays(bad, { days, work: office }), null, bad);
    const ok = parseDays('好的，以下是行程：\n```json\n' + JSON.stringify({ days: [day('2026-12-01'), day(WED), day(WED, { report: '重複的日期' }), day('2030-01-01')] }) + '\n```', { days, work: office });
    assert.deepEqual(Object.keys(ok).sort(), ['2026-12-01', WED]); assert.equal(ok[WED].report, '今天很忙'); assert.equal(ok[WED].entries.length, 1);
    // 一天壞、一天好：只留好的
    const half = parseDays(JSON.stringify({ days: [{ date: '2026-12-01', entries: 'x' }, day(WED)] }), { days, work: office });
    assert.deepEqual(Object.keys(half), [WED]);
    // 陣列、或只要一天時直接給 entries
    assert.ok(parseDays(JSON.stringify([day(WED)]), { days: [WED], work: office })[WED]);
    assert.ok(parseDays(JSON.stringify({ report: '嗨', entries: day(WED).entries }), { days: [WED], work: office })[WED]);
    assert.equal(parseDays(JSON.stringify({ report: '嗨', entries: day(WED).entries }), { days, work: office }), null); // 多天卻沒給日期
    // report 太長會截斷
    assert.equal(parseDays(JSON.stringify({ days: [day(WED, { report: 'x'.repeat(500) })] }), { days: [WED], work: office })[WED].report.length, 100);
});

test('daysToGenerate：很久沒開只補最近 3 天＋今天；不早於啟用日；已有的、試過兩次的不再補', () => {
    const now = at(WED, '10:00');
    const w = since => ({ ...office, since });
    const gen = (rec, work, o = {}) => daysToGenerate(rec, work, now, { offsetMin: TPE, ...o });
    assert.deepEqual(gen({}, w('')), [WED]);                                  // 沒有啟用日 = 從今天開始
    assert.deepEqual(gen({}, w('2026-12-02')), [WED]);
    assert.deepEqual(gen({}, w('2026-11-01')), ['2026-11-29', '2026-11-30', '2026-12-01', WED]); // 離開 30 天也只補 3+1 天
    assert.equal(gen({}, w('2020-01-01')).length, MAX_PAST_DAYS + 1);
    assert.deepEqual(gen({}, w('2026-12-01')), ['2026-12-01', WED]);
    assert.deepEqual(gen({}, w('2027-01-01')), []);                           // 啟用日在未來（時鐘被調過）
    const rec = { days: {
        '2026-12-01': { entries: [{ by: 'ai', start: '09:00', end: '10:00' }] },  // 已經有了
        '2026-11-30': { entries: [], tries: MAX_TRIES },                           // 試過了
        '2026-11-29': { entries: [{ by: 'user', start: '09:00', end: '10:00' }] }, // 只有使用者的 → 還是要補 AI 的
        [WED]: { entries: [], tries: 1 }
    } };
    assert.deepEqual(gen(rec, w('2026-11-01')), ['2026-11-29', WED]);
    // 時區：台北已經是 12/2、紐約還是 12/1
    const t = Date.UTC(2026, 11, 1, 16, 30);
    assert.deepEqual(daysToGenerate({}, w(''), t, { offsetMin: TPE }), ['2026-12-02']);
    assert.deepEqual(daysToGenerate({}, w(''), t, { offsetMin: NYC }), ['2026-12-01']);
});

test('pruneDays：只留最近 45 天', () => {
    const out = pruneDays({ '2026-12-02': { a: 1 }, '2026-10-18': { a: 1 }, '2026-10-17': { a: 1 }, '2020-01-01': { a: 1 } }, '2026-12-02');
    assert.deepEqual(Object.keys(out).sort(), ['2026-10-18', '2026-12-02']); // 45 天前的那天還留著，再早一天就沒了
    assert.equal(KEEP_DAYS, 45);
});

test('userEntry：標題、時間、長度檢查', () => {
    assert.match(userEntry({ start: '09:00', end: '10:00', title: '' }).error, /標題/);
    assert.match(userEntry({ start: 'x', end: '10:00', title: 'a' }).error, /時間/);
    assert.match(userEntry({ start: '10:00', end: '09:00', title: 'a' }).error, /晚於/);
    assert.match(userEntry({ start: '10:00', end: '10:05', title: 'a' }).error, /分鐘/);
    const e = userEntry({ start: '14:00', end: '15:30', title: '  看牙醫  ', place: '診所' }).entry;
    assert.deepEqual(e, { id: 'u-14:00', start: '14:00', end: '15:30', kind: 'life', title: '看牙醫', place: '診所', by: 'user' });
});

test('生成提示詞：列出日期、上班時段、現在幾點、使用者指定的行程、睡覺時間與輸出格式', () => {
    const now = at(WED, '14:20');
    const msgs = buildGenerateMessages({
        systemPrompt: '# 角色設定\n名稱: 小林', charName: '小林', userName: '阿明', occupation: '花店店員', work: office, sleep: { start: '23:00', end: '07:00' }, offsetMin: TPE, now,
        days: [{ day: '2026-12-01' }, { day: WED, fixed: [{ start: '15:00', end: '16:00', title: '看牙醫', place: '診所', by: 'user' }] }, { day: '2026-12-05' }],
        recent: [{ day: '2026-11-30', report: '昨天做了插花' }]
    });
    assert.equal(msgs[0].role, 'system'); assert.match(msgs[0].content, /^# 角色設定/);
    const c = msgs[0].content;
    assert.match(c, /花店店員/); assert.match(c, /週一至週五 09:00–18:00/); assert.match(c, /睡覺時間：23:00–07:00/);
    assert.match(c, /2026-12-02（週三，今天，現在 14:20/); assert.match(c, /2026-12-01（週二）：上班時段 09:00–18:00/);
    assert.match(c, /2026-12-05（週六）：休假日/); assert.match(c, /一定要保留的行程：15:00–16:00 看牙醫（診所）/);
    assert.match(c, /11-30 昨天做了插花/); assert.match(c, /"days":\[\{"date":"YYYY-MM-DD"/); assert.match(c, /不要提到自己是 AI/);
    assert.match(msgs[1].content, /這幾天/);
    assert.match(buildGenerateMessages({ charName: 'A', work: office, days: [{ day: WED }], now, offsetMin: TPE })[1].content, /今天/);
    assert.match(buildGenerateMessages({ charName: 'A', work: office, days: [{ day: WED }], now, offsetMin: TPE })[0].content, /依角色設定決定一份合理的工作/); // 沒填職業
});

test('建議工作時間：解析 AI 的回覆；壞的回傳 null', () => {
    assert.deepEqual(parseSuggest('{"days":[1,2,3,4,5],"start":"10:00","end":"19:00"}'), { days: [1, 2, 3, 4, 5], start: '10:00', end: '19:00', since: '', auto: true });
    assert.deepEqual(parseSuggest('建議如下：{"days":[5,6],"start":"22:00","end":"06:00"}').end, '06:00'); // 夜班
    assert.deepEqual(parseSuggest('{"days":[],"start":"09:00","end":"12:00"}').days, []);
    for (const bad of ['', 'x', '[]', '{"days":"1,2"}', '{"days":[1],"start":"09:00","end":"09:00"}', '{"days":[1],"start":"abc","end":"10:00"}', '{"start":"09:00","end":"10:00"}']) assert.equal(parseSuggest(bad), null, bad);
    assert.match(buildSuggestMessages({ charName: '小林', occupation: '護理師' })[0].content, /護理師/);
});

test('卡片與記憶文字', () => {
    const rec = { report: '今天好忙', entries: [{ start: '12:00', end: '13:00', kind: 'out', title: '買便當', place: '便當店' }, { start: '09:00', end: '12:00', kind: 'work', title: '整理花材', place: '' }] };
    const c = cardOf('小林', rec);
    assert.equal(c.title, '📋 小林今天的行程');
    assert.deepEqual(c.desc.split('\n'), ['今天好忙', '💼 09:00 整理花材', '🚶 12:00 買便當（便當店）']);
    assert.equal(memoryText('小林', WED, rec), '小林的日常（12/2（週三））：今天好忙（09:00 整理花材、12:00 買便當）');
    assert.match(memoryText('小林', WED, { entries: [] }), /照常過了一天/);
});

// ───── 存取與生成流程（假的資料庫、假的 AI）─────
function harness({ day = WED, hhmm = '10:00', work = { enabled: true, days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00', since: '' }, api = true, reply } = {}) {
    const store = new Map(), calls = [], memories = [];
    let nowTs = at(day, hhmm);
    // 預設的假 AI：照提示詞裡的「要寫的日期」每天排一個上班、一個外出
    const echo = messages => {
        const dates = [...messages[0].content.matchAll(/^- (\d{4}-\d{2}-\d{2})（/gm)].map(m => m[1]);
        return JSON.stringify({ days: dates.map(date => ({ date, report: `${date} 很充實`, entries: [{ start: '09:00', end: '12:00', kind: 'work', title: '上班' }, { start: '12:00', end: '13:00', kind: 'out', title: '午餐', place: '便當店' }] })) });
    };
    const s = createSchedules({
        kv: { get: async k => store.get(k), set: async (k, v) => { store.set(k, JSON.parse(JSON.stringify(v))); } },
        complete: async (messages, options) => { calls.push({ messages, options }); const r = reply ? reply(messages, calls.length) : echo(messages); if (r instanceof Error) throw r; return r; },
        hasApi: async () => api, contextFor: async () => ({ systemPrompt: '# 角色設定', userName: '阿明' }),
        remember: async m => { memories.push(m); }, clock: () => nowTs, offsetMin: TPE
    });
    const char = { id: 'c1', name: '小林', occupation: '花店店員', sleep_start: '23:00', sleep_end: '07:00', work };
    return { s, store, calls, memories, char, setNow: (d, h) => { nowTs = at(d, h); } };
}

test('流程：沒設工作時間的角色，不呼叫 AI、不寫任何資料', async () => {
    const h = harness({ work: null });
    assert.equal((await h.s.ensure(h.char)).status, 'not_enabled');
    assert.equal((await h.s.ensure({ ...h.char, work: { enabled: false, days: [1] } })).status, 'not_enabled');
    assert.equal(h.calls.length, 0); assert.equal(h.store.size, 0);
    assert.equal(await h.s.statusText(h.char), ''); assert.equal(await h.s.pendingCard(h.char), null);
    assert.equal(await h.s.dayText(h.char), ''); // 約會用的也是
});

test('流程：沒設定 API 就優雅略過，不算試過、什麼都不存；之後有了 API 還是會補', async () => {
    const h = harness({ api: false });
    const r = await h.s.ensure(h.char);
    assert.equal(r.status, 'no_api'); assert.equal(h.calls.length, 0); assert.equal(h.store.size, 0);
    assert.equal(await h.s.pendingCard(h.char), null);
    assert.match(await h.s.statusText(h.char), /花店店員，週一至週五/); // 提示詞仍然知道工作時間
});

test('流程：關掉自動生成 → 不會自動呼叫 AI，但手動重新生成可以；已經有的行程照樣給一次卡片', async () => {
    const h = harness({ work: { enabled: true, days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00', auto: false } });
    assert.equal((await h.s.ensure(h.char)).status, 'manual'); assert.equal(await h.s.pendingCard(h.char), null);
    assert.equal(h.calls.length, 0); assert.equal(h.store.size, 0);
    assert.match(await h.s.statusText(h.char), /花店店員，週一至週五/);
    assert.equal((await h.s.ensure(h.char, { force: true })).status, 'generated'); assert.equal(h.calls.length, 1);
    assert.equal((await h.s.ensure(h.char)).status, 'manual'); assert.equal(h.calls.length, 1);
    assert.ok(await h.s.pendingCard(h.char)); assert.equal(h.calls.length, 1);
});

test('流程：生成一次、存起來、寫一筆記憶；同一天再進來不會再呼叫 AI', async () => {
    const h = harness();
    const r = await h.s.ensure(h.char);
    assert.equal(r.status, 'generated'); assert.deepEqual(r.days, [WED]); assert.equal(h.calls.length, 1);
    assert.equal(r.today.entries.length, 2); assert.equal(r.today.report, `${WED} 很充實`);
    assert.equal(h.memories.length, 1); assert.equal(h.memories[0].characterId, 'c1'); assert.match(h.memories[0].text, /小林的日常/);
    assert.equal((await h.s.ensure(h.char)).status, 'fresh'); assert.equal(h.calls.length, 1); assert.equal(h.memories.length, 1);
    const saved = h.store.get(KEY).c1.days[WED];
    assert.equal(saved.tries, 0); assert.ok(saved.genAt); assert.equal(saved.remembered, true);
});

test('流程：約會用的「今天的日常」不呼叫 AI；還沒生成也知道工作，有行程就帶進來，而且不寫「現在」', async () => {
    const h = harness();
    assert.match(await h.s.dayText(h.char), /花店店員，週一至週五 09:00–18:00/); assert.equal(h.calls.length, 0);
    await h.s.ensure(h.char); assert.equal(h.calls.length, 1);
    const t = await h.s.dayText(h.char);
    assert.match(t, /今天的行程：09:00–12:00 上班；12:00–13:00 午餐（便當店）/); assert.ok(!/現在是/.test(t)); assert.equal(h.calls.length, 1);
});

test('流程：離開 30 天回來，一次呼叫補最近 3 天＋今天；之前的日子不補', async () => {
    const h = harness({ work: { enabled: true, days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00', since: '2026-11-01' } });
    const r = await h.s.ensure(h.char);
    assert.equal(h.calls.length, 1); assert.deepEqual(r.days, ['2026-11-29', '2026-11-30', '2026-12-01', WED]);
    assert.deepEqual(Object.keys(h.store.get(KEY).c1.days).sort(), r.days);
    assert.equal(h.calls[0].options.maxTokens, 600 + 450 * 4); assert.equal(h.memories.length, 4);
    // 隔天（週四）再進來：只補新的一天，並帶著前幾天的回報避免重複
    h.setNow('2026-12-03', '08:00');
    const r2 = await h.s.ensure(h.char);
    assert.deepEqual(r2.days, ['2026-12-03']); assert.match(h.calls[1].messages[0].content, /最近幾天你做過/);
});

test('流程：AI 回壞掉的東西 → 失敗、有退路（狀態照樣可用），同一天最多自動試兩次，手動重新生成不受限', async () => {
    const h = harness({ reply: () => '抱歉，我今天不想寫 JSON {{{' });
    assert.equal((await h.s.ensure(h.char)).status, 'failed'); assert.equal(h.store.get(KEY).c1.days[WED].tries, 1);
    assert.equal((await h.s.ensure(h.char)).status, 'failed'); assert.equal(h.store.get(KEY).c1.days[WED].tries, MAX_TRIES);
    assert.equal((await h.s.ensure(h.char)).status, 'fresh'); assert.equal(h.calls.length, 2);   // 不再自動試
    assert.equal(h.memories.length, 0); assert.equal(await h.s.pendingCard(h.char), null);          // 沒有卡片、沒有記憶
    assert.match(await h.s.statusText(h.char), /現在是 12\/2（週三） 10:00：在上班時段/);            // 沒有行程也知道在上班
    assert.equal((await h.s.ensure(h.char, { force: true })).status, 'failed'); assert.equal(h.calls.length, 3);
    assert.equal(h.store.get(KEY).c1.days[WED].tries, MAX_TRIES);                                    // 手動失敗不再累加
});

test('流程：AI 丟錯誤（網路、額度）→ 失敗並記下原因，不拋出', async () => {
    const h = harness({ reply: () => new Error('API 錯誤: 429') });
    const r = await h.s.ensure(h.char);
    assert.equal(r.status, 'failed'); assert.match(r.error, /429/); assert.equal(h.store.get(KEY).c1.days[WED].tries, 1);
});

test('流程：同時進來兩次只呼叫一次 AI', async () => {
    const h = harness();
    const [a, b] = await Promise.all([h.s.ensure(h.char), h.s.ensure(h.char)]);
    assert.equal(h.calls.length, 1); assert.equal(a.status, 'generated'); assert.equal(b.status, 'generated');
});

test('流程：今天的行程卡片只給一次', async () => {
    const h = harness();
    const p = await h.s.pendingCard(h.char);
    assert.equal(p.day, WED); assert.equal(p.card.title, '📋 小林今天的行程'); assert.match(p.card.desc, /很充實/);
    await h.s.markCarded('c1', WED);
    assert.equal(await h.s.pendingCard(h.char), null);
    assert.equal(h.calls.length, 1);
});

test('流程：使用者自己加行程——AI 排的重疊會被取代，和使用者另一筆重疊會被拒絕；重新生成會保留使用者的', async () => {
    const h = harness();
    await h.s.ensure(h.char);
    await h.s.addEntry('c1', WED, { start: '10:00', end: '11:00', title: '看牙醫', place: '診所' });
    let day = h.store.get(KEY).c1.days[WED];
    assert.deepEqual(day.entries.map(e => e.title), ['看牙醫', '午餐']); // 「上班 09–12」被取代
    await assert.rejects(h.s.addEntry('c1', WED, { start: '10:30', end: '11:30', title: '另一個' }), /重疊/);
    await assert.rejects(h.s.addEntry('c1', WED, { start: '10:30', end: '10:00', title: 'x' }), /晚於/);
    await h.s.ensure(h.char, { force: true });
    day = h.store.get(KEY).c1.days[WED];
    assert.equal(h.calls.length, 2); assert.match(h.calls[1].messages[0].content, /一定要保留的行程：10:00–11:00 看牙醫（診所）/);
    assert.ok(day.entries.some(e => e.by === 'user' && e.title === '看牙醫')); assert.equal(day.entries.filter(e => e.by === 'ai' && e.start < '11:00' && e.end > '10:00').length, 0);
    assert.equal(h.memories.length, 1); // 重新生成不重複寫記憶
    await h.s.removeEntry('c1', WED, 'u-10:00');
    assert.ok(!h.store.get(KEY).c1.days[WED].entries.some(e => e.by === 'user'));
});

test('流程：使用者把 AI 排的行程刪光，不會被自動重新生成（要的話按「重新生成」）；刪到還剩 AI 的行程就照常', async () => {
    const h = harness();
    await h.s.ensure(h.char);
    await h.s.removeEntry('c1', WED, 'ai-09:00');
    assert.equal(h.store.get(KEY).c1.days[WED].tries || 0, 0); // 還剩一筆 AI 排的：沒有動計數
    await h.s.removeEntry('c1', WED, 'ai-12:00');
    assert.equal((await h.s.ensure(h.char)).status, 'fresh'); assert.equal(h.calls.length, 1); // 刪光了：自動補算不會再呼叫 AI
    assert.equal((await h.s.ensure(h.char, { force: true })).status, 'generated'); assert.equal(h.calls.length, 2); // 手動重新生成仍然可以
    assert.equal(h.store.get(KEY).c1.days[WED].entries.length, 2); assert.equal(h.store.get(KEY).c1.days[WED].tries, 0);
});

test('流程：換一天、換時區：行程依裝置現在的日期；跨過午夜算新的一天', async () => {
    const h = harness({ hhmm: '23:50' });
    await h.s.ensure(h.char);
    assert.deepEqual(Object.keys(h.store.get(KEY).c1.days), [WED]);
    h.setNow('2026-12-03', '00:10');
    const r = await h.s.ensure(h.char);
    assert.deepEqual(r.days, ['2026-12-03']);
});

test('流程：建議工作時間——沒有 API、壞回覆、正常回覆', async () => {
    assert.equal((await harness({ api: false }).s.suggestWork({ id: 'c1' })).status, 'no_api');
    assert.equal((await harness({ reply: () => '隨便' }).s.suggestWork({ id: 'c1' })).status, 'bad');
    const r = await harness({ reply: () => '{"days":[2,3,4,5,6],"start":"11:00","end":"20:00"}' }).s.suggestWork({ id: 'c1', name: '小林' });
    assert.equal(r.status, 'ok'); assert.deepEqual(r.work.days, [2, 3, 4, 5, 6]);
});

test('流程：資料壞掉也不會讓它掛掉（非物件、缺 days）', async () => {
    const h = harness();
    h.store.set(KEY, 'broken');
    assert.equal((await h.s.ensure(h.char)).status, 'generated');
    h.store.set(KEY, { c1: { days: null } });
    assert.equal((await h.s.loadChar('c1')).days.constructor, Object);
});
