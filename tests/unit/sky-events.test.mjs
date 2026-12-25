import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ECLIPSES, skyEventOn, nextSkyEvent } from '../../js/core/sky-events.js';
import { normalizePing, buildSkyMessages, MIN_MESSAGES } from '../../js/core/char-ping.js';
import { createCharPing, KEY_SKY } from '../../js/core/char-ping-store.js';

const TZ = 480; // 測試固定用 UTC+8
const at = (s, off = TZ) => Date.parse(s + ':00Z') - off * 60000; // 某時區的當地時間 → 時間戳

test('流星雨：高峰那天和前一天有，其他天沒有；每年都有', () => {
    for (const y of [2027, 2031]) {
        const a = skyEventOn(at(`${y}-08-11T20:00`), TZ);
        assert.equal(a.name, '英仙座流星雨');
        assert.equal(a.tonight, false);
        assert.equal(skyEventOn(at(`${y}-08-12T20:00`), TZ).tonight, true);
        assert.equal(skyEventOn(at(`${y}-08-12T20:00`), TZ).key, a.key);
        assert.equal(skyEventOn(at(`${y}-08-10T20:00`), TZ), null);
        assert.equal(skyEventOn(at(`${y}-08-13T20:00`), TZ), null);
    }
    assert.notEqual(skyEventOn(at('2027-08-12T20:00'), TZ).key, skyEventOn(at('2028-08-12T20:00'), TZ).key);
});

test('日月食：換算成當地日期；食甚過了就不再約', () => {
    const e = skyEventOn(at('2027-08-01T12:00'), TZ);
    assert.equal(e.name, '日全食');
    assert.equal(e.kind, 'eclipse');
    assert.equal(e.day, '2027-08-02');
    assert.equal(e.min, 18 * 60 + 7);
    assert.ok(e.where.includes('非洲'));
    assert.equal(skyEventOn(at('2027-08-02T23:00'), TZ), null);
    // 世界時 12/31 16:53 在 UTC+8 是 1/1 凌晨
    assert.equal(skyEventOn(at('2028-12-31T20:00'), TZ).day, '2029-01-01');
    assert.equal(skyEventOn(at('2028-12-31T08:00', -300), -300).day, '2028-12-31');
});

test('日月食表：照時間排序、都在 2027～2030', () => {
    const times = ECLIPSES.map(([t]) => Date.parse(t + ':00Z'));
    assert.ok(times.every(Number.isFinite));
    assert.deepEqual(times, [...times].sort((a, b) => a - b));
    assert.ok(ECLIPSES.every(([t, name, where]) => /^20(27|28|29|30)-/.test(t) && /[日月]/.test(name) && where));
});

test('下一次天象', () => {
    const n = nextSkyEvent(at('2026-12-25T12:00'), TZ);
    assert.equal(n.name, '象限儀座流星雨');
    assert.equal(n.day, '2027-01-03');
});

test('設定：天象邀約是另一個開關，只有明確的 true 才算開', () => {
    assert.equal(normalizePing({ sky: true }).sky, true);
    assert.equal(normalizePing({ sky: true }).enabled, false);
    assert.equal(normalizePing({ sky: 'yes' }).sky, undefined);
    assert.equal(normalizePing(undefined).sky, undefined);
});

test('提示詞：有天象名稱和時間；不假設對方看得到', () => {
    const now = at('2027-08-01T12:00');
    const [sys, user] = buildSkyMessages({ systemPrompt: '人設', charName: '小夜', userName: '小遙', now, offsetMin: TZ, statusText: '', recent: [], event: skyEventOn(now, TZ) });
    assert.ok(sys.content.includes('人設'));
    assert.ok(user.content.includes('日全食'));
    assert.ok(user.content.includes('明天'));
    assert.ok(user.content.includes('18:07'));
    assert.ok(user.content.includes('只有部分地區看得到'));
});

const talk = end => Array.from({ length: MIN_MESSAGES }, (_, i) => ({ id: 'm' + i, role: i % 2 ? 'assistant' : 'user', content: '嗨', type: 'text', timestamp: end - (MIN_MESSAGES - i) * 1000 }));

function world({ ping = { sky: true }, now = at('2027-08-12T20:00'), msgs, api = true, answer = '今晚一起看流星雨嗎？' } = {}) {
    const mem = { kv: {}, msgs: msgs ?? [], calls: [], sent: [] };
    let time = now;
    const char = { id: 'a', name: '小夜', ping };
    const flow = createCharPing({
        kv: { get: async k => mem.kv[k], set: async (k, v) => { mem.kv[k] = v; } },
        chars: async () => [char],
        chatFor: async () => ({ id: 'c1' }),
        messagesIn: async () => mem.msgs,
        post: async ({ text }) => { mem.sent.push(text); mem.msgs.push({ id: 'p' + mem.sent.length, role: 'assistant', content: text, type: 'text', timestamp: time, meta: { proactive: true } }); },
        complete: async m => { mem.calls.push(m); if (answer instanceof Error) throw answer; return answer; },
        hasApi: async () => api,
        clock: () => time,
        offsetMin: TZ
    });
    return { mem, flow, setNow: t => { time = t; } };
}

test('流程：天象當天傳一則邀約，同一場不重複；下一場再傳', async () => {
    const w = world();
    assert.deepEqual((await w.flow.check()).map(r => r.status), ['sent']);
    assert.equal(w.mem.calls.length, 1);
    assert.ok(w.mem.kv[KEY_SKY].a);
    assert.deepEqual(await w.flow.check(), []);
    w.setNow(at('2027-10-21T20:00'));
    assert.deepEqual((await w.flow.check()).map(r => r.status), ['sent']);
    assert.equal(w.mem.calls.length, 2);
});

test('流程：沒開、平常日子、睡覺時間、沒設 API 都不會呼叫 AI', async () => {
    for (const opt of [{ ping: { sky: false } }, { ping: {} }, { now: at('2027-09-01T20:00') }, { now: at('2027-08-12T03:00') }, { api: false }]) {
        const w = world(opt);
        await w.flow.check();
        assert.equal(w.mem.calls.length, 0, JSON.stringify(opt));
    }
});

test('流程：同時開「主動找你」時，一次只傳天象那一則', async () => {
    const now = at('2027-08-12T20:00');
    const w = world({ ping: { sky: true, enabled: true, gapHours: 2 }, msgs: talk(now - 9 * 3600000) });
    await w.flow.check();
    await w.flow.check();
    assert.equal(w.mem.calls.length, 1);
    assert.equal(w.mem.sent.length, 1);
});

test('流程：AI 一直失敗最多試兩次，不會一直打', async () => {
    const w = world({ answer: new Error('壞了') });
    for (let i = 0; i < 4; i++) await w.flow.check();
    assert.equal(w.mem.calls.length, 2);
    assert.equal(w.mem.kv[KEY_SKY]?.a, undefined);
});
