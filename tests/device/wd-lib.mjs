// iOS 模擬器裡的 Mobile Safari（真的 iOS 版 WebKit）：透過 Appium（XCUITest 驅動）用 WebDriver 控制，
// 提供和 pw-lib.mjs 一樣的 b.goto／eval／tap／shot／logs／close，讓 sweep.mjs 不用改。
// 點擊是 Appium 的 nativeWebTap（模擬器上真正的觸控），不是 JavaScript 的 click()。
// 環境變數：SIM_UDID、SIM_NAME、SIM_VERSION（見 pick-sim.mjs）、APPIUM_URL
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
const run = promisify(execFile);
const APPIUM = process.env.APPIUM_URL || 'http://127.0.0.1:4723';
const ELEM = 'element-6066-11e4-a52e-4f735466cecf';

const call = async (method, path, body) => {
    const r = await fetch(APPIUM + path, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.value?.error) throw new Error(`${method} ${path.replace(/\/session\/[^/]+/, '')} → ${j.value?.error || r.status}: ${String(j.value?.message || '').split('\n')[0].slice(0, 220)}`);
    return j.value;
};

// 每個新頁面第一次 eval 時安裝：收集 console.error／未處理的錯誤，並記錄最後一次 click 的目標（用來檢查點擊有沒有點到想點的元素）
const HOOK = `(() => {
  if (window.__shimInit) return; window.__shimInit = true; window.__logs = [];
  const push = (type, text) => window.__logs.push({ type, text: String(text).slice(0, 300) });
  const oe = console.error; console.error = function (...a) { push('error', a.map(x => (x && x.message) || String(x)).join(' ')); return oe.apply(this, a); };
  addEventListener('error', e => push('error', 'PAGEERROR ' + (e.message || e.error)));
  addEventListener('unhandledrejection', e => push('error', 'PAGEERROR ' + ((e.reason && e.reason.message) || e.reason)));
  addEventListener('click', e => { window.__lastClick = e.target; }, true);
})()`;

export async function launchSim() {
    const caps = {
        platformName: 'iOS', 'appium:automationName': 'XCUITest', browserName: 'Safari',
        'appium:udid': process.env.SIM_UDID, 'appium:deviceName': process.env.SIM_NAME, 'appium:platformVersion': process.env.SIM_VERSION,
        'appium:nativeWebTap': true, 'appium:safariAllowPopups': true, 'appium:autoAcceptAlerts': true, 'appium:noReset': true,
        'appium:newCommandTimeout': 7200, 'appium:wdaLaunchTimeout': 420000, 'appium:wdaConnectionTimeout': 420000,
        'appium:webviewConnectTimeout': 120000, 'appium:simulatorStartupTimeout': 420000, 'appium:showXcodeLog': false,
    };
    const s = await call('POST', '/session', { capabilities: { alwaysMatch: caps } });
    const sid = s.sessionId;
    const S = p => `/session/${sid}${p}`;
    const inits = [];
    const logs = [];
    let taps = 0, mistaps = 0;

    // 在頁面裡執行一段 JS（可回傳 Promise），並順便把頁面累積的錯誤紀錄收回 logs
    const evalJs = async js => {
        const script = `const done = arguments[arguments.length - 1], src = arguments[0], hook = arguments[1], inits = arguments[2];
          try { if (!window.__shimInit) { (0, eval)(hook); for (const c of inits) (0, eval)(c); } } catch (e) {}
          Promise.resolve().then(() => (0, eval)(src)).then(
            v => done({ ok: true, v: v === undefined ? null : v, logs: (window.__logs || []).splice(0) }),
            e => done({ ok: false, e: String((e && e.message) || e), logs: (window.__logs || []).splice(0) }));`;
        const r = await call('POST', S('/execute/async'), { script, args: [js, HOOK, inits] });
        for (const l of r.logs || []) logs.push(l);
        if (!r.ok) throw new Error(r.e);
        return r.v;
    };

    const b = {
        engine: 'ios-sim', logs, device: { model: process.env.SIM_NAME, version: process.env.SIM_VERSION },
        // sweep.mjs 對 Playwright 事件的訂閱：在 Safari 上沒有對應事件，直接略過（錯誤紀錄改由頁面內的 hook 收集）
        page: { on() {}, once() {} },
        context: { on() {}, addInitScript: async ({ content }) => { inits.push(content); } },
        sleep: ms => new Promise(r => setTimeout(r, ms)),
        goto: async (url, wait = 0) => { await call('POST', S('/url'), { url }); if (wait) await b.sleep(wait); },
        eval: evalJs,
        // 用模擬器內建的截圖（整個螢幕，含 Safari 的網址列），縮小成 JPEG
        shot: async (path, o = {}) => {
            mkdirSync(dirname(path), { recursive: true });
            await run('xcrun', ['simctl', 'io', process.env.SIM_UDID, 'screenshot', '--type=jpeg', path]);
            await run('sips', ['-Z', '800', '--setProperty', 'formatOptions', String(o.quality || 50), path]).catch(() => {});
        },
        // 真的觸控點擊：找出該座標最上層的元素，交給 Appium 用原生觸控點它的中心
        tap: async (x, y) => {
            const ok = await evalJs(`(() => { document.querySelectorAll('[data-sw-tap]').forEach(e => e.removeAttribute('data-sw-tap')); const e = document.elementFromPoint(${x}, ${y}); if (!e) return false; e.setAttribute('data-sw-tap', '1'); window.__lastClick = null; return true; })()`);
            if (!ok) throw new Error('該座標沒有元素');
            const el = await call('POST', S('/element'), { using: 'css selector', value: '[data-sw-tap="1"]' });
            await call('POST', S(`/element/${el[ELEM] || Object.values(el)[0]}/click`), {});
            taps++;
            const landed = await evalJs(`(() => { const t = document.querySelector('[data-sw-tap="1"]'), c = window.__lastClick; return !t || !c || t === c || t.contains(c) || c.contains(t); })()`).catch(() => true);
            if (!landed) mistaps++;
        },
        tapStats: () => ({ taps, mistaps }),
        // 旋轉模擬器（'PORTRAIT' | 'LANDSCAPE'）
        orientation: o => call('POST', S('/orientation'), { orientation: o }),
        close: async () => { console.log(`INFO 觸控點擊 ${taps} 次，其中 ${mistaps} 次落點和目標元素對不上`); await call('DELETE', S('')).catch(() => {}); },
    };
    return b;
}
