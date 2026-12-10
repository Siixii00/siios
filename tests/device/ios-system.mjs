// iOS 模擬器（真的 Mobile Safari）專項：系統外觀（淺色／深色）切換、App 的「跟隨系統」、旋轉橫向、Safari 的功能支援
// 只能在 ENGINE=ios-sim 跑（要用 xcrun simctl 改模擬器的系統設定）
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { launchPw } from './pw-lib.mjs';
import { boot2 } from './qa-boot.mjs';
import { checker, realErrors } from './lib-studio.mjs';
const sh = promisify(execFile);
const UDID = process.env.SIM_UDID;
const sys = (...a) => sh('xcrun', ['simctl', 'ui', UDID, ...a]);
const b = await launchPw({ engine: 'ios-sim' }); const { check, summary } = checker(); const ev = js => b.eval(js);
const shot = n => b.shot(`${process.env.SP_OUT}/shots/${n}.jpg`, { quality: 55 }).catch(() => {});
await boot2(b, { url: 'http://localhost:8091/siios/' });
await ev(`(async () => { const { SettingsDB: S } = await import('/siios/js/db.js'); await S.set('onboarding_state', { done: true, how: 'existing', at: Date.now() }); })()`);
console.log('INFO 裝置', JSON.stringify(b.device), 'UA', await ev('navigator.userAgent'));

// ── 功能支援 ──
const feat = await ev(`(async () => { const c = document.createElement('canvas'); const gl2 = !!c.getContext('webgl2'); const reg = await navigator.serviceWorker.getRegistration();
  return { sw: !!reg, idb: !!window.indexedDB, ls: (() => { try { localStorage.setItem('t', '1'); localStorage.removeItem('t'); return true; } catch { return false; } })(), gl2, backdrop: CSS.supports('backdrop-filter', 'blur(4px)') || CSS.supports('-webkit-backdrop-filter', 'blur(4px)'), standalone: navigator.standalone === true, vv: !!window.visualViewport, audio: !!(window.AudioContext || window.webkitAudioContext), share: !!navigator.share, vib: !!navigator.vibrate, touch: navigator.maxTouchPoints }; })()`);
console.log('INFO 功能', JSON.stringify(feat));
check('Mobile Safari：service worker 已註冊', feat.sw); check('IndexedDB／localStorage 可用', feat.idb && feat.ls);
check('WebGL2 可用（3D 展示台需要）', feat.gl2, '模擬器沒有 GPU 時會用軟體繪圖'); check('支援 backdrop-filter（毛玻璃）', feat.backdrop);
check('是觸控裝置（maxTouchPoints > 0）', feat.touch > 0, String(feat.touch));
await shot('01-home-light');

// ── 系統外觀：App 設「跟隨系統」──
const setMode = m => ev(`(async () => { const d = await import('/siios/js/core/appearance-dom.js'), a = await import('/siios/js/core/appearance.js'); await d.saveAppearance(a.normalize({ ...(await d.loadAppearance()), ui: 'ios', mode: '${m}' })); })()`);
const state = () => ev(`({ dark: document.documentElement.dataset.sxDark, mq: matchMedia('(prefers-color-scheme: dark)').matches, filter: getComputedStyle(document.getElementById('app')).filter.slice(0, 40) })`);
await setMode('auto'); await b.sleep(800);
await sys('appearance', 'light'); await b.sleep(1500);
let s = await state(); check('系統淺色＋App 跟隨系統 → App 是淺色', s.mq === false && s.dark !== '1', JSON.stringify(s)); await shot('02-auto-system-light');
await sys('appearance', 'dark'); await b.sleep(2000);
s = await state(); check('把 iOS 系統切成深色 → matchMedia 變深色（Safari 有收到）', s.mq === true, JSON.stringify(s));
check('App 跟著變深色（不用重新整理）', s.dark === '1', JSON.stringify(s)); await shot('03-auto-system-dark');
await ev(`location.hash = '#/chats'`); await b.sleep(1500); await shot('04-chats-dark');
await sys('appearance', 'light'); await b.sleep(2000);
s = await state(); check('系統切回淺色 → App 回到淺色', s.mq === false && s.dark !== '1', JSON.stringify(s)); await shot('05-auto-back-light');
// App 手動選深色：不管系統
await setMode('dark'); await b.sleep(1200); s = await state(); check('App 手動選深色（系統淺色）→ 深色', s.dark === '1', JSON.stringify(s));
await setMode('light'); await b.sleep(800);

// ── 旋轉橫向 ──
await ev(`location.hash = '#/home'`); await b.sleep(800);
await b.orientation('LANDSCAPE'); await b.sleep(2500);
const land = await ev(`({ w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth, app: document.getElementById('app').getBoundingClientRect().height })`);
check('橫向：寬 > 高、沒有橫向捲動', land.w > land.h && land.sw <= land.w + 1, JSON.stringify(land)); await shot('06-landscape-home');
await ev(`location.hash = '#/chats'`); await b.sleep(1200); await shot('07-landscape-chats');
await b.orientation('PORTRAIT'); await b.sleep(2500);
const port = await ev(`({ w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth })`);
check('轉回直向後版面恢復', port.h > port.w && port.sw <= port.w + 1, JSON.stringify(port)); await shot('08-portrait-again');

const errs = realErrors(b); check('沒有 console 錯誤', errs.length === 0, JSON.stringify(errs.slice(-3)));
summary(); await b.close();
