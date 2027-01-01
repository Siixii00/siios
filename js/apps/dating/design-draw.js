// 妝容與飾品的繪圖（canvas）：平面預覽、3D 貼圖共用。只在瀏覽器裡用；版面與選項的規則在 design-specs.js。
import { seeded } from './nails.js';
import { METALS } from './design-specs.js';

const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
const dot = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
const heart = (ctx, cx, cy, r) => { ctx.beginPath(); ctx.moveTo(cx, cy + r * 0.9); ctx.bezierCurveTo(cx - r * 1.4, cy, cx - r * 0.6, cy - r * 1.1, cx, cy - r * 0.35); ctx.bezierCurveTo(cx + r * 0.6, cy - r * 1.1, cx + r * 1.4, cy, cx, cy + r * 0.9); ctx.fill(); };
const sparkle = (ctx, x, y, r) => { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill(); };

// 顏色調暗（t < 0）或調亮（t > 0）
const shade = (hex, t) => { const n = parseInt(hex.slice(1), 16), c = k => { const x = (n >> k) & 255; return Math.round(t < 0 ? x * (1 + t) : x + (255 - x) * t); }; return `rgb(${c(16)},${c(8)},${c(0)})`; };
const oval2 = (ctx, x, y, rx, ry, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.fill(); };
const line = (ctx, x0, y0, qx, qy, x1, y1) => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(qx, qy, x1, y1); ctx.stroke(); };
// 平面圖的瀏海下緣（順序同 pixel.js 的 BANGS）：t 是 -1（左）～1（右），回傳相對臉中心的高度（h 的幾倍）
const BANG_LINE = [() => -0.17, t => -0.23 + 0.08 * t, t => -0.42 + 0.34 * Math.abs(t) ** 1.5, t => -0.34 + 0.28 * t * t, t => -0.38 + 0.2 * t * t];

// 畫一張 Q 版的臉。o：cx, cy, w, h（臉的範圍）、v（妝容的值）、skin、eye（瞳色）、hair、bangs（瀏海）、oval（是否畫臉型與頭髮；3D 貼圖不用）
// eyes、brows、mouth、mark 是角色外貌設定的眼型、眉毛、嘴巴、點綴（順序同 pixel.js 的 EYES、BROWS、MOUTHS、MARKS）
export function drawFace(ctx, { cx, cy, w, h, v, skin = '#f3cfae', eye = '#6b4a2f', hair = '#5a3b2a', bangs = 0, oval = true, eyes: shape = 0, brows = 0, mouth = 0, mark = 0 }) {
    const rng = seeded(7);
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (oval) { // 後面的頭髮、耳朵，再蓋上圓圓的臉
        ctx.fillStyle = shade(hair, -0.18); oval2(ctx, cx, cy - 0.02 * h, 0.6 * w, 0.57 * h);
        ctx.strokeStyle = '#6e4438'; ctx.lineWidth = 0.007 * w;
        for (const s of [-1, 1]) { ctx.fillStyle = skin; oval2(ctx, cx + s * 0.48 * w, cy + 0.12 * h, 0.065 * w, 0.085 * h); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(cx - 0.47 * w, cy - 0.1 * h);
        ctx.bezierCurveTo(cx - 0.5 * w, cy + 0.36 * h, cx - 0.33 * w, cy + 0.49 * h, cx, cy + 0.49 * h);
        ctx.bezierCurveTo(cx + 0.33 * w, cy + 0.49 * h, cx + 0.5 * w, cy + 0.36 * h, cx + 0.47 * w, cy - 0.1 * h);
        ctx.bezierCurveTo(cx + 0.47 * w, cy - 0.6 * h, cx - 0.47 * w, cy - 0.6 * h, cx - 0.47 * w, cy - 0.1 * h);
        ctx.fillStyle = skin; ctx.fill(); ctx.stroke();
    }
    const eyes = [-1, 1].map(s => ({ s, x: cx + s * 0.22 * w, y: cy + 0.1 * h }));
    const ew = 0.098 * w, eh = 0.11 * w; // 眼睛的半寬、半高（都照臉寬算，平面圖和 3D 一樣圓）
    // 底妝
    if (v.base === 2 || v.base === 3) { // 水光、透亮：額頭、鼻樑、臉頰上方的光
        ctx.fillStyle = `rgba(255,255,255,${v.base === 2 ? 0.5 : 0.28})`;
        oval2(ctx, cx, cy - 0.22 * h, 0.12 * w, 0.04 * h);
        oval2(ctx, cx, cy + 0.17 * h, 0.012 * w, 0.045 * h);
        for (const s of [-1, 1]) oval2(ctx, cx + s * 0.3 * w, cy + 0.26 * h, 0.06 * w, 0.022 * h);
    }
    if (v.base === 1) { ctx.fillStyle = 'rgba(190,140,120,.13)'; oval2(ctx, cx, cy + 0.1 * h, 0.4 * w, 0.38 * h); }
    // 腮紅：一團柔和的暈染
    if (v.blush > 0) for (const s of [-1, 1]) {
        const bx = cx + s * 0.31 * w, by = cy + 0.26 * h, r = 0.11 * w;
        ctx.save(); ctx.translate(bx, by);
        if (v.blush === 2) ctx.rotate(-s * 0.45), ctx.scale(1.5, 0.6); else if (v.blush === 3) ctx.scale(1.5, 0.95); else ctx.scale(1.15, 0.72);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, rgba(v.blushColor, 0.75)); g.addColorStop(1, rgba(v.blushColor, 0));
        ctx.fillStyle = g; oval2(ctx, 0, 0, r, r); ctx.restore();
    }
    if (v.blush === 3) { ctx.fillStyle = rgba(v.blushColor, 0.3); oval2(ctx, cx, cy + 0.24 * h, 0.08 * w, 0.03 * h); }
    // 眼影：貼著上眼瞼、往外淡掉
    if (v.eyeshadow > 0) for (const e of eyes) {
        const smoky = v.eyeshadow === 4, sy = e.y - eh * 0.98, rx = ew * (smoky ? 1.6 : 1.25), ry = eh * (smoky ? 0.85 : 0.5), alpha = smoky ? 0.75 : 0.42;
        const soft = (x, y, sx, sz, k) => {
            ctx.save(); ctx.translate(x, y); ctx.scale(sx, sz);
            const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
            g.addColorStop(0, rgba(v.shadowColor, k)); g.addColorStop(0.55, rgba(v.shadowColor, k * 0.75)); g.addColorStop(1, rgba(v.shadowColor, 0));
            ctx.fillStyle = g; oval2(ctx, 0, 0, 1, 1); ctx.restore();
        };
        if (v.eyeshadow === 2) soft(e.x, e.y - eh * 1.12, ew * 1.3, eh * 0.78, 0.68);
        else soft(e.x + e.s * ew * 0.12, sy, rx, ry, alpha);
        if (smoky) soft(e.x + e.s * ew * 0.3, e.y + eh * 1.05, ew * 1.1, eh * 0.4, 0.6);
        if (v.eyeshadow === 3) for (let i = 0; i < 14; i++) { ctx.fillStyle = rng() > 0.5 ? '#fffbe8' : '#f0c850'; sparkle(ctx, e.x + (rng() - 0.5) * 2 * rx * 0.85, sy + (rng() - 0.7) * ry, 0.01 * w + rng() * 0.01 * w); }
    }
    // 眼睛：0 圓眼、1 笑眼（瞇起來）、2 睏睏（半垂）、3 貓眼（眼尾上挑、直瞳）、4 閃亮、5 點點
    for (const e of eyes) {
        const inner = e.x - e.s * ew, outer = e.x + e.s * ew, mid = e.y - eh * 0.2, top = e.y - eh * 1.27, bottom = e.y + eh * 1.4;
        const closed = shape === 1, dots = shape === 5, sleepy = e.y - eh * 0.1;
        // 上眼瞼是一條三次曲線，眼線、睫毛都沿著它
        const P = closed ? [[inner, e.y + eh * 0.2], [inner + e.s * ew * 0.4, e.y - eh * 0.85], [outer - e.s * ew * 0.4, e.y - eh * 0.85], [outer, e.y + eh * 0.2]]
            : shape === 2 ? [[inner, sleepy], [inner, sleepy - eh * 0.2], [outer, sleepy - eh * 0.2], [outer, sleepy]]
                : shape === 3 ? [[inner, mid + eh * 0.3], [inner, top + eh * 0.15], [outer - e.s * ew * 0.35, top - eh * 0.2], [outer + e.s * ew * 0.1, mid - eh * 0.5]]
                    : dots ? [[e.x - e.s * ew * 0.45, e.y - eh * 0.3], [e.x - e.s * ew * 0.3, e.y - eh * 0.75], [e.x + e.s * ew * 0.3, e.y - eh * 0.75], [e.x + e.s * ew * 0.45, e.y - eh * 0.3]]
                        : [[inner, mid], [inner, top], [outer, top], [outer, mid]];
        const lid = t => [0, 1].map(i => (1 - t) ** 3 * P[0][i] + 3 * (1 - t) ** 2 * t * P[1][i] + 3 * (1 - t) * t * t * P[2][i] + t ** 3 * P[3][i]);
        const strokeLid = () => { ctx.beginPath(); ctx.moveTo(...P[0]); ctx.bezierCurveTo(...P[1], ...P[2], ...P[3]); ctx.stroke(); };
        if (dots) {
            ctx.fillStyle = shade(eye, -0.7); oval2(ctx, e.x, e.y + eh * 0.05, ew * 0.4, eh * 0.55);
            ctx.fillStyle = '#ffffff'; dot(ctx, e.x - ew * 0.12, e.y - eh * 0.18, ew * 0.1);
        } else if (!closed) {
            ctx.save();
            ctx.beginPath(); ctx.moveTo(...P[0]); ctx.bezierCurveTo(...P[1], ...P[2], ...P[3]);
            if (shape === 3) ctx.bezierCurveTo(outer - e.s * ew * 0.15, e.y + eh, inner + e.s * ew * 0.45, e.y + eh * 1.25, ...P[0]);
            else ctx.bezierCurveTo(outer, bottom, inner, bottom, ...P[0]);
            ctx.closePath(); ctx.clip();
            ctx.fillStyle = '#fffaf8'; ctx.fillRect(e.x - ew * 1.3, e.y - eh * 1.6, ew * 2.6, eh * 3.2);
            const g = ctx.createLinearGradient(e.x, e.y - eh, e.x, e.y + eh), big = shape === 4 ? 1.06 : 0.93;
            g.addColorStop(0, shade(eye, -0.65)); g.addColorStop(0.5, shade(eye, -0.2)); g.addColorStop(1, shade(eye, 0.35));
            ctx.fillStyle = g; oval2(ctx, e.x, e.y + eh * 0.06, ew * big, eh * 1.08);
            ctx.fillStyle = shade(eye, -0.75); oval2(ctx, e.x, e.y + eh * 0.02, ew * (shape === 3 ? 0.17 : 0.42), eh * (shape === 3 ? 0.68 : 0.5));
            ctx.fillStyle = '#ffffff'; oval2(ctx, e.x - ew * 0.32, e.y - eh * (shape === 2 ? -0.06 : 0.4), ew * 0.25, eh * 0.23); dot(ctx, e.x + ew * 0.36, e.y + eh * 0.46, ew * 0.09);
            if (shape === 4) { sparkle(ctx, e.x + ew * 0.34, e.y - eh * 0.2, ew * 0.34); sparkle(ctx, e.x - ew * 0.36, e.y + eh * 0.5, ew * 0.26); dot(ctx, e.x, e.y + eh * 0.72, ew * 0.08); }
            ctx.restore();
        }
        // 上眼瞼（眼線越明顯越粗）和下緣
        ctx.strokeStyle = '#2a1a20'; ctx.lineWidth = ((v.eyeliner === 0 ? 0.015 : v.eyeliner === 4 ? 0.018 : 0.025) + (closed ? 0.01 : 0)) * w;
        if (!dots || v.eyeliner) strokeLid();
        if (!closed && !dots) { ctx.lineWidth = 0.006 * w; line(ctx, e.x - e.s * ew * 0.35, e.y + eh * 0.98, e.x, e.y + eh * 1.1, e.x + e.s * ew * 0.5, e.y + eh * 0.9); }
        if (shape === 2) { ctx.lineWidth = 0.005 * w; line(ctx, inner + e.s * ew * 0.25, e.y - eh * 0.62, e.x, e.y - eh * 0.82, outer - e.s * ew * 0.15, e.y - eh * 0.62); } // 雙眼皮的褶
        // 眼線的尾巴
        if (v.eyeliner === 2 || v.eyeliner === 3) {
            const cat = v.eyeliner === 2, [x, y] = lid(0.86);
            ctx.lineWidth = 0.022 * w;
            line(ctx, x, y, x + e.s * ew * 0.32, y + eh * (cat ? 0 : 0.3), outer + e.s * ew * (cat ? 0.48 : 0.28), y + eh * (cat ? -0.36 : 0.72));
        }
        if (v.eyeliner === 4) {
            ctx.strokeStyle = v.eyeshadow > 0 ? v.shadowColor : '#5a6ad0'; ctx.lineWidth = 0.02 * w;
            ctx.save(); ctx.translate(0, -eh * 0.32); strokeLid(); ctx.restore();
        }
        // 睫毛：t 是上眼瞼上的位置（0 內眼角～1 外眼角）
        ctx.strokeStyle = '#2a1a20';
        const lash = (t, len, width) => { const [x, y] = lid(t); ctx.lineWidth = width * w; line(ctx, x, y, x + e.s * len * 0.2 * w, y - len * 0.7 * w, x + e.s * (t - 0.25) * len * 1.3 * w, y - len * w); };
        if (v.lashes === 1) [0.3, 0.45, 0.6, 0.72, 0.84, 0.94].forEach(t => lash(t, 0.04, 0.011));
        else if (v.lashes === 2) [0.15, 0.35, 0.55, 0.75, 0.93].forEach(t => lash(t, 0.05, 0.006));
        else (v.lashes === 3 ? [0.78, 0.93] : [0.75, 0.86, 0.95]).forEach(t => lash(t, 0.022, 0.007));
        if (v.lashes >= 2 && !closed && !dots) for (let i = 0; i < (v.lashes === 3 ? 5 : 3); i++) {
            const t = v.lashes === 3 ? i / 4 : i / 2, x = e.x + e.s * ew * (-0.35 + t * 1.05), y = e.y + eh * (1.04 - t * t * 0.28);
            ctx.lineWidth = 0.006 * w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + e.s * t * 0.012 * w, y + (v.lashes === 3 ? 0.035 : 0.022) * w); ctx.stroke();
        }
    }
    // 眉毛（跟著髮色），短短的。妝容選「自然」就照角色原本的眉形
    const brow = v.brows ? ['soft', 'flat', 'up', 'thin'][v.brows] : ['soft', 'flat', 'up', 'thick', 'none'][brows];
    ctx.strokeStyle = shade(hair, -0.3);
    if (brow !== 'none') for (const e of eyes) {
        ctx.lineWidth = (brow === 'thin' ? 0.006 : brow === 'thick' ? 0.03 : 0.014) * w;
        const by = e.y - 0.21 * h, x0 = e.x - e.s * ew * 0.6, x1 = e.x + e.s * ew * 0.8; // x0 靠鼻子、x1 靠外側
        if (brow === 'flat') line(ctx, x0, by, e.x, by, x1, by);
        else if (brow === 'up') line(ctx, x0, by + 0.022 * h, e.x, by - 0.005 * h, x1, by - 0.028 * h);
        else line(ctx, x0, by + 0.006 * h, e.x, by - 0.022 * h, x1, by + 0.008 * h);
    }
    // 鼻：幾乎只有一點
    ctx.strokeStyle = 'rgba(170,95,85,.55)'; ctx.lineWidth = 0.009 * w; line(ctx, cx - 0.01 * w, cy + 0.248 * h, cx, cy + 0.262 * h, cx + 0.01 * w, cy + 0.248 * h);
    // 唇：0 微笑、1 平靜、2 張口、3 貓嘴、4 嘟嘴；唇妝的顏色套在每一種嘴型上
    const my = cy + 0.34 * h, lw = 0.055 * w, lh = 0.027 * h, ink = 'rgba(140,60,65,.75)';
    let lipFill = v.lips === 0 ? 'rgba(215,125,125,.28)' : rgba(v.lipColor, v.lips === 4 ? 1 : 0.85);
    if (v.lips === 2) { lipFill = ctx.createRadialGradient(cx, my + lh * 0.2, 0, cx, my + lh * 0.2, lw * 0.85); lipFill.addColorStop(0, rgba(v.lipColor, 1)); lipFill.addColorStop(1, rgba(v.lipColor, 0.1)); }
    else if (v.lips === 3) { lipFill = ctx.createLinearGradient(cx, my - lh, cx, my + lh * 1.2); lipFill.addColorStop(0, rgba(v.lipColor, 1)); lipFill.addColorStop(1, rgba(v.lipColor, 0.2)); }
    ctx.fillStyle = lipFill; ctx.lineWidth = 0.008 * w; ctx.strokeStyle = ink;
    if (mouth === 2) { // 張口：裡面深色、看得到一點舌頭，唇色描在外緣
        const open = () => { ctx.beginPath(); ctx.moveTo(cx - lw, my - lh * 0.3); ctx.quadraticCurveTo(cx, my - lh * 0.75, cx + lw, my - lh * 0.3); ctx.quadraticCurveTo(cx, my + lh * 4.2, cx - lw, my - lh * 0.3); ctx.closePath(); };
        open(); ctx.fillStyle = '#7a2f35'; ctx.fill();
        ctx.fillStyle = '#e58f8f'; oval2(ctx, cx, my + lh * 1.25, lw * 0.5, lh * 0.5);
        open(); ctx.strokeStyle = v.lips ? rgba(v.lipColor, 0.95) : ink; ctx.lineWidth = (v.lips ? 0.014 : 0.008) * w; ctx.stroke();
    } else if (mouth === 3) { // 貓嘴：ω
        if (v.lips) oval2(ctx, cx, my + lh * 0.95, lw * 0.5, lh * 0.55);
        line(ctx, cx - lw * 1.2, my - lh * 0.35, cx - lw * 0.6, my + lh * 1.3, cx, my);
        line(ctx, cx, my, cx + lw * 0.6, my + lh * 1.3, cx + lw * 1.2, my - lh * 0.35);
    } else if (mouth === 4) { // 嘟嘴：小小圓圓的
        oval2(ctx, cx, my + lh * 0.35, lw * 0.52, lh * 1.15);
        line(ctx, cx - lw * 0.46, my + lh * 0.3, cx, my + lh * 0.65, cx + lw * 0.46, my + lh * 0.3);
    } else {
        const k = mouth === 1 ? 0.7 : 1;
        ctx.beginPath(); ctx.moveTo(cx - lw, my); ctx.quadraticCurveTo(cx - lw * 0.5, my - lh * 0.8 * k, cx, my - lh * 0.25 * k); ctx.quadraticCurveTo(cx + lw * 0.5, my - lh * 0.8 * k, cx + lw, my); ctx.quadraticCurveTo(cx, my + lh * 2.3 * k, cx - lw, my); ctx.closePath(); ctx.fill();
        if (mouth === 1) line(ctx, cx - lw * 1.1, my + lh * 0.1, cx, my + lh * 0.1, cx + lw * 1.1, my + lh * 0.1);
        else line(ctx, cx - lw * 1.15, my - lh * 0.15, cx, my + lh * 0.75, cx + lw * 1.15, my - lh * 0.15);
    }
    if (v.lips === 5) { ctx.fillStyle = 'rgba(255,255,255,.85)'; oval2(ctx, cx - lw * 0.2, my + lh * (mouth === 2 ? 2.2 : 0.5), lw * 0.28, lh * 0.28); }
    // 角色本來就有的雀斑、淚痣
    if (mark === 2) { ctx.fillStyle = '#5a3030'; dot(ctx, cx + 0.29 * w, cy + 0.235 * h, 0.009 * w); }
    // 點綴
    if (v.extras === 1 || mark === 1) { ctx.fillStyle = 'rgba(160,100,70,.65)'; for (let i = 0; i < 24; i++) { const s = rng() > 0.5 ? 1 : -1; dot(ctx, cx + s * (0.03 + rng() * 0.3) * w, cy + 0.23 * h + rng() * 0.07 * h, 0.004 * w + rng() * 0.004 * w); } }
    if (v.extras === 2) for (let i = 0; i < 14; i++) { ctx.fillStyle = rng() > 0.5 ? '#fff6c8' : '#f6b8de'; const s = rng() > 0.5 ? 1 : -1; sparkle(ctx, cx + s * (0.28 + rng() * 0.14) * w, cy + (0.17 + rng() * 0.18) * h, 0.016 * w + rng() * 0.018 * w); }
    if (v.extras === 3) { ctx.fillStyle = rgba(v.lipColor || '#c8365a', 0.95); heart(ctx, cx - 0.34 * w, cy + 0.27 * h, 0.035 * w); }
    if (v.extras === 4) { ctx.fillStyle = '#4a2a30'; dot(ctx, cx + 0.26 * w, cy + 0.27 * h, 0.01 * w); }
    // 平面圖的瀏海：一束一束、束尾圓圓的
    if (oval) {
        const at = BANG_LINE[bangs] || BANG_LINE[0];
        ctx.beginPath(); ctx.moveTo(cx - 0.57 * w, cy + 0.14 * h);
        ctx.bezierCurveTo(cx - 0.65 * w, cy - 0.76 * h, cx + 0.65 * w, cy - 0.76 * h, cx + 0.57 * w, cy + 0.14 * h);
        ctx.lineTo(cx + 0.44 * w, cy - 0.04 * h);
        for (let i = 60; i >= 0; i--) { const t = i / 30 - 1, gap = bangs < 2 ? 1 - Math.sqrt(Math.abs(Math.sin(t * 5 + 0.5))) : 0; ctx.lineTo(cx + t * 0.42 * w, cy + (at(t) - gap * 0.08) * h); }
        ctx.lineTo(cx - 0.44 * w, cy - 0.04 * h); ctx.closePath();
        ctx.fillStyle = hair; ctx.fill(); ctx.strokeStyle = '#6e4438'; ctx.lineWidth = 0.007 * w; ctx.stroke();
    }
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
