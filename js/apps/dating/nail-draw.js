// 美甲的繪圖：把一片指甲畫在 canvas 上（平面圖與 3D 貼圖共用），以及五指一排的預覽圖、可下載的設計圖。
// 只在瀏覽器裡用（需要 canvas）；版面與顏色的規則在 nails.js。
import { FINGERS, SHAPES, LENGTHS, seeded, paintSteps, sanitizeDesign, describeNails } from './nails.js';

// 指甲的外形：指尖在上、甲根在下
function nailPath(ctx, x, y, w, h, shape) {
    const L = x, R = x + w, T = y, B = y + h, cx = x + w / 2;
    ctx.beginPath();
    if (shape === 0) { ctx.moveTo(L, y + h * 0.34); ctx.quadraticCurveTo(L, T, cx, T); ctx.quadraticCurveTo(R, T, R, y + h * 0.34); } // 圓形
    else if (shape === 1) { ctx.moveTo(L, y + h * 0.16); ctx.quadraticCurveTo(L, T, x + w * 0.22, T); ctx.lineTo(x + w * 0.78, T); ctx.quadraticCurveTo(R, T, R, y + h * 0.16); } // 方圓
    else if (shape === 2) { ctx.moveTo(L, y + h * 0.05); ctx.quadraticCurveTo(L, T, x + w * 0.08, T); ctx.lineTo(x + w * 0.92, T); ctx.quadraticCurveTo(R, T, R, y + h * 0.05); } // 方形
    else if (shape === 3) { ctx.moveTo(L, y + h * 0.5); ctx.bezierCurveTo(L, y + h * 0.22, x + w * 0.3, T, cx, T); ctx.bezierCurveTo(x + w * 0.7, T, R, y + h * 0.22, R, y + h * 0.5); } // 杏仁
    else if (shape === 4) { ctx.moveTo(L, y + h * 0.62); ctx.quadraticCurveTo(x + w * 0.1, y + h * 0.2, cx, T); ctx.quadraticCurveTo(x + w * 0.9, y + h * 0.2, R, y + h * 0.62); } // 尖形
    else { ctx.moveTo(L, y + h * 0.6); ctx.lineTo(x + w * 0.24, T); ctx.lineTo(x + w * 0.76, T); ctx.lineTo(R, y + h * 0.6); } // 芭蕾
    ctx.lineTo(R, y + h * 0.9); ctx.quadraticCurveTo(R, B, cx, B); ctx.quadraticCurveTo(L, B, L, y + h * 0.9); ctx.closePath();
}

const star = (ctx, cx, cy, r) => { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); };
const heart = (ctx, cx, cy, r) => { ctx.beginPath(); ctx.moveTo(cx, cy + r * 0.9); ctx.bezierCurveTo(cx - r * 1.4, cy, cx - r * 0.6, cy - r * 1.1, cx, cy - r * 0.35); ctx.bezierCurveTo(cx + r * 0.6, cy - r * 1.1, cx + r * 1.4, cy, cx, cy + r * 0.9); ctx.fill(); };
const circle = (ctx, cx, cy, r) => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); };
const flower = (ctx, cx, cy, r, petal, mid) => { ctx.fillStyle = petal; for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; circle(ctx, cx + Math.cos(a) * r * 0.65, cy + Math.sin(a) * r * 0.65, r * 0.5); } ctx.fillStyle = mid; circle(ctx, cx, cy, r * 0.36); };

function pattern(ctx, x, y, w, h, f, rng) {
    const a = f.accent;
    ctx.fillStyle = a; ctx.strokeStyle = a;
    switch (f.pattern) {
        case 1: // 法式：指尖一道弧形色帶
            ctx.beginPath(); ctx.moveTo(x - 2, y - 2); ctx.lineTo(x + w + 2, y - 2); ctx.lineTo(x + w + 2, y + h * 0.26); ctx.quadraticCurveTo(x + w / 2, y + h * 0.46, x - 2, y + h * 0.26); ctx.closePath(); ctx.fill(); break;
        case 2: { // 漸層：甲根是底色、指尖慢慢變成配色
            const g = ctx.createLinearGradient(0, y + h, 0, y); g.addColorStop(0.2, 'rgba(0,0,0,0)'); g.addColorStop(1, a);
            ctx.fillStyle = g; ctx.fillRect(x, y, w, h); break; }
        case 3: // 條紋
            ctx.lineWidth = w * 0.09; for (let i = -4; i < 9; i++) { ctx.beginPath(); ctx.moveTo(x + i * w * 0.25, y + h); ctx.lineTo(x + i * w * 0.25 + h * 0.5, y); ctx.stroke(); } break;
        case 4: // 圓點
            for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) circle(ctx, x + (c + (r % 2 ? 0.75 : 0.25)) * w * 0.3, y + (r + 0.5) * h * 0.18, w * 0.065); break;
        case 5: // 星星
            for (const [px, py, s] of [[0.3, 0.25, 0.14], [0.68, 0.45, 0.17], [0.34, 0.68, 0.12]]) star(ctx, x + w * px, y + h * py, w * s); break;
        case 6: // 愛心
            for (const [px, py, s] of [[0.32, 0.26, 0.13], [0.68, 0.46, 0.16], [0.36, 0.7, 0.12]]) heart(ctx, x + w * px, y + h * py, w * s); break;
        case 7: // 花朵
            flower(ctx, x + w * 0.35, y + h * 0.32, w * 0.17, a, '#f7d36b'); flower(ctx, x + w * 0.66, y + h * 0.66, w * 0.13, a, '#f7d36b'); break;
        case 8: { // 大理石：幾道彎彎的紋路
            for (let i = 0; i < 5; i++) {
                ctx.strokeStyle = i % 2 ? 'rgba(255,255,255,.55)' : a; ctx.globalAlpha = 0.6; ctx.lineWidth = w * (0.04 + rng() * 0.05);
                ctx.beginPath(); ctx.moveTo(x + rng() * w, y); ctx.bezierCurveTo(x + rng() * w, y + h * 0.3, x + rng() * w, y + h * 0.6, x + rng() * w, y + h); ctx.stroke();
            }
            ctx.globalAlpha = 1; break; }
        case 9: // 格紋
            ctx.lineWidth = Math.max(1, w * 0.045); for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x + i * w * 0.22, y); ctx.lineTo(x + i * w * 0.22, y + h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x, y + i * h * 0.2); ctx.lineTo(x + w, y + i * h * 0.2); ctx.stroke(); } break;
        case 10: // 蕾絲：一排排小圓弧
            ctx.lineWidth = Math.max(1, w * 0.04); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) { ctx.beginPath(); ctx.arc(x + (c + 0.5 + (r % 2) * 0.5) * w * 0.28, y + h * (0.12 + r * 0.16), w * 0.12, 0, Math.PI); ctx.stroke(); } break;
        case 11: // 閃粉
            for (let i = 0; i < 46; i++) { ctx.globalAlpha = 0.45 + rng() * 0.5; ctx.fillStyle = rng() > 0.5 ? a : '#ffffff'; circle(ctx, x + rng() * w, y + rng() * h, Math.max(0.6, w * (0.015 + rng() * 0.025))); }
            ctx.globalAlpha = 1; break;
        default: break;
    }
}

function finish(ctx, x, y, w, h, f, rng) {
    if (f.finish === 0 || f.finish === 5) { // 光澤、透膚：高光
        const g = ctx.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, 'rgba(255,255,255,.4)'); g.addColorStop(0.4, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
        ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.ellipse(x + w * 0.3, y + h * 0.42, w * 0.07, h * 0.2, 0.2, 0, Math.PI * 2); ctx.fill();
    } else if (f.finish === 1) { // 霧面：細細的顆粒
        ctx.fillStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < w * h / 16; i++) ctx.fillRect(x + rng() * w, y + rng() * h, 0.8, 0.8);
        ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fillRect(x, y, w, h);
    } else if (f.finish === 2) { // 貓眼：斜斜一道會發亮的帶子
        const g = ctx.createLinearGradient(x, y + h, x + w, y); g.addColorStop(0.28, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,.6)'); g.addColorStop(0.72, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    } else if (f.finish === 3) { // 鏡面：金屬一樣的明暗
        const g = ctx.createLinearGradient(x, y, x, y + h); g.addColorStop(0, 'rgba(255,255,255,.7)'); g.addColorStop(0.45, 'rgba(255,255,255,.08)'); g.addColorStop(0.75, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(255,255,255,.4)');
        ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    } else { // 珠光：柔柔的白色光暈
        const g = ctx.createRadialGradient(x + w * 0.45, y + h * 0.4, 0, x + w * 0.45, y + h * 0.4, w * 0.8); g.addColorStop(0, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    }
}

function decor(ctx, x, y, w, h, f, rng) {
    if (!f.decor) return;
    const pts = [[0.5, 0.62], [0.36, 0.42], [0.62, 0.3]].slice(0, f.decor === 4 ? 1 : 3);
    for (const [px, py] of pts) {
        const cx = x + w * px, cy = y + h * py, r = w * 0.075;
        if (f.decor === 1) { ctx.fillStyle = 'rgba(255,255,255,.92)'; circle(ctx, cx, cy, r); ctx.fillStyle = f.accent; circle(ctx, cx, cy, r * 0.55); ctx.fillStyle = 'rgba(255,255,255,.95)'; circle(ctx, cx - r * 0.25, cy - r * 0.25, r * 0.22); }
        if (f.decor === 2) { const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 0, cx, cy, r * 1.1); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#d9d2c6'); ctx.fillStyle = g; circle(ctx, cx, cy, r * 1.05); }
        if (f.decor === 3) { ctx.fillStyle = '#d8b04a'; circle(ctx, cx, cy, r * 0.85); ctx.fillStyle = 'rgba(255,255,255,.7)'; circle(ctx, cx - r * 0.25, cy - r * 0.25, r * 0.3); }
        if (f.decor === 4) { const bw = w * 0.2; ctx.fillStyle = f.accent; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - bw, cy - bw * 0.7); ctx.lineTo(cx - bw, cy + bw * 0.7); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + bw, cy - bw * 0.7); ctx.lineTo(cx + bw, cy + bw * 0.7); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(0,0,0,.25)'; circle(ctx, cx, cy, r * 0.8); ctx.fillStyle = f.accent; circle(ctx, cx, cy, r * 0.6); }
        if (f.decor === 5) { ctx.fillStyle = '#e6c15a'; ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + rng(), rr = r * (0.8 + rng() * 0.9); ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); }
    }
}

const LEN_SCALE = [0.8, 1, 1.28];
// 在 (x, y) 畫一片寬 w、高 h 的指甲
export function drawNailBox(ctx, x, y, w, h, f, shape, seed = 1) {
    const rng = seeded(seed * 9973 + 17);
    ctx.save();
    nailPath(ctx, x, y, w, h, shape);
    ctx.clip();
    if (f.finish === 5) { ctx.fillStyle = '#f7d9cf'; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 0.5; ctx.fillStyle = f.base; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1; }
    else { ctx.fillStyle = f.base; ctx.fillRect(x, y, w, h); }
    pattern(ctx, x, y, w, h, f, rng);
    finish(ctx, x, y, w, h, f, rng);
    decor(ctx, x, y, w, h, f, rng);
    ctx.restore();
    nailPath(ctx, x, y, w, h, shape);
    ctx.strokeStyle = 'rgba(70,45,45,.3)'; ctx.lineWidth = Math.max(1, w * 0.025); ctx.stroke();
}
// 高度依長度（短／中／長）
export function drawNail(ctx, x, y, w, f, shape, length, seed = 1) {
    const h = w * 1.18 * LEN_SCALE[length];
    drawNailBox(ctx, x, y, w, h, f, shape, seed);
    return h;
}

// 3D 用的貼圖：只有指甲、其餘透明。aspect = 貼上去的曲面的 高 / 寬
export function drawNailTexture(canvas, f, shape, aspect, seed = 1) {
    canvas.width = 256; canvas.height = Math.max(64, Math.round(256 * aspect));
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const w = 256 * 0.84, h = canvas.height * 0.94;
    drawNailBox(ctx, (256 - w) / 2, canvas.height * 0.03, w, h, f, shape, seed);
}

// 五指一排。預覽：mini；設計圖：sheet（含說明文字，可下載）
export function drawChart(canvas, design, { selected = -1, sheet = null } = {}) {
    const d = sanitizeDesign(design), ctx = canvas.getContext('2d');
    const dpr = sheet ? 1 : Math.min(2, globalThis.devicePixelRatio || 1);
    const W = sheet ? 1080 : (canvas.clientWidth || 320);
    const nw = sheet ? 150 : Math.min(72, W / 5 - 8), gap = (W - nw * 5) / 6;
    const maxH = nw * 1.18 * LEN_SCALE[d.length];
    const top = sheet ? 360 : 10;
    const captionH = sheet ? 250 : 22;
    const H = sheet ? top + maxH + captionH + 360 : top + maxH + captionH + 6;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    if (!sheet) canvas.style.height = H + 'px';
    ctx.scale(dpr, dpr);
    if (sheet) { ctx.fillStyle = '#f6f1e7'; ctx.fillRect(0, 0, W, H); }
    if (sheet) {
        ctx.fillStyle = '#2a2622'; ctx.font = '700 54px "Noto Sans TC", system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(d.name, W / 2, 96);
        ctx.font = '28px "Noto Sans TC", system-ui, sans-serif'; ctx.fillStyle = '#6b6258';
        ctx.fillText(`${SHAPES[d.shape]}・${LENGTHS[d.length]}甲　${d.by === 'char' ? '角色替你挑的' : '我自己設計的'}`, W / 2, 148);
        ctx.fillStyle = '#b4503f'; ctx.fillRect(W / 2 - 40, 176, 80, 4);
        ctx.fillStyle = '#2a2622'; ctx.font = '30px "Noto Sans TC", system-ui, sans-serif';
        wrap(ctx, sheet.line || d.note || '', W / 2, 236, W - 200, 44, 3);
    }
    d.fingers.forEach((f, i) => {
        const x = gap + i * (nw + gap);
        if (i === selected) { ctx.fillStyle = 'rgba(180,80,63,.14)'; ctx.beginPath(); ctx.roundRect(x - 6, top - 6, nw + 12, maxH + captionH + 4, 10); ctx.fill(); }
        drawNail(ctx, x, top, nw, f, d.shape, d.length, i + 1);
        ctx.textAlign = 'center'; ctx.fillStyle = i === selected ? '#b4503f' : '#6b6258';
        ctx.font = `${sheet ? 30 : 12}px "Noto Sans TC", system-ui, sans-serif`;
        ctx.fillText(FINGERS[i], x + nw / 2, top + maxH + (sheet ? 44 : 17));
        if (sheet) {
            ctx.font = '22px "Noto Sans TC", system-ui, sans-serif'; ctx.fillStyle = '#2a2622';
            paintSteps(f).forEach((line, j) => wrap(ctx, `${j + 1}. ${line}`, x + nw / 2, top + maxH + 90 + j * 52, nw + gap - 10, 26, 2));
        }
    });
    if (sheet) {
        ctx.textAlign = 'left'; ctx.fillStyle = '#6b6258'; ctx.font = '24px "Noto Sans TC", system-ui, sans-serif';
        wrap(ctx, describeNails(d), 60, top + maxH + captionH + 60, W - 120, 34, 6, 'left');
        ctx.textAlign = 'center'; ctx.fillStyle = '#9a9186'; ctx.font = '22px "Noto Sans TC", system-ui, sans-serif';
        ctx.fillText('SXIOS 約會・美甲設計圖（照著上色就能畫在自己的手上）', W / 2, H - 36);
    }
}

function wrap(ctx, text, x, y, maxW, lineH, maxLines = 3, align = 'center') {
    ctx.textAlign = align;
    const lines = []; let cur = '';
    for (const ch of String(text)) {
        if (ctx.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch; } else cur += ch;
    }
    if (cur) lines.push(cur);
    lines.slice(0, maxLines).forEach((l, i) => ctx.fillText(i === maxLines - 1 && lines.length > maxLines ? l.slice(0, -1) + '…' : l, x, y + i * lineH));
}
