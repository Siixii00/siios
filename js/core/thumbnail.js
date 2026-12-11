// 把畫面上一塊區域「簡化地」畫成小縮圖，給 App 切換器的卡片用。
// 這不是真的截圖（網頁沒有可靠的截圖方法，也不想依賴外部函式庫與網路）：只畫看得見的底色、圓角、同網域的圖片，
// 文字與圖示畫成一條一條的色塊（縮圖這麼小，字本來就看不清）。拿到的是一張像「模糊截圖」的 JPEG，離線也能用。
// 純函式（colorOf、gradientColor、rgba）不碰瀏覽器，可以在 Node 裡測試。
import { parseRgb } from './appearance.js';

const MAX_ELEMENTS = 2500; // 畫面再複雜也最多看這麼多個元素
const BUDGET_MS = 80;      // 最多花這麼久（手機上不能卡住畫面）

export function colorOf(css) { const c = parseRgb(css); return c && c.a > 0.02 ? c : null; }
// 漸層：取第一個色標
export function gradientColor(bgImage) { const m = String(bgImage || '').match(/rgba?\([^)]*\)/); return m ? colorOf(m[0]) : null; }
export const rgba = (c, k = 1) => `rgba(${c.r},${c.g},${c.b},${+(c.a * k).toFixed(3)})`;

function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

// 只畫「不會污染畫布」的圖片：同網域、data:、blob:；跨網域的圖畫了之後整張畫布就不能轉成圖片
const safeImage = img => {
    if (!img.complete || !img.naturalWidth) return false;
    const src = img.currentSrc || img.src || '';
    return /^(data:|blob:)/.test(src) || (() => { try { return new URL(src, location.href).origin === location.origin; } catch (_) { return false; } })();
};

function drawCover(ctx, img, x, y, w, h) {
    const ir = img.naturalWidth / img.naturalHeight, br = w / h;
    let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
    if (ir > br) { sw = sh * br; sx = (img.naturalWidth - sw) / 2; } else { sh = sw / br; sy = (img.naturalHeight - sh) / 2; }
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

const ICON_FONT = /Material Symbols|Font ?Awesome/i;

// root：要拍的元素（通常是 #app）。回傳 { url, filter }，畫不出來（太小、被污染）回傳 null
export function snapshot(root, { width = 220, quality = 0.7 } = {}) {
    const R = root.getBoundingClientRect();
    if (R.width < 50 || R.height < 50) return null;
    const k = width / R.width, W = Math.round(width), H = Math.max(1, Math.round(R.height * k));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    let base = null;
    for (let e = root; e && !base; e = e.parentElement) { const c = colorOf(getComputedStyle(e).backgroundColor); if (c && c.a > 0.9) base = c; }
    ctx.fillStyle = base ? rgba(base) : '#fff'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.scale(k, k); ctx.translate(-R.left, -R.top);
    ctx.beginPath(); ctx.rect(R.left, R.top, R.width, R.height); ctx.clip();

    const t0 = performance.now(); let n = 0;
    for (const el of root.querySelectorAll('*')) {
        if (++n > MAX_ELEMENTS || performance.now() - t0 > BUDGET_MS) break;
        if (el.ownerSVGElement) continue; // 圖示裡面的線條不另外畫
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1 || r.bottom < R.top || r.top > R.bottom || r.right < R.left || r.left > R.right) continue;
        const cs = getComputedStyle(el), op = +cs.opacity;
        if (cs.display === 'none' || cs.visibility === 'hidden' || op < 0.05) continue;

        const bg = colorOf(cs.backgroundColor) || gradientColor(cs.backgroundImage), radius = parseFloat(cs.borderTopLeftRadius) || 0;
        if (bg) { ctx.fillStyle = rgba(bg, op); roundRect(ctx, r.left, r.top, r.width, r.height, radius); ctx.fill(); }
        const bw = parseFloat(cs.borderTopWidth), bc = bw > 0 && cs.borderTopStyle !== 'none' && colorOf(cs.borderTopColor);
        if (bc && bw === parseFloat(cs.borderBottomWidth) && bw === parseFloat(cs.borderLeftWidth)) { ctx.strokeStyle = rgba(bc, op); ctx.lineWidth = Math.max(bw, 1 / k); roundRect(ctx, r.left, r.top, r.width, r.height, radius); ctx.stroke(); }

        const tag = el.tagName;
        if (tag === 'IMG') {
            if (safeImage(el)) { ctx.save(); roundRect(ctx, r.left, r.top, r.width, r.height, radius); ctx.clip(); try { drawCover(ctx, el, r.left, r.top, r.width, r.height); } catch (_) { /* 這張圖畫不了就算了 */ } ctx.restore(); }
            else { ctx.fillStyle = 'rgba(128,128,128,0.35)'; roundRect(ctx, r.left, r.top, r.width, r.height, radius); ctx.fill(); }
            continue;
        }
        if (tag === 'CANVAS') { try { ctx.drawImage(el, r.left, r.top, r.width, r.height); } catch (_) { /* 畫不了就算了 */ } continue; }
        if (tag === 'svg') { // 圖示：一塊淡色的方塊
            const c = colorOf(cs.color) || { r: 90, g: 90, b: 90, a: 1 }, s = Math.min(r.width, r.height);
            ctx.fillStyle = rgba(c, 0.4 * op); roundRect(ctx, r.left + (r.width - s) / 2, r.top + (r.height - s) / 2, s, s, s / 4); ctx.fill();
            continue;
        }
        // 文字：每一行畫成一條色塊（圖示字型畫成一個小方塊）
        const tc = colorOf(cs.color) || { r: 60, g: 60, b: 60, a: 1 }, icon = ICON_FONT.test(cs.fontFamily);
        for (const node of el.childNodes) {
            if (node.nodeType !== 3 || !node.nodeValue.trim()) continue;
            const range = document.createRange(); range.selectNodeContents(node);
            for (const t of range.getClientRects()) {
                if (t.width < 2 || t.height < 2) continue;
                const h = icon ? Math.min(t.width, t.height) * 0.8 : Math.max(2, t.height * 0.42), w = icon ? h : t.width;
                ctx.fillStyle = rgba(tc, (icon ? 0.5 : 0.55) * op);
                roundRect(ctx, t.left + (icon ? (t.width - w) / 2 : 0), t.top + (t.height - h) / 2, w, h, h / 2); ctx.fill();
            }
        }
    }
    ctx.restore();
    const f = getComputedStyle(root).filter;
    try { return { url: cv.toDataURL('image/jpeg', quality), filter: f && f !== 'none' ? f : '' }; } catch (_) { return null; } // 被污染的畫布取不出圖
}
