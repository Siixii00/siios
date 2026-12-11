import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadRecents, saveRecents, appForPath, recordVisit, timeAgo, MAX_RECENTS } from '../../js/core/recents.js';

const store = new Map();
globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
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

// ───── 切換器卡片的畫面縮圖（和最近使用清單放在一起，離開清單的就丟掉）─────
import { loadThumbs, saveThumb, removeThumb, clearThumbs } from '../../js/core/recents.js';

test('縮圖：存一張、讀回來；清單裡沒有的 App 的縮圖在存新的時一起丟掉', () => {
    saveRecents([{ path: '/chats' }, { path: '/settings' }]);
    saveThumb('/chats', { url: 'data:image/jpeg;base64,AAA', filter: '' });
    saveThumb('/settings', { url: 'data:image/jpeg;base64,BBB', filter: 'invert(1)' });
    assert.deepEqual(Object.keys(loadThumbs()).sort(), ['/chats', '/settings']);
    assert.equal(loadThumbs()['/settings'].filter, 'invert(1)');
    saveRecents([{ path: '/chats' }, { path: '/weather' }]); // 設定被擠出清單
    saveThumb('/weather', { url: 'data:image/jpeg;base64,CCC', filter: '' });
    assert.deepEqual(Object.keys(loadThumbs()).sort(), ['/chats', '/weather']);
});

test('縮圖：移除單張、全部清掉；壞掉的內容讀出來是空的；只收 data:image 開頭的圖', () => {
    saveRecents([{ path: '/a' }, { path: '/b' }]);
    saveThumb('/a', { url: 'data:image/jpeg;base64,AAA', filter: '' });
    saveThumb('/b', { url: 'data:image/jpeg;base64,BBB', filter: '' });
    removeThumb('/a');
    assert.deepEqual(Object.keys(loadThumbs()), ['/b']);
    clearThumbs();
    assert.deepEqual(loadThumbs(), {});
    store.set('sx_recent_thumbs', '[1,2'); assert.deepEqual(loadThumbs(), {});
    store.set('sx_recent_thumbs', '[1]'); assert.deepEqual(loadThumbs(), {});
    saveThumb('/a', { url: 'https://evil.example.com/x.png', filter: '' });
    saveThumb('/b', { url: 'javascript:alert(1)', filter: '' });
    assert.deepEqual(loadThumbs(), {});
    store.set('sx_recent_thumbs', JSON.stringify({ '/a': { url: 'https://evil.example.com/x.png', filter: '' }, '/b': { url: 'data:image/jpeg;base64,OK', filter: 'x"y' } }));
    assert.deepEqual(loadThumbs(), { '/b': { url: 'data:image/jpeg;base64,OK', filter: '' } });
});
