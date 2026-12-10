// 啟動測試用瀏覽器，並提供 b.goto／eval／sleep／shot／logs／close／tap 讓各腳本共用。
// ENGINE=webkit|chromium|firefox（桌面瀏覽器＋手機規格模擬，DEVICE=裝置名稱，預設 iPhone 15 Pro）
//        android  （真的 Android 裝置或模擬器上的 Chrome，用 adb 連線，Playwright 的 _android）
//        ios-sim  （iOS 模擬器上的 Mobile Safari，用 Appium／WebDriver，見 wd-lib.mjs）
import { webkit, chromium, firefox, devices, _android } from 'playwright';
import { mkdirSync } from 'node:fs';
export const SP = process.env.SP_OUT || process.cwd();
const ENGINES = { webkit, chromium, firefox };
// 用 CDP 送觸控事件（touchStart／touchMove／touchEnd）；和 page.touchscreen 一樣是合成的觸控，但不需要 context 開 hasTouch
const touchKit = cdp => {
    const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const wait = ms => new Promise(r => setTimeout(r, ms));
    return {
        tap: async (x, y) => { await T('touchStart', x, y); await T('touchEnd'); },
        hold: async (x, y, ms) => { await T('touchStart', x, y); await wait(ms); await T('touchEnd'); },
        swipe: async (x0, y0, x1, y1, ms = 300) => { const n = 14; await T('touchStart', x0, y0); for (let i = 1; i <= n; i++) { await T('touchMove', x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); await wait(ms / n); } await T('touchEnd'); },
    };
};

export async function launchPw({ engine = process.env.ENGINE || 'webkit', device = process.env.DEVICE || 'iPhone 15 Pro', headless = process.env.HEADED ? false : true, extra = {}, launchArgs = [] } = {}) {
    mkdirSync(`${SP}/shots`, { recursive: true });
    if (engine === 'ios-sim') return (await import('./wd-lib.mjs')).launchSim();
    let browser, context, page, dev = {}, phone = null, tap = null, kit = null;
    if (engine === 'android') {
        [phone] = await _android.devices();
        if (!phone) throw new Error('adb 找不到裝置（模擬器沒開起來？）');
        // Chrome 剛啟動時偶爾頁面會被關掉（「Target page, context or browser has been closed」）：確認頁面活著，不行就重開，最多 3 次
        for (let attempt = 1; ; attempt++) {
            await phone.shell('am force-stop com.android.chrome');
            try {
                context = await phone.launchBrowser();
                page = context.pages()[0] || await context.newPage();
                await page.evaluate('1');
                break;
            } catch (e) { console.log(`INFO Chrome 啟動不穩（第 ${attempt} 次）：${String(e.message).split('\n')[0]}`); await context?.close().catch(() => {}); if (attempt >= 3) throw e; await new Promise(r => setTimeout(r, 3000)); }
        }
        browser = { close: async () => { await context.close().catch(() => {}); await phone.close().catch(() => {}); } };
        dev = { model: phone.model(), serial: phone.serial() };
        // 這個 context 沒有開 hasTouch，page.touchscreen 不能用：改直接送 CDP 觸控事件（和 touchscreen.tap 一樣是 touchStart＋touchEnd）
        kit = touchKit(await context.newCDPSession(page));
        tap = kit.tap;
    } else {
        dev = devices[device];
        if (!dev) throw new Error('沒有這個裝置：' + device);
        browser = await ENGINES[engine].launch({ headless, args: launchArgs, ...(engine === 'chromium' && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
        const ctxOpts = { ...dev, ...extra };
        if (engine === 'firefox') delete ctxOpts.isMobile; // Firefox 不支援 isMobile
        context = await browser.newContext(ctxOpts);
        page = await context.newPage();
    }
    const logs = [];
    page.on('console', m => logs.push({ type: m.type(), text: m.text() }));
    page.on('pageerror', e => logs.push({ type: 'error', text: 'PAGEERROR ' + (e.message || e) }));
    const b = {
        page, context, browser, logs, engine, device: dev, phone,
        sleep: ms => new Promise(r => setTimeout(r, ms)),
        goto: async (url, wait = 0) => { await page.goto(url, { waitUntil: 'domcontentloaded' }); if (wait) await b.sleep(wait); },
        // 用間接 eval 讓「多行陳述式」也能回傳最後一個值；回傳 Promise 會被等待
        eval: js => page.evaluate(`(0, eval)(${JSON.stringify(js)})`),
        shot: (path, o = {}) => page.screenshot({ path, type: o.format === 'jpeg' ? 'jpeg' : 'png', ...(o.format === 'jpeg' ? { quality: o.quality || 70 } : {}) }),
        tap: tap || ((x, y) => page.touchscreen.tap(x, y)),
        // 滑動、長按：只有 Chromium 系（Android Chrome、Chrome 的手機模擬）能用 CDP 送觸控事件；WebKit 沒有
        swipe: async (...a) => (kit ||= touchKit(await context.newCDPSession(page))).swipe(...a),
        hold: async (...a) => (kit ||= touchKit(await context.newCDPSession(page))).hold(...a),
        close: async () => { await browser.close(); },
    };
    return b;
}
export async function session(name) { return { b: await launchPw() }; }
