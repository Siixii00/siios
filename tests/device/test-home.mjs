// 主畫面（iOS／Android 皆可，UI=ios|android）：滑動換頁、每個圖示用觸控點進去（確認真的進得去、畫面不是「載入失敗」、有沒有返回的方法）、Dock、長按進編輯模式、✕ 隱藏與放回、小工具、拖曳換位置
import { launchPw, SP } from './pw-lib.mjs';
import { prepare, checker, realErrors } from './lib-studio.mjs';
const UI = process.env.UI || 'ios';
const b = await launchPw();
const { check, summary } = checker();
const J = JSON.stringify, ev = js => b.eval(js);
const HS = `(await import('/siios/js/homescreen.js')).default`;
const hs = expr => ev(`(async () => { const hs = ${HS}; return ${expr}; })()`);
const tapAt = async (x, y) => { await b.tap(x, y); await b.sleep(500); };
const rectOf = finder => ev(`(() => { const e = (${finder}); if (!e) return null; e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); const r = e.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const t = document.elementFromPoint(cx, cy); return { cx, cy, w: r.width, h: r.height, hit: !!t && (t === e || e.contains(t) || t.contains(e)), cover: t ? t.tagName + '.' + String(t.className).slice(0, 30) : '', text: (e.textContent || '').trim().slice(0, 16) }; })()`);
const goHome = async () => { await ev(`location.hash = '#/home'`); for (let i = 0; i < 24; i++) { if (await ev(`!!document.querySelector('.home-page .home-app-icon') && !document.getElementById('ob')`)) break; await b.sleep(250); } await b.sleep(400); };
const swipe = async dir => { const y = 300; const x0 = dir === 'left' ? 330 : 60, x1 = dir === 'left' ? 60 : 330; await b.page.mouse.move(x0, y); await b.page.mouse.down(); await b.page.mouse.move(x1, y, { steps: 10 }); await b.page.mouse.up(); await b.sleep(700); };
const BACK = `[...document.querySelectorAll('button, a, [role=button]')].filter(e => { const r = e.getBoundingClientRect(); const t = (e.textContent || '') + ' ' + (e.className || '') + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.title || ''); return r.width > 1 && r.height > 1 && r.top < 140 && r.left >= 0 && r.right <= innerWidth && ((r.left < 110 && /(chevron_left|arrow_back|‹|←|返回|back)/i.test(t)) || /^\s*(chevron_left\s*)?返回\s*$/.test(e.textContent || '')); })[0]`;

await prepare(b);
if (UI === 'android') await ev(`(async () => { const m = await import('/siios/js/core/appearance-dom.js'), a = await import('/siios/js/core/appearance.js'); await m.saveAppearance(a.normalize({ ...(await m.loadAppearance()), ui: 'android' })); })()`);
await b.sleep(1000);
await goHome();
const e0 = realErrors(b).length;
const total = await hs('hs.totalPages');
console.log('UI', UI, '主畫面頁數', total);
check('主畫面有多頁', total >= 2, 'pages=' + total);

// ── 滑動換頁 ──
await swipe('left'); check('向左滑：換到第 2 頁', (await hs('hs.currentPage')) === 1 && await ev(`document.querySelectorAll('.home-page-dot')[1].classList.contains('active')`), 'page=' + await hs('hs.currentPage'));
await swipe('right'); check('向右滑：回到第 1 頁', (await hs('hs.currentPage')) === 0);
await swipe('right'); check('第 1 頁再向右滑：不會跑掉', (await hs('hs.currentPage')) === 0);
for (let i = 0; i < total + 2; i++) await swipe('left');
check('一直向左滑：停在最後一頁', (await hs('hs.currentPage')) === total - 1, 'page=' + await hs('hs.currentPage'));
for (let i = 0; i < total; i++) await swipe('right');

// ── 每個圖示 ──
const results = [];
for (let p = 0; p < total; p++) {
    for (let i = 0; i < p; i++) await swipe('left');
    const cur = await hs('hs.currentPage'); if (cur !== p) { check(`滑到第 ${p + 1} 頁`, false, 'cur=' + cur); continue; }
    const n = await ev(`document.querySelectorAll('.home-page')[${p}].querySelectorAll('.home-app-icon').length`);
    console.log(`\n第 ${p + 1} 頁：${n} 個圖示`);
    for (let k = 0; k < n; k++) {
        await goHome();
        const cp = await hs('hs.currentPage'); if (cp !== p) { for (let i = 0; i < cp; i++) await swipe('right'); for (let i = 0; i < p; i++) await swipe('left'); }
        const r = await rectOf(`document.querySelectorAll('.home-page')[${p}].querySelectorAll('.home-app-icon')[${k}]`);
        if (!r) { results.push({ p, k, err: '找不到圖示' }); continue; }
        const label = r.text; const log0 = b.logs.length;
        if (!r.hit) { results.push({ p, k, label, err: '被 ' + r.cover + ' 蓋住' }); continue; }
        await tapAt(r.cx, r.cy); await b.sleep(1300);
        const st = await ev(`({ hash: location.hash, app: document.body.dataset.app || '', failed: /載入失敗/.test(document.body.innerText), len: (document.getElementById('app')?.innerText || '').trim().length, modal: !!document.querySelector('.modal, [class*=modal]') })`);
        const errs = b.logs.slice(log0).filter(l => (l.type === 'error' && !/ERR_|Failed to load resource|tailwind|SW\]|favicon/.test(l.text)) || /^PAGEERROR/.test(l.text)).map(l => l.text.slice(0, 120));
        const rec = { p, k, label, hash: st.hash, app: st.app, failed: st.failed, len: st.len, errs };
        if (st.hash === '#/home') rec.err = '點了沒有進入任何頁面';
        else if (st.failed) rec.err = '載入失敗';
        else if (st.len < 5 && !/^#\/(smart-painter|touch|arcade|match-3|bubbles|farm|dating|stay)/.test(st.hash)) rec.err = '頁面幾乎空白（len=' + st.len + '）';
        // 有沒有返回的方法
        let back = await rectOf(BACK); for (let w = 0; w < 10 && !(back && back.hit); w++) { await b.sleep(300); back = await rectOf(BACK); }
        if (back && back.hit) { await tapAt(back.cx, back.cy); await b.sleep(900); rec.back = (await ev(`location.hash`)) !== st.hash ? 'ok' : '點了沒離開'; }
        else rec.back = UI === 'android' ? 'nav(android)' : '沒有返回按鈕';
        results.push(rec);
        console.log(`  ${rec.err ? '✗' : '✓'} ${label.padEnd(10)} → ${st.hash} ${rec.err || ''} 返回：${rec.back}${errs.length ? ' ⚠ ' + errs[0] : ''}`);
    }
    await goHome();
    const cp = await hs('hs.currentPage'); for (let i = 0; i < cp; i++) await swipe('right');
}
const bad = results.filter(r => r.err), noback = results.filter(r => r.back === '沒有返回按鈕' || r.back === '點了沒離開'), errs = results.filter(r => r.errs?.length);
check(`所有 ${results.length} 個主畫面圖示都點得進去且頁面有內容`, bad.length === 0, J(bad.map(r => r.label + ':' + r.err)));
check('進入每個 App 後都有返回主畫面的方法（返回按鈕）', noback.length === 0, J(noback.map(r => r.label + ':' + r.back)));
check('進入每個 App 的過程沒有 console 錯誤', errs.length === 0, J(errs.map(r => r.label + ':' + r.errs[0])));

// ── Dock ──
await goHome();
const nd = await ev(`document.querySelectorAll('.home-dock-icon').length`);
check('有 Dock 圖示', nd >= 1, 'n=' + nd);
for (let k = 0; k < nd; k++) {
    await goHome();
    const r = await rectOf(`document.querySelectorAll('.home-dock-icon')[${k}]`); await tapAt(r.cx, r.cy); await b.sleep(1200);
    const h = await ev(`location.hash`); check(`Dock 第 ${k + 1} 個（${r.text}）：點進去`, r.hit && h !== '#/home', h + (r.hit ? '' : ' 被蓋住:' + r.cover));
}
await goHome();

// ── 編輯模式 ──
const first = await rectOf(`document.querySelectorAll('.home-page')[0].querySelector('.home-app-icon')`);
await b.page.mouse.move(first.cx, first.cy); await b.page.mouse.down(); await b.sleep(1100); await b.page.mouse.up(); await b.sleep(600);
check('長按圖示：進入編輯模式（出現「完成」）', (await hs('hs.editing')) === true && await ev(`!!document.querySelector('.home-edit-done')`));
await b.shot(`${SP}/shots/home-${UI}-edit.jpg`, { format: 'jpeg', quality: 55 });
const before = await ev(`[...document.querySelectorAll('.home-page')[0].querySelectorAll('.home-app-icon')].map(e => e.querySelector('.home-app-label')?.textContent.trim() || e.textContent.trim())`);
const x1 = await rectOf(`document.querySelector('.home-page .home-icon-x')`);
if (x1) { await tapAt(x1.cx, x1.cy); await b.sleep(500); }
const after = await ev(`[...document.querySelectorAll('.home-page')[0].querySelectorAll('.home-app-icon')].map(e => e.querySelector('.home-app-label')?.textContent.trim() || e.textContent.trim())`);
check('編輯模式點 ✕：圖示被隱藏、托盤出現「＋ 名稱」', !!x1 && after.length < before.length + 1 && !after.includes(before[0]) && await ev(`!!document.querySelector('.home-tray-chip')`), `${before[0]}｜前 ${before.length} 後 ${after.length}`);
const chip = await rectOf(`[...document.querySelectorAll('.home-tray-chip')].find(e => e.textContent.includes(${J(before[0])}))`);
if (chip) { await tapAt(chip.cx, chip.cy); await b.sleep(600); }
const restored = await ev(`[...document.querySelectorAll('.home-page .home-app-icon')].map(e => e.querySelector('.home-app-label')?.textContent.trim() || e.textContent.trim()).includes(${J(before[0])})`);
check('點托盤的「＋ 名稱」：圖示放回主畫面', !!chip && restored, chip ? '' : '找不到托盤按鈕');
// 小工具
const wchip = await rectOf(`[...document.querySelectorAll('.home-tray-chip')].find(e => /^＋ /.test(e.textContent) && !${J(before)}.some(n => e.textContent.includes(n)))`);
if (wchip) { const w0 = await ev(`document.querySelectorAll('.home-widget, [class*=hw-card], .hw-card').length`); await tapAt(wchip.cx, wchip.cy); await b.sleep(700); const w1 = await ev(`document.querySelectorAll('.home-widget, [class*=hw-card], .hw-card').length`); check(`點托盤的小工具「${wchip.text}」：加到主畫面`, w1 > w0, `${w0}→${w1}`); }
else console.log('  （這個狀態沒有可加的小工具 chip）');
// 拖曳換位置（滑鼠拖）
const order0 = await ev(`[...document.querySelectorAll('.home-page')[0].querySelectorAll('.home-app-icon')].map(e => e.querySelector('.home-app-label')?.textContent.trim() || e.textContent.trim())`);
const ia = await rectOf(`document.querySelectorAll('.home-page')[0].querySelectorAll('.home-app-icon')[0]`), ib = await rectOf(`document.querySelectorAll('.home-page')[0].querySelectorAll('.home-app-icon')[2]`);
await b.page.mouse.move(ia.cx, ia.cy); await b.page.mouse.down(); await b.page.mouse.move(ia.cx + 20, ia.cy + 10, { steps: 3 }); await b.page.mouse.move(ib.cx, ib.cy, { steps: 12 }); await b.sleep(300); await b.page.mouse.up(); await b.sleep(800);
const order1 = await ev(`[...document.querySelectorAll('.home-page')[0].querySelectorAll('.home-app-icon')].map(e => e.querySelector('.home-app-label')?.textContent.trim() || e.textContent.trim())`);
check('編輯模式拖曳圖示：順序改變', J(order0) !== J(order1), J(order0.slice(0, 4)) + ' → ' + J(order1.slice(0, 4)));
const done = await rectOf(`document.querySelector('.home-edit-done')`); await tapAt(done.cx, done.cy);
check('點「完成」：離開編輯模式', (await hs('hs.editing')) === false && await ev(`!document.querySelector('.home-edit-done') || getComputedStyle(document.querySelector('.home-edit-done')).display === 'none' || document.querySelector('.home-edit-done').getBoundingClientRect().width === 0`));
await b.sleep(400);
const e1 = realErrors(b).slice(e0); check('主畫面測試沒有 console 錯誤', e1.length === 0, J(e1.slice(-3)));
summary(); await b.close();
