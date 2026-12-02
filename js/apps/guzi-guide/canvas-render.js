// 把設計稿畫到 Canvas，畫成像真的周邊：吧唧有金屬邊與亮面膜；立牌與掛件是有厚度、有反光的透明壓克力
// （立牌有底座、掛件有金屬環）；色紙有金邊與白色留邊；卡貼有白邊；痛包有提把、拉鍊、車線與透明窗。
// 圖層裁在各商品的「印刷範圍」裡，工藝效果（閃粉／鐳射／燙色／夜光／雙閃）疊在印刷範圍上。
// 只用到標準的 2D context 方法，沒有 DOM 相依，所以可以用假的 context 在 Node 裡測試。
// 預覽、縮圖、匯出圖片都走這一支，看到的就是匯出的樣子。調查依據見 docs/GUZI_RESEARCH.md。
import { TEXT_SIZE, BASE_SIZE, layerBox } from './design.js';
import { seededRng } from '../../core/seeded.js';

const TWO_PI = Math.PI * 2;
const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
const DEFAULT_BG = '#fff8f0';
const GOLD = ['#fff4cf', '#d9b04a', '#9b7424', '#f2d98a'];

function roundRect(ctx, x, y, w, h, r) {
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

// hex 與另一個顏色混合（t = 0 是原色、1 是 to），回傳 rgb()
function mix(hex, to, t) {
    const a = parseInt((/^#[0-9a-f]{6}$/i.test(hex) ? hex : DEFAULT_BG).slice(1), 16), b = parseInt(to.slice(1), 16);
    const c = s => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
    return `rgb(${c(16)},${c(8)},${c(0)})`;
}

// 目前畫布的縮放（陰影的模糊與位移不受 transform 影響，要自己乘上，預覽與匯出才會一樣）
const scaleOf = ctx => { const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null; return (t && t.a) || 1; };

// 只畫出陰影、不畫出形狀本身：把形狀畫到畫面外，陰影用負位移拉回來（透明的壓克力底下不能墊一個不透明的形狀）
function shadowOnly(ctx, outline, color, blur, dx, dy) {
    const OFF = 5000, k = scaleOf(ctx);
    ctx.save();
    ctx.translate(OFF, 0);
    ctx.shadowColor = color; ctx.shadowBlur = blur * k; ctx.shadowOffsetX = (dx - OFF) * k; ctx.shadowOffsetY = dy * k;
    outline(); ctx.fillStyle = '#000'; ctx.fill('evenodd');
    ctx.restore();
}

// 立在桌上的東西，底下一圈柔和的接地陰影
function groundShadow(ctx, cx, cy, rx, ry, alpha) {
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(50,35,20,${alpha})`); g.addColorStop(1, 'rgba(50,35,20,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, TWO_PI); ctx.fill();
    ctx.restore();
}

// 兩道斜斜的反光帶（要在已經裁好的範圍內呼叫）
function gloss(ctx, W, H, a) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.14, `rgba(255,255,255,${a})`); g.addColorStop(0.26, 'rgba(255,255,255,0)');
    g.addColorStop(0.58, 'rgba(255,255,255,0)'); g.addColorStop(0.66, `rgba(255,255,255,${a * 0.4})`); g.addColorStop(0.74, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

const metal = (ctx, x0, y0, x1, y1, stops = GOLD) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
    return g;
};

// 透明壓克力板的外觀：半透明的白底、帶藍的邊線
function acrylicBody(ctx, W, x, y, w, h) {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, 'rgba(255,255,255,0.84)'); g.addColorStop(1, 'rgba(222,236,246,0.84)');
    ctx.fillStyle = g; ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(95,135,165,0.55)'; ctx.lineWidth = Math.max(1, W * 0.006); ctx.stroke();
}

// 各種商品：outer 是整件的外形、art 是印刷範圍（圖層裁在這裡）；
// under 畫在外形底下（陰影、厚度、底座的背面），body 畫外形本身，over 畫在印刷範圍上面（反光、金屬配件）
const GEO = {
    // 吧唧：銀色金屬邊 ＋ 滿版印刷 ＋ 弧面亮膜
    badge: {
        outer(c, W, H) { c.beginPath(); c.arc(W / 2, H / 2, Math.min(W, H) * 0.46, 0, TWO_PI); },
        art(c, W, H) { c.beginPath(); c.arc(W / 2, H / 2, Math.min(W, H) * 0.46 * 0.925, 0, TWO_PI); },
        under(c, W, H) { const S = Math.min(W, H); shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.34)', S * 0.05, 0, S * 0.025); },
        body(c, W, H) {
            this.outer(c, W, H);
            c.fillStyle = metal(c, 0, 0, W, H, ['#fbfcfd', '#aeb4bd', '#f1f3f6', '#7f8791', '#e9ebef']); c.fill();
        },
        over(c, W, H) {
            const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.46, ra = R * 0.925;
            c.save(); this.art(c, W, H); c.clip();
            const edge = c.createRadialGradient(cx, cy, ra * 0.55, cx, cy, ra);
            edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,0.2)');
            c.fillStyle = edge; c.fillRect(0, 0, W, H);
            const hx = cx - ra * 0.35, hy = cy - ra * 0.45, hi = c.createRadialGradient(hx, hy, 0, hx, hy, ra * 0.95);
            hi.addColorStop(0, 'rgba(255,255,255,0.6)'); hi.addColorStop(0.5, 'rgba(255,255,255,0.14)'); hi.addColorStop(1, 'rgba(255,255,255,0)');
            c.fillStyle = hi; c.fillRect(0, 0, W, H);
            c.beginPath(); c.ellipse(cx - ra * 0.4, cy - ra * 0.55, ra * 0.42, ra * 0.1, -0.62, 0, TWO_PI);
            c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill();
            c.restore();
            c.save(); c.lineWidth = Math.max(1, W * 0.005);
            this.outer(c, W, H); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.stroke();
            this.art(c, W, H); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.stroke();
            c.restore();
        }
    },
    // 立牌：透明壓克力板（一圈白邊、有厚度）插在透明底座上
    standee: {
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.07, H * 0.02, W * 0.86, H * 0.845, W * 0.07); },
        art(c, W, H) { const m = W * 0.03; c.beginPath(); roundRect(c, W * 0.07 + m, H * 0.02 + m, W * 0.86 - 2 * m, H * 0.845 - 2 * m, W * 0.042); },
        under(c, W, H) {
            groundShadow(c, W / 2, H * 0.945, W * 0.44, H * 0.045, 0.34);
            shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.25)', W * 0.03, W * 0.01, H * 0.012);
            c.beginPath(); roundRect(c, W * 0.07 + W * 0.014, H * 0.02 + W * 0.014, W * 0.86, H * 0.845, W * 0.07);
            c.fillStyle = 'rgba(125,165,190,0.5)'; c.fill();
            c.beginPath(); c.rect(W * 0.4, H * 0.84, W * 0.2, H * 0.095);
            c.fillStyle = 'rgba(215,230,240,0.9)'; c.fill(); c.strokeStyle = 'rgba(100,140,170,0.5)'; c.lineWidth = Math.max(1, W * 0.005); c.stroke();
        },
        body(c, W, H) { this.outer(c, W, H); acrylicBody(c, W, W * 0.07, H * 0.02, W * 0.86, H * 0.845); },
        over(c, W, H) {
            c.save(); this.outer(c, W, H); c.clip(); gloss(c, W, H, 0.36); c.restore();
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = Math.max(1, W * 0.01); c.stroke(); c.restore();
            c.save(); // 底座：透明的小圓台，板子插在中間的槽裡
            c.beginPath(); c.ellipse(W / 2, H * 0.935, W * 0.37, H * 0.042, 0, 0, TWO_PI);
            c.fillStyle = 'rgba(205,225,238,0.55)'; c.fill(); c.strokeStyle = 'rgba(100,140,170,0.65)'; c.lineWidth = Math.max(1, W * 0.006); c.stroke();
            c.beginPath(); c.ellipse(W / 2, H * 0.93, W * 0.2, H * 0.012, 0, 0, TWO_PI);
            c.fillStyle = 'rgba(60,90,115,0.5)'; c.fill();
            c.restore();
        }
    },
    // 掛件：壓克力小板，上面有孔，穿兩個金屬環
    keychain: {
        hole: { x: 0.5, y: 0.25, r: 0.036 },
        outer(c, W, H) {
            const h = this.hole; c.beginPath(); roundRect(c, W * 0.07, H * 0.17, W * 0.86, H * 0.79, W * 0.16);
            c.moveTo(W * (h.x + h.r), H * h.y); c.arc(W * h.x, H * h.y, W * h.r, 0, TWO_PI, true);
        },
        art(c, W, H) {
            const h = this.hole, m = W * 0.03; c.beginPath(); roundRect(c, W * 0.07 + m, H * 0.17 + m, W * 0.86 - 2 * m, H * 0.79 - 2 * m, W * 0.11);
            c.moveTo(W * (h.x + h.r + 0.012), H * h.y); c.arc(W * h.x, H * h.y, W * (h.r + 0.012), 0, TWO_PI, true);
        },
        under(c, W, H) {
            shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.28)', W * 0.03, W * 0.012, H * 0.016);
            c.beginPath(); roundRect(c, W * 0.07 + W * 0.014, H * 0.17 + W * 0.014, W * 0.86, H * 0.79, W * 0.16);
            c.fillStyle = 'rgba(125,165,190,0.5)'; c.fill();
        },
        body(c, W, H) { this.outer(c, W, H); acrylicBody(c, W, W * 0.07, H * 0.17, W * 0.86, H * 0.79); },
        over(c, W, H) {
            const h = this.hole;
            c.save(); this.outer(c, W, H); c.clip('evenodd'); gloss(c, W, H, 0.34); c.restore();
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = Math.max(1, W * 0.01); c.stroke(); c.restore();
            c.save(); c.lineCap = 'round';
            c.beginPath(); c.ellipse(W * h.x, H * 0.13, W * 0.055, H * 0.105, 0, 0, TWO_PI);
            c.strokeStyle = metal(c, W * 0.44, 0, W * 0.56, 0); c.lineWidth = Math.max(1.5, W * 0.018); c.stroke();
            c.beginPath(); c.ellipse(W * h.x, H * 0.04, W * 0.032, H * 0.035, 0, 0, TWO_PI);
            c.strokeStyle = metal(c, W * 0.46, 0, W * 0.54, 0); c.lineWidth = Math.max(1.5, W * 0.014); c.stroke();
            c.restore();
        }
    },
    // 色紙：厚紙板，邊緣一圈金邊，印刷範圍外有白色留邊
    shikishi: {
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.03, H * 0.03, W * 0.94, H * 0.94, W * 0.006); },
        art(c, W, H) { const m = W * 0.04; c.beginPath(); c.rect(W * 0.03 + m, H * 0.03 + m, W * 0.94 - 2 * m, H * 0.94 - 2 * m); },
        under(c, W, H) {
            shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.3)', W * 0.04, W * 0.012, W * 0.018);
            c.beginPath(); roundRect(c, W * 0.03 + W * 0.013, H * 0.03 + W * 0.013, W * 0.94, H * 0.94, W * 0.006);
            c.fillStyle = '#e9dfc4'; c.fill(); c.strokeStyle = '#d6b45f'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
        },
        body(c, W, H) {
            this.outer(c, W, H); c.fillStyle = '#fdfbf4'; c.fill();
            c.strokeStyle = '#d6b45f'; c.lineWidth = Math.max(1, W * 0.007); c.stroke();
            c.beginPath(); roundRect(c, W * 0.042, H * 0.042, W * 0.916, H * 0.916, W * 0.004);
            c.strokeStyle = 'rgba(214,180,95,0.45)'; c.lineWidth = Math.max(1, W * 0.003); c.stroke();
        },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = Math.max(1, W * 0.003); c.stroke(); c.restore();
            c.save(); this.outer(c, W, H); c.clip(); gloss(c, W, H, 0.18); c.restore();
        }
    },
    // 卡貼：圓角卡片，一圈白邊，亮面
    card: {
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.04, H * 0.025, W * 0.92, H * 0.95, W * 0.07); },
        art(c, W, H) { const m = W * 0.035; c.beginPath(); roundRect(c, W * 0.04 + m, H * 0.025 + m, W * 0.92 - 2 * m, H * 0.95 - 2 * m, W * 0.04); },
        under(c, W, H) { shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.3)', W * 0.035, W * 0.008, H * 0.012); },
        body(c, W, H) { this.outer(c, W, H); c.fillStyle = '#ffffff'; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.13)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(0,0,0,0.09)'; c.lineWidth = Math.max(1, W * 0.003); c.stroke(); c.restore();
            c.save(); this.outer(c, W, H); c.clip(); gloss(c, W, H, 0.26); c.restore();
        }
    },
    // 痛包：皮質包身 ＋ 提把 ＋ 拉鍊 ＋ 車線，前面一個透明窗（圖放在窗裡）
    bag: {
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.05, H * 0.17, W * 0.9, H * 0.78, W * 0.09); },
        art(c, W, H) { c.beginPath(); roundRect(c, W * 0.1, H * 0.27, W * 0.8, H * 0.64, W * 0.05); },
        under(c, W, H, bg) {
            shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.32)', W * 0.04, W * 0.01, H * 0.016);
            c.save(); c.lineCap = 'round'; // 提把
            c.beginPath(); c.moveTo(W * 0.28, H * 0.2); c.bezierCurveTo(W * 0.28, H * 0.01, W * 0.72, H * 0.01, W * 0.72, H * 0.2);
            c.strokeStyle = mix(bg, '#3b2d24', 0.58); c.lineWidth = W * 0.036; c.stroke();
            c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = W * 0.01; c.stroke();
            c.restore();
        },
        body(c, W, H, bg) {
            this.outer(c, W, H);
            const g = c.createLinearGradient(W * 0.05, H * 0.17, W * 0.95, H * 0.95);
            g.addColorStop(0, mix(bg, '#3b2d24', 0.34)); g.addColorStop(1, mix(bg, '#3b2d24', 0.58));
            c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = Math.max(1, W * 0.005); c.stroke();
            c.save(); // 車線
            c.beginPath(); roundRect(c, W * 0.072, H * 0.19, W * 0.856, H * 0.734, W * 0.07);
            c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = Math.max(1, W * 0.005); c.setLineDash([W * 0.016, W * 0.011]); c.stroke();
            c.restore();
            c.save(); // 拉鍊與拉片
            c.beginPath(); c.moveTo(W * 0.09, H * 0.235); c.lineTo(W * 0.91, H * 0.235);
            c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = W * 0.012; c.stroke();
            c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = W * 0.007; c.setLineDash([W * 0.008, W * 0.008]); c.stroke();
            c.restore();
            c.beginPath(); roundRect(c, W * 0.79, H * 0.222, W * 0.055, H * 0.052, W * 0.01);
            c.fillStyle = metal(c, W * 0.79, 0, W * 0.845, 0); c.fill();
        },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.clip(); gloss(c, W, H, 0.3); c.restore();
            c.save(); this.art(c, W, H);
            c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = Math.max(1, W * 0.016); c.stroke();
            c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = Math.max(1, W * 0.01); c.stroke();
            c.restore();
        }
    }
};
function paintFinish(ctx, finish, W, H, artPath) {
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
        artPath(ctx, W, H);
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

function sparkle(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.22, y - r * 0.22); ctx.lineTo(x + r, y); ctx.lineTo(x + r * 0.22, y + r * 0.22);
    ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.22, y + r * 0.22); ctx.lineTo(x - r, y); ctx.lineTo(x - r * 0.22, y - r * 0.22);
    ctx.closePath(); ctx.fill();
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
    const g = GEO[design.kind] || GEO.card, bg = /^#[0-9a-f]{6}$/i.test(design.bg) ? design.bg : DEFAULT_BG;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    g.under(ctx, W, H, bg);
    if (design.finish === 'glow') { // 夜光：整件外圍一圈淡淡的光
        ctx.save(); ctx.shadowColor = 'rgba(255,236,120,0.9)'; ctx.shadowBlur = W * 0.05 * scaleOf(ctx);
        g.outer(ctx, W, H); ctx.fillStyle = 'rgba(255,248,200,0.6)'; ctx.fill('evenodd'); ctx.restore();
    }
    g.body(ctx, W, H, bg);
    ctx.save();
    g.art(ctx, W, H);
    ctx.clip('evenodd');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    design.layers.forEach(l => drawLayer(ctx, l, W, H, getImage));
    paintFinish(ctx, design.finish, W, H, g.art.bind(g));
    ctx.restore();
    g.over(ctx, W, H, bg);
    const sel = selectedId && design.layers.find(l => l.id === selectedId);
    if (sel) drawSelection(ctx, sel, W, H);
    ctx.restore();
}
