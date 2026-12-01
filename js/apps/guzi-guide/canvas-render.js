// 把設計稿畫到 Canvas：商品外形、底色、圖層、工藝效果（閃粉／鐳射／燙色／夜光／雙閃）、選取框。
// 只用到標準的 2D context 方法，沒有 DOM 相依，所以可以用假的 context 在 Node 裡測試。
// 預覽、縮圖、匯出圖片都走這一支，看到的就是匯出的樣子。
import { BASE_SIZE, TEXT_SIZE, layerBox } from './design.js';
import { seededRng } from '../../core/seeded.js';

const TWO_PI = Math.PI * 2;
const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

function roundRect(ctx, x, y, w, h, r) {
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

// 商品主體的外形（圖層會被裁在這個範圍裡）。鑰匙圈有個孔，用 evenodd 挖掉
function bodyPath(ctx, kind, W, H) {
    ctx.beginPath();
    if (kind === 'badge') ctx.arc(W / 2, H / 2, Math.min(W, H) / 2 - 1, 0, TWO_PI);
    else if (kind === 'standee') roundRect(ctx, 0, 0, W, H * 0.86, W * 0.08);
    else if (kind === 'keychain') {
        roundRect(ctx, W * 0.06, H * 0.14, W * 0.88, H * 0.84, W * 0.16);
        ctx.moveTo(W / 2 + W * 0.045, H * 0.23);
        ctx.arc(W / 2, H * 0.23, W * 0.045, 0, TWO_PI, true);
    } else if (kind === 'shikishi') roundRect(ctx, 0, 0, W, H, W * 0.012);
    else if (kind === 'bag') roundRect(ctx, W * 0.04, H * 0.16, W * 0.92, H * 0.82, W * 0.08);
    else roundRect(ctx, 0, 0, W, H, W * 0.06); // card 與其他
}

// 主體之外的配件：立牌底座、鑰匙圈的環、痛包的提把、外框線
function drawExtras(ctx, kind, W, H) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.14)';
    ctx.lineWidth = Math.max(1, W * 0.006);
    bodyPath(ctx, kind, W, H);
    ctx.stroke();
    if (kind === 'standee') {
        ctx.beginPath(); roundRect(ctx, W * 0.18, H * 0.88, W * 0.64, H * 0.12, W * 0.03);
        ctx.fillStyle = 'rgba(150,160,180,0.35)'; ctx.fill(); ctx.stroke();
    } else if (kind === 'keychain') {
        ctx.beginPath(); ctx.arc(W / 2, H * 0.085, W * 0.06, 0, TWO_PI);
        ctx.strokeStyle = '#9aa0a6'; ctx.lineWidth = W * 0.014; ctx.stroke();
    } else if (kind === 'bag') {
        ctx.beginPath(); ctx.arc(W / 2, H * 0.16, W * 0.2, Math.PI, 0);
        ctx.strokeStyle = '#8a7a6e'; ctx.lineWidth = W * 0.03; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(W * 0.08, H * 0.27); ctx.lineTo(W * 0.92, H * 0.27);
        ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = W * 0.008; ctx.setLineDash([W * 0.02, W * 0.015]); ctx.stroke();
    } else if (kind === 'shikishi') {
        ctx.beginPath(); roundRect(ctx, W * 0.03, H * 0.03, W * 0.94, H * 0.94, W * 0.01);
        ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.stroke();
    }
    ctx.restore();
}

function sparkle(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.22, y - r * 0.22); ctx.lineTo(x + r, y); ctx.lineTo(x + r * 0.22, y + r * 0.22);
    ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.22, y + r * 0.22); ctx.lineTo(x - r, y); ctx.lineTo(x - r * 0.22, y - r * 0.22);
    ctx.closePath(); ctx.fill();
}

// 工藝效果：畫在圖層上面（已經裁在主體裡）。同一張圖換工藝就是另一個款
function paintFinish(ctx, finish, kind, W, H) {
    if (finish === 'glitter') {
        const rng = seededRng(7);
        for (let i = 0; i < 48; i++) {
            ctx.fillStyle = `rgba(255,255,255,${0.45 + rng() * 0.55})`;
            const x = rng() * W, y = rng() * H, r = (0.004 + rng() * 0.013) * W;
            if (i % 3) { ctx.beginPath(); ctx.arc(x, y, r * 0.6, 0, TWO_PI); ctx.fill(); } else sparkle(ctx, x, y, r * 1.8);
        }
    } else if (finish === 'laser') {
        const g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.28, 'rgba(255,150,220,0.3)'); g.addColorStop(0.5, 'rgba(255,255,255,0.5)');
        g.addColorStop(0.72, 'rgba(120,220,255,0.3)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else if (finish === 'emboss') {
        bodyPath(ctx, kind, W, H);
        ctx.strokeStyle = 'rgba(217,180,90,0.95)'; ctx.lineWidth = W * 0.05; ctx.stroke();
        const g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, 'rgba(255,240,190,0.35)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(160,120,40,0.18)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else if (finish === 'glow') {
        const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7);
        g.addColorStop(0, 'rgba(255,250,170,0.3)'); g.addColorStop(1, 'rgba(255,250,170,0.05)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    } else if (finish === 'holo') {
        ctx.globalAlpha = 0.3;
        if (typeof ctx.createConicGradient === 'function') {
            const g = ctx.createConicGradient(0, W / 2, H / 2);
            ['#ff4fa3', '#ffd34f', '#4fe0ff', '#a470ff', '#ff4fa3'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
            ctx.fillStyle = g;
        } else {
            const g = ctx.createLinearGradient(0, 0, W, H);
            ['#ff4fa3', '#ffd34f', '#4fe0ff', '#a470ff'].forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
            ctx.fillStyle = g;
        }
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
    }
}

function shapePath(ctx, shape, s) {
    const h = s / 2;
    ctx.beginPath();
    if (shape === 'square') roundRect(ctx, -h, -h, s, s, s * 0.12);
    else if (shape === 'heart') {
        ctx.moveTo(0, h * 0.85);
        ctx.bezierCurveTo(-h * 1.3, h * 0.1, -h * 0.9, -h * 0.9, 0, -h * 0.35);
        ctx.bezierCurveTo(h * 0.9, -h * 0.9, h * 1.3, h * 0.1, 0, h * 0.85);
        ctx.closePath();
    } else if (shape === 'star') {
        for (let i = 0; i < 10; i++) {
            const r = i % 2 ? h * 0.45 : h, a = -Math.PI / 2 + (i * Math.PI) / 5;
            ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
    } else ctx.arc(0, 0, h, 0, TWO_PI);
}

function drawImageCover(ctx, img, s, circle) {
    ctx.save();
    ctx.beginPath();
    if (circle) ctx.arc(0, 0, s / 2, 0, TWO_PI); else roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.06);
    ctx.clip();
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.max(s / iw, s / ih);
    ctx.drawImage(img, -(iw * k) / 2, -(ih * k) / 2, iw * k, ih * k);
    ctx.restore();
}

function drawLayer(ctx, l, W, H, getImage) {
    ctx.save();
    ctx.translate(l.x * W, l.y * H);
    ctx.rotate((l.rot * Math.PI) / 180);
    ctx.globalAlpha = l.opacity;
    const s = BASE_SIZE * l.scale * W;
    if (l.type === 'text') {
        const size = TEXT_SIZE * l.scale * W;
        ctx.font = `700 ${size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = size * 0.16; ctx.strokeText(l.text, 0, 0); // 貼紙感的白邊，疊在任何底色上都看得清楚
        ctx.fillStyle = l.color; ctx.fillText(l.text, 0, 0);
    } else if (l.type === 'emoji') {
        ctx.font = `${s * 0.85}px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(l.text, 0, 0);
    } else if (l.type === 'shape') {
        shapePath(ctx, l.shape, s); ctx.fillStyle = l.color; ctx.fill();
    } else {
        const img = getImage ? getImage(l) : null;
        if (img) drawImageCover(ctx, img, s, l.type === 'avatar');
        else { // 圖還沒載入（或沒有頭像）：先畫個淡灰色的位置
            ctx.beginPath(); if (l.type === 'avatar') ctx.arc(0, 0, s / 2, 0, TWO_PI); else roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.06);
            ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fill();
        }
    }
    ctx.restore();
}

function drawSelection(ctx, l, W, H) {
    const { w, h } = layerBox(l), pad = W * 0.012;
    ctx.save();
    ctx.translate(l.x * W, l.y * H);
    ctx.rotate((l.rot * Math.PI) / 180);
    ctx.strokeStyle = '#ff6d00'; ctx.lineWidth = Math.max(1.5, W * 0.006); ctx.setLineDash([W * 0.02, W * 0.014]);
    ctx.strokeRect(-(w * W) / 2 - pad, -(h * W) / 2 - pad, w * W + pad * 2, h * W + pad * 2);
    ctx.restore();
}

// 把設計稿畫在 (0,0)–(W,H)。selectedId 有值時加上選取框（預覽用，匯出與縮圖不要傳）
export function drawDesign(ctx, design, W, H, { getImage = null, selectedId = null } = {}) {
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    if (design.finish === 'glow') { // 夜光：主體外圍一圈淡淡的光
        ctx.save(); ctx.shadowColor = 'rgba(255,236,120,0.9)'; ctx.shadowBlur = W * 0.05;
        bodyPath(ctx, design.kind, W, H); ctx.fillStyle = design.bg; ctx.fill('evenodd'); ctx.restore();
    }
    ctx.save();
    bodyPath(ctx, design.kind, W, H);
    ctx.clip('evenodd');
    ctx.fillStyle = design.bg; ctx.fillRect(0, 0, W, H);
    design.layers.forEach(l => drawLayer(ctx, l, W, H, getImage));
    paintFinish(ctx, design.finish, design.kind, W, H);
    ctx.restore();
    drawExtras(ctx, design.kind, W, H);
    const sel = selectedId && design.layers.find(l => l.id === selectedId);
    if (sel) drawSelection(ctx, sel, W, H);
    ctx.restore();
}
