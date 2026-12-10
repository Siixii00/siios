// iOS 外觀的 App 切換器（底部橫條往上滑 → 最近使用的卡片輪播）：用真實手機的觸控驗證。
// ENGINE=android：真的 Android Chrome　ENGINE=ios-sim：真的 iOS Mobile Safari　ENGINE=chromium：桌面 Chrome 的手機模擬
// 滑動／長按由各平台的啟動器提供（b.swipe／b.hold）；輕點用 b.tap。
import { launchPw } from './pw-lib.mjs';
import { boot2 } from './qa-boot.mjs';
import { checker, realErrors } from './lib-studio.mjs';
const b = await launchPw(); const { check, summary } = checker(); const ev = js => b.eval(js);
const shot = n => b.shot(`${process.env.SP_OUT}/shots/${n}.jpg`, { format: 'jpeg', quality: 55 }).catch(() => {});
const step = async (name, fn) => { try { await fn(); } catch (e) { check(`${name}：沒有中途出錯`, false, String(e.message).split('\n')[0]); } };
try { await b.calibrate?.(); } catch (e) { console.log('INFO ' + e.message + '（滑動和長按的項目會失敗，輕點的項目照常測）'); } // iOS：先校準螢幕座標（會換頁，所以要在載入 App 之前）
await boot2(b, { url: 'http://localhost:8091/siios/' });
await ev(`(async () => { const { SettingsDB: S } = await import('/siios/js/db.js'); await S.set('onboarding_state', { done: true, how: 'existing', at: Date.now() }); localStorage.removeItem('sx_recents'); })()`);
console.log('INFO 裝置', JSON.stringify(b.device), 'UA', await ev('navigator.userAgent'));
const go = async h => { await ev(`document.getElementById('ob')?.remove(); location.hash = '#${h}'`); await b.sleep(1800); }; // 新手引導視窗偶爾會晚一點才跳出來蓋住橫條：先清掉
const open = () => ev(`!!document.querySelector('.sx-switcher.on')`);
const rect = sel => ev(`(() => { const e = document.querySelector('${sel}'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, l: r.left, r: r.right, t: r.top, b: r.bottom }; })()`);
await go('/chats'); await go('/settings'); await go('/weather'); await go('/pomodoro');
const H = await rect('.sx-switch-handle');
const vp = await ev(`({ w: innerWidth, h: innerHeight })`);
console.log('INFO 橫條', JSON.stringify(H), '視窗', JSON.stringify(vp));
check('iOS 外觀有底部橫條，而且在視窗裡面', !!H && H.b <= vp.h + 1 && H.r <= vp.w + 1 && H.l >= -1, JSON.stringify(H));
await shot('00-before');
// 把網頁收到的指標／觸控事件都記下來（真機上手勢沒反應時，才看得出是事件沒送到，還是 App 沒處理）
await ev('window.__ev = []; window.__mv = 0; const t0 = performance.now(); for (const n of ["pointerdown", "pointerup", "pointercancel", "touchstart", "touchend", "touchcancel", "click", "contextmenu"]) document.addEventListener(n, e => window.__ev.push(n + "@" + Math.round(performance.now() - t0) + ":" + Math.round(e.clientY ?? (e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientY : 0)) + ":" + String(e.target.className || e.target.tagName).slice(0, 20)), true); document.addEventListener("pointermove", () => { window.__mv++; }, true);');
const dump = async l => console.log('INFO 網頁收到的事件', l, JSON.stringify(await ev('({ ev: window.__ev.splice(0), pointermove: window.__mv })').catch(e => e.message)));

await step('輕點穿透', async () => {
    await ev(`(() => { const p = document.createElement('button'); p.id = 'sw-probe'; p.style.cssText = 'position:fixed;left:50%;bottom:0;width:80px;height:36px;transform:translateX(-50%);z-index:50;'; p.onclick = () => { window.__probe = (window.__probe || 0) + 1; }; document.body.appendChild(p); })()`);
    await b.tap(H.x, H.y); await b.sleep(600); await dump('輕點橫條');
    check('真的手指輕點橫條：點擊穿透到底下的按鈕', (await ev('window.__probe')) === 1, String(await ev('window.__probe')));
    await ev(`document.getElementById('sw-probe').remove()`);
});

await step('短滑', async () => {
    await b.swipe(H.x, H.y, H.x, H.y - 40, 300); await b.sleep(900); await dump('往上滑 40px');
    check('真的手指往上滑 40px：沒有打開、畫面彈回原樣', !(await open()) && (await ev(`document.getElementById('app').style.transform`)) === '', await ev(`document.getElementById('app').style.transform`));
});

let n = 0;
await step('長滑', async () => {
    await b.swipe(H.x, H.y, H.x, H.y - 240, 300); await b.sleep(1200); await dump('往上滑 240px');
    check('真的手指往上滑 240px：切換器打開（手勢沒有被瀏覽器的捲動／邊緣手勢搶走）', await open());
    n = await ev(`document.querySelectorAll('.sx-sw-card').length`);
    check('卡片有 4 張以上（番茄鐘、天氣、設定、聊天）', n >= 4, String(n));
    await shot('01-switcher-open');
});

await step('橫向翻卡', async () => {
    const r0 = await ev(`document.querySelector('.sx-sw-row').scrollLeft`);
    await b.swipe(Math.round(vp.w * 0.8), Math.round(vp.h * 0.5), Math.round(vp.w * 0.1), Math.round(vp.h * 0.5), 500); await b.sleep(1000);
    const r1 = await ev(`document.querySelector('.sx-sw-row').scrollLeft`);
    check('真的手指往左滑：卡片輪播捲到下一張', r1 > r0 + 100, `${r0} → ${r1}`);
    check('小圓點跟著換（第 2 個亮）', (await ev(`[...document.querySelectorAll('.sx-sw-dots span')].findIndex(s => s.classList.contains('on'))`)) === 1);
    await shot('02-second-card');
    await ev(`document.querySelector('.sx-sw-row').scrollTo({ left: 0 })`); await b.sleep(800);
});

await step('往上甩卡片', async () => {
    const c = await rect('.sx-sw-card .sx-sw-body');
    await b.swipe(c.x, c.y, c.x, c.y - 220, 350); await b.sleep(1000);
    const left = await ev(`document.querySelectorAll('.sx-sw-card').length`);
    check('真的手指往上甩一張卡：移除', left === n - 1, `${n} → ${left}`);
});

await step('輕點卡片', async () => {
    const first = await ev(`JSON.parse(localStorage.getItem('sx_recents'))[0]`);
    const c = await rect('.sx-sw-card .sx-sw-body');
    await b.tap(c.x, c.y); await b.sleep(1800);
    const hash = await ev('location.hash');
    check('真的手指輕點卡片：進到那個 App、切換器關閉', hash === '#' + (first.last || first.path) && !(await ev(`!!document.querySelector('.sx-switcher')`)), `${hash} / 預期 ${first.last || first.path}`);
});

if (b.hold) await step('長按', async () => {
    const h2 = await rect('.sx-switch-handle');
    await b.hold(h2.x, h2.y, 1200); await b.sleep(1200);
    check('真的手指長按橫條 1.2 秒：切換器打開（放開後沒有被誤關）', await open());
    await shot('03-after-hold');
});

const errs = realErrors(b);
check('沒有 console 錯誤', errs.length === 0, JSON.stringify(errs.slice(-3)));
summary(); await b.close(); process.exit(0);
