// 推播：加密（RFC 8291 附錄 A 的範例值）、worker（只當鬧鐘）、排程內容、先寫好的主動訊息。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { Scheduler } from '../../push-worker/src/index.js';
import { encryptPayload, vapidHeaders, b64u, fromB64u } from '../../push-worker/src/webpush.js';
import { reminderItems, scheduleItems } from '../../js/core/push-plan.js';
import { nextPingAt } from '../../js/core/char-ping.js';
import { createCharPing, KEY_PENDING } from '../../js/core/char-ping-store.js';

const UA_PUBLIC = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
const AUTH = 'BTBZMqHH6r4Tts7J_aSIgg';
const jwk = (pub, d) => { const b = fromB64u(pub); return { kty: 'EC', crv: 'P-256', x: b64u(b.slice(1, 33)), y: b64u(b.slice(33)), ...(d ? { d } : {}) }; };

test('加密結果跟 RFC 8291 的範例一字不差', async () => {
    const asPublic = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
    const body = await encryptPayload({ p256dh: UA_PUBLIC, auth: AUTH }, new TextEncoder().encode('When I grow up, I want to be a watermelon'),
        { asPrivateJwk: jwk(asPublic, 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw'), asPublic, salt: fromB64u('DGv6ra1nlYgDCS1FRnbzlw') });
    assert.equal(b64u(body), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

test('VAPID：JWT 的簽章驗得過，收件對象是推播服務的網域', async () => {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const vapid = { privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey), publicKey: b64u(await crypto.subtle.exportKey('raw', pair.publicKey)) };
    const headers = await vapidHeaders('https://web.push.apple.com/abc', vapid, Date.parse('2026-12-26T00:00:00Z'));
    const [, jwt, k] = /^vapid t=([^,]+), k=(.+)$/.exec(headers.Authorization);
    assert.equal(k, vapid.publicKey);
    const [h, p, s] = jwt.split('.');
    const payload = JSON.parse(new TextDecoder().decode(fromB64u(p)));
    assert.equal(payload.aud, 'https://web.push.apple.com');
    assert.ok(payload.exp - Date.parse('2026-12-26T00:00:00Z') / 1000 <= 24 * 3600);
    assert.match(payload.sub, /^https:/);
    assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, fromB64u(s), new TextEncoder().encode(h + '.' + p)));
});

function fakeStorage() {
    const m = new Map();
    let alarm = null;
    return {
        get: async k => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => m.delete(k),
        list: async ({ prefix = '' } = {}) => new Map([...m].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, structuredClone(v)])),
        setAlarm: async t => { alarm = t; }, deleteAlarm: async () => { alarm = null; }, get alarm() { return alarm; }
    };
}
function setup() {
    const storage = fakeStorage();
    const env = { ACCESS_KEY: 'k' };
    const scheduler = new Scheduler({ storage }, env);
    env.SCHEDULER = { idFromName: () => 'main', get: () => ({ fetch: r => scheduler.fetch(r) }) };
    const call = (method, path, body, key = 'k') => worker.fetch(new Request('https://w.example' + path, { method, headers: { Authorization: 'Bearer ' + key }, body: body && JSON.stringify(body) }), env);
    return { storage, scheduler, call };
}
const subscription = { endpoint: 'https://push.example/send/1', keys: { p256dh: UA_PUBLIC, auth: AUTH } };

test('worker：沒有密鑰或密鑰不對什麼都做不了', async () => {
    const { call, storage } = setup();
    assert.equal((await call('PUT', '/device', { id: 'd', subscription, items: [] }, 'wrong')).status, 401);
    assert.equal((await storage.list()).size, 0);
});

test('worker：到時間才發、發完刪掉、下一個鬧鐘設在下一則', async () => {
    const { call, scheduler, storage } = setup();
    const now = Date.now();
    const items = [{ id: 'a', at: now - 1000, title: '小夜', body: '睡了嗎', url: '#/chat/1' }, { id: 'b', at: now + 3600e3, title: '行事曆', body: '看展' }];
    assert.equal((await call('PUT', '/device', { id: 'dev1', subscription, items })).status, 200);
    const sent = [], real = globalThis.fetch;
    globalThis.fetch = async (url, init) => { sent.push({ url, init }); return new Response('', { status: 201 }); };
    try { await scheduler.alarm(); } finally { globalThis.fetch = real; }
    assert.equal(sent.length, 1);
    assert.equal(sent[0].url, subscription.endpoint);
    assert.equal(sent[0].init.headers['Content-Encoding'], 'aes128gcm');
    assert.deepEqual((await storage.get('dev:dev1')).items.map(i => i.id), ['b']);
    assert.equal(storage.alarm, items[1].at);
});

test('worker：訂閱失效（410）就把那台裝置整個刪掉', async () => {
    const { call, scheduler, storage } = setup();
    await call('PUT', '/device', { id: 'dev1', subscription, items: [{ id: 'a', at: Date.now() - 1, title: 't', body: 'b' }] });
    const real = globalThis.fetch;
    globalThis.fetch = async () => new Response('', { status: 410 });
    try { await scheduler.alarm(); } finally { globalThis.fetch = real; }
    assert.equal(await storage.get('dev:dev1'), undefined);
});

test('下一則主動訊息的時間：隔夠久、不挑睡覺時間', () => {
    const offsetMin = 0, sleep = { start: '23:00', end: '07:00' };
    const at = h => Date.parse(`2026-12-26T${String(h).padStart(2, '0')}:00:00Z`);
    assert.equal(nextPingAt({ lastTimestamp: at(10), gapHours: 3, sleep, now: at(10), offsetMin }), at(13));
    assert.equal(nextPingAt({ lastTimestamp: at(21), gapHours: 3, sleep, now: at(21), offsetMin }), at(7) + 24 * 3600e3);
});

test('提醒：有時間的行程照時間、沒時間的早上九點；外送到貨時間；過去的不算', () => {
    const now = new Date(2026, 11, 26, 12).getTime();
    const items = reminderItems({
        now,
        events: [{ id: 1, title: '看展', date: new Date(2026, 11, 27, 12).toISOString(), time: '14:30' }, { id: 2, title: '生日', date: new Date(2026, 11, 28, 12).toISOString() }, { id: 3, title: '昨天的', date: new Date(2026, 11, 25, 12).toISOString() }],
        orders: [{ id: 'o1', restaurant: '拉麵屋', date: now - 10 * 60e3, eta: 30 }]
    });
    assert.deepEqual(items.map(i => [i.body, new Date(i.at).getHours(), new Date(i.at).getMinutes()]), [['拉麵屋', 12, 20], ['14:30 看展', 14, 30], ['生日', 9, 0]]);
});

test('上傳清單：主動訊息只帶還開著的角色，標題是角色名', () => {
    const items = scheduleItems({ pending: { a: { chatId: 'c1', text: '睡了嗎', at: 5, lastId: 'x' }, b: { chatId: 'c2', text: '關掉的', at: 6, lastId: 'y' } }, chars: [{ id: 'a', name: '小夜', ping: { enabled: true } }, { id: 'b', name: '蒼' }], reminders: [] });
    assert.deepEqual(items.map(i => [i.title, i.body, i.url]), [['小夜', '睡了嗎', '#/chat/c1']]);
});

function pingWorld({ now = Date.parse('2026-12-26T12:00:00Z'), pushOn = true } = {}) {
    const data = {}, posted = [], postedAt = [], asked = [];
    let clockNow = now;
    const messages = Array.from({ length: 6 }, (_, i) => ({ id: 'm' + i, role: i % 2 ? 'assistant' : 'user', content: '聊 ' + i, timestamp: now - 600e3 + i }));
    const ping = createCharPing({
        kv: { get: async k => structuredClone(data[k]), set: async (k, v) => { data[k] = structuredClone(v); } },
        chars: async () => [{ id: 'a', name: '小夜', ping: { enabled: true, gapHours: 3 } }],
        chatFor: async () => ({ id: 'c1' }), messagesIn: async () => messages,
        post: async p => { posted.push(p.text); postedAt.push(p.at); messages.push({ id: 'p' + posted.length, role: 'assistant', content: p.text, meta: { proactive: true }, timestamp: clockNow }); }, complete: async m => { asked.push(m); return '睡了嗎'; },
        pushOn: async () => pushOn, clock: () => clockNow, offsetMin: 0
    });
    return { ping, data, posted, postedAt, asked, messages, later: h => { clockNow = now + h * 3600e3; } };
}

test('開了推播：聊完一段先寫好，時間到之前不出現，到了才進聊天室，只呼叫一次 AI', async () => {
    const w = pingWorld();
    await w.ping.prepare();
    await w.ping.prepare();
    assert.equal(w.asked.length, 1);
    assert.equal(w.data[KEY_PENDING].a.text, '睡了嗎');
    await w.ping.check();
    assert.deepEqual(w.posted, []);
    w.later(4);
    await w.ping.deliver();
    await w.ping.check();
    assert.deepEqual(w.posted, ['睡了嗎']);
    assert.equal(w.asked.length, 1);
    assert.equal(w.data[KEY_PENDING].a, undefined);
});

test('又聊了新的話：舊的那則作廢', async () => {
    const w = pingWorld();
    await w.ping.prepare();
    w.messages.push({ id: 'm9', role: 'user', content: '我回來了', timestamp: w.messages.at(-1).timestamp + 1 });
    w.later(4);
    await w.ping.deliver();
    assert.deepEqual(w.posted, []);
    assert.equal(w.data[KEY_PENDING].a, undefined);
});

test('通知發出去之後才回話：那一則照樣補進聊天室，時間記成通知那一刻', async () => {
    const w = pingWorld();
    await w.ping.prepare();
    const at = w.data[KEY_PENDING].a.at;
    w.messages.push({ id: 'm9', role: 'user', content: '我看到通知了', timestamp: at + 1000 });
    w.later(4);
    await w.ping.deliver();
    assert.deepEqual(w.posted, ['睡了嗎']);
    assert.deepEqual(w.postedAt, [at]);
});

test('沒開推播就不預先寫', async () => {
    const w = pingWorld({ pushOn: false });
    await w.ping.prepare();
    assert.equal(w.asked.length, 0);
});
