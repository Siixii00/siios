// 在安卓模擬器裡裝 APK、實際開起來：node tests/app/smoke-android.mjs <apk> <store|web>
// 需要 playwright（用它的 Android WebView 支援）；截圖和紀錄放在 out/。
import { _android as android } from 'playwright';
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const [apk, edition] = process.argv.slice(2);
const PKG = 'io.github.siixii00.siios';
const adb = args => execSync(`adb ${args}`, { encoding: 'utf8' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
mkdirSync('out', { recursive: true });

// CI 模擬器的桌面程式常常自己沒回應，跳出的系統視窗會擋住觸控
adb('shell settings put global hide_error_dialogs 1');
adb('shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS');
adb(`install -r "${apk}"`);
adb(`shell am start -n ${PKG}/.MainActivity`);
// 模擬器剛開機時常把畫面重建一次，測試會抓到看不見的舊畫面：等它穩定後整個重開
await sleep(40000);
adb(`shell am force-stop ${PKG}`);
adb(`shell am start -n ${PKG}/.MainActivity`);

const [device] = await android.devices();
const webview = await device.webView({ pkg: PKG }, { timeout: 90000 });
const page = await webview.page();
const log = [];
page.on('console', m => log.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', e => log.push(`[pageerror] ${e.message}`));
const shot = name => device.screenshot({ path: `out/android-${edition}-${name}.png` });

try {
    await page.waitForSelector('#ag-ok', { timeout: 90000 });
    await shot('1-age-gate');
    await page.selectOption('#ag-y', '1995');
    await page.selectOption('#ag-m', '5');
    await page.selectOption('#ag-d', '5');
    await page.evaluate(() => document.querySelector('#ag-ok').click());
    await page.waitForSelector('#age-gate', { state: 'detached', timeout: 30000 }).catch(async e => {
        log.push('[test] 年齡頁沒收起來：' + await page.evaluate(() => JSON.stringify(['#ag-err', '#ag-y', '#ag-m', '#ag-d'].map(s => { const el = document.querySelector(s); return el && (el.value ?? el.textContent); }))));
        throw e;
    });
    // 模擬器畫得慢：每一步都等元素出現再做，不用固定秒數
    await page.waitForSelector('[data-ob="close"], .lock-swipe-area', { state: 'attached', timeout: 60000 });
    // 新手引導：模擬器是英文介面，不能用按鈕文字找
    await page.evaluate(() => document.querySelector('[data-ob="close"]')?.click());
    await page.waitForSelector('.lock-swipe-area', { state: 'attached', timeout: 60000 });
    await sleep(5000); // 等鎖定畫面真的畫出來
    await page.evaluate(() => ['touchstart', 'touchend'].forEach(t => document.addEventListener(t, e => console.log('[test] ' + t + ' ' + (e.target.className || e.target.id || e.target.tagName)), true)));
    // 模擬器忙的時候手勢可能掉了：最多滑三次
    let unlocked = false;
    for (let i = 1; i <= 3 && !unlocked; i++) {
        adb('shell input swipe 540 1900 540 500 250'); // 解鎖
        unlocked = await page.waitForSelector('[data-path="/chats"]', { state: 'attached', timeout: 20000 }).then(() => true, () => false);
        log.push(`[test] 第 ${i} 次滑動：${unlocked ? '已解鎖' : '沒有反應'}`);
    }
    if (!unlocked) {
        log.push('[test] 解鎖後沒有主畫面：' + await page.evaluate(() => location.hash + ' 點到的元素=' + document.elementFromPoint(innerWidth / 2, innerHeight * 0.75)?.outerHTML.slice(0, 200)));
        throw new Error('解鎖後沒有主畫面');
    }
    await sleep(3000);
    await shot('2-home');

    const paths = await page.evaluate(() => [...new Set([...document.querySelectorAll('[data-path]')].map(e => e.dataset.path))]);
    assert.ok(paths.includes('/chats'), '主畫面沒有出現 App 圖示');
    const adult = ['/dating', '/pub', '/ao3', '/lofter'].filter(p => paths.includes(p));
    assert.equal(adult.length, edition === 'store' ? 0 : 4, `18+ App：${adult}`);

    await page.evaluate(() => { location.hash = '#/settings'; });
    await sleep(2500);
    await shot('3-settings');

    // 查手機看真實手機：只有網頁版有。用 adb 給權限，實際讀一次
    if (edition === 'web') {
        const call = (method, options = {}) => page.evaluate(([m, o]) => window.Capacitor.nativePromise('PhoneData', m, o), [method, options]);
        assert.deepEqual(await call('status'), { usage: false, calendar: false, notifications: false, photos: false });
        adb(`shell appops set ${PKG} GET_USAGE_STATS allow`);
        adb(`shell pm grant ${PKG} android.permission.READ_CALENDAR`);
        adb(`shell pm grant ${PKG} android.permission.READ_MEDIA_IMAGES`);
        adb(`shell cmd notification allow_listener ${PKG}/${PKG}.NotificationReader`);
        adb(`shell cmd notification post -t smoke tag hello`);
        await sleep(3000);
        assert.deepEqual(await call('status'), { usage: true, calendar: true, notifications: true, photos: true });
        const data = await call('read', { kinds: ['usage', 'calendar', 'notifications', 'photos'] });
        log.push('[test] PhoneData ' + JSON.stringify(data).slice(0, 1500));
        assert.ok(Array.isArray(data.usage.today) && Array.isArray(data.calendar) && Array.isArray(data.photos));
        assert.ok(data.notifications.some(n => n.text === 'hello'), '讀不到剛發的通知');
    }

    // 下載要變成「存檔＋分享面板」
    await page.evaluate(() => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['smoke']));
        a.download = 'smoke.txt';
        a.click();
        URL.revokeObjectURL(a.href);
    });
    await sleep(4000);
    await shot('4-share');
    assert.equal(adb(`shell run-as ${PKG} cat cache/smoke.txt`).trim(), 'smoke');
    console.log(`安卓 ${edition} 版：通過（主畫面 ${paths.length} 個 App）`);
} catch (e) {
    log.push(`[test] ${e.message}`); // CI 的輸出要登入才看得到，失敗原因也寫進紀錄檔
    throw e;
} finally {
    await shot('9-last').catch(() => {});
    writeFileSync(`out/android-${edition}-console.log`, log.join('\n'));
    await device.close();
}
