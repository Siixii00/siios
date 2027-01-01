// 抽籤的畫布：書籤形的籤（圓頂、打孔穿繩、拱形圖窗、圓印章的吉凶、直書籤詩），加背景與飄落特效。
// 座標是邏輯大小（見 core/omikuji.js 的 sheetSize），放大縮小由呼叫端的 ctx.scale 決定。
import { SLIP, slipX, sheetSize, particle, slideAt, isVertical } from '../../core/omikuji.js';

// 簡體介面換一組簡體字型：繁體字型缺字時會一個字一個字換別的字型，粗細不一
const SERIFS = {
    tc: '"Noto Serif TC", "Songti TC", "STSong", "Songti SC", "PMingLiU", serif',
    sc: '"Noto Serif SC", "Songti SC", "STSong", "SimSun", serif'
};
let serif = SERIFS.tc;
const W = SLIP.w;

const alpha = (hex, a) => `rgba(${[1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;
const dark = hex => [1, 3, 5].reduce((s, i, k) => s + parseInt(hex.slice(i, i + 2), 16) * [0.2126, 0.7152, 0.0722][k], 0) / 255 < 0.45;

// 字太寬就縮小
function fit(ctx, text, maxWidth, size, weight = 400) {
    do ctx.font = `${weight} ${size}px ${serif}`; while (ctx.measureText(text).width > maxWidth && --size > 9);
    return size;
}

// 圖片鋪滿一個框；zoom 放大、x/y（-1～1）在放大後多出來的範圍裡移動
function cover(ctx, img, left, top, width, height, zoom = 1, x = 0, y = 0) {
    const k = Math.max(width / img.naturalWidth, height / img.naturalHeight) * zoom;
    const w = img.naturalWidth * k, h = img.naturalHeight * k;
    ctx.drawImage(img, left - (w - width) / 2 * (1 - x), top - (h - height) / 2 * (1 - y), w, h);
}

function paperPath(ctx) {
    ctx.beginPath();
    ctx.moveTo(0, 130);
    ctx.quadraticCurveTo(0, 0, W / 2, 0);
    ctx.quadraticCurveTo(W, 0, W, 130);
    ctx.lineTo(W, SLIP.h - 28);
    ctx.arcTo(W, SLIP.h, W - 28, SLIP.h, 28);
    ctx.lineTo(28, SLIP.h);
    ctx.arcTo(0, SLIP.h, 0, SLIP.h - 28, 28);
    ctx.closePath();
}

const WINDOW = { x: 30, y: 112, w: 300, h: 362 };
function windowPath(ctx) {
    const { x, y, w, h } = WINDOW, r = w / 2;
    ctx.beginPath();
    ctx.arc(x + r, y + r, r, Math.PI, 0);
    ctx.lineTo(x + w, y + h - 16);
    ctx.arcTo(x + w, y + h, x + w - 16, y + h, 16);
    ctx.lineTo(x + 16, y + h);
    ctx.arcTo(x, y + h, x, y + h - 16, 16);
    ctx.closePath();
}

// 沒放圖時的圖案：月牙和幾顆星
function motif(ctx, accent, paper) {
    const cx = W / 2, cy = 270;
    ctx.fillStyle = alpha(accent, 0.55);
    ctx.beginPath(); ctx.arc(cx, cy, 58, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = paper;
    ctx.beginPath(); ctx.arc(cx + 30, cy - 18, 52, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = alpha(accent, 0.12);
    ctx.beginPath(); ctx.arc(cx + 30, cy - 18, 52, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = alpha(accent, 0.55);
    for (const [x, y, r] of [[92, 196, 9], [256, 338, 12], [112, 392, 7], [262, 214, 6]]) star(ctx, x, y, r);
}

function star(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4, d = i % 2 ? r * 0.32 : r;
        ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.closePath(); ctx.fill();
}

// 吉凶的圓印章：一個字放大、兩個字上下、三四個字排成兩行（右邊那行先念）
function seal(ctx, rank, accent, paper) {
    ctx.save();
    ctx.translate(288, 466); ctx.rotate(-0.2);
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(0, 0, 56, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = paper; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 48, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = paper; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const chars = [...rank];
    if (!isVertical(rank)) { fit(ctx, rank, 84, 34, 700); ctx.fillText(rank, 0, 2); }
    else if (chars.length <= 2) {
        const size = chars.length === 1 ? 54 : 37;
        ctx.font = `700 ${size}px ${serif}`;
        chars.forEach((c, i) => ctx.fillText(c, 0, (i - (chars.length - 1) / 2) * size + 2));
    } else {
        ctx.font = `700 29px ${serif}`;
        chars.forEach((c, i) => ctx.fillText(c, i < 2 ? 16 : -16, (i % 2 ? 16 : -16) + 2));
    }
    ctx.restore();
}

function poem(ctx, lines, ink) {
    const top = 528, height = 206;
    ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (!lines.some(isVertical)) {
        lines.forEach((line, i) => { fit(ctx, line, W - 48, 22); ctx.fillText(line, W / 2, top + 76 + i * 42); });
        return;
    }
    lines.forEach((line, i) => {
        const chars = [...line];
        const step = Math.min(29, height / Math.max(1, chars.length));
        ctx.font = `500 ${step - 2}px ${serif}`;
        const start = top + (height - step * chars.length) / 2 + step / 2;
        chars.forEach((c, k) => ctx.fillText(c, W / 2 + (i ? -26 : 26), start + k * step));
    });
}

function slip(ctx, s, img, luckyLabel) {
    const ink = dark(s.paper) ? '#f7f2ea' : '#35292a';

    ctx.save();
    ctx.shadowColor = 'rgba(60, 40, 30, 0.22)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 12;
    ctx.fillStyle = s.paper; paperPath(ctx); ctx.fill();
    ctx.restore();

    // 打孔和繩圈
    ctx.strokeStyle = s.accent; ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(60, 40, 30, 0.28)';
    ctx.beginPath(); ctx.arc(W / 2, 44, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(W / 2, 44);
    ctx.bezierCurveTo(116, -30, 142, -100, W / 2, -72);
    ctx.bezierCurveTo(218, -100, 244, -30, W / 2, 44);
    ctx.stroke();

    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (s.name) { ctx.fillStyle = s.accent; fit(ctx, s.name, 240, 23, 600); ctx.fillText(s.name, W / 2, 86); }

    ctx.save();
    windowPath(ctx); ctx.clip();
    ctx.fillStyle = alpha(s.accent, 0.12); ctx.fillRect(WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h);
    if (img) cover(ctx, img, WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h, s.zoom, s.x, s.y);
    else motif(ctx, s.accent, s.paper);
    ctx.restore();
    ctx.strokeStyle = alpha(s.accent, 0.6); ctx.lineWidth = 2; windowPath(ctx); ctx.stroke();

    seal(ctx, s.rank, s.accent, s.paper);
    poem(ctx, s.poem, ink);

    ctx.fillStyle = s.accent;
    for (const x of [W / 2 - 18, W / 2, W / 2 + 18]) { ctx.beginPath(); ctx.arc(x, 748, 2.5, 0, Math.PI * 2); ctx.fill(); }

    ctx.textBaseline = 'middle';
    s.rows.forEach((row, i) => {
        const y = 772 + i * 27;
        ctx.fillStyle = alpha(s.accent, 0.14);
        ctx.beginPath(); ctx.roundRect?.(34, y - 12, 68, 24, 12); ctx.fill();
        ctx.fillStyle = s.accent; ctx.textAlign = 'center'; fit(ctx, row.label, 60, 14, 600); ctx.fillText(row.label, 68, y + 1);
        ctx.fillStyle = ink; ctx.textAlign = 'left'; fit(ctx, row.text, 216, 16); ctx.fillText(row.text, 112, y + 1);
    });

    if (s.lucky) {
        const text = `${luckyLabel}・${s.lucky}`;
        ctx.textAlign = 'center'; ctx.fillStyle = s.accent; fit(ctx, text, 270, 14);
        const w = ctx.measureText(text).width + 28;
        ctx.save();
        ctx.setLineDash([4, 4]); ctx.strokeStyle = alpha(s.accent, 0.7); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect?.((W - w) / 2, 846, w, 24, 12); ctx.stroke();
        ctx.restore();
        ctx.fillText(text, W / 2, 859);
    }
}

function effects(ctx, fx, t, width, height, count) {
    if (fx.petals) {
        for (let i = 0; i < count; i++) {
            const p = particle(i, t, width, height);
            ctx.save();
            ctx.translate(p.x, p.y); ctx.rotate(p.spin);
            ctx.fillStyle = i % 3 ? 'rgba(244, 172, 190, 0.9)' : 'rgba(255, 214, 224, 0.95)';
            ctx.beginPath(); ctx.ellipse(0, 0, p.size * 1.25, p.size * 0.65, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        }
    }
    if (fx.snow) {
        ctx.save();
        ctx.shadowColor = 'rgba(80, 90, 120, 0.45)'; ctx.shadowBlur = 5; ctx.fillStyle = '#ffffff';
        for (let i = 0; i < count; i++) {
            const p = particle(i + 100, t, width, height);
            ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
    }
    if (fx.sparkle) {
        ctx.save();
        ctx.shadowColor = '#ffb300'; ctx.shadowBlur = 10; ctx.fillStyle = '#ffd45c';
        for (let i = 0; i < count; i++) {
            const p = particle(i + 200, 0, width, height); // 位置固定，只有忽明忽暗
            const glow = Math.sin((t + p.phase) * Math.PI * 2) ** 2;
            ctx.globalAlpha = glow;
            star(ctx, p.x, p.y, p.size * (0.8 + glow));
        }
        ctx.restore();
    }
}

// pics：{ slips: [每支籤的圖或 null], bg: 背景圖或 null }。t：特效的時間（0～1 一個循環）；p：抽籤出場的進度（1＝到位）；
// only：只有這一支做出場（不給就全部）；selected：預覽裡框起來的那一支（匯出時不給）；simplified：用簡體字型
export function drawSheet(ctx, design, pics, { t = 0, p = 1, only = -1, selected = -1, luckyLabel = '幸運物', simplified = false } = {}) {
    serif = simplified ? SERIFS.sc : SERIFS.tc;
    const n = design.slips.length, { width, height } = sheetSize(n);
    ctx.fillStyle = design.bg.color; ctx.fillRect(0, 0, width, height);
    if (pics.bg) cover(ctx, pics.bg, 0, 0, width, height);
    design.slips.forEach((s, i) => {
        const out = only < 0 ? slideAt(i, n, p) : i === only ? slideAt(0, 1, p) : 0;
        ctx.save();
        ctx.translate(slipX(i), SLIP.top + out * (height + 80));
        slip(ctx, s, pics.slips[i], luckyLabel);
        if (i === selected && n > 1) {
            ctx.setLineDash([10, 8]); ctx.strokeStyle = s.accent; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.roundRect?.(-14, -14, W + 28, SLIP.h + 28, 36); ctx.stroke();
            ctx.setLineDash([]);
        }
        ctx.restore();
    });
    effects(ctx, design.fx, t, width, height, 12 + n * 10);
}
