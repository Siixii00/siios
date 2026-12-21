// 遊戲偵測（PWA 端）：把 Worker 回報的「正在玩」整理成活動紀錄、定時拉取、開關。資料庫與網路都用假的。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { presenceToActivities, pullDiscordPresence, setDiscordPresence, checkDiscordPresence } from '../../js/core/discord-presence.js';
import { formatActivityContext, activitiesForAi } from '../../js/core/activity-format.js';

const NOW = Date.UTC(2026, 11, 20, 12, 0, 0);
const MIN = 60000, HOUR = 3600000;

const fakeSettings = (init = {}) => { const m = new Map(Object.entries(init)); return { get: async k => m.get(k), set: async (k, v) => { m.set(k, v); }, m }; };
const fakeActivities = () => { const rows = []; return { rows, create: async a => { rows.push(a); return a; } }; };
const jsonRes = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

test('正在玩的場次：穩定的 id、平台＝遊戲、類型＝正在玩；內容含玩了多久與遊戲回報的內容', () => {
    const [a] = presenceToActivities([{ id: 7, name: 'Genshin Impact', details: '探索', state: 'AR 60', started_at: NOW - 90 * MIN, ended_at: null }], NOW);
    assert.equal(a.id, 'discord_game_7');
    assert.deepEqual([a.platform, a.activity_type, a.title, a.source, a.timestamp], ['game', 'playing', 'Genshin Impact', 'discord_presence', NOW - 90 * MIN]);
    assert.equal(a.content, '玩了 1.5 小時 · 探索 · AR 60');
});

test('玩完的場次：類型＝玩過，時間用結束的那一刻；一個小時以內用分鐘', () => {
    const [a] = presenceToActivities([{ id: 8, name: 'Elden Ring', started_at: NOW - 3 * HOUR, ended_at: NOW - 2 * HOUR - 30 * MIN }], NOW);
    assert.deepEqual([a.activity_type, a.timestamp, a.content], ['played', NOW - 2.5 * HOUR, '玩了 30 分鐘']);
});

test('Worker 沒收到結束通知、開著超過 12 小時的場次：當作 12 小時前就結束了', () => {
    const [a] = presenceToActivities([{ id: 9, name: 'Minecraft', started_at: NOW - 30 * HOUR, ended_at: null }], NOW);
    assert.deepEqual([a.activity_type, a.timestamp], ['played', NOW - 18 * HOUR]);
});

test('沒有名稱或不是物件的資料略過', () => {
    assert.deepEqual(presenceToActivities([null, {}, { id: 1, name: '' }, 'x'], NOW), []);
    assert.deepEqual(presenceToActivities(undefined, NOW), []);
});

test('隱私等級：基本只說有玩遊戲、不說名稱；摘要有遊戲名稱；詳細再加上內容', () => {
    const acts = presenceToActivities([{ id: 1, name: 'Genshin Impact', details: '探索', started_at: NOW - 10 * MIN, ended_at: null }], NOW);
    const basic = formatActivityContext(acts, { level: 'basic', now: NOW });
    assert.match(basic, /遊戲 1 次/);
    assert.doesNotMatch(basic, /Genshin/);
    const summary = formatActivityContext(acts, { level: 'summary', now: NOW });
    assert.match(summary, /遊戲：正在玩「Genshin Impact」/);
    assert.doesNotMatch(summary, /探索/);
    assert.match(formatActivityContext(acts, { level: 'detailed', now: NOW }), /探索/);
});

test('角色看得到的前提沒變：活動同步與「允許 AI 角色存取」沒開就看不到', () => {
    const acts = presenceToActivities([{ id: 1, name: 'X', started_at: NOW - MIN, ended_at: null }], NOW);
    assert.equal(activitiesForAi(acts, { global_enabled: true, ai_access_enabled: false }).length, 0);
    assert.equal(activitiesForAi(acts, { global_enabled: true, ai_access_enabled: true }).length, 1);
});

test('拉取：沒開啟就不連線；開啟後去拿最近 24 小時、存成活動；同一場再拉不會重複', async () => {
    const calls = [];
    const fetcher = async (url, init) => { calls.push({ url, init }); return jsonRes({ success: true, sessions: [{ id: 3, name: 'Genshin Impact', started_at: NOW - MIN, ended_at: null }] }); };
    const settings = fakeSettings({ discord_worker_url: 'https://w.test/', discord_worker_key: 'k' });
    const activities = fakeActivities();

    assert.equal(await pullDiscordPresence({ settings, activities, fetcher, now: NOW }), 0);
    assert.equal(calls.length, 0);

    await settings.set('discord_presence_enabled', true);
    assert.equal(await pullDiscordPresence({ settings, activities, fetcher, now: NOW }), 1);
    assert.equal(calls[0].url, `https://w.test/presence?since=${NOW - 24 * HOUR}`);
    assert.equal(activities.rows[0].id, 'discord_game_3');
    // 3 分鐘內不重複拉；force 或過了時間才拉，且同一場是同一個 id（資料庫會蓋掉舊的，不會多一筆）
    assert.equal(await pullDiscordPresence({ settings, activities, fetcher, now: NOW + MIN }), 0);
    assert.equal(calls.length, 1);
    assert.equal(await pullDiscordPresence({ settings, activities, fetcher, now: NOW + 4 * MIN }), 1);
    assert.deepEqual(activities.rows.map(r => r.id), ['discord_game_3', 'discord_game_3']);
});

test('拉取失敗（斷線、密鑰錯、舊版 Worker）一律靜默回 0，下次再試', async () => {
    const settings = fakeSettings({ discord_presence_enabled: true, discord_worker_url: 'https://w.test' });
    const activities = fakeActivities();
    for (const fetcher of [async () => { throw new Error('offline'); }, async () => jsonRes({}, 401), async () => jsonRes({}, 404)]) {
        assert.equal(await pullDiscordPresence({ settings, activities, fetcher, now: NOW, force: true }), 0);
    }
    assert.equal(activities.rows.length, 0);
});

test('沒有 Worker 網址就不拉', async () => {
    const settings = fakeSettings({ discord_presence_enabled: true });
    let called = false;
    assert.equal(await pullDiscordPresence({ settings, activities: fakeActivities(), fetcher: async () => { called = true; return jsonRes({}); }, now: NOW }), 0);
    assert.equal(called, false);
});

test('開關：送出 POST、成功才記下已開啟；關閉也會通知 Worker', async () => {
    const calls = [];
    const fetcher = async (url, init) => { calls.push({ url, body: JSON.parse(init.body), method: init.method }); return jsonRes({ success: true, enabled: JSON.parse(init.body).enabled }); };
    const settings = fakeSettings();
    await setDiscordPresence(true, { workerUrl: 'https://w.test/', settings, fetcher });
    assert.deepEqual(calls[0], { url: 'https://w.test/presence/enable', body: { enabled: true }, method: 'POST' });
    assert.equal(settings.m.get('discord_presence_enabled'), true);
    await setDiscordPresence(false, { workerUrl: 'https://w.test', settings, fetcher });
    assert.equal(settings.m.get('discord_presence_enabled'), false);
});

test('開關失敗時說人話、而且不記成已開啟：沒網址、連不到、密鑰錯、Worker 是舊版', async () => {
    const settings = fakeSettings();
    const tryOn = (workerUrl, fetcher) => setDiscordPresence(true, { workerUrl, settings, fetcher });
    await assert.rejects(tryOn('', async () => jsonRes({})), /Worker 網址/);
    await assert.rejects(tryOn('https://w.test', async () => { throw new Error('offline'); }), /連不到 Worker/);
    await assert.rejects(tryOn('https://w.test', async () => jsonRes({}, 401)), /存取密鑰/);
    await assert.rejects(tryOn('https://w.test', async () => jsonRes({}, 404)), /更新 Worker/);
    assert.equal(settings.m.has('discord_presence_enabled'), false);
});

test('檢查狀態：回報 Worker 有沒有開、有沒有被 Discord 擋下、現在在玩什麼', async () => {
    const fetcher = async () => jsonRes({ success: true, enabled: true, blocked: false, sessions: [{ id: 1, name: 'A', started_at: NOW - MIN, ended_at: NOW }, { id: 2, name: 'B', started_at: NOW - MIN, ended_at: null }] });
    const r = await checkDiscordPresence({ workerUrl: 'https://w.test', fetcher, now: NOW });
    assert.deepEqual([r.enabled, r.blocked, r.playing], [true, false, ['B']]);
});

test('檢查狀態：沒填 Worker 網址就直接說，不要誤報「Worker 是舊版」', async () => {
    let called = false;
    await assert.rejects(checkDiscordPresence({ workerUrl: '  ', fetcher: async () => { called = true; return jsonRes({}, 404); }, now: NOW }), /請先填 Worker 網址/);
    assert.equal(called, false);
});
