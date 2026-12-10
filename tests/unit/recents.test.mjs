import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadRecents, saveRecents, appForPath, recordVisit, timeAgo, MAX_RECENTS } from '../../js/core/recents.js';

const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
beforeEach(() => store.clear());

const apps = [
    { name: '聊天', navItem: { label: '聊天', icon: 'chat', path: '/chats' }, routes: [{ path: '/chats' }, { path: '/chat' }] },
    { name: '設定', navItem: { label: '設定', icon: 'settings', path: '/settings' }, routes: [{ path: '/settings' }] },
    { name: '隱藏頁', routes: [{ path: '/hidden' }] }
];

test('appForPath：用網址第一段找到 App（含子頁面）', () => {
    assert.equal(appForPath(apps, '/chats/contacts').name, '聊天');
    assert.equal(appForPath(apps, '/chat/abc?x=1').name, '聊天');
    assert.equal(appForPath(apps, '#/settings').name, '設定');
    assert.equal(appForPath(apps, '/nope'), undefined);
});

test('recordVisit：最近的排最前面，同一個 App 只留一筆，並記下離開時停在哪一頁', () => {
    recordVisit('#/chats', apps, 1000);
    recordVisit('#/settings', apps, 2000);
    recordVisit('#/chat/abc', apps, 3000); // 聊天室也算「聊天」這個 App
    const list = loadRecents();
    assert.deepEqual(list.map(r => r.path), ['/chats', '/settings']);
    assert.equal(list[0].last, '/chat/abc');
    assert.equal(list[0].label, '聊天'); assert.equal(list[0].icon, 'chat'); assert.equal(list[0].at, 3000);
});

test('recordVisit：桌面、沒有選單項目的頁面、不認得的網址都不記', () => {
    recordVisit('#/home', apps); recordVisit('', apps); recordVisit('#/', apps); recordVisit('#/hidden', apps); recordVisit('#/nope', apps);
    assert.deepEqual(loadRecents(), []);
});

test('saveRecents：最多保留 MAX_RECENTS 筆', () => {
    const many = Array.from({ length: MAX_RECENTS + 5 }, (_, i) => ({ path: '/a' + i }));
    saveRecents(many);
    assert.equal(loadRecents().length, MAX_RECENTS);
    assert.equal(loadRecents()[0].path, '/a0');
});

test('loadRecents：壞掉的內容回傳空清單，沒有 path 的項目會被濾掉', () => {
    store.set('sx_recents', '{壞掉');
    assert.deepEqual(loadRecents(), []);
    store.set('sx_recents', JSON.stringify([{ path: '/chats' }, null, { label: '沒有路徑' }]));
    assert.deepEqual(loadRecents().map(r => r.path), ['/chats']);
});

test('timeAgo：剛剛、分鐘、小時、昨天、幾天前', () => {
    const now = 10 * 86400000;
    assert.equal(timeAgo(now - 20000, now), '剛剛');
    assert.equal(timeAgo(now - 5 * 60000, now), '5 分鐘前');
    assert.equal(timeAgo(now - 3 * 3600000, now), '3 小時前');
    assert.equal(timeAgo(now - 30 * 3600000, now), '昨天');
    assert.equal(timeAgo(now - 3 * 86400000, now), '3 天前');
});
