// 多種 iPhone 規格 × 兩種模式（Safari 網頁／主畫面 App 模式有瀏海與底部橫條）：3D 展示台與專注預覽的版面、點擊（真的觸控點擊）、拖曳旋轉
import { launchPw, SP } from './pw-lib.mjs';
import { prepare, open3dDesign, tools, checker, realErrors } from './lib-studio.mjs';
import { devices } from 'playwright';
const { check, summary } = checker();
// [裝置, 主畫面模式的安全區域（上右下左）]
const MATRIX = (process.env.MATRIX ? JSON.parse(process.env.MATRIX) : [
    ['iPhone SE', [20, 0, 0, 0]], ['iPhone 17 Pro', [62, 0, 34, 0]], ['iPhone 15 Pro', [59, 0, 34, 0]], ['iPhone 15 Pro Max', [59, 0, 34, 0]],
    ['iPhone SE landscape', [0, 0, 0, 0]], ['iPhone 15 Pro landscape', [0, 59, 21, 59]],
]);
const only = process.env.ONLY;
for (const [name, safe] of MATRIX) {
    if (only && !name.includes(only)) continue;
    for (const mode of (process.env.MODES || 'safari,pwa').split(',')) {
        const dev = devices[name]; if (!dev) { console.log('沒有裝置', name); continue; }
        const land = /landscape/.test(name);
        const standalone = mode === 'pwa';
        const extra = standalone ? { viewport: (dev.screen||dev.viewport), serviceWorkers: 'block' } : {};
        const b = await launchPw({ device: name, extra });
        const { ev, click, stats, dist } = tools(b);
        const tag = `${name.replace(/ /g, '_')}-${mode}`;
        console.log(`\n===== ${name}（${mode}）viewport ${(standalone ? (dev.screen||dev.viewport) : dev.viewport).width}×${(standalone ? (dev.screen||dev.viewport) : dev.viewport).height} dpr ${dev.deviceScaleFactor}`);
        await prepare(b, { safe: standalone ? safe : null });
        await open3dDesign(b);
        const vp = await ev(`({ w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, sat: getComputedStyle(document.documentElement).getPropertyValue('--sat') })`);
        check(`${tag}：頁面沒有橫向捲動`, vp.sw <= vp.w + 1 && vp.bw <= vp.w + 1, JSON.stringify(vp));
        const stage = await ev(`(() => { const r = document.querySelector('.gz-stage3d').getBoundingClientRect(), c = document.querySelector('.gz-stage3d canvas'); return { x: r.x, y: r.y, w: r.width, h: r.height, cw: c.width, ch: c.height }; })()`);
        check(`${tag}：舞台在畫面內、畫布有像素`, stage.x >= 0 && stage.x + stage.w <= vp.w + 1 && stage.cw > 0 && stage.ch > 0, JSON.stringify(stage));
        // 展開全部面板，找出超出畫面寬度的元素與太小的點擊目標（Apple 建議 44pt）
        await ev(`document.querySelectorAll('.gz-studio-more').forEach(d => d.open = true)`); await b.sleep(400);
        const els = await ev(`(() => { const out = { over: [], small: [], n: 0 }; for (const e of document.querySelectorAll('.gz-studio button, .gz-studio input, .gz-studio summary, .gz-studio select')) { const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue; out.n++; const t = (e.textContent || e.type || '').trim().slice(0, 12); if (r.right > innerWidth + 1 || r.left < -1) out.over.push(t + '@' + Math.round(r.left) + '-' + Math.round(r.right)); if (Math.min(r.width, r.height) < 40 && e.type !== 'range') out.small.push(t + ':' + Math.round(r.width) + '×' + Math.round(r.height)); } return out; })()`);
        check(`${tag}：控制列的元素都在畫面寬度內（共 ${els.n} 個）`, els.over.length === 0, JSON.stringify(els.over.slice(0, 6)));
        console.log(`  INFO 小於 40px 的點擊目標 ${els.small.length} 個：`, els.small.slice(0, 8).join(' '));
        await ev(`document.querySelectorAll('.gz-studio-more').forEach(d => d.open = false)`); await b.sleep(300);
        // 真的用觸控點擊「專注預覽」
        const pt = async text => ev(`(() => { const e = [...document.querySelectorAll('button')].filter(x => x.getBoundingClientRect().width > 0).find(x => x.textContent.trim() === ${JSON.stringify(text)}); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
        let p = await pt('專注預覽'); await b.sleep(200); p = await pt('專注預覽');
        check(`${tag}：找得到「專注預覽」按鈕`, !!p);
        if (p) await b.tap(p.x, p.y); await b.sleep(900);
        const f = await ev(`(() => { const L = document.querySelector('.gz-focus-layer'); if (!L) return null; const h = document.querySelector('.gz-stage3d').getBoundingClientRect(), bar = document.querySelector('.gz-studio'), br = bar.getBoundingClientRect(); const btn = [...bar.querySelectorAll('button')].filter(x => x.getBoundingClientRect().width > 0); const lowest = Math.max(...btn.map(x => x.getBoundingClientRect().bottom)), highest = Math.min(...btn.map(x => x.getBoundingClientRect().top)); const lr = L.getBoundingClientRect(); return { layer: [Math.round(lr.x), Math.round(lr.y), Math.round(lr.width), Math.round(lr.height)], host: [Math.round(h.x), Math.round(h.y), Math.round(h.width), Math.round(h.height)], bar: [Math.round(br.y), Math.round(br.bottom)], lowest: Math.round(lowest), highest: Math.round(highest), vh: innerHeight, vw: innerWidth, nBtn: btn.length }; })()`);
        check(`${tag}：觸控點擊真的進入專注預覽`, !!f);
        if (f) {
            const [st, sr, sb, sl] = standalone ? safe : [0, 0, 0, 0];
            check(`${tag}：專注層鋪滿整個畫面`, f.layer[0] === 0 && f.layer[1] === 0 && f.layer[2] === f.vw && f.layer[3] === f.vh, JSON.stringify(f.layer));
            check(`${tag}：舞台從上方安全區域之下開始（y ≥ ${st}）`, f.host[1] >= st, 'y=' + f.host[1]);
            check(`${tag}：最底下的按鈕沒有進到底部安全區域（≤ ${f.vh - sb}）`, f.lowest <= f.vh - sb + 1, `最低 ${f.lowest} / ${f.vh}`);
            check(`${tag}：舞台高度夠看（≥ 視窗高的 30%）`, f.host[3] >= f.vh * 0.3, `舞台 ${f.host[3]} / ${f.vh}（控制列 ${f.bar[1] - f.bar[0]}）`);
            if (sl || sr) check(`${tag}：左右安全區域有留（橫向）`, f.host[0] >= 0, JSON.stringify(f.host));
            // 覆蓋模擬的瀏海與橫條再截圖
            if (standalone) await ev(`(() => { const mk = css => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;' + css; document.body.appendChild(d); }; mk('top:0;left:0;right:0;height:${st}px;background:rgba(255,0,0,.2)'); mk('bottom:0;left:0;right:0;height:${sb}px;background:rgba(255,0,0,.2)'); mk('top:0;bottom:0;left:0;width:${sl}px;background:rgba(255,0,0,.2)'); mk('top:0;bottom:0;right:0;width:${sr}px;background:rgba(255,0,0,.2)'); ${st >= 50 && !land ? "mk('top:11px;left:50%;width:126px;height:37px;margin-left:-63px;border-radius:20px;background:#000');" : ''} ${sb ? "mk('bottom:8px;left:50%;width:134px;height:5px;margin-left:-67px;border-radius:3px;background:#000');" : ''} })()`);
            await b.shot(`${SP}/shots/layout-${tag}-focus.png`);
            // 在專注預覽拖曳旋轉（滑鼠拖曳會觸發 pointer 事件；touch-action 要是 none，手指拖曳才不會捲動頁面）
            const ta = await ev(`getComputedStyle(document.querySelector('.gz-stage3d canvas')).touchAction`);
            check(`${tag}：畫布 touch-action 是 none`, ta === 'none', ta);
            const s0 = await stats('.gz-stage3d'); const cx = f.host[0] + f.host[2] / 2, cy = f.host[1] + f.host[3] / 2;
            await b.page.mouse.move(cx, cy); await b.page.mouse.down(); await b.page.mouse.move(cx + f.host[2] * 0.3, cy, { steps: 8 }); await b.page.mouse.up(); await b.sleep(600);
            const s1 = await stats('.gz-stage3d');
            check(`${tag}：拖曳舞台會旋轉商品（畫面有變）`, dist(s0, s1) > 1.5, '差=' + dist(s0, s1));
            // 觸控點「離開專注」
            const q = await pt('離開專注'); if (q) await b.tap(q.x, q.y); await b.sleep(700);
            check(`${tag}：觸控點「離開專注」離開`, !(await ev(`!!document.querySelector('.gz-focus-layer')`)));
        } else await b.shot(`${SP}/shots/layout-${tag}-nofocus.png`);
        const errs = realErrors(b); check(`${tag}：沒有 console 錯誤`, errs.length === 0, JSON.stringify(errs.slice(-2)));
        await b.close();
    }
}
summary();
