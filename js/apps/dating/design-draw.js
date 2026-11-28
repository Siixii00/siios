// 妝容與飾品的繪圖（canvas）：平面預覽、3D 貼圖共用。只在瀏覽器裡用；版面與選項的規則在 design-specs.js。
import { seeded } from './nails.js';
import { METALS } from './design-specs.js';

const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const dot = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
const heart = (ctx, cx, cy, r) => { ctx.beginPath(); ctx.moveTo(cx, cy + r * 0.9); ctx.bezierCurveTo(cx - r * 1.4, cy, cx - r * 0.6, cy - r * 1.1, cx, cy - r * 0.35); ctx.bezierCurveTo(cx + r * 0.6, cy - r * 1.1, cx + r * 1.4, cy, cx, cy + r * 0.9); ctx.fill(); };
const sparkle = (ctx, x, y, r) => { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill(); };

// 畫一張臉。o：cx, cy, w, h（臉的範圍）、v（妝容的值）、skin、eye（瞳色）、hair、oval（是否畫臉型與頭髮；3D 貼圖不用）
export function drawFace(ctx, { cx, cy, w, h, v, skin = '#f3cfae', eye = '#6b4a2f', hair = '#5a3b2a', oval = true }) {
    const rng = seeded(7);
    ctx.save();
    if (oval) {
        ctx.fillStyle = hair; ctx.beginPath(); ctx.ellipse(cx, cy - 0.04 * h, 0.55 * w, 0.58 * h, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(cx, cy + 0.02 * h, 0.46 * w, 0.5 * h, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = hair; ctx.beginPath(); ctx.ellipse(cx, cy - 0.42 * h, 0.48 * w, 0.2 * h, 0, Math.PI, Math.PI * 2); ctx.fill();
    }
    const eyes = [-1, 1].map(s => ({ s, x: cx + s * 0.19 * w, y: cy - 0.04 * h }));
    // 底妝
    if (v.base === 2 || v.base === 3) { // 水光、透亮：額頭、鼻樑、臉頰上方的光
        ctx.fillStyle = `rgba(255,255,255,${v.base === 2 ? 0.28 : 0.14})`;
        for (const [x, y, rx, ry] of [[cx, cy - 0.3 * h, 0.14 * w, 0.06 * h], [cx, cy + 0.06 * h, 0.03 * w, 0.1 * h], [cx - 0.27 * w, cy + 0.08 * h, 0.08 * w, 0.04 * h], [cx + 0.27 * w, cy + 0.08 * h, 0.08 * w, 0.04 * h]]) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); }
    }
    if (v.base === 1) { ctx.fillStyle = 'rgba(120,100,90,.06)'; ctx.fillRect(cx - 0.5 * w, cy - 0.5 * h, w, h); }
    // 腮紅
    if (v.blush > 0) for (const s of [-1, 1]) {
        const bx = cx + s * 0.29 * w, by = cy + 0.14 * h;
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, 0.13 * w);
        g.addColorStop(0, rgba(v.blushColor, v.blush === 3 ? 0.55 : 0.7)); g.addColorStop(1, rgba(v.blushColor, 0));
        ctx.fillStyle = g; ctx.save(); ctx.translate(bx, by);
        if (v.blush === 2) ctx.rotate(-s * 0.5), ctx.scale(1.6, 0.7); else if (v.blush === 3) ctx.scale(1.4, 0.9);
        ctx.translate(-bx, -by); ctx.beginPath(); ctx.arc(bx, by, 0.13 * w, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    if (v.blush === 3) { ctx.fillStyle = rgba(v.blushColor, 0.3); ctx.beginPath(); ctx.ellipse(cx, cy + 0.07 * h, 0.07 * w, 0.03 * h, 0, 0, Math.PI * 2); ctx.fill(); }
    // 眼影
    if (v.eyeshadow > 0) for (const e of eyes) {
        const sy = e.y - 0.05 * h, rx = (v.eyeshadow === 4 ? 0.15 : 0.125) * w, ry = (v.eyeshadow === 4 ? 0.1 : 0.075) * h;
        if (v.eyeshadow === 2) { const g = ctx.createLinearGradient(e.x, e.y, e.x, e.y - 0.15 * h); g.addColorStop(0, rgba(v.shadowColor, 0.85)); g.addColorStop(1, rgba(v.shadowColor, 0)); ctx.fillStyle = g; }
        else ctx.fillStyle = rgba(v.shadowColor, v.eyeshadow === 4 ? 0.7 : 0.55);
        ctx.beginPath(); ctx.ellipse(e.x, sy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
        if (v.eyeshadow === 4) { ctx.beginPath(); ctx.ellipse(e.x + e.s * 0.07 * w, e.y + 0.045 * h, 0.08 * w, 0.035 * h, 0, 0, Math.PI * 2); ctx.fill(); }
        if (v.eyeshadow === 3) for (let i = 0; i < 16; i++) { ctx.fillStyle = rng() > 0.5 ? '#fff6d8' : '#e6c15a'; sparkle(ctx, e.x + (rng() - 0.5) * 2 * rx * 0.85, sy + (rng() - 0.5) * 2 * ry * 0.8, 0.007 * w + rng() * 0.008 * w); }
    }
    // 眼睛
    for (const e of eyes) {
        ctx.fillStyle = '#fffaf5'; ctx.beginPath(); ctx.ellipse(e.x, e.y, 0.085 * w, 0.06 * h, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = eye; dot(ctx, e.x, e.y, 0.052 * w);
        ctx.fillStyle = '#1f1618'; dot(ctx, e.x, e.y, 0.028 * w);
        ctx.fillStyle = '#ffffff'; dot(ctx, e.x - 0.015 * w, e.y - 0.015 * w, 0.011 * w);
    }
    // 眼線
    if (v.eyeliner > 0) for (const e of eyes) {
        ctx.strokeStyle = v.eyeliner === 4 ? (v.eyeshadow > 0 ? v.shadowColor : '#4a5a9a') : '#241a1c';
        ctx.lineWidth = (v.eyeliner === 1 ? 0.008 : 0.013) * w; ctx.lineCap = 'round';
        const ix = e.x - e.s * 0.092 * w, ox = e.x + e.s * 0.092 * w;
        ctx.beginPath(); ctx.moveTo(ix, e.y + 0.005 * h); ctx.quadraticCurveTo(e.x, e.y - 0.1 * h, ox, e.y);
        if (v.eyeliner === 2) ctx.lineTo(ox + e.s * 0.06 * w, e.y - 0.05 * h);
        if (v.eyeliner === 3) ctx.lineTo(ox + e.s * 0.035 * w, e.y + 0.05 * h);
        ctx.stroke();
    }
    // 睫毛
    for (const e of eyes) {
        ctx.strokeStyle = '#241a1c'; ctx.lineCap = 'round';
        const n = v.lashes === 1 ? 9 : v.lashes === 2 ? 7 : v.lashes === 3 ? 3 : 5, len = (v.lashes === 1 ? 0.045 : 0.03) * w;
        ctx.lineWidth = (v.lashes === 1 ? 0.007 : 0.005) * w;
        for (let i = 0; i < n; i++) { const t = i / (n - 1), x = e.x + e.s * (-0.085 + t * 0.17) * w, y = e.y - Math.sin(t * Math.PI) * 0.055 * h; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + e.s * (t - 0.4) * 0.025 * w, y - len * 0.7, x + e.s * (t - 0.1) * 0.06 * w, y - len); ctx.stroke(); }
        if (v.lashes === 2 || v.lashes === 3) for (let i = 0; i < 5; i++) { const t = i / 4, x = e.x + e.s * (-0.07 + t * 0.14) * w, y = e.y + Math.sin(t * Math.PI) * 0.045 * h; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 0.026 * w); ctx.stroke(); }
    }
    // 眉毛
    ctx.strokeStyle = '#4a3a32'; ctx.lineCap = 'round';
    for (const e of eyes) {
        ctx.lineWidth = (v.brows === 3 ? 0.008 : 0.016) * w;
        const by = e.y - 0.17 * h, x0 = e.x - 0.11 * w, x1 = e.x + 0.11 * w;
        ctx.beginPath();
        if (v.brows === 1) { ctx.moveTo(x0, by); ctx.lineTo(x1, by); }
        else if (v.brows === 2) { ctx.moveTo(e.s < 0 ? x0 : x1, by + 0.02 * h); ctx.lineTo(e.s < 0 ? x1 : x0, by - 0.035 * h); }
        else { ctx.moveTo(x0, by + 0.015 * h); ctx.quadraticCurveTo(e.x, by - 0.04 * h, x1, by + 0.015 * h); }
        ctx.stroke();
    }
    // 鼻
    ctx.strokeStyle = 'rgba(160,100,80,.4)'; ctx.lineWidth = 0.008 * w; ctx.beginPath(); ctx.moveTo(cx - 0.025 * w, cy + 0.13 * h); ctx.quadraticCurveTo(cx, cy + 0.15 * h, cx + 0.025 * w, cy + 0.13 * h); ctx.stroke();
    // 唇
    const my = cy + 0.29 * h, lw = 0.16 * w, lh = 0.05 * h;
    ctx.beginPath(); ctx.moveTo(cx - lw, my); ctx.quadraticCurveTo(cx - lw * 0.5, my - lh * 1.3, cx, my - lh * 0.55); ctx.quadraticCurveTo(cx + lw * 0.5, my - lh * 1.3, cx + lw, my); ctx.quadraticCurveTo(cx, my + lh * 2.4, cx - lw, my); ctx.closePath();
    if (v.lips === 0) ctx.fillStyle = 'rgba(205,120,120,.45)';
    else if (v.lips === 2) { const g = ctx.createRadialGradient(cx, my + lh * 0.3, 0, cx, my + lh * 0.3, lw); g.addColorStop(0, rgba(v.lipColor, 0.95)); g.addColorStop(1, rgba(v.lipColor, 0.15)); ctx.fillStyle = g; }
    else if (v.lips === 3) { const g = ctx.createLinearGradient(cx - lw, my, cx + lw, my); g.addColorStop(0, rgba(v.lipColor, 0.25)); g.addColorStop(0.5, rgba(v.lipColor, 0.95)); g.addColorStop(1, rgba(v.lipColor, 0.25)); ctx.fillStyle = g; }
    else ctx.fillStyle = v.lips === 4 ? rgba(v.lipColor, 1) : rgba(v.lipColor, 0.92);
    ctx.fill();
    if (v.lips === 5) { ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.ellipse(cx, my + lh * 0.9, lw * 0.35, lh * 0.35, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = 'rgba(120,50,60,.35)'; ctx.lineWidth = 0.006 * w; ctx.beginPath(); ctx.moveTo(cx - lw, my); ctx.quadraticCurveTo(cx, my + lh * 0.5, cx + lw, my); ctx.stroke();
    // 點綴
    if (v.extras === 1) { ctx.fillStyle = 'rgba(150,100,70,.5)'; for (let i = 0; i < 22; i++) { const s = rng() > 0.5 ? 1 : -1; dot(ctx, cx + s * (0.04 + rng() * 0.26) * w, cy + 0.05 * h + rng() * 0.14 * h, 0.004 * w + rng() * 0.004 * w); } }
    if (v.extras === 2) for (let i = 0; i < 14; i++) { ctx.fillStyle = rng() > 0.5 ? '#fff6d8' : '#f2c3e0'; const s = rng() > 0.5 ? 1 : -1; sparkle(ctx, cx + s * (0.2 + rng() * 0.2) * w, cy + (rng() - 0.4) * 0.3 * h, 0.012 * w + rng() * 0.014 * w); }
    if (v.extras === 3) { ctx.fillStyle = rgba(v.lipColor || '#c8365a', 0.9); heart(ctx, cx - 0.33 * w, cy + 0.14 * h, 0.03 * w); }
    if (v.extras === 4) { ctx.fillStyle = '#5a3a3a'; dot(ctx, cx + 0.2 * w, cy + 0.055 * h, 0.007 * w); }
    ctx.restore();
}

// ───── 飾品的 2D 圖示 ─────
function metalGrad(ctx, x0, y0, x1, y1, hex) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    const n = parseInt(hex.slice(1), 16), c = (k, t) => Math.round(((n >> k) & 255) * (1 - t) + 255 * t);
    const shade = t => `rgb(${c(16, t)},${c(8, t)},${c(0, t)})`;
    g.addColorStop(0, shade(0.5)); g.addColorStop(0.35, shade(0)); g.addColorStop(0.6, shade(0.35)); g.addColorStop(1, `rgb(${(n >> 16) * 0.6 | 0},${((n >> 8) & 255) * 0.6 | 0},${(n & 255) * 0.6 | 0})`);
    return g;
}

// 寶石：stone 0 無、1 圓鑽、2 心形、3 方鑽、4 梨形、5 珍珠、6 圓潤寶石
export function drawGem(ctx, x, y, r, stone, hex) {
    if (!stone) return;
    ctx.save(); ctx.translate(x, y);
    if (stone === 5) { const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#d9d2c6'); ctx.fillStyle = g; dot(ctx, 0, 0, r); ctx.restore(); return; }
    ctx.fillStyle = hex; ctx.beginPath();
    if (stone === 1) { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); }
    else if (stone === 2) { ctx.moveTo(0, r); ctx.bezierCurveTo(-r * 1.5, -r * 0.1, -r * 0.7, -r * 1.2, 0, -r * 0.4); ctx.bezierCurveTo(r * 0.7, -r * 1.2, r * 1.5, -r * 0.1, 0, r); }
    else if (stone === 3) { ctx.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7); }
    else if (stone === 4) { ctx.moveTo(0, -r * 1.1); ctx.bezierCurveTo(r * 1.1, r * 0.2, r * 0.9, r * 1.1, 0, r * 1.1); ctx.bezierCurveTo(-r * 0.9, r * 1.1, -r * 1.1, r * 0.2, 0, -r * 1.1); }
    else { ctx.ellipse(0, 0, r, r * 0.8, 0, 0, Math.PI * 2); }
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(1, r * 0.07);
    if (stone === 1 || stone === 3) { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); ctx.lineTo(-Math.cos(a) * r * 0.9, -Math.sin(a) * r * 0.9); ctx.stroke(); } }
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.4, r * 0.2, r * 0.12, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
}

export function drawJewelry(canvas, v) {
    const W = canvas.clientWidth || 300, H = 240, dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); canvas.style.height = H + 'px';
    const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);
    const metal = METALS[v.metal].hex, cx = W / 2, cy = H / 2, r = [10, 15, 21][v.size] || 15;
    const line = (w, x0, y0, x1, y1) => { ctx.strokeStyle = metalGrad(ctx, x0, y0, x1, y1, metal); ctx.lineWidth = w; ctx.lineCap = 'round'; };
    const claws = (x, y, rr) => { if (!v.stone) return; ctx.fillStyle = metalGrad(ctx, x - rr, y - rr, x + rr, y + rr, metal); for (const a of [-2.4, -0.7, 0.7, 2.4]) dot(ctx, x + Math.cos(a) * (rr + 3), y + Math.sin(a) * (rr + 3), 3); };
    const t = v.type;
    if (t === 0) { // 戒指：斜著看的圈圈，石頭在上面
        const rx = 62, ry = 50;
        if (v.style === 1) { line(26, cx - rx, cy, cx + rx, cy); ctx.beginPath(); ctx.ellipse(cx, cy + 14, rx, ry, 0, 0.1, Math.PI - 0.1); ctx.stroke(); }
        else if (v.style === 2) { for (const d of [-8, 8]) { line(6, cx - rx, cy, cx + rx, cy); ctx.beginPath(); ctx.ellipse(cx, cy + 14 + d, rx, ry, 0, 0.1, Math.PI - 0.1); ctx.stroke(); } }
        else if (v.style === 3) { line(11, cx - rx, cy, cx + rx, cy); ctx.beginPath(); ctx.ellipse(cx, cy + 14, rx, ry, 0, 0.1, Math.PI - 0.1); ctx.stroke(); ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 2; for (let a = 0.25; a < Math.PI - 0.2; a += 0.17) { const px = cx + Math.cos(a) * rx, py = cy + 14 + Math.sin(a) * ry; ctx.beginPath(); ctx.moveTo(px - 4, py - 6); ctx.lineTo(px + 4, py + 6); ctx.stroke(); } }
        else { line(11, cx - rx, cy, cx + rx, cy); ctx.beginPath(); ctx.ellipse(cx, cy + 14, rx, ry, 0, 0.1, Math.PI - 0.1); ctx.stroke(); }
        claws(cx, cy - 34, r); drawGem(ctx, cx, cy - 34, r, v.stone, v.stoneColor);
    } else if (t === 1) { // 耳環
        const x = cx, y = cy - 50;
        line(5, x, y, x, y + 20); ctx.beginPath(); ctx.arc(x, y + 10, 10, Math.PI, Math.PI * 2); ctx.stroke();
        if (v.style === 0) { drawGem(ctx, x, y + 28, r, v.stone || 1, v.stoneColor); if (!v.stone) { ctx.fillStyle = metalGrad(ctx, x - 9, y + 19, x + 9, y + 37, metal); dot(ctx, x, y + 28, 9); } }
        else if (v.style === 1) { line(3, x, y + 20, x, y + 70); ctx.beginPath(); ctx.moveTo(x, y + 20); ctx.lineTo(x, y + 70); ctx.stroke(); drawGem(ctx, x, y + 90, r * 1.1, v.stone || 4, v.stoneColor); }
        else { const rr = v.style === 2 ? 40 : 20; line(v.style === 2 ? 6 : 8, x - rr, y, x + rr, y + 2 * rr); ctx.beginPath(); ctx.arc(x, y + 20 + rr, rr, 0, Math.PI * 2); ctx.stroke(); drawGem(ctx, x, y + 20 + rr * 2, r * 0.6, v.stone, v.stoneColor); }
    } else if (t === 2) { // 項鍊：垂下來的鏈子
        const pts = i => { const u = i / 40; return [28 + u * (W - 56), 28 + Math.sin(u * Math.PI) * 120]; };
        if (v.style === 2) { for (let i = 0; i <= 28; i++) { const u = i / 28, x = 28 + u * (W - 56), y = 28 + Math.sin(u * Math.PI) * 120; const g = ctx.createRadialGradient(x - 2, y - 2, 0, x, y, 7); g.addColorStop(0, '#fff'); g.addColorStop(1, '#d9d2c6'); ctx.fillStyle = g; dot(ctx, x, y, 6.5); } }
        else { line(v.style === 1 ? 7 : 3, 0, 0, W, H); ctx.beginPath(); for (let i = 0; i <= 40; i++) { const [x, y] = pts(i); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); if (v.style === 1) { ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 7]); ctx.stroke(); ctx.setLineDash([]); } }
        const [px, py] = pts(20); line(3, px, py, px, py + 18); ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py + 16); ctx.stroke();
        claws(px, py + 16 + r, r); drawGem(ctx, px, py + 16 + r, v.style === 3 ? r * 1.25 : r, v.stone, v.stoneColor);
    } else { // 手鍊：一圈
        const rx = 78, ry = 38;
        if (v.style === 1) { line(20, cx - rx, cy, cx + rx, cy); ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke(); }
        else if (v.style === 2) { for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry; ctx.fillStyle = metalGrad(ctx, x - 7, y - 7, x + 7, y + 7, metal); dot(ctx, x, y, 7); } }
        else { line(v.style === 3 ? 7 : 3, cx - rx, cy, cx + rx, cy); ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke(); if (v.style === 3) { ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 6]); ctx.stroke(); ctx.setLineDash([]); } }
        drawGem(ctx, cx, cy + ry, r * 0.9, v.stone, v.stoneColor);
    }
}

// 一張臉的平面預覽（含頭髮）
export function drawFacePreview(canvas, v, look) {
    const W = canvas.clientWidth || 300, H = 300, dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); canvas.style.height = H + 'px';
    const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);
    drawFace(ctx, { cx: W / 2, cy: H * 0.56, w: Math.min(W, 300) * 0.78, h: H * 0.78, v, ...look, oval: true });
}
