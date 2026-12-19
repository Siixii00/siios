import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('Android App 抽屜：圖示底色、搜尋框的選擇器要比 .home-screen.android 與 Tailwind 表單預設更優先', () => {
    const css = src('css/android.css');
    // 以前寫 .home-drawer .home-app-icon-bg（兩個 class）會輸給 .home-screen.android .home-app-icon-bg（三個 class），圖示變成白底白字
    assert.ok(css.includes('.home-screen.android .home-drawer .home-app-icon-bg { background: #5f6368;'));
    assert.ok(!/^\.home-drawer \.home-app-icon-bg/m.test(css));
    // 以前只寫 .home-drawer-search，被 Tailwind 的 [type="search"]（白底、圓角 0）蓋掉
    assert.ok(css.includes('.home-drawer .home-drawer-search {'));
    assert.ok(!/^\.home-drawer-search \{/m.test(css));
    // 抽屜底色不透明，不會透出背後的主畫面
    assert.match(css, /\.home-drawer \{[^}]*background: #fafafa;/);
});

test('Android 狀態列：抽屜（淺色底）時用深色字、深色底的 App 用白字', () => {
    const css = src('css/android.css');
    assert.ok(css.includes('body:has(.home-drawer.open) .sx-statusbar.on-wallpaper { color: #202124; text-shadow: none; }'));
    const chrome = src('js/core/android-chrome.js');
    assert.ok(chrome.includes("import { currentAppearance, saveAppearance, pageIsDark } from './appearance-dom.js';"));
    assert.ok(chrome.includes("classList.toggle('on-wallpaper', onWallpaper || pageIsDark())"));
    assert.ok(src('js/core/appearance-dom.js').includes('export function pageIsDark()'));
});
