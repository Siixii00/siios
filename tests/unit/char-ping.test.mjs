import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    GAP_DEFAULT, GAP_MIN, GAP_MAX, DAILY_CAP, MIN_MESSAGES, MAX_TRIES, MAX_LEN,
    normalizePing, inQuiet, dueNow, buildMessages, parseMessage
} from '../../js/core/char-ping.js';
import { createCharPing, KEY_STATE } from '../../js/core/char-ping-store.js';

const OFF = 480; // 固定時區（UTC+8），避免測試跟著執行的電腦跑
const H = 3600000;
const T0 = Date.UTC(2026, 11, 23, 4, 0); // 2026-12-23 12:00（UTC+8）
const text = (role, ts, extra = {}) => ({ role, type: undefined, content: '嗯', timestamp: ts, ...extra });
// n 則文字訊息，最後一則在 lastTs
const talk = (n, lastTs) => Array.from({ length: n }, (_, i) => text(i % 2 ? 'assistant' : 'user', lastTs - (n - 1 - i) * 60000));

// ───────────── 純邏輯 ─────────────
test('設定：預設關閉、壞資料不會變成開啟、間隔限制在範圍內', () => {
    assert.deepEqual(normalizePing(undefined), { enabled: false, gapHours: GAP_DEFAULT });
    assert.deepEqual(normalizePing('garbage'), { enabled: false, gapHours: GAP_DEFAULT });
    assert.equal(normalizePing({ enabled: 'true' }).enabled, false);
    assert.equal(normalizePing({ enabled: 1 }).enabled, false);
    assert.equal(normalizePing({ enabled: true }).enabled, true);
    assert.equal(normalizePing({ enabled: true, gapHours: 1 }).gapHours, GAP_MIN);
    assert.equal(normalizePing({ enabled: true, gapHours: 999 }).gapHours, GAP_MAX);
    assert.equal(normalizePing({ enabled: true, gapHours: '12' }).gapHours, 12);
    assert.equal(normalizePing({ enabled: true, gapHours: 'abc' }).gapHours, GAP_DEFAULT);
});

test('睡覺時間：預設 23:00–07:00，可以跨午夜；壞資料回到預設', () => {
    const min = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
    assert.equal(inQuiet(min('12:00'), {}), false);
    assert.equal(inQuiet(min('23:00'), {}), true);
    assert.equal(inQuiet(min('03:30'), {}), true);
    assert.equal(inQuiet(min('06:59'), {}), true);
    assert.equal(inQuiet(min('07:00'), {}), false);
    // 角色自己的睡覺時間：不跨午夜
    assert.equal(inQuiet(min('13:30'), { start: '13:00', end: '14:00' }), true);
    assert.equal(inQuiet(min('12:59'), { start: '13:00', end: '14:00' }), false);
    // 壞的 → 預設
    assert.equal(inQuiet(min('12:00'), { start: 'x', end: '??' }), false);
    assert.equal(inQuiet(min('01:00'), { start: 'x', end: '??' }), true);
    // 開始＝結束：視為沒設，用預設
    assert.equal(inQuiet(min('12:00'), { start: '08:00', end: '08:00' }), false);
});

test('什麼時候該傳：依序判斷 開關、則數、還沒被回、間隔、睡覺、每天上限、失敗次數', () => {
    const ping = normalizePing({ enabled: true, gapHours: 8 });
    const state = { day: '2026-12-23', counts: {}, tries: {} };
    const base = { ping, state, charId: 'a', now: T0, offsetMin: OFF, messages: talk(MIN_MESSAGES, T0 - 9 * H), sleep: {} };
    const ask = (over = {}) => dueNow({ ...base, ...over });
    assert.equal(ask(), 'ok');
    assert.equal(ask({ ping: { ...ping, enabled: false } }), 'off');
    assert.equal(ask({ messages: talk(MIN_MESSAGES - 1, T0 - 9 * H) }), 'few');
    assert.equal(ask({ messages: [] }), 'few');
    assert.equal(ask({ messages: talk(MIN_MESSAGES, T0 - 7 * H) }), 'gap');
    assert.equal(ask({ messages: talk(MIN_MESSAGES, T0 - 8 * H) }), 'ok', '剛好滿 8 小時就可以');
    const night = Date.UTC(2026, 11, 22, 18, 0); // 凌晨 2 點（UTC+8），角色在睡覺
    assert.equal(ask({ now: night, messages: talk(MIN_MESSAGES, night - 9 * H) }), 'quiet');
    assert.equal(ask({ state: { ...state, counts: { a: DAILY_CAP } } }), 'cap');
    assert.equal(ask({ state: { ...state, counts: { b: DAILY_CAP } } }), 'ok', '別的角色傳滿不影響這個角色');
    assert.equal(ask({ state: { ...state, tries: { a: MAX_TRIES } } }), 'tries');
    // 昨天的紀錄：次數與失敗都歸零
    assert.equal(ask({ state: { day: '2026-12-22', counts: { a: 9 }, tries: { a: 9 } } }), 'ok');
    assert.equal(ask({ state: undefined }), 'ok');
});

test('上一則主動訊息你還沒回：就算隔了很久也不再傳；你回了就恢復', () => {
    const ping = normalizePing({ enabled: true, gapHours: 2 });
    const sent = [...talk(MIN_MESSAGES, T0 - 30 * H), text('assistant', T0 - 20 * H, { meta: { proactive: true } })];
    const ask = messages => dueNow({ ping, state: undefined, charId: 'a', now: T0, offsetMin: OFF, messages, sleep: {} });
    assert.equal(ask(sent), 'waiting');
    assert.equal(ask([...sent, text('user', T0 - 19 * H)]), 'ok');
});

test('則數只算一般文字訊息：卡片、貼圖不算；間隔從最後一則（任何種類）算起', () => {
    const ping = normalizePing({ enabled: true, gapHours: 8 });
    const cards = Array.from({ length: 10 }, (_, i) => ({ role: 'assistant', type: 'card', content: '今天的行程', timestamp: T0 - 20 * H + i }));
    const ask = messages => dueNow({ ping, state: undefined, charId: 'a', now: T0, offsetMin: OFF, messages, sleep: {} });
    assert.equal(ask([...talk(MIN_MESSAGES - 1, T0 - 20 * H), ...cards]), 'few');
    // 你剛剛才打開聊天室（卡片在 1 小時前）：還沒隔夠
    assert.equal(ask([...talk(MIN_MESSAGES, T0 - 20 * H), { role: 'assistant', type: 'card', content: 'x', timestamp: T0 - H }]), 'gap');
});

test('提示詞：現在的時間、隔了多久、她的狀況、最近的對話與要求（50 字內、不要解釋）', () => {
    const msgs = buildMessages({
        systemPrompt: '你是小夜，溫柔的夜班護理師。', charName: '小夜', userName: '阿月', now: T0, offsetMin: OFF, gapMinutes: 9 * 60 + 30,
        statusText: '# 小夜的現況\n- 現在是 12/23：在休息',
        recent: [text('user', T0 - 10 * H, { content: '明天要考試了好緊張' }), text('assistant', T0 - 9.5 * H, { content: '加油，今晚早點睡' })]
    });
    assert.equal(msgs.length, 2);
    assert.equal(msgs[0].role, 'system');
    assert.ok(msgs[0].content.includes('你是小夜，溫柔的夜班護理師。'));
    assert.ok(msgs[0].content.includes('小夜的現況'), '有日常行程時帶進去');
    const u = msgs[1].content;
    assert.ok(u.includes('12:00'), '現在幾點');
    assert.ok(u.includes('9 小時'), '隔了多久');
    assert.ok(u.includes('阿月：明天要考試了好緊張') && u.includes('小夜：加油，今晚早點睡'));
    assert.ok(u.includes('50 字'));
    assert.ok(/不要.{0,8}(解釋|說明)/.test(u));
    // 沒有狀況文字也能組
    assert.doesNotThrow(() => buildMessages({ charName: 'a', userName: 'b', now: T0, offsetMin: OFF, gapMinutes: 3 * 24 * 60, recent: [] }));
    assert.ok(buildMessages({ charName: 'a', userName: 'b', now: T0, offsetMin: OFF, gapMinutes: 3 * 24 * 60, recent: [] })[1].content.includes('3 天'));
});

test('提示詞：對話太長只取最新的，在預算內', () => {
    const long = '很長的話'.repeat(300);
    const recent = Array.from({ length: 60 }, (_, i) => text(i % 2 ? 'assistant' : 'user', T0 - (60 - i) * 60000, { content: `${i}:${long}` }));
    const u = buildMessages({ charName: 'a', userName: 'b', now: T0, offsetMin: OFF, gapMinutes: 600, recent })[1].content;
    assert.ok(u.length < 4000);
    assert.ok(u.includes('：59:'), '最新的一則一定在');
    assert.ok(!u.includes('：0:'), '最舊的被捨棄');
});

test('回答變成訊息：去掉引號、角色名前綴、程式碼框；太長在句號切；空的回 null', () => {
    assert.equal(parseMessage('今天下雨了，記得帶傘。', { charName: '小夜' }), '今天下雨了，記得帶傘。');
    assert.equal(parseMessage('「今天下雨了」', { charName: '小夜' }), '今天下雨了');
    assert.equal(parseMessage('"在忙嗎？"', { charName: '小夜' }), '在忙嗎？');
    assert.equal(parseMessage('小夜：在忙嗎？', { charName: '小夜' }), '在忙嗎？');
    assert.equal(parseMessage('小夜: 在忙嗎？', { charName: '小夜' }), '在忙嗎？');
    assert.equal(parseMessage('```\n在忙嗎？\n```', { charName: '小夜' }), '在忙嗎？');
    assert.equal(parseMessage('  \n  在忙嗎？  \n\n', { charName: '小夜' }), '在忙嗎？');
    const s = '一二三四五六七八九十。'.repeat(20);
    const cut = parseMessage(s, { charName: 'x' });
    assert.ok(cut.length <= MAX_LEN && cut.endsWith('。'), '在句號切，不留半句');
    assert.ok(parseMessage('沒有句號'.repeat(60), { charName: 'x' }).length <= MAX_LEN + 1);
    assert.equal(parseMessage('', { charName: 'x' }), null);
    assert.equal(parseMessage('   ', { charName: 'x' }), null);
    assert.equal(parseMessage('「」', { charName: 'x' }), null);
    assert.equal(parseMessage(undefined, { charName: 'x' }), null);
    assert.equal(parseMessage({}, { charName: 'x' }), null);
});

// ───────────── 流程（假資料庫、假 AI）─────────────
function setup(over = {}) {
    const mem = { kv: {}, chat: { id: 'c1', character_id: 'a', is_group: false, unread: 0 }, msgs: over.msgs ?? talk(MIN_MESSAGES, T0 - 9 * H), sent: [], toasts: [], calls: [] };
    let now = over.now ?? T0;
    const char = { id: 'a', name: '小夜', ping: { enabled: true, gapHours: 8 }, ...over.char };
    const deps = {
        kv: { get: async k => mem.kv[k], set: async (k, v) => { mem.kv[k] = v; } },
        chars: async () => over.chars ?? [char],
        chatFor: async () => (over.noChat ? null : mem.chat),
        messagesIn: async () => mem.msgs.slice(),
        post: async ({ chat, text }) => { const m = { role: 'assistant', content: text, timestamp: now, meta: { proactive: true } }; mem.msgs.push(m); mem.sent.push(text); return m; },
        complete: async messages => { mem.calls.push(messages); if (over.fail) throw new Error('API 掛了'); return over.answer ?? '今天下雨了，記得帶傘。'; },
        hasApi: async () => over.noApi !== true,
        contextFor: async () => ({ systemPrompt: 'SYS', userName: '阿月' }),
        statusFor: async () => '',
        isViewing: () => over.viewing === true,
        notify: info => mem.toasts.push(info),
        clock: () => now,
        offsetMin: OFF
    };
    return { mem, char, ping: createCharPing(deps), setNow: t => { now = t; } };
}

test('流程：條件都成立就問一次 AI、存成訊息、記一次、通知；結果是 sent', async () => {
    const { mem, ping } = setup();
    const r = await ping.check();
    assert.deepEqual(r.map(x => x.status), ['sent']);
    assert.equal(mem.calls.length, 1);
    assert.deepEqual(mem.sent, ['今天下雨了，記得帶傘。']);
    assert.equal(mem.toasts.length, 1);
    assert.equal(mem.toasts[0].char.name, '小夜');
    assert.equal(mem.kv[KEY_STATE].counts.a, 1);
    const sys = mem.calls[0][0].content;
    assert.ok(sys.includes('SYS'));
});

test('流程：沒開的角色、聊不夠、沒有聊天室，都不會呼叫 AI', async () => {
    for (const over of [{ char: { ping: { enabled: false } } }, { char: { ping: undefined } }, { msgs: talk(3, T0 - 9 * H) }, { noChat: true }]) {
        const { mem, ping } = setup(over);
        const r = await ping.check();
        assert.equal(mem.calls.length, 0);
        assert.notEqual(r[0]?.status, 'sent');
    }
});

test('流程：同一時間點連續檢查只傳一則（傳出去的訊息就是「還沒被回」）', async () => {
    const { mem, ping, setNow } = setup();
    await ping.check();
    assert.equal(mem.sent.length, 1);
    setNow(T0 + 12 * H);
    const again = await ping.check();
    assert.equal(again[0].status, 'waiting');
    assert.equal(mem.calls.length, 1);
});

test('流程：你回了之後隔夠久可以再傳，但一天最多 2 則', async () => {
    const { mem, ping, setNow } = setup();
    await ping.check(); // 12:00 傳第 1 則
    mem.msgs.push(text('user', T0 + 1 * H));
    setNow(T0 + 10 * H); // 22:00，距離上次 9 小時
    assert.equal((await ping.check())[0].status, 'sent'); // 第 2 則
    assert.equal(mem.sent.length, 2);
});

test('流程：同一天傳滿 2 則後不再呼叫 AI（用 gapHours 最小值讓間隔不是障礙）', async () => {
    const { mem, ping, setNow } = setup({ char: { ping: { enabled: true, gapHours: 2 } } });
    await ping.check();
    mem.msgs.push(text('user', T0 + 60000));
    setNow(T0 + 3 * H); // 15:00
    await ping.check();
    mem.msgs.push(text('user', T0 + 3 * H + 60000));
    setNow(T0 + 6 * H); // 18:00，仍是同一天，間隔也夠
    const r = await ping.check();
    assert.equal(r[0].status, 'cap');
    assert.equal(mem.calls.length, 2);
});

test('流程：沒設 API 靜靜跳過，不算失敗；設好之後就能傳', async () => {
    const { mem, ping } = setup({ noApi: true });
    assert.equal((await ping.check())[0].status, 'no_api');
    assert.equal(mem.calls.length, 0);
    assert.equal(mem.kv[KEY_STATE]?.tries?.a || 0, 0);
});

test('流程：AI 失敗算一次，同一天最多試 MAX_TRIES 次；AI 回空的也算失敗', async () => {
    const { mem, ping } = setup({ fail: true });
    for (let i = 0; i < MAX_TRIES; i++) assert.equal((await ping.check())[0].status, 'failed');
    assert.equal((await ping.check())[0].status, 'tries');
    assert.equal(mem.calls.length, MAX_TRIES);
    assert.equal(mem.sent.length, 0);
    const empty = setup({ answer: '「」' });
    assert.equal((await empty.ping.check())[0].status, 'failed');
});

test('流程：你正開著那間聊天室就先不傳（也不花 API）', async () => {
    const { mem, ping } = setup({ viewing: true });
    assert.equal((await ping.check())[0].status, 'viewing');
    assert.equal(mem.calls.length, 0);
});

test('流程：多個角色各自判斷；同時兩次檢查不會重複呼叫', async () => {
    const a = { id: 'a', name: 'A', ping: { enabled: true } }, b = { id: 'b', name: 'B', ping: { enabled: false } };
    const { mem, ping } = setup({ chars: [a, b] });
    const [r1, r2] = await Promise.all([ping.check(), ping.check()]);
    assert.equal(mem.calls.length, 1);
    assert.deepEqual([r1, r2].map(r => r[0].status).sort(), ['busy', 'sent']);
    assert.equal(mem.sent.length, 1);
});

test('流程：傳送時出錯（存訊息失敗）算失敗，不會壞掉也不會記成已傳', async () => {
    const { mem, ping } = setup();
    const broken = createCharPing({
        kv: { get: async k => mem.kv[k], set: async (k, v) => { mem.kv[k] = v; } }, chars: async () => [{ id: 'a', name: '小夜', ping: { enabled: true } }],
        chatFor: async () => mem.chat, messagesIn: async () => mem.msgs, post: async () => { throw new Error('資料庫壞了'); },
        complete: async () => '嗨', hasApi: async () => true, contextFor: async () => ({}), clock: () => T0, offsetMin: OFF
    });
    const r = await broken.check();
    assert.equal(r[0].status, 'failed');
    assert.equal(mem.kv[KEY_STATE]?.counts?.a || 0, 0);
});
