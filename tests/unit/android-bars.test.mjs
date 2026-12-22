import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hasSystemBars, buildCss } from '../../js/core/appearance.js';

const src = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// 真的安卓裝置本來就有系統的狀態列、導覽列；Android 桌面風格的假列只畫在沒有的地方（iOS、電腦）
test('hasSystemBars：只有安卓裝置（手機、平板）算有系統的狀態列與導覽列', () => {
    assert.equal(hasSystemBars('Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36'), true);
    assert.equal(hasSystemBars('Mozilla/5.0 (Linux; Android 13; SM-X700) AppleWebKit/537.36 Chrome/120.0 Safari/537.36'), true); // 平板
    assert.equal(hasSystemBars('Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1'), false);
    assert.equal(hasSystemBars('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36'), false);
    assert.equal(hasSystemBars('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15'), false);
    assert.equal(hasSystemBars(undefined), false);
    assert.equal(hasSystemBars(''), false);
});

test('android-chrome：真安卓裝置不畫假列，沒畫的時候也不加 sx-bars', () => {
    const chrome = src('js/core/android-chrome.js');
    assert.ok(chrome.includes("import { hasSystemBars } from './appearance.js';"));
    // 假狀態列、假導覽列只在 !hasSystemBars 時建立，sx-bars 跟著它們一起加、一起拿掉
    assert.match(chrome, /if \(!hasSystemBars\(navigator\.userAgent\)\) \{\s*document\.body\.classList\.add\('sx-bars'\);\s*statusBar = buildStatusBar\(\);[\s\S]*?navBar = buildNavBar\(\);[\s\S]*?\}/);
    assert.ok(chrome.includes("document.body.classList.remove('sx-bars');"));
});

test('版面：替假列讓位的規則只在假列真的畫出來（body.sx-bars）時生效', () => {
    const css = src('css/android.css');
    // 底部讓出 46px 給假導覽列
    assert.ok(css.includes('body.sx-bars:not(.desktop-mode) { --app-h: calc(100dvh - 46px); }'));
    assert.ok(css.includes('body.sx-bars:not(.desktop-mode) #app { position: fixed; inset: 0 0 46px 0;'));
    // 頂部讓出 26px 給假狀態列
    assert.ok(css.includes('html[data-sx-ui="android"] body.sx-bars .ios-nav-bar { top: 26px; }'));
    assert.ok(css.includes('html[data-sx-ui="android"] body.sx-bars .ios-nav-bar ~ main { margin-top: calc(70px + env(safe-area-inset-top, 0px)) !important; }'));
    assert.ok(css.includes('html[data-sx-ui="android"] body.sx-bars .twitch-app,\nhtml[data-sx-ui="android"] body.sx-bars .bili-app { padding-top: calc(71px + env(safe-area-inset-top, 0px)); }'));
    // 不能再有只綁 sx-android 就保留假列空間的規則（真安卓上會多出 46px 空白和 26px 空隙）
    assert.ok(!/body\.sx-android:not\(\.desktop-mode\)/.test(css));
    assert.ok(!/html\[data-sx-ui="android"\] \.ios-nav-bar \{ top: 26px; \}/.test(css));
});

test('放大／縮小時換算的 --app-h 也綁 sx-bars（沒有假導覽列就不用扣 46px）', () => {
    assert.match(buildCss({ size: 'small' }), /body\.sx-bars:not\(\.desktop-mode\) #app \{ --app-h: calc\(\(100dvh - 46px\) \/ 0\.92\); \}/);
    assert.doesNotMatch(buildCss({ size: 'small' }), /sx-android:not\(\.desktop-mode\)/);
});
