// Discord 機器人讀取使用者的「正在玩／聽／看」狀態（Presence）：用真正的 Worker 程式碼，D1 用記憶體 SQLite，Discord Gateway 用假的 WebSocket。
// 重點：預設不要求 Presence Intent（沒在開發者後台打開的話，Discord 會直接斷線，整個機器人都收不到訊息）；開了才要求；被拒絕（4014）要自動退回。
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';

const worker = (await import(new URL('../../scripts/discord-bot-worker.js', import.meta.url).href)).default;

const BASE_INTENTS = 32768 + 512 + 4096; // 讀訊息內容、頻道訊息、私訊
const PRESENCE_INTENTS = 256 + 1;        // GUILD_PRESENCES（要在開發者後台打開）＋ GUILDS

class FakeWS {
    static OPEN = 1;
    static instances = [];
    constructor(url) { this.url = url; this.readyState = 1; this.sent = []; FakeWS.instances.push(this); }
    send(d) { this.sent.push(JSON.parse(d)); }
    close(code = 1000) { if (this.readyState === 3) return; this.readyState = 3; this.onclose?.({ code }); }
    emit(payload) { this.onmessage({ data: JSON.stringify(payload) }); }
}
const realWS = globalThis.WebSocket, realFetch = globalThis.fetch;
globalThis.WebSocket = FakeWS;
globalThis.fetch = async url => String(url).includes('/gateway/bot') ? Response.json({ url: 'wss://gateway.test' }) : Response.json({});
afterEach(() => { for (const ws of FakeWS.instances) ws.close(1000); FakeWS.instances.length = 0; });

function makeEnv() {
    const db = new DatabaseSync(':memory:');
    const wrap = sql => ({
        bind: (...a) => ({ first: async () => db.prepare(sql).get(...a) ?? null, all: async () => ({ results: db.prepare(sql).all(...a) }), run: async () => { db.prepare(sql).run(...a); return {}; } }),
        first: async () => db.prepare(sql).get() ?? null, all: async () => ({ results: db.prepare(sql).all() }), run: async () => { db.prepare(sql).run(); return {}; }
    });
    return { db, env: { DB: { prepare: wrap }, DISCORD_BOT_TOKEN: 't', DISCORD_APPLICATION_ID: '1', ACCESS_KEY: 'k' } };
}
const settle = (ms = 25) => new Promise(r => setTimeout(r, ms));
const call = (env, path, { method = 'GET', body, key = 'k' } = {}) =>
    worker.fetch(new Request('https://w.test' + path, { method, headers: { ...(key ? { Authorization: 'Bearer ' + key } : {}), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env, { waitUntil() {} });

// 啟動 Gateway：回傳假的 WebSocket，並已送出 Hello、收到 Identify
async function connect(env) {
    const before = FakeWS.instances.length;
    const ctx = { waitUntil() {} };
    await worker.fetch(new Request('https://w.test/gateway/start', { headers: { Authorization: 'Bearer k' } }), env, ctx);
    for (let i = 0; i < 40 && FakeWS.instances.length === before; i++) await settle(5);
    const ws = FakeWS.instances.at(-1);
    ws.emit({ op: 10, d: { heartbeat_interval: 3600000 } });
    return ws;
}
const intentsOf = ws => ws.sent.find(m => m.op === 2).d.intents;
const presence = (userId, activities, status = 'online') => ({ op: 0, t: 'PRESENCE_UPDATE', s: 1, d: { user: { id: userId }, status, activities } });
const game = (name, extra = {}) => ({ name, type: 0, ...extra });
const sessions = db => db.prepare('SELECT * FROM presenceSessions ORDER BY id').all();

async function ready() {
    const { db, env } = makeEnv();
    await call(env, '/discord/ping', { key: '' }); // 先建好資料表
    db.prepare(`INSERT INTO authorizedUsers (discord_user_id, authorized_at) VALUES ('ME', 't')`).run();
    return { db, env };
}

test('預設不要求 Presence Intent（沒打開的人機器人照常收訊息）', async () => {
    const { env } = await ready();
    const ws = await connect(env);
    assert.equal(intentsOf(ws), BASE_INTENTS);
    const status = await (await call(env, '/presence')).json();
    assert.equal(status.enabled, false);
    assert.deepEqual(status.sessions, []);
});

test('/presence 系列介面需要存取密鑰', async () => {
    const { env } = await ready();
    for (const [path, method] of [['/presence', 'GET'], ['/presence/enable', 'POST']]) {
        assert.equal((await call(env, path, { method, key: '' })).status, 401, path);
        assert.equal((await call(env, path, { method, key: 'wrong' })).status, 401, path);
    }
});

test('開啟後重新連線才會要求 Presence Intent；關掉就退回', async () => {
    const { env } = await ready();
    const r = await (await call(env, '/presence/enable', { method: 'POST', body: { enabled: true } })).json();
    assert.equal(r.success, true);
    const ws = await connect(env);
    assert.equal(intentsOf(ws), BASE_INTENTS + PRESENCE_INTENTS);
    assert.equal((await (await call(env, '/presence')).json()).enabled, true);

    await call(env, '/presence/enable', { method: 'POST', body: { enabled: false } });
    const ws2 = await connect(env);
    assert.equal(intentsOf(ws2), BASE_INTENTS);
});

test('只記錄通過 /auth 的使用者；只記「正在玩」（自訂狀態、Spotify 不記）；沒有名稱的活動不記', async () => {
    const { db, env } = await ready();
    await call(env, '/presence/enable', { method: 'POST', body: { enabled: true } });
    const ws = await connect(env);
    ws.emit(presence('ME', [game('Genshin Impact', { details: '探索', state: 'AR 60' }), { name: 'Custom Status', type: 4, state: '心情不好' }, { name: 'Spotify', type: 2, details: '某首歌' }, { type: 0 }]));
    ws.emit(presence('STRANGER', [game('Elden Ring')]));
    await settle();
    const rows = sessions(db);
    assert.equal(rows.length, 1);
    assert.deepEqual([rows[0].discord_user_id, rows[0].name, rows[0].details, rows[0].state, rows[0].ended_at], ['ME', 'Genshin Impact', '探索', 'AR 60', null]);
});

test('同一個遊戲重複通知不會多出一筆；結束時記下結束時間；換遊戲是兩筆', async () => {
    const { db, env } = await ready();
    await call(env, '/presence/enable', { method: 'POST', body: { enabled: true } });
    const ws = await connect(env);
    ws.emit(presence('ME', [game('Genshin Impact')])); await settle();
    ws.emit(presence('ME', [game('Genshin Impact', { details: '換了地圖' })])); await settle();
    assert.equal(sessions(db).length, 1);
    ws.emit(presence('ME', [game('Elden Ring')])); await settle();
    let rows = sessions(db);
    assert.deepEqual(rows.map(r => [r.name, r.ended_at === null]), [['Genshin Impact', false], ['Elden Ring', true]]);
    ws.emit(presence('ME', [], 'offline')); await settle();
    rows = sessions(db);
    assert.ok(rows.every(r => r.ended_at !== null && r.ended_at >= r.started_at));
});

test('Worker 沒收到結束通知時，一場遊戲最長只算 12 小時', async () => {
    const { db, env } = await ready();
    await call(env, '/presence/enable', { method: 'POST', body: { enabled: true } });
    const ws = await connect(env);
    const old = Date.now() - 3 * 24 * 3600 * 1000;
    db.prepare(`INSERT INTO presenceSessions (discord_user_id, name, started_at, ended_at) VALUES ('ME', 'Old Game', ?, NULL)`).run(old);
    ws.emit(presence('ME', [])); await settle();
    const row = sessions(db)[0];
    assert.equal(row.ended_at, old + 12 * 3600 * 1000);
});

test('重新連線時 GUILD_CREATE 帶的現況：只處理 /auth 過的人，已經開著的不重複記', async () => {
    const { db, env } = await ready();
    await call(env, '/presence/enable', { method: 'POST', body: { enabled: true } });
    const ws = await connect(env);
    const guild = { op: 0, t: 'GUILD_CREATE', s: 2, d: { id: 'G', presences: [{ user: { id: 'ME' }, status: 'online', activities: [game('Genshin Impact')] }, { user: { id: 'X1' }, status: 'online', activities: [game('Minecraft')] }, { user: { id: 'X2' }, status: 'online', activities: [game('Fortnite')] }] } };
    ws.emit(guild); await settle();
    ws.emit(guild); await settle();
    assert.deepEqual(sessions(db).map(r => [r.discord_user_id, r.name]), [['ME', 'Genshin Impact']]);
});

test('Discord 拒絕 Presence Intent（4014）：記下被擋、立刻改用不含它的連線；再按開啟會重試', async () => {
    const { env } = await ready();
    await call(env, '/presence/enable', { method: 'POST', body: { enabled: true } });
    const ws = await connect(env);
    assert.equal(intentsOf(ws), BASE_INTENTS + PRESENCE_INTENTS);
    ws.close(4014);
    for (let i = 0; i < 40 && FakeWS.instances.length < 2; i++) await settle(5);
    const ws2 = FakeWS.instances.at(-1);
    assert.notEqual(ws2, ws, '應該立刻重連');
    ws2.emit({ op: 10, d: { heartbeat_interval: 3600000 } });
    assert.equal(intentsOf(ws2), BASE_INTENTS, '重連不能再帶 Presence Intent，不然訊息功能也會一起壞掉');
    const status = await (await call(env, '/presence')).json();
    assert.equal(status.blocked, true);
    // 之後 cron 重連也不再要求
    const ws3 = await connect(env);
    assert.equal(intentsOf(ws3), BASE_INTENTS);
    // 使用者去開發者後台打開之後再按「開啟」：重試
    await call(env, '/presence/enable', { method: 'POST', body: { enabled: true } });
    assert.equal((await (await call(env, '/presence')).json()).blocked, false);
    const ws4 = await connect(env);
    assert.equal(intentsOf(ws4), BASE_INTENTS + PRESENCE_INTENTS);
});

test('GET /presence?since：回傳那之後開始、結束，或還在進行的紀錄', async () => {
    const { db, env } = await ready();
    const t = Date.now();
    const ins = (name, start, end) => db.prepare(`INSERT INTO presenceSessions (discord_user_id, name, started_at, ended_at) VALUES ('ME', ?, ?, ?)`).run(name, start, end);
    ins('很久以前結束', t - 9e6, t - 8e6);
    ins('剛結束', t - 3e6, t - 1e6);
    ins('還在玩', t - 2e6, null);
    const r = await (await call(env, `/presence?since=${t - 2.5e6}`)).json();
    assert.deepEqual(r.sessions.map(s => s.name), ['剛結束', '還在玩']);
    assert.deepEqual(Object.keys(r.sessions[0]).sort(), ['details', 'ended_at', 'id', 'name', 'started_at', 'state']);
});

test('超過 30 天的紀錄在新紀錄進來時順便清掉', async () => {
    const { db, env } = await ready();
    await call(env, '/presence/enable', { method: 'POST', body: { enabled: true } });
    const ws = await connect(env);
    db.prepare(`INSERT INTO presenceSessions (discord_user_id, name, started_at, ended_at) VALUES ('ME', '舊的', ?, ?)`).run(Date.now() - 31 * 86400000, Date.now() - 31 * 86400000 + 1000);
    ws.emit(presence('ME', [game('新的')])); await settle();
    assert.deepEqual(sessions(db).map(r => r.name), ['新的']);
});

test.after(() => { globalThis.WebSocket = realWS; globalThis.fetch = realFetch; });
