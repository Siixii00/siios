// 角色的工作時間與行程（純邏輯：不碰瀏覽器與資料庫）。存取與 AI 呼叫在 char-schedule-store.js。
// 設計：PWA 沒有背景執行，所以不是「一直在跑」，而是打開 App／進入聊天室時，依「離開了多久」補算最近幾天的日常（像打工的離線補算）。
// 時間一律存「牆上時間」（日期 'YYYY-MM-DD'＋'HH:MM'），和時間樹的行程一樣；「現在」才用裝置的時區換算，所以換時區不會壞掉。
import { extractJson } from './json-extract.js';

export const MAX_PAST_DAYS = 3;   // 離開很久最多補算最近 3 天（連同今天一次呼叫）
export const MAX_TRIES = 2;       // 同一天最多讓 AI 試幾次，之後不再自動試（手動重新生成可以）
export const KEEP_DAYS = 45;      // 行程只留最近這麼多天
export const MAX_ENTRIES = 10;    // 一天最多幾筆
export const MIN_ENTRY_MIN = 10;  // 一筆至少幾分鐘
export const DAY_MIN = 1440;

export const KINDS = { work: '上班', out: '外出', life: '日常' };
export const KIND_ICON = { work: '💼', out: '🚶', life: '🏠' };
export const DEFAULT_WORK = { start: '09:00', end: '18:00', days: [1, 2, 3, 4, 5] };

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const WD = '日一二三四五六';
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const pad = n => String(n).padStart(2, '0');

// ───── 時間 ─────
// 'HH:MM'（可以到 '24:00'）→ 分鐘；不合格回傳 null
export function toMin(str) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(str ?? '').trim());
    if (!m) return null;
    const h = Number(m[1]), mi = Number(m[2]);
    if (mi > 59 || h > 24 || (h === 24 && mi !== 0)) return null;
    return h * 60 + mi;
}
export const fmt = min => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

// 某個時間點在某個時區的「日期＋分鐘＋星期」；offsetMin 是比 UTC 快幾分鐘（UTC+8 是 480），沒給就用裝置時區
export function localParts(now, offsetMin = -new Date(now).getTimezoneOffset()) {
    const d = new Date(now + offsetMin * 60000);
    return { day: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`, min: d.getUTCHours() * 60 + d.getUTCMinutes(), dow: d.getUTCDay() };
}
const utcOf = day => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const dowOf = day => new Date(utcOf(day)).getUTCDay();
export function addDays(day, n) {
    const d = new Date(utcOf(day) + n * 86400000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
export const dayLabel = day => { const [, m, d] = day.split('-').map(Number); return `${m}/${d}（週${WD[dowOf(day)]}）`; };

// ───── 工作時間 ─────
// 沒啟用（或根本沒設）回傳 null，呼叫端據此「完全不改變行為」。結束時間 ≤ 開始時間 = 跨夜班（結束在隔天）
export function normalizeWork(raw) {
    if (!raw || typeof raw !== 'object' || raw.enabled !== true) return null;
    const days = [...new Set((Array.isArray(raw.days) ? raw.days : []).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))].sort((a, b) => a - b);
    let s = toMin(raw.start), e = toMin(raw.end);
    if (s === null || s >= DAY_MIN || e === null || e === s) { s = toMin(DEFAULT_WORK.start); e = toMin(DEFAULT_WORK.end); }
    // auto：進入聊天室／行程表時自動請 AI 生成（會用 API 額度）。關掉就只剩手動按鈕會呼叫 AI；工作時間本身仍會讓她知道自己在上班
    return { days, start: fmt(s), end: fmt(e), since: /^\d{4}-\d{2}-\d{2}$/.test(raw.since || '') ? raw.since : '', auto: raw.auto !== false };
}
export const isOvernight = work => toMin(work.end) <= toMin(work.start);

// 那一天的上班時段（分鐘區間）。跨夜班的尾巴（前一晚上的班）也算在隔天的 0 點起
export function workBlocks(work, day) {
    if (!work) return [];
    const s = toMin(work.start), e = toMin(work.end), over = e <= s, out = [];
    if (over && e > 0 && work.days.includes(dowOf(addDays(day, -1)))) out.push([0, e]);
    if (work.days.includes(dowOf(day))) out.push([s, over ? DAY_MIN : e]);
    return out;
}

// 'W,W,W' 的人話：連續 3 天以上用「週一至週五」
export function labelDays(days) {
    const set = new Set(days);
    if (!set.size) return '沒有固定上班日';
    if (set.size === 7) return '每天';
    const runs = [];
    WEEK_ORDER.forEach(d => { if (!set.has(d)) return; const last = runs[runs.length - 1]; if (last && WEEK_ORDER.indexOf(last[last.length - 1]) === WEEK_ORDER.indexOf(d) - 1) last.push(d); else runs.push([d]); });
    return runs.map(r => (r.length >= 3 ? `週${WD[r[0]]}至週${WD[r[r.length - 1]]}` : r.map(d => `週${WD[d]}`).join('、'))).join('、');
}
export const labelHours = work => `${work.start}–${work.end}${isOvernight(work) ? '（跨夜，結束在隔天）' : ''}`;

// ───── 行程 ─────
const byStart = (a, b) => toMin(a.start) - toMin(b.start);
const overlaps = (a0, a1, b0, b1) => a0 < b1 && b0 < a1;
const sortedEntries = entries => (entries || []).filter(e => e && toMin(e.start) !== null && toMin(e.end) !== null).slice().sort(byStart);

// 驗證 AI（或使用者）給的一天行程：壞的丟掉、夾進 00:00–24:00、不重疊、上班只能在上班時段內。fixed 是使用者指定的行程（AI 的要避開）
export function cleanEntries(raw, { work = null, day, fixed = [] } = {}) {
    const blocks = workBlocks(work, day);
    const taken = sortedEntries(fixed).map(e => [toMin(e.start), toMin(e.end)]);
    const out = [];
    for (const e of (Array.isArray(raw) ? raw : []).slice().sort((a, b) => (toMin(a?.start) ?? 9999) - (toMin(b?.start) ?? 9999))) {
        const a = toMin(e?.start), b = toMin(e?.end);
        if (a === null || b === null) continue;
        const start = Math.max(0, Math.min(DAY_MIN, a)), end = Math.max(0, Math.min(DAY_MIN, b));
        const title = clip(e.title, 14);
        if (!title || end - start < MIN_ENTRY_MIN || start >= DAY_MIN) continue;
        if (taken.some(([x, y]) => overlaps(start, end, x, y))) continue;
        let kind = Object.hasOwn(KINDS, e.kind) ? e.kind : 'life';
        if (kind === 'work' && !blocks.some(([x, y]) => overlaps(start, end, x, y))) kind = 'life';
        taken.push([start, end]);
        out.push({ id: `ai-${fmt(start)}`, start: fmt(start), end: fmt(end), kind, title, place: clip(e.place, 12), by: 'ai' });
        if (out.length >= MAX_ENTRIES) break;
    }
    return out;
}
export const mergeDay = (aiEntries, fixed) => sortedEntries([...(fixed || []), ...(aiEntries || [])]);

// 使用者自己加的一筆：回傳 { entry } 或 { error }
export function userEntry({ start, end, title, place }) {
    const a = toMin(start), b = toMin(end), t = clip(title, 14);
    if (!t) return { error: '請輸入標題' };
    if (a === null || b === null || a >= DAY_MIN) return { error: '時間格式不對' };
    if (b <= a) return { error: '結束時間要晚於開始時間（跨夜的行程請在午夜分成兩筆）' };
    if (b - a < MIN_ENTRY_MIN) return { error: `至少 ${MIN_ENTRY_MIN} 分鐘` };
    return { entry: { id: `u-${fmt(a)}`, start: fmt(a), end: fmt(b), kind: 'life', title: t, place: clip(place, 12), by: 'user' } };
}

// ───── 狀態（現在在做什麼）─────
const inSleep = (min, sleep) => {
    const s = toMin(sleep?.start), e = toMin(sleep?.end);
    if (s === null || e === null || s === e) return false;
    return s < e ? min >= s && min < e : min >= s || min < e;
};

// 現在的狀態：state 是 work（上班時段）／off（上班日但不在上班時段）／rest（休假日）；entry 是現在這筆行程、next 是下一筆
export function statusAt(work, entries, now, { offsetMin, sleep } = {}) {
    const p = localParts(now, offsetMin);
    const blocks = workBlocks(work, p.day), list = sortedEntries(entries);
    const inWork = blocks.some(([a, b]) => p.min >= a && p.min < b);
    const entry = list.find(e => toMin(e.start) <= p.min && p.min < toMin(e.end)) || null;
    const next = list.find(e => toMin(e.start) > p.min) || null;
    return { day: p.day, min: p.min, dow: p.dow, blocks, state: inWork ? 'work' : blocks.length ? 'off' : 'rest', entry, next, asleep: !entry && !inWork && inSleep(p.min, sleep) };
}

const placeOf = e => (e.place ? `（${e.place}）` : '');
const entryLine = e => `${e.start}–${e.end} ${e.title}${placeOf(e)}`;

// 聊天室／約會提示詞用的「她現在的情況」。沒設定工作時間回傳空字串（舊角色完全不變）。語氣是背景資訊，不要冷落使用者
export function describeStatus({ name = '角色', occupation = '', work, entries = [], now, offsetMin, sleep } = {}) {
    if (!work) return '';
    const st = statusAt(work, entries, now, { offsetMin, sleep });
    const cur = st.entry
        ? (st.entry.kind === 'out' ? `人在外面：${st.entry.title}${placeOf(st.entry)}` : st.entry.kind === 'work' ? `正在上班：${st.entry.title}${placeOf(st.entry)}` : `正在${st.entry.title}${placeOf(st.entry)}`)
        : st.state === 'work' ? '在上班時段，沒有特別的安排'
        : st.asleep ? '是你平常睡覺的時間（可以還沒睡，也可以被訊息吵醒，依個性）'
        : st.state === 'off' ? (st.blocks.some(([start]) => st.min < start) ? '今天還沒開始上班，是自己的時間' : '已經下班，是自己的時間')
        : '今天休假，是自己的時間';
    const upcoming = sortedEntries(entries).filter(e => toMin(e.start) > st.min).slice(0, 3);
    const lines = [
        `工作：${occupation ? occupation + '，' : ''}${labelDays(work.days)} ${labelHours(work)}`,
        `現在是 ${dayLabel(st.day)} ${fmt(st.min)}：${cur}`,
        upcoming.length ? `接下來：${upcoming.map(entryLine).join('；')}` : '',
        entries.length ? `今天的行程：${sortedEntries(entries).slice(0, 8).map(entryLine).join('；')}` : ''
    ].filter(Boolean);
    return [`# ${name}的現況（背景資訊，自然帶到就好，不用每句都提；${name}仍然要正常、用心地回覆，不要因為忙就敷衍或冷落對方）`, ...lines.map(l => '- ' + l)].join('\n');
}

// 約會提示詞用的「她今天的日常」。約會時她人就在對方面前，所以不寫「現在在上班」，只給今天這一天的背景。沒設工作時間回傳空字串（舊角色完全不變）
export function describeDay({ name = '角色', occupation = '', work, entries = [], now, offsetMin } = {}) {
    if (!work) return '';
    const day = localParts(now, offsetMin).day, list = sortedEntries(entries);
    const lines = [
        `工作：${occupation ? occupation + '，' : ''}${labelDays(work.days)} ${labelHours(work)}`,
        `今天是 ${dayLabel(day)}，${workBlocks(work, day).length ? '是上班日' : '休假'}`,
        list.length ? `今天的行程：${list.slice(0, 8).map(entryLine).join('；')}` : ''
    ].filter(Boolean);
    return [`# ${name}今天的日常（背景資訊）`, `${name}此刻抽空在和對方見面，人就在這裡：不要說自己正在上班或人在別處。今天的行程只是這一天的背景（約會的時段是虛擬的，不必和鐘點對上），可以自然帶到做過的事、等一下或明天要做的事（例如剛下班趕來、明天要早起），但不用每句都提，也不要因此想提早結束約會。`, ...lines.map(l => '- ' + l)].join('\n');
}

// ───── 補算：哪些天要請 AI 生成 ─────
// record：{ days: { 'YYYY-MM-DD': { entries, report, tries } } }。離開很久也只補最近 MAX_PAST_DAYS 天，而且不早於啟用日（since）
export function daysToGenerate(record, work, now, { offsetMin } = {}) {
    const today = localParts(now, offsetMin).day;
    const since = work?.since || today;
    const from = since > addDays(today, -MAX_PAST_DAYS) ? since : addDays(today, -MAX_PAST_DAYS);
    const out = [];
    for (let d = from; d <= today; d = addDays(d, 1)) {
        const rec = record?.days?.[d];
        if ((rec?.entries || []).some(e => e.by !== 'user')) continue;
        if ((rec?.tries || 0) >= MAX_TRIES) continue;
        out.push(d);
    }
    return out;
}

// 只留最近 KEEP_DAYS 天
export function pruneDays(days, today) {
    const min = addDays(today, -KEEP_DAYS), out = {};
    for (const [d, v] of Object.entries(days || {})) if (d >= min) out[d] = v;
    return out;
}

// ───── 提示詞與解析 ─────
// days：[{ day, fixed }]；today 那一天會告訴 AI 現在幾點（之前寫已經發生的事）
export function buildGenerateMessages({ systemPrompt = '', charName = '角色', userName = '用戶', occupation = '', work, sleep, days, now, offsetMin, recent = [] }) {
    const p = localParts(now, offsetMin);
    const dayRows = days.map(({ day, fixed = [] }) => {
        const blocks = workBlocks(work, day);
        const head = `${day}（週${WD[dowOf(day)]}${day === p.day ? `，今天，現在 ${fmt(p.min)}：這個時間以前寫已經發生的事，之後寫接下來的安排` : ''}）`;
        const hours = blocks.length ? `上班時段 ${blocks.map(([a, b]) => `${fmt(a)}–${fmt(b)}`).join('、')}` : '休假日，沒有上班';
        const fix = sortedEntries(fixed).length ? `；用戶指定、一定要保留的行程：${sortedEntries(fixed).map(entryLine).join('；')}` : '';
        return `- ${head}：${hours}${fix}`;
    });
    const rules = [
        '# 你自己的日常',
        `你是「${charName}」。${userName}不在的時候，你也在過自己的生活。請為下面的日期寫出你的行程：上班、外出、日常，像真實的一天，符合你的個性${occupation ? `與職業（${occupation}）` : '；角色設定沒有說職業時，依角色設定決定一份合理的工作，每天保持一致'}。`,
        `工作時間：${labelDays(work.days)} ${labelHours(work)}。${sleep?.start && sleep?.end ? `睡覺時間：${sleep.start}–${sleep.end}（這段時間不要排活動）。` : ''}`,
        recent.length ? `最近幾天你做過：${recent.slice(-3).map(r => `${r.day.slice(5)} ${clip(r.report, 40)}`).join('／')}（這次不要重複一模一樣的事）` : '',
        '',
        '## 要寫的日期',
        ...dayRows,
        '',
        '## 規則',
        `- entries 依時間先後，不重疊，時間都在 00:00–24:00 之內（不要跨過午夜；跨夜班在 24:00 切開，隔天從 00:00 接續）。一筆至少 ${MIN_ENTRY_MIN} 分鐘，一天 4～9 筆，不必排滿，空檔當作休息。`,
        '- kind：work＝上班中做的事（只能排在上班時段內）；out＝外出（一定要寫 place，例如便當店、客戶公司、公園、超市）；life＝其他日常（在家、吃飯、運動、追劇、洗澡…）。上班時段內也可以外出（午餐、送貨、跑業務）。',
        '- title 12 字內；place 10 字內（沒有就空字串）。',
        '- report：用第一人稱、你的口吻、1～2 句（70 字內）告訴對方這天過得怎樣。今天的 report 站在「現在」說（做了什麼、現在在哪）；過去的日子是回頭說那天。',
        `- 這是你自己的生活：不要寫和${userName}見面或聊天的事，不要提到自己是 AI，不要涉及金錢往來或情色內容，使用繁體中文。`,
        '',
        '## 輸出格式（只輸出 JSON，不要其他文字）',
        '{"days":[{"date":"YYYY-MM-DD","report":"…","entries":[{"start":"09:00","end":"12:00","kind":"work","title":"…","place":""}]}]}'
    ].filter((l, i, a) => l !== '' || a[i - 1] !== '');
    return [
        { role: 'system', content: [systemPrompt, rules.join('\n')].filter(Boolean).join('\n\n') },
        { role: 'user', content: days.length > 1 ? '把這幾天的日常寫出來吧。' : '把今天的日常寫出來吧。' }
    ];
}

// 解析 AI 的回覆。回傳 { 日期: { entries, report } }；整個讀不出來（或一天都沒有合格的行程）回傳 null。
// fixed：{ 日期: 使用者指定的行程 }。AI 多寫的日期、重複的日期都會被忽略
export function parseDays(text, { days, work = null, fixed = {} }) {
    const j = extractJson(text);
    const list = Array.isArray(j) ? j : Array.isArray(j?.days) ? j.days : (Array.isArray(j?.entries) && days.length === 1 ? [{ ...j, date: j.date || days[0] }] : null);
    if (!list) return null;
    const out = {};
    for (const d of list) {
        const day = String(d?.date ?? '');
        if (!days.includes(day) || out[day]) continue;
        const entries = cleanEntries(d?.entries, { work, day, fixed: fixed[day] || [] });
        if (entries.length) out[day] = { entries, report: clip(d.report, 100) };
    }
    return Object.keys(out).length ? out : null;
}

// 「讓 AI 依角色建議工作時間」：不改任何資料，只回傳建議讓使用者看了再儲存
export function buildSuggestMessages({ systemPrompt = '', charName = '角色', occupation = '' }) {
    const rules = [
        '# 建議上班時間',
        `你是「${charName}」。${occupation ? `你的職業／處境：${occupation}。` : '角色設定沒有說職業時，依角色設定推測一份合理的工作。'}請依你的個性與工作性質，給出每週上班的日子與每天上下班的時間（夜班可以讓結束時間早於開始時間；沒有固定上班日就讓 days 是空陣列）。`,
        'days 用數字：0＝週日、1＝週一…6＝週六。',
        '只輸出 JSON：{"days":[1,2,3,4,5],"start":"09:00","end":"18:00"}'
    ];
    return [
        { role: 'system', content: [systemPrompt, rules.join('\n')].filter(Boolean).join('\n\n') },
        { role: 'user', content: '你平常怎麼上班？' }
    ];
}
export function parseSuggest(text) {
    const j = extractJson(text);
    if (!j || typeof j !== 'object' || Array.isArray(j) || !Array.isArray(j.days)) return null;
    const s = toMin(j.start), e = toMin(j.end);
    if (s === null || e === null || s >= DAY_MIN || s === e) return null;
    return normalizeWork({ enabled: true, days: j.days, start: j.start, end: j.end });
}

// ───── 回報：聊天室的卡片與寫進記憶的一句話 ─────
export function cardOf(name, rec) {
    const lines = sortedEntries(rec.entries).slice(0, 8).map(e => `${KIND_ICON[e.kind] || ''} ${e.start} ${e.title}${placeOf(e)}`);
    return { title: `📋 ${name}今天的行程`, desc: [rec.report, ...lines].filter(Boolean).join('\n') };
}
export function memoryText(name, day, rec) {
    const items = sortedEntries(rec.entries).slice(0, 6).map(e => `${e.start} ${e.title}`).join('、');
    return `${name}的日常（${dayLabel(day)}）：${rec.report || '照常過了一天'}${items ? `（${items}）` : ''}`.slice(0, 300);
}
