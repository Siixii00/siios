// iOS 模擬器裡的 Mobile Safari（真的 iOS 版 WebKit）：透過 Appium（XCUITest 驅動）用 WebDriver 控制，
// 提供和 pw-lib.mjs 一樣的 b.goto／eval／tap／shot／logs／close，讓 sweep.mjs 不用改。
// 點擊是 Appium 的 nativeWebTap（模擬器上真正的觸控），不是 JavaScript 的 click()。
// 環境變數：SIM_UDID、SIM_NAME、SIM_VERSION（見 pick-sim.mjs）、APPIUM_URL
import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
const run = promisify(execFile);
const APPIUM = process.env.APPIUM_URL || 'http://127.0.0.1:4723';
const ELEM = 'element-6066-11e4-a52e-4f735466cecf';

// 不用內建 fetch：它等不到回應標頭超過 5 分鐘就放棄，而第一次建立工作階段要先建置 WebDriverAgent，可能更久
const call = (method, path, body) => new Promise((resolve, reject) => {
    const u = new URL(APPIUM + path), data = body === undefined ? null : JSON.stringify(body);
    const req = http.request({ method, hostname: u.hostname, port: u.port, path: u.pathname + u.search, headers: { 'content-type': 'application/json', ...(data ? { 'content-length': Buffer.byteLength(data) } : {}) } }, res => {
        const chunks = []; res.on('data', c => chunks.push(c));
        res.on('end', () => {
            let j = {}; try { j = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { /* 沒有 JSON 內容 */ }
            if (res.statusCode >= 400 || j.value?.error) return reject(new Error(`${method} ${path.replace(/\/session\/[^/]+/, '')} → ${j.value?.error || res.statusCode}: ${String(j.value?.message || '').split('\n')[0].slice(0, 220)}`));
            resolve(j.value);
        });
    });
    req.on('error', reject); if (data) req.write(data); req.end();
});

// 每個新頁面第一次 eval 時安裝：收集 console.error／未處理的錯誤，並記錄最後一次 click 的目標（用來檢查點擊有沒有點到想點的元素）
const HOOK = `(() => {
  if (window.__shimInit) return; window.__shimInit = true; window.__logs = [];
  const push = (type, text) => { if (/appiumAsyncExecutePromise/.test(String(text))) return; window.__logs.push({ type, text: String(text).slice(0, 300) }); }; // appium 自己的非同步包裝在換頁時會噴這個，不是 App 的錯
  window.alert = m => push('info', 'alert: ' + m); window.confirm = () => true; window.prompt = () => '測試'; // 原生對話框會讓 Safari 的 JavaScript 呼叫卡住 156 秒：和 Playwright 的做法一樣自動接受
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
        'appium:newCommandTimeout': 7200, 'appium:wdaLaunchTimeout': 900000, 'appium:wdaConnectionTimeout': 900000,
        'appium:webviewConnectTimeout': 180000, 'appium:simulatorStartupTimeout': 900000, 'appium:showXcodeLog': false,
    };
    // WebDriverAgent 在雲端機器上偶爾起不來：失敗就再試一次
    let s;
    for (let attempt = 1; ; attempt++) {
        try { s = await call('POST', '/session', { capabilities: { alwaysMatch: caps } }); break; }
        catch (e) { console.log(`INFO 建立 Safari 工作階段失敗（第 ${attempt} 次）：${e.message}`); if (attempt >= 2) throw e; }
    }
    const sid = s.sessionId;
    const S = p => `/session/${sid}${p}`;
    const inits = [];
    const logs = [];
    let taps = 0, mistaps = 0, off = null;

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
        // 校準「螢幕座標 ↔ 網頁座標」：在空白頁用原生手勢做一次，看網頁收到的觸控座標（要在載入 App 之前呼叫，因為會換頁）。
        // 手勢有好幾種做法，哪種在 Safari 的網頁內容裡有效要實測：依序試，每種的結果都印出來，第一個讓網頁收到事件的就用它
        calibrate: async () => {
            await b.goto('http://localhost:8091/siios/__calibrate__', 500);
            await evalJs(`window.__t = []; for (const n of ['touchstart', 'pointerdown', 'mousedown']) addEventListener(n, e => { const p = (e.touches && e.touches[0]) || e; window.__t.push([n, p.clientX, p.clientY]); }, true);`);
            const exec = (script, args) => call('POST', S('/execute/sync'), { script, args });
            const attempts = [
                ['dragFromToForDuration', () => exec('mobile: dragFromToForDuration', [{ duration: 0.5, fromX: 150, fromY: 500, toX: 150, toY: 440 }])],
                ['W3C actions', () => call('POST', S('/actions'), { actions: [{ type: 'pointer', id: 'f1', parameters: { pointerType: 'touch' }, actions: [{ type: 'pointerMove', duration: 0, x: 150, y: 500 }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 80 }, { type: 'pointerUp', button: 0 }] }] })],
                ['mobile: tap', () => exec('mobile: tap', [{ x: 150, y: 500 }])],
                ['touchAndHold', () => exec('mobile: touchAndHold', [{ x: 150, y: 500, duration: 0.3 }])],
            ];
            for (const [name, run] of attempts) {
                await evalJs('window.__t = []');
                try { await run(); } catch (e) { console.log(`INFO 校準方式 ${name} 失敗：${e.message}`); continue; }
                await b.sleep(800);
                const t = await evalJs('window.__t');
                console.log(`INFO 校準方式 ${name}：網頁收到 ${JSON.stringify(t)}`);
                if (t.length) { off = { dx: 150 - t[0][1], dy: 500 - t[0][2], how: name }; console.log(`INFO 校準完成（${name}）：網頁座標 + (${Math.round(off.dx)}, ${Math.round(off.dy)}) = 螢幕座標`); return; }
            }
            // 最後手段：從 XCUITest 的原生元素樹取 WebView 的位置
            try {
                const cur = await call('GET', S('/context'));
                await call('POST', S('/context'), { name: 'NATIVE_APP' });
                const el = await call('POST', S('/element'), { using: 'class name', value: 'XCUIElementTypeWebView' });
                const r = await call('GET', S(`/element/${el[ELEM] || Object.values(el)[0]}/rect`));
                await call('POST', S('/context'), { name: cur });
                off = { dx: r.x, dy: r.y, how: 'webview-rect' };
                console.log(`INFO 校準（只用 WebView 位置，沒有實測）：${JSON.stringify(r)}`);
                return;
            } catch (e) { console.log('INFO 校準方式 WebView 位置 失敗：' + e.message); }
            throw new Error('校準失敗：四種手勢都沒有讓網頁收到觸控');
        },
        // 真的手指滑動／長按（XCUITest 的原生手勢；座標用網頁座標）
        swipe: async (x0, y0, x1, y1, ms = 500) => !off ? Promise.reject(new Error('沒有校準成功，不能滑動')) : call('POST', S('/execute/sync'), { script: 'mobile: dragFromToForDuration', args: [{ duration: ms / 1000, fromX: x0 + off.dx, fromY: y0 + off.dy, toX: x1 + off.dx, toY: y1 + off.dy }] }),
        hold: async (x, y, ms) => !off ? Promise.reject(new Error('沒有校準成功，不能長按')) : call('POST', S('/execute/sync'), { script: 'mobile: touchAndHold', args: [{ x: x + off.dx, y: y + off.dy, duration: ms / 1000 }] }),
        // 旋轉模擬器（'PORTRAIT' | 'LANDSCAPE'）
        orientation: o => call('POST', S('/orientation'), { orientation: o }),
        close: async () => { console.log(`INFO 觸控點擊 ${taps} 次，其中 ${mistaps} 次落點和目標元素對不上`); await call('DELETE', S('')).catch(() => {}); },
    };
    return b;
}
