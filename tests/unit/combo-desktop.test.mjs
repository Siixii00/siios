import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLayout, arrange, moveTo, setHidden, setInstalled, isFreshInstall, comboLayout, BASE_APPS } from '../../js/core/home-layout.js';
import { settingsForRestore } from '../../js/core/backup-secrets.js';

const items = ['chats', 'settings', 'album', 'music', 'weather'].map(p => ({ path: '/' + p }));
const paths = list => list.map(i => i.path.slice(1)).join(' ');
const combo = () => comboLayout();

test('新使用者的桌面只有聊天和設定，其他 App 不在桌面也不在「已隱藏」', () => {
    const r = arrange(items, combo());
    assert.equal(paths(r.grid), 'chats settings');
    assert.equal(paths(r.dock), 'chats settings');
    assert.equal(r.hidden.length, 0);
});

test('沒有 installed 的舊排列：全部都在，行為和以前一樣（之後新增的 App 也會出現）', () => {
    assert.equal(paths(arrange(items, null).grid), 'chats settings album music weather');
    assert.deepEqual(normalizeLayout(null), { order: [], hidden: [], dock: null });
    assert.equal('installed' in normalizeLayout({ installed: 'x' }), false);
});

test('加到桌面：排在最後面，不會自己擠進 Dock', () => {
    const l = setInstalled(items, combo(), '/music', true);
    assert.equal(paths(arrange(items, l).grid), 'chats settings music');
    assert.equal(paths(arrange(items, l).dock), 'chats settings');
    assert.equal(paths(arrange(items, setInstalled(items, l, '/album', true)).grid), 'chats settings music album');
});

test('移除：從網格和 Dock 拿掉；再加回來排最後', () => {
    let l = setInstalled(items, combo(), '/music', true);
    l = setInstalled(items, l, '/album', true);
    l = setInstalled(items, l, '/music', false);
    assert.equal(paths(arrange(items, l).grid), 'chats settings album');
    assert.equal(arrange(items, l).hidden.length, 0);
    l = setInstalled(items, l, '/music', true);
    assert.equal(paths(arrange(items, l).grid), 'chats settings album music');
});

test('聊天和設定不能移除；不存在的 App 不動', () => {
    assert.deepEqual(BASE_APPS, ['/chats', '/settings']);
    for (const base of BASE_APPS) assert.deepEqual(setInstalled(items, combo(), base, false), normalizeLayout(combo()));
    assert.deepEqual(setInstalled(items, combo(), '/nope', true), normalizeLayout(combo()));
});

test('舊使用者（完整桌面）用目錄：移除＝隱藏，加回＝取消隱藏，不會變成「只裝清單上的」', () => {
    let l = setInstalled(items, null, '/music', false);
    assert.equal(paths(arrange(items, l).hidden), 'music');
    assert.equal('installed' in l, false);
    l = setInstalled(items, l, '/music', true);
    assert.equal(paths(arrange(items, l).grid), 'chats settings album weather music');
    assert.equal('installed' in l, false);
});

test('編輯模式隱藏的 App：目錄按「加到桌面」會回來', () => {
    let l = setInstalled(items, combo(), '/music', true);
    l = setHidden(items, l, '/music', true);
    assert.equal(paths(arrange(items, l).hidden), 'music');
    l = setInstalled(items, l, '/music', true);
    assert.equal(paths(arrange(items, l).grid), 'chats settings music');
});

test('拖曳換位置、隱藏都不會弄丟已裝清單', () => {
    let l = setInstalled(items, combo(), '/weather', true);
    l = moveTo(items, l, '/weather', 0);
    assert.equal(paths(arrange(items, l).grid), 'weather chats settings');
    assert.deepEqual(l.installed, ['/chats', '/settings', '/weather']);
    assert.deepEqual(setHidden(items, l, '/weather', true).installed, ['/chats', '/settings', '/weather']);
});

test('只有資料庫完全空的才算新使用者', () => {
    const empty = { settings: {}, characters: 0, users: 0, chats: 0 };
    assert.equal(isFreshInstall(empty), true);
    assert.equal(isFreshInstall({ ...empty, settings: { user_birthdate: '2000-01-01' } }), false);
    assert.equal(isFreshInstall({ ...empty, characters: 1 }), false);
    assert.equal(isFreshInstall({ ...empty, users: 1 }), false);
    assert.equal(isFreshInstall({ ...empty, chats: 1 }), false);
});

test('還原舊備份到新裝置：沒有排列紀錄的備份，桌面回到完整版', () => {
    const local = { home_layout: combo() };
    assert.deepEqual(settingsForRestore({ theme: 'x' }, local).home_layout, { order: [], hidden: [], dock: null });
    const own = { order: ['/music'], hidden: [], dock: null };
    assert.deepEqual(settingsForRestore({ home_layout: own }, local).home_layout, own);
    assert.equal('home_layout' in settingsForRestore({ theme: 'x' }, {}), false);
    assert.equal('home_layout' in settingsForRestore({ theme: 'x' }, { home_layout: own }), false);
});

test('新手引導完成畫面：只有自由組合的桌面會提示去「App 目錄」', async () => {
    const { hintLines } = await import('../../js/core/onboarding-core.js');
    assert.ok(hintLines({ combo: true }).some(l => l.includes('App 目錄')));
    assert.ok(!hintLines({}).some(l => l.includes('App 目錄')));
});
