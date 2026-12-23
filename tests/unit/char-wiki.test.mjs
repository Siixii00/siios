import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    CATEGORIES, EVERY_DEFAULT, EVERY_MIN, EVERY_MAX, CAP_DEFAULT, CAP_MAX, MAX_TRIES,
    normalizeConfig, dueNow, nextCategory, pageCategory, buildMessages, parseEntry, toBlocks, pageData
} from '../../js/core/char-wiki.js';
import { createCharWiki, KEY_CONFIG, KEY_STATE } from '../../js/core/char-wiki-store.js';

const OFF = 480; // 固定時區（UTC+8），避免測試跟著執行的電腦跑
const T0 = Date.UTC(2026, 11, 23, 4, 0); // 2026-12-23 12:00（UTC+8）
const DAY = 86400000;

// ───────────── 純邏輯 ─────────────
test('設定：預設全部關閉；壞資料不會變成開啟；數字被限制在範圍內，只留明確打勾的角色', () => {
    assert.deepEqual(normalizeConfig(undefined), { enabled: false, every: EVERY_DEFAULT, dailyCap: CAP_DEFAULT, chars: {} });
    assert.deepEqual(normalizeConfig('garbage'), { enabled: false, every: EVERY_DEFAULT, dailyCap: CAP_DEFAULT, chars: {} });
    assert.equal(normalizeConfig({ enabled: 'true' }).enabled, false);
    assert.equal(normalizeConfig({ enabled: 1 }).enabled, false);
    assert.equal(normalizeConfig({ enabled: true }).enabled, true);
    const c = normalizeConfig({ enabled: true, every: 2, dailyCap: 99, chars: { a: true, b: false, c: 'yes', d: 1 } });
    assert.equal(c.every, EVERY_MIN); assert.equal(c.dailyCap, CAP_MAX); assert.deepEqual(c.chars, { a: true });
    assert.equal(normalizeConfig({ every: 9999 }).every, EVERY_MAX);
    assert.equal(normalizeConfig({ every: '45' }).every, 45);
    assert.equal(normalizeConfig({ every: 45.9 }).every, 45);
    assert.equal(normalizeConfig({ every: 'abc' }).every, EVERY_DEFAULT);
});

test('什麼時候該寫：總開關、角色開關、則數、每天上限、失敗次數，依這個順序判斷', () => {
    const cfg = normalizeConfig({ enabled: true, every: 30, dailyCap: 2, chars: { a: true } });
    const state = { day: '2026-12-23', runs: 0, tries: {} };
    const ask = (over = {}) => dueNow({ cfg, state, charId: 'a', count: 30, day: '2026-12-23', ...over });
    assert.equal(ask(), 'ok');
    assert.equal(ask({ cfg: { ...cfg, enabled: false } }), 'off');
    assert.equal(ask({ charId: 'b' }), 'char_off');
    assert.equal(ask({ count: 29 }), 'few');
    assert.equal(ask({ state: { ...state, runs: 2 } }), 'cap');
    assert.equal(ask({ state: { ...state, tries: { a: MAX_TRIES } } }), 'tries');
    assert.equal(ask({ state: { ...state, tries: { b: MAX_TRIES } } }), 'ok', '別的角色失敗不影響這個角色');
    // 狀態是昨天的：次數與失敗都歸零
    assert.equal(ask({ state: { day: '2026-12-22', runs: 5, tries: { a: 5 } } }), 'ok');
    assert.equal(ask({ state: undefined }), 'ok');
});

test('先寫哪一類：沒有頁面從「角色自己」開始，之後補最少的一類，一樣多就輪到最久沒寫的', () => {
    const page = (cat, at) => ({ tags: ['角色自己寫', CATEGORIES.find(c => c.id === cat).label], updated_at: at });
    assert.equal(nextCategory([]), 'self');
    assert.equal(nextCategory([page('self', 1)]), 'you');
    assert.equal(nextCategory([page('self', 1), page('you', 2)]), 'story');
    assert.equal(nextCategory([page('self', 1), page('you', 2), page('story', 3)]), 'world');
    // 四類都有一篇：輪到最久沒更新的
    assert.equal(nextCategory([page('self', 40), page('you', 10), page('story', 30), page('world', 20)]), 'you');
    // 自己寫了兩篇、其他各一篇：補數量最少的裡面最久沒寫的
    assert.equal(nextCategory([page('self', 5), page('self', 6), page('you', 30), page('story', 10), page('world', 20)]), 'story');
    assert.equal(pageCategory({ tags: ['角色自己寫', '眼中的你'] }), 'you');
    assert.equal(pageCategory({ tags: [] }), null);
    assert.equal(pageCategory({}), null);
});

test('提示詞：帶著角色設定、這段對話、已寫過的標題與格式要求；對話太長會截斷在預算內', () => {
    const long = '很長的話'.repeat(400);
    const recent = [
        { role: 'user', content: '我最喜歡下雨天', timestamp: 1 },
        { role: 'assistant', content: '那我陪你聽雨。', timestamp: 2 },
        { role: 'user', content: long, timestamp: 3 }
    ];
    const msgs = buildMessages({
        systemPrompt: '你是小櫻，個性溫柔。', charName: '小櫻', userName: '阿明', category: 'you', recent,
        existing: [{ title: '小櫻的日常', tags: ['角色自己寫', '角色自己'] }, { title: '雨天', tags: ['角色自己寫', '眼中的你'] }]
    });
    assert.equal(msgs.length, 2); assert.equal(msgs[0].role, 'system'); assert.equal(msgs[1].role, 'user');
    assert.match(msgs[0].content, /你是小櫻，個性溫柔。/);
    assert.match(msgs[0].content, /小櫻/);
    const u = msgs[1].content;
    assert.match(u, /阿明：我最喜歡下雨天/); assert.match(u, /小櫻：那我陪你聽雨。/);
    assert.match(u, /眼中的你/); // 這次要寫的類別
    assert.match(u, /小櫻的日常/); assert.match(u, /雨天/); // 已寫過的標題（避免重複，或同標題改寫）
    assert.match(u, /第一行/); // 格式：第一行只寫標題
    assert.ok(u.length < 12000, '總長度要在預算內：' + u.length);
    assert.ok(!u.includes(long), '單則太長的對話要截斷');
    // 沒有已寫過的：不列清單
    assert.doesNotMatch(buildMessages({ systemPrompt: 's', charName: '小櫻', userName: '阿明', category: 'self', recent, existing: [] })[1].content, /已經寫過/);
});

test('解析 AI 的回答：第一行是標題，其餘是內文；各種常見的包裝都要剝掉；不像條目的回 null', () => {
    const body = '## 喜歡的東西\n- 下雨天的咖啡店\n- 手寫的信\n\n## 口頭禪\n「慢慢來就好」，常常這樣說。';
    assert.deepEqual(parseEntry('小櫻的日常\n\n' + body), { title: '小櫻的日常', body });
    assert.equal(parseEntry('# 小櫻的日常\n' + body).title, '小櫻的日常');
    assert.equal(parseEntry('標題：小櫻的日常\n' + body).title, '小櫻的日常');
    assert.equal(parseEntry('標題：「小櫻的日常」\n' + body).title, '小櫻的日常');
    assert.equal(parseEntry('**小櫻的日常**\n' + body).title, '小櫻的日常');
    assert.equal(parseEntry('《小櫻的日常》\n' + body).title, '小櫻的日常');
    assert.equal(parseEntry('```\n小櫻的日常\n' + body + '\n```').title, '小櫻的日常');
    assert.equal(parseEntry('\n\n  小櫻的日常  \n\n' + body).title, '小櫻的日常');
    assert.equal(parseEntry('小櫻的日常\n\n' + body).body, body);
    assert.equal(parseEntry(''), null); assert.equal(parseEntry(null), null); assert.equal(parseEntry(42), null);
    assert.equal(parseEntry('只有標題'), null, '沒有內文');
    assert.equal(parseEntry('短標題\n太短'), null, '內文太短不算條目');
    assert.equal(parseEntry('這是一整句話當第一行而不是標題，長度一定超過四十個字所以應該被當成格式錯誤而不是硬切成標題來用呀\n' + body), null);
});

test('內文轉成 Wiki 區塊：小標、條列、編號、引言、分隔線；HTML 一律跳脫；粗體留下；最後署名', () => {
    const body = ['## 喜歡的東西', '- 咖啡', '* 手寫信', '• 下雨天', '1. 先泡茶', '2) 再看書', '> 「慢慢來」', '---', '### 小事', '她說 **不要緊** 的時候', '<script>alert(1)</script> & 其他', ''].join('\n');
    const blocks = toBlocks(body, { charName: '小櫻', day: '2026-12-23' });
    const types = blocks.map(b => b.type);
    assert.deepEqual(types, ['heading2', 'bulleted-list', 'bulleted-list', 'bulleted-list', 'numbered-list', 'numbered-list', 'quote', 'divider', 'heading3', 'text', 'text', 'quote']);
    assert.equal(blocks[0].content, '喜歡的東西'); assert.equal(blocks[1].content, '咖啡'); assert.equal(blocks[4].content, '先泡茶'); assert.equal(blocks[5].content, '再看書');
    assert.equal(blocks[9].content, '她說 <b>不要緊</b> 的時候');
    assert.equal(blocks[10].content, '&lt;script&gt;alert(1)&lt;/script&gt; &amp; 其他');
    assert.equal(blocks.at(-1).content, '✍️ 小櫻 自己寫的 · 2026-12-23');
    assert.ok(blocks.every(b => b.id && typeof b.content === 'string' && b.metadata), '區塊格式要和 Wiki 的 createBlock 一樣');
    assert.ok(toBlocks('x'.repeat(50) + '\n'.repeat(3) + '\n\n', { charName: 'a', day: 'd' }).length === 2, '空行不產生區塊');
    const many = toBlocks(Array.from({ length: 300 }, (_, i) => '- 第' + i + '項').join('\n'), { charName: 'a', day: 'd' });
    assert.ok(many.length <= 121, '區塊數有上限：' + many.length);
});

test('頁面資料：只用 Wiki 資料庫會保留的欄位，用標籤記錄類別，掛在角色的頁面底下', () => {
    const cat = CATEGORIES.find(c => c.id === 'story');
    const d = pageData({ char: { id: 'c1', name: '小櫻' }, category: cat, title: '第一次見面', blocks: [{ id: 'b', type: 'text', content: 'x' }], parentId: 'p1' });
    assert.equal(d.page_type, 'char-wiki'); assert.equal(d.source_type, 'char-ai'); assert.equal(d.character_id, 'c1'); assert.equal(d.parent_id, 'p1');
    assert.equal(d.title, '第一次見面'); assert.equal(d.icon, cat.icon); assert.equal(d.confidence, 'INFERRED');
    assert.deepEqual(d.tags, ['角色自己寫', cat.label]);
    assert.equal(pageCategory(d), 'story');
    const allowed = new Set(['id', 'page_type', 'title', 'character_id', 'source_type', 'source_ids', 'confidence', 'blocks', 'links', 'tags', 'cover_image', 'icon', 'parent_id', 'chat_log_index', 'message_range', 'synced_at', 'created_at', 'updated_at']);
    for (const k of Object.keys(d)) assert.ok(allowed.has(k), '資料庫不會保留的欄位：' + k);
});

// ───────────── 流程（假的資料庫、假的 AI）─────────────
const ENTRY = '小櫻的興趣\n\n## 喜歡的東西\n- 下雨天的咖啡店\n- 手寫的信\n\n## 口頭禪\n「慢慢來就好」，常常這樣說。';

function setup({ cfg, reply = ENTRY, notion = true, api = true, msgCount = 30, start = T0 } = {}) {
    const store = new Map();
    if (cfg !== undefined) store.set(KEY_CONFIG, cfg);
    const kv = { get: async k => store.get(k), set: async (k, v) => { store.set(k, JSON.parse(JSON.stringify(v))); } };
    const pages = [], charPages = new Map(), calls = { complete: 0, push: [], notify: [], create: 0 };
    const wiki = {
        forChar: async id => pages.filter(p => p.character_id === id),
        ensureCharPage: async char => { if (!charPages.has(char.id)) charPages.set(char.id, { id: 'cp_' + char.id }); return charPages.get(char.id); },
        create: async d => { calls.create++; const r = { ...d, id: 'w' + pages.length, updated_at: now }; pages.push(r); return r; },
        update: async (id, d) => { const r = pages.find(p => p.id === id); Object.assign(r, d, { updated_at: now }); return r; }
    };
    let now = start;
    const msgs = Array.from({ length: msgCount }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: '訊息' + i, timestamp: start - (msgCount - i) * 1000 }));
    const state = { msgs, reply, throws: 0, api, notion };
    const w = createCharWiki({
        kv, wiki, offsetMin: OFF, clock: () => now,
        complete: async () => { calls.complete++; if (state.throws > 0) { state.throws--; throw new Error('boom'); } return state.reply; },
        hasApi: async () => state.api,
        contextFor: async () => ({ systemPrompt: '你是小櫻', userName: '阿明' }),
        messagesFor: async () => state.msgs,
        push: async r => { if (!state.notion) throw new Error('Notion 說不行'); calls.push.push(r.title); return true; },
        notify: info => calls.notify.push(info)
    });
    return { w, store, kv, pages, calls, state, wiki, setNow: t => { now = t; }, char: { id: 'c1', name: '小櫻' } };
}
const ON = { enabled: true, every: 30, dailyCap: 3, chars: { c1: true } };

test('預設關閉：沒有設定時不呼叫 AI、不寫任何東西', async () => {
    const t = setup();
    assert.equal((await t.w.maybeWrite(t.char)).status, 'off');
    assert.equal(t.calls.complete, 0); assert.equal(t.pages.length, 0);
    const t2 = setup({ cfg: { ...ON, chars: {} } });
    assert.equal((await t2.w.maybeWrite(t2.char)).status, 'char_off');
    assert.equal(t2.calls.complete, 0);
});

test('聊滿則數才寫：不夠不動，夠了寫一篇、掛在角色頁面底下、同步 Notion、通知；之後要再聊滿才寫第二篇', async () => {
    const t = setup({ cfg: ON, msgCount: 29 });
    assert.equal((await t.w.maybeWrite(t.char)).status, 'few');
    assert.equal(t.calls.complete, 0);
    const t2 = setup({ cfg: ON, msgCount: 30 });
    const r = await t2.w.maybeWrite(t2.char);
    assert.equal(r.status, 'written'); assert.equal(r.title, '小櫻的興趣'); assert.equal(r.notion, 'ok');
    assert.equal(t2.calls.complete, 1); assert.equal(t2.pages.length, 1);
    const p = t2.pages[0];
    assert.equal(p.page_type, 'char-wiki'); assert.equal(p.character_id, 'c1'); assert.equal(p.parent_id, 'cp_c1'); assert.equal(pageCategory(p), 'self');
    assert.ok(p.blocks.some(b => b.type === 'heading2' && b.content === '喜歡的東西'));
    assert.deepEqual(t2.calls.push, ['小櫻的興趣']);
    assert.equal(t2.calls.notify.length, 1); assert.equal(t2.calls.notify[0].title, '小櫻的興趣');
    // 立刻再問：沒有新對話，不寫
    assert.equal((await t2.w.maybeWrite(t2.char)).status, 'few'); assert.equal(t2.calls.complete, 1);
    // 又聊了 30 則：寫第二篇，換下一類
    const base = T0 + 60000;
    for (let i = 0; i < 30; i++) t2.state.msgs.push({ role: i % 2 ? 'assistant' : 'user', content: '新' + i, timestamp: base + i * 1000 });
    t2.setNow(base + 40000);
    t2.state.reply = ENTRY.replace('小櫻的興趣', '阿明這個人');
    const r2 = await t2.w.maybeWrite(t2.char);
    assert.equal(r2.status, 'written'); assert.equal(t2.pages.length, 2); assert.equal(pageCategory(t2.pages[1]), 'you');
});

test('只算使用者與角色說的話：卡片、系統訊息不算進則數', async () => {
    const t = setup({ cfg: ON, msgCount: 30 });
    for (let i = 0; i < 10; i++) t.state.msgs[i] = { ...t.state.msgs[i], type: 'card' };
    t.state.msgs[10] = { ...t.state.msgs[10], role: 'system' };
    assert.equal((await t.w.maybeWrite(t.char)).status, 'few');
});

test('每天最多寫幾篇（所有角色合計），隔天重新算', async () => {
    const t = setup({ cfg: { ...ON, dailyCap: 1, chars: { c1: true, c2: true } } });
    assert.equal((await t.w.maybeWrite(t.char)).status, 'written');
    const other = { id: 'c2', name: '小夜' };
    const r = await t.w.maybeWrite(other);
    assert.equal(r.status, 'cap'); assert.equal(t.calls.complete, 1);
    t.setNow(T0 + DAY); // 隔天
    assert.equal((await t.w.maybeWrite(other)).status, 'written');
});

test('AI 失敗：不前進、不重複轟炸（一天最多試 MAX_TRIES 次），隔天再試；沒設 API 不計失敗', async () => {
    const t = setup({ cfg: ON });
    t.state.throws = 99;
    const a = await t.w.maybeWrite(t.char); assert.equal(a.status, 'failed'); assert.match(a.error, /boom/);
    assert.equal((await t.w.maybeWrite(t.char)).status, 'failed');
    assert.equal(t.calls.complete, MAX_TRIES);
    assert.equal((await t.w.maybeWrite(t.char)).status, 'tries'); assert.equal(t.calls.complete, MAX_TRIES);
    assert.equal(t.pages.length, 0);
    t.state.throws = 0; t.setNow(T0 + DAY);
    assert.equal((await t.w.maybeWrite(t.char)).status, 'written');
    // 格式不對也算失敗，而且還是同一批對話（沒有前進）
    const t2 = setup({ cfg: ON, reply: '好的，沒問題。' });
    assert.equal((await t2.w.maybeWrite(t2.char)).status, 'failed');
    t2.state.reply = ENTRY;
    assert.equal((await t2.w.maybeWrite(t2.char)).status, 'written');
    // 沒設 API
    const t3 = setup({ cfg: ON, api: false });
    assert.equal((await t3.w.maybeWrite(t3.char)).status, 'no_api'); assert.equal(t3.calls.complete, 0);
    t3.state.api = true;
    assert.equal((await t3.w.maybeWrite(t3.char)).status, 'written', '沒設 API 不能耗掉失敗次數');
});

test('同一個標題：改寫舊頁，不長出兩頁；不同角色的同標題不互相覆蓋', async () => {
    const t = setup({ cfg: { ...ON, chars: { c1: true, c2: true } } });
    await t.w.maybeWrite(t.char);
    assert.equal(t.pages.length, 1);
    const id0 = t.pages[0].id;
    const base = T0 + 60000;
    for (let i = 0; i < 30; i++) t.state.msgs.push({ role: 'user', content: '新' + i, timestamp: base + i * 1000 });
    t.setNow(base + 40000);
    t.state.reply = ENTRY.replace('下雨天的咖啡店', '雪天的書店');
    const r = await t.w.maybeWrite(t.char);
    assert.equal(r.status, 'written'); assert.equal(r.updated, true);
    assert.equal(t.pages.length, 1); assert.equal(t.pages[0].id, id0);
    assert.ok(t.pages[0].blocks.some(b => b.content === '雪天的書店'));
    // 另一個角色寫同標題：新增一頁
    t.state.msgs = Array.from({ length: 30 }, (_, i) => ({ role: 'user', content: 'x' + i, timestamp: base + 50000 + i }));
    t.setNow(base + 90000);
    const o = await t.w.maybeWrite({ id: 'c2', name: '小夜' });
    assert.equal(o.status, 'written'); assert.equal(t.pages.length, 2); assert.equal(t.pages[1].character_id, 'c2');
});

test('Notion 同步失敗：頁面照樣存好、照樣通知，只是回報同步失敗；沒連 Notion 就不嘗試', async () => {
    const t = setup({ cfg: ON, notion: false });
    const r = await t.w.maybeWrite(t.char);
    assert.equal(r.status, 'written'); assert.equal(r.notion, 'failed'); assert.match(r.notionError, /Notion 說不行/);
    assert.equal(t.pages.length, 1); assert.equal(t.calls.notify.length, 1); assert.equal(t.calls.notify[0].notion, 'failed');
    // push 回 false＝沒連 Notion
    const t2 = setup({ cfg: ON });
    const w2 = createCharWiki({
        kv: t2.kv, wiki: t2.wiki, offsetMin: OFF, clock: () => T0, complete: async () => ENTRY, hasApi: async () => true,
        contextFor: async () => ({ systemPrompt: 's', userName: 'u' }), messagesFor: async () => t2.state.msgs, push: async () => false, notify: () => {}
    });
    const r2 = await w2.maybeWrite(t2.char);
    assert.equal(r2.status, 'written'); assert.equal(r2.notion, 'off');
});

test('同時兩次呼叫只會寫一篇（聊天室連續回覆時）', async () => {
    const t = setup({ cfg: ON });
    const [a, b] = await Promise.all([t.w.maybeWrite(t.char), t.w.maybeWrite(t.char)]);
    assert.deepEqual([a.status, b.status].sort(), ['busy', 'written']);
    assert.equal(t.calls.complete, 1); assert.equal(t.pages.length, 1);
});

test('寫的過程中又來的新對話不會被吃掉：下一輪從已用到的最後一則之後算起', async () => {
    const t = setup({ cfg: ON, msgCount: 30 });
    const last = t.state.msgs.at(-1).timestamp;
    const r = await t.w.maybeWrite(t.char);
    assert.equal(r.status, 'written');
    const st = t.store.get(KEY_STATE);
    assert.equal(st.chars.c1.since, last);
    assert.equal(st.runs, 1); assert.equal(st.day, '2026-12-23');
});

test('設定存取：讀出來一定是整理過的；寫入只改有給的欄位', async () => {
    const t = setup();
    assert.deepEqual(await t.w.getConfig(), normalizeConfig(undefined));
    await t.w.setConfig({ enabled: true, every: 3 });
    const c = await t.w.getConfig();
    assert.equal(c.enabled, true); assert.equal(c.every, EVERY_MIN);
    await t.w.setConfig({ chars: { c1: true } });
    assert.equal((await t.w.getConfig()).enabled, true, '沒給的欄位不動');
    assert.deepEqual((await t.w.getConfig()).chars, { c1: true });
});
