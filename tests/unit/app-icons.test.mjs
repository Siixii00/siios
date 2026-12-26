import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SYMBOLS, normalizeIcons, iconLook, setIcon, colorAll } from '../../js/core/app-icons.js';

const app = { path: '/chats', icon: 'chat_bubble' };
const other = { path: '/album', icon: 'photo_library' };

test('沒設定過：用 App 原本的圖示，沒有指定顏色', () => {
    assert.deepEqual(iconLook(normalizeIcons(null), app), { icon: 'chat_bubble', image: '', bg: '', fg: '' });
});

test('單一 App 換圖示和顏色，不影響別的 App', () => {
    const p = setIcon(normalizeIcons(null), '/chats', { icon: 'favorite', bg: '#ffe4ec', fg: '#b0506e' });
    assert.deepEqual(iconLook(p, app), { icon: 'favorite', image: '', bg: '#ffe4ec', fg: '#b0506e' });
    assert.deepEqual(iconLook(p, other), { icon: 'photo_library', image: '', bg: '', fg: '' });
});

test('清掉欄位就回到原本；整筆空了不留紀錄', () => {
    let p = setIcon(normalizeIcons(null), '/chats', { icon: 'favorite', bg: '#ffe4ec' });
    p = setIcon(p, '/chats', { icon: '', image: '', bg: '', fg: '' });
    assert.deepEqual(p.apps, {});
    assert.deepEqual(iconLook(p, app), { icon: 'chat_bubble', image: '', bg: '', fg: '' });
});

test('顏色套到全部：蓋掉各自的顏色，保留各自的圖示', () => {
    let p = setIcon(normalizeIcons(null), '/chats', { icon: 'favorite', bg: '#000000' });
    p = setIcon(p, '/album', { fg: '#123456' });
    p = colorAll(p, { bg: '#ffe4ec', fg: '#b0506e' });
    assert.deepEqual(iconLook(p, app), { icon: 'favorite', image: '', bg: '#ffe4ec', fg: '#b0506e' });
    assert.deepEqual(iconLook(p, other), { icon: 'photo_library', image: '', bg: '#ffe4ec', fg: '#b0506e' });
    assert.equal(p.apps['/album'], undefined);
});

test('套到全部之後，單一 App 還能再改自己的顏色', () => {
    let p = colorAll(normalizeIcons(null), { bg: '#ffe4ec', fg: '#b0506e' });
    p = setIcon(p, '/chats', { bg: '#111111' });
    assert.equal(iconLook(p, app).bg, '#111111');
    assert.equal(iconLook(p, other).bg, '#ffe4ec');
});

test('用原本的顏色套到全部＝全部顏色清掉', () => {
    let p = colorAll(setIcon(normalizeIcons(null), '/chats', { bg: '#111111' }), { bg: '#222222' });
    p = colorAll(p, { bg: '', fg: '' });
    assert.deepEqual(p, { all: {}, apps: {} });
});

test('壞資料（備份匯入、手改）會被丟掉', () => {
    const p = normalizeIcons({
        all: { bg: 'red; background:url(x)', fg: '#ABCDEF' },
        apps: {
            '/chats': { icon: '<img>', image: 'https://example.com/a.png', bg: '#fff', fg: 1 },
            '/album': { image: 'data:image/png;base64,AAAA' },
            'constructor': { icon: 'star' },
            '/music': { image: 'data:image/png;base64,AAAA"), url(https://example.com/x' }
        }
    });
    assert.deepEqual(p, { all: { fg: '#ABCDEF' }, apps: { '/album': { image: 'data:image/png;base64,AAAA' } } });
});

test('可選的內建圖示沒有重複，名稱格式正確', () => {
    assert.ok(SYMBOLS.length >= 40);
    assert.equal(new Set(SYMBOLS).size, SYMBOLS.length);
    for (const s of SYMBOLS) assert.match(s, /^[a-z0-9_]+$/);
});
