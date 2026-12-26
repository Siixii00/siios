import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { isHandheld } from '../../js/core/device.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const src = f => readFileSync(join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
const walk = (dir, ext) => readdirSync(join(ROOT, dir)).flatMap(n => {
    const p = `${dir}/${n}`;
    return statSync(join(ROOT, p)).isDirectory() ? walk(p, ext) : n.endsWith(ext) ? [p] : [];
});

const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
const LINUX_DESKTOP_SITE = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

test('手機、摺疊機展開、平板都用全螢幕版面（不畫假手機框）；電腦照舊', () => {
    assert.equal(isHandheld({ ua: IPHONE, width: 390, coarse: true }), true);
    assert.equal(isHandheld({ ua: ANDROID, width: 344, coarse: true }), true);   // 摺疊機外螢幕
    assert.equal(isHandheld({ ua: ANDROID, width: 884, coarse: true }), true);   // 摺疊機展開
    assert.equal(isHandheld({ ua: LINUX_DESKTOP_SITE, width: 884, coarse: true }), true); // 大螢幕安卓預設要求電腦版網站
    assert.equal(isHandheld({ ua: MAC, width: 820, coarse: true }), true);       // iPad（UA 是 Macintosh）
    assert.equal(isHandheld({ ua: MAC, width: 1440, coarse: false }), false);
    assert.equal(isHandheld({ ua: WINDOWS, width: 1920, coarse: false }), false);
    assert.equal(isHandheld({ ua: WINDOWS, width: 500, coarse: false }), false); // 電腦視窗拉窄
});

test('標題列上方不寫死 46px：用 --sx-top（瀏海、挖孔跟著系統安全區域）', () => {
    const files = ['css/ios.css', ...walk('js/apps', '.css')];
    for (const f of files) assert.doesNotMatch(src(f), /padding(-top)?:\s*46px|padding:\s*4[0-8]px 1[0-9]px (0|\d+px);/, f);
    for (const f of walk('js/apps/chats', '.js')) assert.doesNotMatch(src(f), /h-\[86px\]/, f);
    assert.match(src('css/ios.css'), /\.ios-header \{\s*padding: var\(--sx-top\)/);
    assert.match(src('css/shared.css'), /--sx-top: max\(12px, env\(safe-area-inset-top, 0px\)\)/);
    assert.doesNotMatch(src('js/apps/world-info/index.js'), /paddingTop = '46px'/);
});

test('安卓風格：真的安卓手機不多留 46px；只有畫了假狀態列才讓位', () => {
    assert.doesNotMatch(src('css/android.css'), /\.ios-header \{ padding-top: max\(46px/);
    assert.match(src('css/android.css'), /html\[data-sx-ui="android"\] \.ios-header \{ padding-top: var\(--sx-top\) !important; \}/);
});

test('標題列在版面流裡的頁面，內容不再重複讓一次標題列的高度', () => {
    for (const f of walk('js/apps', '.js')) assert.doesNotMatch(src(f), /44px\) \+ 44px \+ 16px/, f);
});

test('寬的手機（摺疊機）也要能在頁面裡捲動：捲動規則不只限寬度 767px 以下', () => {
    const css = src('css/shared.css');
    assert.doesNotMatch(css, /@media \(max-width: 767px\) \{\s*\.app-container/);
    assert.match(css, /:where\(body:not\(\.desktop-mode\)\) \.app-container \{\s*height: var\(--app-h/);
});

// 主畫面往右滑翻回上一頁時，Chrome 的觸控會把這一下當成「瀏覽器上一頁」整個離開 App；根元素要關掉這個手勢。
test('往右滑翻桌面不會變成瀏覽器的「上一頁」：html 有 overscroll-behavior-x: none', () => {
    const css = src('css/shared.css');
    const html = css.match(/(?:^|\n)html \{[^}]*\}/);
    assert.ok(html, '找不到 html 規則');
    assert.match(html[0], /overscroll-behavior-x:\s*none;/);
});
