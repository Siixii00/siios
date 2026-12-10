// Android 模擬器（真的 Android Chrome）專項：功能支援、Android 系統深色模式、旋轉橫向、系統「返回」鍵、
// 以及「作業系統層」的真觸控（adb input tap：從 Android 的輸入系統進來，不是 Chrome 內部合成的事件）。
// 只能在 ENGINE=android 跑。
import { readFileSync } from 'node:fs';
import { launchPw } from './pw-lib.mjs';
import { boot2 } from './qa-boot.mjs';
import { checker, realErrors } from './lib-studio.mjs';
const b = await launchPw({ engine: 'android' }); const { check, summary } = checker(); const ev = js => b.eval(js); const phone = b.phone;
const sh = async c => (await phone.shell(c)).toString().trim();
const shotDev = async n => { try { await phone.screenshot({ path: `${process.env.SP_OUT}/shots/${n}.png` }); } catch (e) { console.log('INFO 裝置截圖失敗', n, e.message.split('\n')[0]); } };
const shot = n => b.shot(`${process.env.SP_OUT}/shots/${n}.jpg`, { format: 'jpeg', quality: 55 }).catch(() => {});

console.log('INFO 裝置', JSON.stringify(b.device), '版本', await sh('getprop ro.build.version.release'), 'Chrome', (await sh('dumpsys package com.android.chrome | grep versionName | head -1')));
await boot2(b, { url: 'http://localhost:8091/siios/' });
await ev(`(async () => { const { SettingsDB: S } = await import('/siios/js/db.js'); await S.set('onboarding_state', { done: true, how: 'existing', at: Date.now() }); })()`);
console.log('INFO UA', await ev('navigator.userAgent'));

// ── 功能支援 ──
const feat = await ev(`(async () => { const c = document.createElement('canvas'); const reg = await navigator.serviceWorker.getRegistration();
  return { sw: !!reg, idb: !!window.indexedDB, gl2: !!c.getContext('webgl2'), backdrop: CSS.supports('backdrop-filter', 'blur(4px)'), touch: navigator.maxTouchPoints, vv: !!window.visualViewport, audio: !!window.AudioContext, share: !!navigator.share, vib: !!navigator.vibrate, dpr: devicePixelRatio, w: innerWidth, h: innerHeight }; })()`);
console.log('INFO 功能', JSON.stringify(feat));
check('Android Chrome：service worker 已註冊', feat.sw); check('IndexedDB 可用', feat.idb);
check('WebGL2 可用（3D 展示台需要）', feat.gl2, '模擬器沒有 GPU 時用軟體繪圖'); check('支援 backdrop-filter（毛玻璃）', feat.backdrop);
check('是觸控裝置', feat.touch > 0, String(feat.touch));
await shotDev('01-home-device');

// ── 系統深色模式：App 設「跟隨系統」──
const setMode = m => ev(`(async () => { const d = await import('/siios/js/core/appearance-dom.js'), a = await import('/siios/js/core/appearance.js'); await d.saveAppearance(a.normalize({ ...(await d.loadAppearance()), ui: 'ios', mode: '${m}' })); })()`);
const state = () => ev(`({ dark: document.documentElement.dataset.sxDark, mq: matchMedia('(prefers-color-scheme: dark)').matches })`);
await b.page.emulateMedia({ colorScheme: null }); // Playwright 預設會把 prefers-color-scheme 固定成 light，蓋掉系統的設定：先解除
// 模擬器沒有真的視窗：量一下 Chrome 會不會自己產生畫面（requestAnimationFrame 要多久才跑 10 次）。主題改變的通知和 CSS 動畫都靠畫面更新
console.log('INFO 畫面更新（10 個 requestAnimationFrame）', JSON.stringify(await ev(`new Promise(r => { const t0 = performance.now(); let n = 0; const tick = () => { if (++n >= 10) r({ ms: Math.round(performance.now() - t0), vis: document.visibilityState }); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); setTimeout(() => r({ ms: -1, n, vis: document.visibilityState }), 6000); })`)));
await setMode('auto'); await sh('cmd uimode night no'); await b.sleep(1800);
let s = await state(); check('系統淺色＋App 跟隨系統 → 淺色', s.mq === false && s.dark !== '1', JSON.stringify(s));
await sh('cmd uimode night yes');
const t0 = Date.now(); for (let i = 0; i < 20; i++) { await b.sleep(500); s = await state(); if (s.mq && s.dark === '1') break; }
console.log('INFO 系統切深色後，過了', Date.now() - t0, '毫秒 App 才跟上（-> ' + JSON.stringify(s) + '）');
check('把 Android 系統切成深色 → matchMedia 變深色（Chrome 有收到）', s.mq === true, JSON.stringify(s));
check('App 跟著變深色（不用重新整理，10 秒內）', s.dark === '1', JSON.stringify(s)); await shotDev('02-system-dark');
await sh('cmd uimode night no'); await b.sleep(2500);
s = await state(); check('系統切回淺色 → App 回到淺色', s.mq === false && s.dark !== '1', JSON.stringify(s));
await setMode('light'); await b.sleep(600);

// ── 旋轉橫向 ──
await ev(`location.hash = '#/home'`); await b.sleep(600);
await sh('settings put system accelerometer_rotation 0'); await sh('settings put system user_rotation 1'); await b.sleep(3000);
const land = await ev(`({ w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth })`);
check('橫向：寬 > 高、沒有橫向捲動', land.w > land.h && land.sw <= land.w + 1, JSON.stringify(land)); await shotDev('03-landscape');
await sh('settings put system user_rotation 0'); await b.sleep(3000);
const port = await ev(`({ w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth })`);
check('轉回直向後版面恢復', port.h > port.w && port.sw <= port.w + 1, JSON.stringify(port));

// ── 系統「返回」鍵 ──
await ev(`location.hash = '#/chats'`); await b.sleep(900); await ev(`location.hash = '#/settings'`); await b.sleep(900);
await sh('input keyevent KEYCODE_BACK'); await b.sleep(1200);
const h1 = await ev('location.hash');
check('按 Android 系統返回鍵：回到上一頁（#/chats）', h1 === '#/chats', h1);

// ── 作業系統層真觸控：先用 adb tap 校準「螢幕像素 ↔ 網頁座標」──
await b.goto('http://localhost:8091/siios/__calibrate__', 500); // 404 空白頁，點了不會觸發任何東西
const dpr = await ev('devicePixelRatio');
await ev(`window.__t = []; addEventListener('touchstart', e => window.__t.push([e.touches[0].clientX, e.touches[0].clientY]), true);`);
const P = [[240, 700], [760, 1500]];
for (const [x, y] of P) { await phone.input.tap({ x, y }); await b.sleep(500); }
const T = await ev('window.__t');
// 兩個點的線性擬合：螢幕像素 = 縮放 × 網頁座標 + 位移（縮放不一定等於 devicePixelRatio，adb 的座標系要實測）
let ax = 1, bx = 0, ay = 1, by = 0, okCal = false;
if (T.length >= 2 && T[1][0] !== T[0][0] && T[1][1] !== T[0][1]) {
    ax = (P[1][0] - P[0][0]) / (T[1][0] - T[0][0]); bx = P[0][0] - ax * T[0][0];
    ay = (P[1][1] - P[0][1]) / (T[1][1] - T[0][1]); by = P[0][1] - ay * T[0][1];
    okCal = ax > 0 && ay > 0 && Math.abs(ax - ay) / ax < 0.05;
}
console.log('INFO 校準', JSON.stringify({ dpr, T, ax, bx, ay, by }));
check('校準：兩個點算得出一致的縮放（x、y 的縮放相同）', okCal, JSON.stringify(T));

// ── 用真觸控點「設定」頁的可點元素 ──
await boot2(b, { url: 'http://localhost:8091/siios/' });
await ev(readFileSync(new URL('./sweep-page.js', import.meta.url), 'utf8'));
const goSettings = async () => { await ev(`document.getElementById('ob')?.remove(); location.hash = '#/home'`); await b.sleep(400); await ev(`location.hash = '#/settings'`); await b.sleep(1500); };
await goSettings();
const list = (await ev('window.__sweep.gather()')).filter(c => !/刪|清除|重設|登出|移除|reset|delete/i.test(c.text)).slice(0, 12);
let landed = 0, reacted = 0, tried = 0; const bad = [];
for (const c of list) {
    const p = await ev(`window.__sweep.prep(${JSON.stringify(c.key)}, null)`);
    if (!p.found || p.off || !p.hit) continue;
    await ev(`window.__t = []; if (!window.__tl) { window.__tl = 1; addEventListener('touchstart', e => window.__t.push([e.touches[0].clientX, e.touches[0].clientY]), true); }`);
    await phone.input.tap({ x: Math.round(p.cx * ax + bx), y: Math.round(p.cy * ay + by) }); await b.sleep(700); tried++;
    const [a, t] = [await ev('window.__sweep.after()').catch(() => null), await ev('window.__t').catch(() => [])];
    const near = t.length && Math.hypot(t[0][0] - p.cx, t[0][1] - p.cy) <= 4;
    if (near) landed++; else bad.push(`${c.key}（想點 ${Math.round(p.cx)},${Math.round(p.cy)}，實際 ${t[0] ? Math.round(t[0][0]) + ',' + Math.round(t[0][1]) : '沒收到'}）`);
    if (a && (a.hash !== p.hash || a.ov !== p.ov || a.mut > 0 || a.act !== p.act)) reacted++;
    if (!a || a.hash !== p.hash || a.ov !== p.ov) await goSettings();
}
console.log('INFO 真觸控：試了', tried, '個，落點正確', landed, '，有反應', reacted);
check('作業系統層真觸控：落點都對（誤差 ≤ 4px）', tried >= 6 && landed === tried, JSON.stringify(bad.slice(0, 3)));
check('作業系統層真觸控：點了都有反應', tried >= 6 && reacted >= tried * 0.7, `${reacted}/${tried}`);
await shotDev('04-after-real-taps');

const errs = realErrors(b); check('沒有 console 錯誤', errs.length === 0, JSON.stringify(errs.slice(-3)));
await sh('settings put system accelerometer_rotation 1').catch(() => {});
summary(); await b.close();
