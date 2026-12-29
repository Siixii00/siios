// 把設計稿畫到 Canvas，畫成像真的周邊：吧唧有金屬邊與亮面膜；立牌與掛件是有厚度、有反光的透明壓克力
// （立牌有底座、掛件有金屬環）；色紙有金邊與白色留邊；卡貼有白邊；痛包有提把、拉鍊、車線與透明窗；
// 吧唧另有方形、愛心、星形、花邊與琺瑯徽章，還有拍立得（單張、拼貼、四格、拍貼機四格條）、應援扇、馬克杯、帆布袋、亞克力磚、手機殼，以及貼紙、明信片、小卡、票券、書籤、筆記本、資料夾、拼圖、吊飾、透卡、燈牌、冰箱貼、滑鼠墊、桌墊、鐵盒、杯墊、保溫瓶、零錢包、抱枕、T恤，以及六角與貓咪吧唧、行李吊牌、信封、便利貼、二格與三格相片條、小圓鏡、畫框、盤子、毛巾、方巾、束口袋，再加熊與兔子吧唧、月曆、紙袋、御守、繪馬、金屬名牌、鍵帽、雨傘、毛毯、筆袋、香氛蠟燭。
// 圖層裁在各商品的「印刷範圍」裡，工藝效果（閃粉／鐳射／燙色／夜光／雙閃）疊在印刷範圍上。
// 只用到標準的 2D context 方法，沒有 DOM 相依，所以可以用假的 context 在 Node 裡測試。
// 預覽、縮圖、匯出圖片都走這一支，看到的就是匯出的樣子。調查依據見 docs/GUZI_RESEARCH.md。
import { TEXT_SIZE, BASE_SIZE, layerBox, aspectOf } from './design.js';
import { seededRng } from '../../core/seeded.js';
import { recordPath, shapesOf } from './outline.js';
import { DIECUT, diecutOutline, marginOf } from './diecut.js';
import { sizeMm } from './form3d.js';
import { solidGeo } from './canvas-solid.js';
import { cutout } from './cutout.js';
import { discGeo } from './canvas-disc.js';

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

// 吧唧家族：同一套金屬邊與亮膜，只換外形。outline(c, cx, cy, R) 在 (cx, cy) 畫出半徑約 R 的外形路徑。
// 印刷範圍就是整個外形；金屬邊是沿外形描一條粗線、裁在外形裡、畫在圖層上面，所以不管什麼外形，邊的寬度都一樣。
const SILVER = ['#fbfcfd', '#aeb4bd', '#f1f3f6', '#7f8791', '#e9ebef'];
// parts 是 [中心 x, 中心 y, 半徑 x, 半徑 y]（以 R 計，相對外形的中心）；外形的中心要在其中一個圓裡面，耳朵要和頭相連
const blob = parts => (c, cx, cy, R) => {
    const N = 180;
    for (let i = 0; i < N; i++) {
        const a = (i / N) * TWO_PI, dx = Math.cos(a), dy = Math.sin(a);
        let t = 0;
        for (const [px, py, rx, ry] of parts) { // 從中心出發的射線，與橢圓的遠端交點（把座標除以半徑，就是解單位圓）
            const ox = -px / rx, oy = -py / ry, ux = dx / rx, uy = dy / ry, A = ux * ux + uy * uy, B = 2 * (ox * ux + oy * uy), D = B * B - 4 * A * (ox * ox + oy * oy - 1);
            if (D >= 0) t = Math.max(t, (-B + Math.sqrt(D)) / (2 * A));
        }
        c[i ? 'lineTo' : 'moveTo'](cx + dx * t * R, cy + dy * t * R);
    }
    c.closePath();
};
const outlines = {
    square: (c, cx, cy, R) => roundRect(c, cx - R * 0.96, cy - R * 0.96, R * 1.92, R * 1.92, R * 0.3),
    heart(c, cx, cy, R) {
        const h = R * 1.2, y = cy - h * 0.17;
        c.moveTo(cx, y + h * 0.85);
        c.bezierCurveTo(cx - h * 1.3, y + h * 0.1, cx - h * 0.9, y - h * 0.9, cx, y - h * 0.35);
        c.bezierCurveTo(cx + h * 0.9, y - h * 0.9, cx + h * 1.3, y + h * 0.1, cx, y + h * 0.85);
        c.closePath();
    },
    star(c, cx, cy, R) {
        for (let i = 0; i < 10; i++) {
            const r = i % 2 ? R * 0.52 : R * 1.06, a = -Math.PI / 2 + (i * Math.PI) / 5;
            c[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + R * 0.1 + Math.sin(a) * r);
        }
        c.closePath();
    },
    flower(c, cx, cy, R) { // 八個圓弧的花邊（餅乾邊）
        for (let i = 0; i <= 96; i++) {
            const a = (i / 96) * TWO_PI, r = R * (0.84 + 0.16 * Math.abs(Math.cos(a * 4)));
            c[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        c.closePath();
    },
    hex(c, cx, cy, R) { // 尖頭朝上的六角形
        for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 3; c[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * R * 1.04, cy + Math.sin(a) * R * 1.04); }
        c.closePath();
    },
    cat(c, cx, cy, R) { // 貓頭：圓臉加兩隻三角形的耳朵
        const hy = cy + R * 0.14, r = R * 0.84, d = Math.PI / 180, P = a => [cx + Math.cos(a * d) * r, hy + Math.sin(a * d) * r];
        c.moveTo(...P(-150)); c.lineTo(cx - R * 0.66, cy - R * 0.98); c.lineTo(...P(-100));
        c.arc(cx, hy, r, -100 * d, -80 * d);
        c.lineTo(cx + R * 0.66, cy - R * 0.98); c.lineTo(...P(-30));
        c.arc(cx, hy, r, -30 * d, 210 * d);
        c.closePath();
    },
    bear: blob([[0, 0.14, 0.82, 0.82], [-0.6, -0.58, 0.34, 0.34], [0.6, -0.58, 0.34, 0.34]]),
    bunny: blob([[0, 0.32, 0.7, 0.7], [-0.34, -0.5, 0.2, 0.5], [0.34, -0.5, 0.2, 0.5]]),
    shield(c, cx, cy, R) {
        const w = R * 0.92, top = cy - R * 0.96, k = R * 0.32;
        c.moveTo(cx - w, top + k); c.quadraticCurveTo(cx - w, top, cx - w + k, top);
        c.lineTo(cx + w - k, top); c.quadraticCurveTo(cx + w, top, cx + w, top + k);
        c.lineTo(cx + w, cy + R * 0.15); c.bezierCurveTo(cx + w, cy + R * 0.6, cx + R * 0.4, cy + R * 0.82, cx, cy + R * 1.02);
        c.bezierCurveTo(cx - R * 0.4, cy + R * 0.82, cx - w, cy + R * 0.6, cx - w, cy + R * 0.15);
        c.closePath();
    }
};
function badgeShape(outline, { stops = SILVER, rim = 0.08, dome = true, slot, ty } = {}) {
    return {
        ...(slot ? { slots: aspect => [softSlot(aspect, slot, ty)] } : {}),
        outer(c, W, H) { c.beginPath(); outline(c, W / 2, H / 2, Math.min(W, H) * 0.46); },
        art(c, W, H) { this.outer(c, W, H); },
        under(c, W, H) { const S = Math.min(W, H); shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.34)', S * 0.05, 0, S * 0.025); },
        body(c, W, H) { this.outer(c, W, H); c.fillStyle = metal(c, 0, 0, W, H, stops); c.fill(); },
        over(c, W, H) {
            const R = Math.min(W, H) * 0.46, cx = W / 2, cy = H / 2;
            c.save(); this.outer(c, W, H); c.clip();
            if (dome) { // 弧面亮膜：邊緣略暗、左上一塊高光
                const edge = c.createRadialGradient(cx, cy, R * 0.5, cx, cy, R);
                edge.addColorStop(0, 'rgba(0,0,0,0)'); edge.addColorStop(1, 'rgba(0,0,0,0.2)');
                c.fillStyle = edge; c.fillRect(0, 0, W, H);
                const hx = cx - R * 0.32, hy = cy - R * 0.42, hi = c.createRadialGradient(hx, hy, 0, hx, hy, R * 0.9);
                hi.addColorStop(0, 'rgba(255,255,255,0.55)'); hi.addColorStop(0.5, 'rgba(255,255,255,0.13)'); hi.addColorStop(1, 'rgba(255,255,255,0)');
                c.fillStyle = hi; c.fillRect(0, 0, W, H);
            } else gloss(c, W, H, 0.2); // 琺瑯：平的，只有一點反光
            c.lineJoin = 'round'; c.lineWidth = R * rim * 2; // 金屬邊，裡側帶一點暗影像是斜面
            c.shadowColor = 'rgba(0,0,0,0.35)'; c.shadowBlur = R * 0.05 * scaleOf(c);
            c.strokeStyle = metal(c, 0, 0, W, H, stops); this.outer(c, W, H); c.stroke();
            c.restore();
            c.save(); c.lineWidth = Math.max(1, W * 0.005); this.outer(c, W, H); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.stroke(); c.restore();
        }
    };
}

// 新圖層一開始放的位置與（有窗的商品）硬性的印刷範圍。box 是 [x0, y0, x1, y1]（畫布比例）：
// x、y 是中心，ty 是文字的 y（貼在下緣上面），fit 是短邊（以寬度的比例計），rx、ry 是半寬、半高（畫布比例）
const boxSlot = (aspect, [x0, y0, x1, y1], ty = y1 - 0.1 * aspect) =>
    ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, ty, fit: Math.min(x1 - x0, (y1 - y0) / aspect), rx: (x1 - x0) / 2, ry: (y1 - y0) / 2 });

// 只是建議位置、沒有硬性範圍的位置表（吊飾、吧唧這類外形不是方的商品）
const softSlot = (aspect, box, ty) => { const { rx, ry, ...soft } = boxSlot(aspect, box, ty); return soft; };

// 相紙家族：一張白色的卡，上面開幾個相片窗，圖層只印在窗裡。
// wins(W, H) 回傳每個窗的 [x, y, w, h]。拍立得的相片範圍（單張的拍立得就是這一整塊）切成幾格，就是拼貼款與四格款。
// face 為真是滿版：整張卡都能印（白邊靠底色與貼圖自己做），窗只是新圖層一開始放的位置。
const photoRegion = (W, H) => [W * 0.11, H * 0.07, W * 0.78, W * 0.78];
function photoCard(wins, { face = false } = {}) {
    const frames = (c, W, H) => wins(W, H).forEach(([x, y, w, h]) => c.rect(x, y, w, h));
    return {
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.06, H * 0.03, W * 0.88, H * 0.94, W * 0.02); },
        art(c, W, H) { if (face) this.outer(c, W, H); else { c.beginPath(); frames(c, W, H); } },
        under(c, W, H) { shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.3)', W * 0.04, W * 0.008, H * 0.014); },
        body(c, W, H) {
            this.outer(c, W, H);
            const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#fffefa'); g.addColorStop(1, '#f1ece0');
            c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
        },
        over(c, W, H) {
            c.save(); this.art(c, W, H);
            if (!face) { c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = Math.max(1, W * 0.006); c.stroke(); } // 每個相片窗的暗框
            c.clip(); gloss(c, W, H, face ? 0.14 : 0.2); c.restore();
        },
        // 每個窗一個位置；滿版的整張都能印，沒有硬性的範圍（去掉 rx、ry），文字放在下面白邊的中間
        slots(aspect) {
            const H = 1 / aspect;
            return wins(1, H).map(([x, y, w, h]) => {
                const s = boxSlot(aspect, [x, y / H, x + w, (y + h) / H]);
                if (!face) return s;
                const { rx, ry, ...soft } = s;
                return { ...soft, ty: (y + h + H * 0.97) / 2 / H };
            });
        }
    };
}

// 拍貼機的長條相紙：n 個相片窗由上往下疊，下面留白邊
const strip = n => photoCard((W, H) => {
    const g = W * 0.04, top = H * 0.03 + W * 0.06, h = (H * 0.97 - W * 0.3 - top - (n - 1) * g) / n;
    return Array.from({ length: n }, (_, i) => [W * 0.12, top + i * (h + g), W * 0.76, h]);
});

// 片狀商品（外形是圓角長方形）：rect = [x, y, w, h]（x、w 以寬、y、h 以高為單位），r 是圓角（以寬計）。
// 印刷範圍預設是往內縮 inset（以寬計）的圓角長方形，也可以用 art = [x, y, w, h] 指定；fill 是 [左上, 右下] 的材質顏色（或 bg => [..]）；
// back(c, W, H, bg) 畫在外形底下（厚度、背板），decor(c, W, H, bg, path) 畫在印刷範圍上面（縫線、膠帶、線圈），
// path(m) 會把外形往內縮 m（以寬計）的路徑建好；slot 是新圖層一開始放的範圍 [x0, y0, x1, y1]（畫布比例，正中央不是好位置的才要給）
function sheet({ rect: [rx, ry, rw, rh], r = 0.02, inset = 0.03, art: artRect, fill = ['#fffefa', '#f1ece0'], glossA = 0.2, shadow = 0.3, back, decor, slot }) {
    const box = (c, W, H, m = 0) => roundRect(c, W * rx + m, H * ry + m, W * rw - 2 * m, H * rh - 2 * m, Math.max(0, W * r - m * 0.7));
    return {
        ...(slot ? { slots: aspect => [boxSlot(aspect, slot)] } : {}),
        outer(c, W, H) { c.beginPath(); box(c, W, H); },
        art(c, W, H) {
            c.beginPath();
            if (artRect) roundRect(c, W * artRect[0], H * artRect[1], W * artRect[2], H * artRect[3], W * Math.max(0, r - 0.01));
            else box(c, W, H, W * inset);
        },
        under(c, W, H, bg) {
            shadowOnly(c, () => this.outer(c, W, H), `rgba(40,28,18,${shadow})`, W * 0.04, W * 0.008, H * 0.014);
            if (back) back(c, W, H, bg);
        },
        body(c, W, H, bg) {
            this.outer(c, W, H);
            const [a, b] = typeof fill === 'function' ? fill(bg) : fill, g = c.createLinearGradient(0, 0, W, H);
            g.addColorStop(0, a); g.addColorStop(1, b);
            c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.14)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
        },
        over(c, W, H, bg) {
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
            c.clip(); gloss(c, W, H, glossA); c.restore();
            if (decor) decor(c, W, H, bg, m => { c.beginPath(); box(c, W, H, W * m); });
        }
    };
}

// 書：封面是印刷範圍，左邊是書脊，右邊與下面露出一點書頁。硬殼書（設定集、畫集）的書脊深一點、有摺線；平裝的同人誌在書脊上釘兩針騎馬釘
function book({ rect, art, hard = false }) {
    const [rx, ry, rw, rh] = rect, ink = hard ? 0.16 : 0.08;
    return sheet({
        rect, art, r: hard ? 0.018 : 0.008, glossA: hard ? 0.18 : 0.1, shadow: 0.28,
        fill: bg => [mix(bg, '#3b2d24', ink), mix(bg, '#3b2d24', ink * 2)],
        back(c, W, H) {
            const d = W * 0.014;
            c.beginPath(); roundRect(c, W * rx + d * 1.5, H * ry + d, W * rw, H * rh, W * 0.006);
            c.fillStyle = '#f6f1e6'; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = Math.max(1, W * 0.003); c.stroke();
        },
        decor(c, W, H, bg, path) {
            const x = W * rx, y = H * ry, w = W * 0.075, h = H * rh;
            c.save(); path(0); c.clip();
            c.fillStyle = hard ? 'rgba(0,0,0,0.16)' : 'rgba(0,0,0,0.07)'; c.fillRect(x, y, w, h); // 書脊
            c.beginPath(); c.moveTo(x + w, y); c.lineTo(x + w, y + h); c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = Math.max(1, W * 0.005); c.stroke(); // 書脊旁的摺線
            c.restore();
            if (hard) return;
            c.save(); c.lineCap = 'round'; c.lineWidth = Math.max(1.5, W * 0.01);
            for (const t of [0.28, 0.72]) { // 騎馬釘
                const sx = x + W * 0.03, sy = y + h * t;
                c.beginPath(); c.moveTo(sx, sy - H * 0.02); c.lineTo(sx, sy + H * 0.02); c.strokeStyle = metal(c, sx - W * 0.005, 0, sx + W * 0.005, 0, SILVER); c.stroke();
            }
            c.restore();
        }
    });
}

// 沿著外框一圈虛線的縫線（滑鼠墊、桌墊），m 是離邊的距離（以寬計）
const stitched = m => (c, W, H, bg, path) => {
    c.save(); path(m); c.setLineDash([W * 0.014, W * 0.01]); c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); c.restore();
};

// 一段切線，中間往 side（1 或 -1）那一邊凸出一個圓（拼圖的切線）
function knobLine(c, x0, y0, x1, y1, side, r) {
    const len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len, nx = -uy * side, ny = ux * side;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, d = r * 0.5, k = Math.sqrt(r * r - d * d), cx = mx + nx * d, cy = my + ny * d;
    const sx = mx - ux * k, sy = my - uy * k, ex = mx + ux * k, ey = my + uy * k;
    c.moveTo(x0, y0); c.lineTo(sx, sy);
    c.arc(cx, cy, r, Math.atan2(sy - cy, sx - cx), Math.atan2(ey - cy, ex - cx), ux * ny - uy * nx > 0);
    c.lineTo(x1, y1);
}
// 拼圖：4 × 3 片，內部的切線每段中間凸出一個圓，凸的方向交錯
function puzzleCuts(c, W, H) {
    const x0 = W * 0.04, y0 = H * 0.07, w = W * 0.92, h = H * 0.86, cols = 4, rows = 3, r = Math.min(w / cols, h / rows) * 0.13;
    c.beginPath();
    for (let i = 1; i < cols; i++) for (let j = 0; j < rows; j++) knobLine(c, x0 + (w * i) / cols, y0 + (h * j) / rows, x0 + (w * i) / cols, y0 + (h * (j + 1)) / rows, (i + j) % 2 ? 1 : -1, r);
    for (let j = 1; j < rows; j++) for (let i = 0; i < cols; i++) knobLine(c, x0 + (w * i) / cols, y0 + (h * j) / rows, x0 + (w * (i + 1)) / cols, y0 + (h * j) / rows, (i + j) % 2 ? 1 : -1, r);
    c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
}

// 壓克力吊飾：照外形裁的壓克力小板，一圈白邊，板上一個孔、穿一個金屬環。
// outline(c, cx, cy, R) 畫外形，hole = [dx, dy] 是孔的中心（以 R 計，相對外形的中心），slot 是新圖層一開始放的範圍（避開孔與金屬環）
const circleOutline = (c, cx, cy, R) => { c.moveTo(cx + R, cy); c.arc(cx, cy, R, 0, TWO_PI); };
function charm(outline, hole, slot) {
    const geo = (W, H) => ({ cx: W / 2, cy: H * 0.56, R: Math.min(W, H) * 0.38 });
    const holeAt = (c, W, H, k) => {
        const { cx, cy, R } = geo(W, H), x = cx + R * hole[0], y = cy + R * hole[1], r = R * 0.085 * k;
        c.moveTo(x + r, y); c.arc(x, y, r, 0, TWO_PI, true);
    };
    return {
        slots: aspect => [softSlot(aspect, slot)], // 只是建議的位置（避開孔與金屬環），整個外形都能印，沒有硬性範圍
        outer(c, W, H) { const { cx, cy, R } = geo(W, H); c.beginPath(); outline(c, cx, cy, R); holeAt(c, W, H, 1); },
        art(c, W, H) { const { cx, cy, R } = geo(W, H); c.beginPath(); outline(c, cx, cy, R * 0.9); holeAt(c, W, H, 1.5); },
        under(c, W, H) {
            const { cx, cy, R } = geo(W, H), d = W * 0.014;
            shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.28)', W * 0.03, W * 0.012, H * 0.016);
            c.beginPath(); outline(c, cx + d, cy + d, R); c.fillStyle = 'rgba(125,165,190,0.5)'; c.fill(); // 板子的厚度
        },
        body(c, W, H) { const { cx, cy, R } = geo(W, H); this.outer(c, W, H); acrylicBody(c, W, cx - R, cy - R, R * 2, R * 2); },
        over(c, W, H) {
            const { cx, cy, R } = geo(W, H), hx = cx + R * hole[0], hy = cy + R * hole[1];
            c.save(); this.outer(c, W, H); c.clip('evenodd'); gloss(c, W, H, 0.34); c.restore();
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = Math.max(1, W * 0.01); c.stroke(); c.restore();
            c.save(); c.beginPath(); c.ellipse(hx, hy - R * 0.2, R * 0.14, R * 0.22, 0, 0, TWO_PI); // 金屬環
            c.strokeStyle = metal(c, hx - R * 0.14, 0, hx + R * 0.14, 0); c.lineWidth = Math.max(1.5, R * 0.05); c.stroke(); c.restore();
        }
    };
}

// 抱枕的枕面：四個角尖尖的、四邊微微鼓出的方形（k 是往中心縮的比例）
function puffy(c, W, H, k = 1) {
    const S = Math.min(W, H), P = (x, y) => [W / 2 + (x - 0.5) * S * k, H / 2 + (y - 0.5) * S * k];
    const [x0, y0] = P(0.1, 0.1), [x1, y1] = P(0.9, 0.9), mx = W / 2, my = H / 2, bow = S * 0.05 * k;
    c.moveTo(x0, y0); c.quadraticCurveTo(mx, y0 - bow, x1, y0); c.quadraticCurveTo(x1 + bow, my, x1, y1);
    c.quadraticCurveTo(mx, y1 + bow, x0, y1); c.quadraticCurveTo(x0 - bow, my, x0, y0); c.closePath();
}

// T恤的外形：領口、肩線、兩隻袖子、下擺
function teePath(c, W, H) {
    c.moveTo(W * 0.36, H * 0.1); c.quadraticCurveTo(W * 0.5, H * 0.2, W * 0.64, H * 0.1);
    c.lineTo(W * 0.86, H * 0.19); c.lineTo(W * 0.98, H * 0.4); c.lineTo(W * 0.82, H * 0.47); c.lineTo(W * 0.77, H * 0.38);
    c.lineTo(W * 0.77, H * 0.93); c.lineTo(W * 0.23, H * 0.93); c.lineTo(W * 0.23, H * 0.38);
    c.lineTo(W * 0.18, H * 0.47); c.lineTo(W * 0.02, H * 0.4); c.lineTo(W * 0.14, H * 0.19); c.closePath();
}

// 票券的外形：左右中間各一個半圓缺口，撕線的上下各一個小缺口
function ticketPath(c, W, H) {
    const x0 = W * 0.04, x1 = W * 0.96, y0 = H * 0.1, y1 = H * 0.9, ym = H * 0.5, n = W * 0.05, px = W * 0.735, pn = W * 0.018;
    c.moveTo(x0, y0); c.lineTo(px - pn, y0); c.arc(px, y0, pn, Math.PI, 0, true); c.lineTo(x1, y0);
    c.lineTo(x1, ym - n); c.arc(x1, ym, n, -Math.PI / 2, Math.PI / 2, true); c.lineTo(x1, y1);
    c.lineTo(px + pn, y1); c.arc(px, y1, pn, 0, Math.PI, true); c.lineTo(x0, y1);
    c.lineTo(x0, ym + n); c.arc(x0, ym, n, Math.PI / 2, -Math.PI / 2, true); c.closePath();
}

// 各種商品：outer 是整件的外形、art 是印刷範圍（圖層裁在這裡）；
// under 畫在外形底下（陰影、厚度、底座的背面），body 畫外形本身，over 畫在印刷範圍上面（反光、金屬配件）
// ───── 照圖案切的商品（異形掛件、立牌、貼紙）─────
// 外形不是固定的：看圖層畫了什麼，沿著圖案往外留邊（diecut.js）。還沒放圖案（或不在瀏覽器裡）就用中間一個圓角方塊當示意
const GRID = 240; // 算外形用的格數（寬）
const scratch = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
function outlineFrom(design, alpha, w, h) {
    const spec = DIECUT[design.kind], mm = Math.max(w, h) / sizeMm(design.kind).long; // 一毫米是幾格
    return diecutOutline(alpha, w, h, { margin: marginOf(design) * mm, tab: (spec.tab || 0) * mm, foot: (spec.foot || 0) * mm });
}
const scaled = (cut, k) => cut && { outline: cut.outline.map(([x, y]) => [x * k, y * k]), hole: cut.hole && { x: cut.hole.x * k, y: cut.hole.y * k, r: cut.hole.r * k } };
function placeholder(design, W, H) {
    const w = GRID, h = Math.round((GRID * H) / W), alpha = new Uint8Array(w * h);
    for (let y = Math.round(h * 0.24); y < h * 0.8; y++) for (let x = Math.round(w * 0.22); x < w * 0.78; x++) alpha[y * w + x] = 255;
    return scaled(outlineFrom(design, alpha, w, h), W / w);
}

// source 是只有圖案（透明底）的畫布；回傳它座標裡的切割外形 { outline, hole }。沒有圖案（或讀不了像素：別的網站的圖）回傳 null
export function diecutContour(design, source) {
    try {
        const w = GRID, h = Math.round((GRID * source.height) / source.width), [, x] = scratch(w, h);
        x.drawImage(source, 0, 0, w, h);
        const data = x.getImageData(0, 0, w, h).data, alpha = new Uint8Array(w * h);
        for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
        return scaled(outlineFrom(design, alpha, w, h), source.width / w);
    } catch (_) { return null; }
}

function contourOfLayers(design, W, H, getImage) {
    if (typeof document === 'undefined') return null;
    const [c, x] = scratch(GRID * 2, Math.round((GRID * 2 * H) / W));
    const image = getImage ? l => (l.type === 'image' ? cutImage(getImage(l)) : getImage(l)) : null;
    design.layers.forEach(l => drawLayer(x, l, c.width, c.height, image, true));
    return scaled(diecutContour(design, c), W / c.width);
}

function diecutGeo(kind, found = null) {
    const spec = DIECUT[kind];
    const shape = (W, H) => found || placeholder({ kind }, W, H);
    const trace = (c, pts) => { pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.closePath(); };
    const path = (c, W, H) => {
        const { outline, hole } = shape(W, H);
        c.beginPath(); trace(c, outline);
        if (hole) { c.moveTo(hole.x + hole.r, hole.y); c.arc(hole.x, hole.y, hole.r, 0, TWO_PI, true); }
    };
    const bounds = (W, H) => {
        const xs = shape(W, H).outline.map(p => p[0]), ys = shape(W, H).outline.map(p => p[1]);
        return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    };
    return {
        diecut: true,
        bare: true, // 圖案去背、整張放進去（不裁切）
        slots: aspect => [boxSlot(aspect, [0.12, (spec.tab ? 0.2 : 0.12) * aspect, 0.88, 0.86 * aspect])],
        outer: path,
        art: path,
        under(c, W, H) {
            const b = bounds(W, H);
            if (spec.foot) groundShadow(c, (b.x0 + b.x1) / 2, b.y1 + H * 0.02, (b.x1 - b.x0) * 0.6, H * 0.03, 0.3);
            shadowOnly(c, () => path(c, W, H), 'rgba(40,28,18,0.26)', W * 0.03, W * 0.012, H * 0.016);
            if (spec.white) return;
            c.save(); c.translate(W * 0.012, W * 0.012); path(c, W, H); c.fillStyle = 'rgba(125,165,190,0.5)'; c.fill('evenodd'); c.restore(); // 板子的厚度
        },
        body(c, W, H) {
            const b = bounds(W, H);
            path(c, W, H);
            if (spec.white) { c.fillStyle = '#ffffff'; c.fill('evenodd'); } else acrylicBody(c, W, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
        },
        over(c, W, H) {
            const { outline, hole } = shape(W, H), b = bounds(W, H);
            c.save(); path(c, W, H); c.clip('evenodd'); gloss(c, W, H, spec.white ? 0.12 : 0.3); c.restore();
            path(c, W, H); c.strokeStyle = spec.white ? 'rgba(0,0,0,0.14)' : 'rgba(95,135,165,0.55)'; c.lineWidth = Math.max(1, W * 0.005); c.stroke();
            if (hole) { // 金屬環：只畫在壓克力外面，看起來是從孔穿到後面（3D 的正面貼圖也就不會沾到）
                c.save(); c.beginPath(); c.rect(0, 0, W, H); trace(c, outline); c.clip('evenodd');
                c.beginPath(); c.ellipse(hole.x, hole.y - hole.r * 3, hole.r * 1.7, hole.r * 3.2, 0, 0, TWO_PI);
                c.strokeStyle = metal(c, hole.x - hole.r * 1.7, 0, hole.x + hole.r * 1.7, 0, SILVER); c.lineWidth = Math.max(1.5, hole.r * 0.6); c.stroke();
                c.restore();
            }
            if (spec.foot) { // 透明的圓底座
                c.save(); c.beginPath(); c.ellipse((b.x0 + b.x1) / 2, b.y1, (b.x1 - b.x0) * 0.55, H * 0.035, 0, 0, TWO_PI);
                c.fillStyle = 'rgba(205,225,238,0.55)'; c.fill(); c.strokeStyle = 'rgba(100,140,170,0.65)'; c.lineWidth = Math.max(1, W * 0.006); c.stroke();
                c.restore();
            }
        }
    };
}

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
        slots: aspect => [boxSlot(aspect, [0.1, 0.27, 0.9, 0.91])], // 中間的透明窗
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
    },
    // 以下是後來加的商品。吧唧家族共用 badgeShape，換外形與金屬就是另一款
    badge_square: badgeShape(outlines.square),
    badge_heart: badgeShape(outlines.heart, { slot: [0.2, 0.15, 0.8, 0.67], ty: 0.66 }), // 下面收成尖角，文字與大圖要放高一點
    badge_star: badgeShape(outlines.star, { slot: [0.28, 0.3, 0.72, 0.78], ty: 0.68 }), // 星星的身體很小，預設的圖要縮小才放得進去
    badge_flower: badgeShape(outlines.flower),
    // 琺瑯徽章：金色的粗邊、平的琺瑯面（盾牌形）
    pin: badgeShape(outlines.shield, { stops: GOLD, rim: 0.1, dome: false }),
    badge_hex: badgeShape(outlines.hex),
    badge_cat: badgeShape(outlines.cat),
    badge_bear: badgeShape(outlines.bear),
    badge_bunny: badgeShape(outlines.bunny, { slot: [0.27, 0.4, 0.73, 0.9], ty: 0.84 }), // 耳朵中間有空隙，圖放在臉上
    // 亞克力磚：厚厚的透明壓克力塊，正面是印刷面，上面和右邊看得到磚的厚度
    block: {
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.05, H * 0.15, W * 0.76, H * 0.78, W * 0.015); },
        art(c, W, H) { const m = W * 0.03; c.beginPath(); roundRect(c, W * 0.05 + m, H * 0.15 + m, W * 0.76 - 2 * m, H * 0.78 - 2 * m, W * 0.01); },
        under(c, W, H) {
            const x0 = W * 0.05, y0 = H * 0.15, x1 = W * 0.81, y1 = H * 0.93, dx = W * 0.14, dy = -H * 0.09;
            groundShadow(c, W * 0.5, H * 0.955, W * 0.46, H * 0.03, 0.3);
            c.beginPath(); c.moveTo(x1, y0); c.lineTo(x1 + dx, y0 + dy); c.lineTo(x1 + dx, y1 + dy); c.lineTo(x1, y1); c.closePath(); // 右側面
            c.fillStyle = 'rgba(140,196,220,0.62)'; c.fill();
            c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + dx, y0 + dy); c.lineTo(x1 + dx, y0 + dy); c.lineTo(x1, y0); c.closePath(); // 上面
            c.fillStyle = 'rgba(224,243,252,0.85)'; c.fill();
            c.beginPath(); c.moveTo(x1, y0); c.lineTo(x1 + dx, y0 + dy); c.moveTo(x1, y1); c.lineTo(x1 + dx, y1 + dy);
            c.moveTo(x1 + dx, y0 + dy); c.lineTo(x1 + dx, y1 + dy); c.moveTo(x0, y0); c.lineTo(x0 + dx, y0 + dy); c.lineTo(x1 + dx, y0 + dy);
            c.strokeStyle = 'rgba(80,130,160,0.55)'; c.lineWidth = Math.max(1, W * 0.005); c.stroke();
        },
        body(c, W, H) { this.outer(c, W, H); acrylicBody(c, W, W * 0.05, H * 0.15, W * 0.76, H * 0.78); },
        over(c, W, H) {
            c.save(); this.outer(c, W, H); c.clip(); gloss(c, W, H, 0.34); c.restore();
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = Math.max(1, W * 0.008); c.stroke(); c.restore();
        }
    },
    // 拍立得：白色相紙，上面一個方形的相片範圍，下面留一大塊白邊
    polaroid: photoCard((W, H) => [photoRegion(W, H)]),
    // 滿版拍立得：拍立得形狀的卡，整張卡面都能印（白邊靠底色與貼圖自己做）
    polaroid_free: photoCard((W, H) => [photoRegion(W, H)], { face: true }),
    // 拼貼拍立得：同一張相紙，上面一張寬的、下面兩張小的
    polaroid_collage: photoCard((W, H) => {
        const [x, y, w] = photoRegion(W, H), g = W * 0.03, top = W * 0.44, half = (w - g) / 2, low = w - top - g;
        return [[x, y, w, top], [x, y + top + g, half, low], [x + half + g, y + top + g, half, low]];
    }),
    // 四格拍立得：同一張相紙，兩排兩格
    polaroid_4: photoCard((W, H) => {
        const [x, y, w] = photoRegion(W, H), g = W * 0.03, s = (w - g) / 2;
        return [[x, y, s, s], [x + s + g, y, s, s], [x, y + s + g, s, s], [x + s + g, y + s + g, s, s]];
    }),
    // 拍貼機：長條的相紙，四個（也有二個、三個）相片窗由上往下疊，下面留白邊
    photostrip: strip(4),
    photostrip_2: strip(2),
    photostrip_3: strip(3),
    // 應援扇：圓形的扇面（一圈白色塑膠邊），底下接一支把手
    fan: {
        outer(c, W, H) { c.beginPath(); c.arc(W / 2, H * 0.38, W * 0.47, 0, TWO_PI); },
        slots: aspect => [{ x: 0.5, y: 0.38, ty: 0.56, rx: 0.437, ry: 0.437 * aspect }], // 扇面的外接方框（圓角附近不算越界，不縮 scale：整片扇面本來就可以鋪滿）
        art(c, W, H) { c.beginPath(); c.arc(W / 2, H * 0.38, W * 0.47 * 0.93, 0, TWO_PI); },
        under(c, W, H) {
            shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.3)', W * 0.04, W * 0.01, H * 0.014);
            c.beginPath(); roundRect(c, W * 0.42, H * 0.68, W * 0.16, H * 0.3, W * 0.05); // 把手
            const g = c.createLinearGradient(W * 0.42, 0, W * 0.58, 0);
            g.addColorStop(0, '#d8bd92'); g.addColorStop(0.45, '#f3e2c2'); g.addColorStop(1, '#c0a070');
            c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(80,55,30,0.35)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
        },
        body(c, W, H) { this.outer(c, W, H); c.fillStyle = '#fbfbfa'; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.14)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); c.clip(); gloss(c, W, H, 0.24); c.restore();
            c.beginPath(); roundRect(c, W * 0.4, H * 0.725, W * 0.2, H * 0.055, W * 0.02); // 扇面與把手接合處的塑膠套
            c.fillStyle = '#f4f1ea'; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
        }
    },
    // 馬克杯：白色陶瓷杯身（圖印在正面，兩側有圓柱的明暗）、右邊一個把手、上面一圈杯口
    mug: {
        slots: aspect => [boxSlot(aspect, [0.1, 0.2, 0.7, 0.84])], // 杯身正面的印刷範圍
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.06, H * 0.1, W * 0.68, H * 0.8, W * 0.045); },
        art(c, W, H) { c.beginPath(); roundRect(c, W * 0.1, H * 0.2, W * 0.6, H * 0.64, W * 0.02); },
        under(c, W, H) {
            groundShadow(c, W * 0.46, H * 0.92, W * 0.5, H * 0.04, 0.3);
            c.save(); c.beginPath(); c.ellipse(W * 0.72, H * 0.5, W * 0.17, H * 0.21, 0, 0, TWO_PI); // 把手（左半被杯身蓋住）
            c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = W * 0.062; c.stroke();
            c.strokeStyle = '#eee9df'; c.lineWidth = W * 0.05; c.stroke();
            c.restore();
        },
        body(c, W, H) {
            this.outer(c, W, H);
            const g = c.createLinearGradient(W * 0.06, 0, W * 0.74, 0);
            g.addColorStop(0, '#e6e1d6'); g.addColorStop(0.3, '#fffefb'); g.addColorStop(0.75, '#f3efe6'); g.addColorStop(1, '#d6d0c3');
            c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
        },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.clip();
            const g = c.createLinearGradient(W * 0.1, 0, W * 0.7, 0);
            g.addColorStop(0, 'rgba(0,0,0,0.28)'); g.addColorStop(0.16, 'rgba(0,0,0,0)'); g.addColorStop(0.3, 'rgba(255,255,255,0.22)'); g.addColorStop(0.42, 'rgba(255,255,255,0)');
            g.addColorStop(0.82, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.3)');
            c.fillStyle = g; c.fillRect(0, 0, W, H); c.restore();
            c.beginPath(); c.ellipse(W * 0.4, H * 0.1, W * 0.34, H * 0.034, 0, 0, TWO_PI); // 杯口
            c.fillStyle = '#ddd7ca'; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
            c.beginPath(); c.ellipse(W * 0.4, H * 0.104, W * 0.3, H * 0.026, 0, 0, TWO_PI);
            c.fillStyle = '#c9c2b3'; c.fill();
        }
    },
    // 帆布袋：棉布袋身（底色就是布的顏色，外圈是縫邊）＋ 一條提帶 ＋ 布紋
    tote: {
        slots: aspect => [boxSlot(aspect, [0.09, 0.3 + 0.055 * aspect, 0.91, 0.97 - 0.02 * aspect], 0.8)], // 上緣縫線底下的袋面
        outer(c, W, H) { c.beginPath(); c.rect(W * 0.07, H * 0.3, W * 0.86, H * 0.67); },
        art(c, W, H) { c.beginPath(); c.rect(W * 0.09, H * 0.3 + W * 0.055, W * 0.82, H * 0.67 - W * 0.075); },
        under(c, W, H, bg) {
            shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.3)', W * 0.04, W * 0.008, H * 0.014);
            c.save(); c.beginPath(); c.moveTo(W * 0.27, H * 0.34); c.bezierCurveTo(W * 0.27, -H * 0.06, W * 0.73, -H * 0.06, W * 0.73, H * 0.34); // 提帶
            c.strokeStyle = mix(bg, '#6b5a45', 0.4); c.lineWidth = W * 0.055; c.stroke();
            c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = W * 0.016; c.setLineDash([W * 0.012, W * 0.01]); c.stroke();
            c.restore();
        },
        body(c, W, H, bg) { this.outer(c, W, H); c.fillStyle = mix(bg, '#6b5a45', 0.16); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.clip();
            c.beginPath();
            for (let x = W * 0.07; x < W * 0.93; x += W * 0.013) { c.moveTo(x, 0); c.lineTo(x, H); } // 布紋
            for (let y = H * 0.3; y < H; y += W * 0.013) { c.moveTo(0, y); c.lineTo(W, y); }
            c.strokeStyle = 'rgba(0,0,0,0.045)'; c.lineWidth = Math.max(0.5, W * 0.003); c.stroke();
            const g = c.createLinearGradient(0, H * 0.3, W, H); g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.12)');
            c.fillStyle = g; c.fillRect(0, 0, W, H); c.restore();
            c.save(); c.beginPath(); c.moveTo(W * 0.09, H * 0.3 + W * 0.04); c.lineTo(W * 0.91, H * 0.3 + W * 0.04); // 上緣的縫線
            c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = Math.max(1, W * 0.005); c.setLineDash([W * 0.014, W * 0.01]); c.stroke(); c.restore();
        }
    },
    // 手機殼：長條的圓角殼背，左上角挖一個鏡頭孔（從孔裡露出手機自己的鏡頭模組）
    phonecase: {
        cam: { x: 0.12, y: 0.12, s: 0.36 }, // 位置與邊長都以寬為單位
        slots: aspect => [boxSlot(aspect, [0.1, 0.3, 0.9, 0.94])], // 鏡頭孔底下的整片殼背
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.05, H * 0.02, W * 0.9, H * 0.96, W * 0.16); },
        art(c, W, H) {
            const m = W * 0.03, k = this.cam; c.beginPath(); roundRect(c, W * 0.05 + m, H * 0.02 + m, W * 0.9 - 2 * m, H * 0.96 - 2 * m, W * 0.13);
            roundRect(c, W * (k.x - 0.015), W * (k.y - 0.015), W * (k.s + 0.03), W * (k.s + 0.03), W * 0.1);
        },
        under(c, W, H) { shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.32)', W * 0.05, W * 0.012, H * 0.012); },
        body(c, W, H) {
            const k = this.cam;
            this.outer(c, W, H);
            const g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#dcdde1'); g.addColorStop(0.5, '#f7f7f9'); g.addColorStop(1, '#c9cacf');
            c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = Math.max(1, W * 0.005); c.stroke();
            c.beginPath(); roundRect(c, W * k.x, W * k.y, W * k.s, W * k.s, W * 0.085); c.fillStyle = '#26262b'; c.fill();
            for (const [u, v] of [[0.3, 0.3], [0.3, 0.72], [0.72, 0.5]]) { // 三顆鏡頭
                const lx = W * (k.x + k.s * u), ly = W * (k.y + k.s * v), r = W * k.s * 0.17;
                const lg = c.createRadialGradient(lx - r * 0.3, ly - r * 0.3, 0, lx, ly, r);
                lg.addColorStop(0, '#5b6a86'); lg.addColorStop(0.35, '#1a1f2e'); lg.addColorStop(1, '#07080c');
                c.beginPath(); c.arc(lx, ly, r, 0, TWO_PI); c.fillStyle = lg; c.fill();
                c.strokeStyle = '#a9aab2'; c.lineWidth = Math.max(1, W * 0.008); c.stroke();
            }
        },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.clip('evenodd'); gloss(c, W, H, 0.3); c.restore();
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = Math.max(1, W * 0.007); c.stroke(); c.restore();
        }
    },

    // ───── 紙品 ─────
    // 明信片：橫的厚紙，一圈細白邊
    postcard: sheet({ rect: [0.04, 0.07, 0.92, 0.86], r: 0.012, inset: 0.028, fill: ['#fffefa', '#f3eee3'], glossA: 0.12, slot: [0.07, 0.11, 0.93, 0.89] }),
    // 信封：背面朝上，蓋子往下折、尖尖停在中間，底下兩片折邊
    envelope: sheet({
        rect: [0.04, 0.08, 0.92, 0.84], r: 0.012, inset: 0.025, fill: ['#fffdf6', '#efe7d4'], glossA: 0.1, slot: [0.065, 0.115, 0.935, 0.885],
        decor(c, W, H) {
            const x0 = W * 0.04, x1 = W * 0.96, y0 = H * 0.08, y1 = H * 0.92, tip = H * 0.56;
            c.save(); c.lineJoin = 'round';
            c.beginPath(); c.moveTo(x0, y1); c.lineTo(W / 2, tip); c.lineTo(x1, y1); // 底下兩片折邊
            c.strokeStyle = 'rgba(0,0,0,0.14)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
            c.beginPath(); c.moveTo(x0, y0); c.lineTo(W / 2, tip); c.lineTo(x1, y0); // 蓋子，底下一道淡淡的影子
            c.shadowColor = 'rgba(0,0,0,0.28)'; c.shadowBlur = W * 0.016 * scaleOf(c); c.shadowOffsetY = H * 0.01 * scaleOf(c);
            c.fillStyle = 'rgba(255,255,255,0.1)'; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); c.restore();
        }
    }),
    // 海報：上面兩角貼著紙膠帶
    poster: sheet({
        rect: [0.07, 0.03, 0.86, 0.94], r: 0.004, inset: 0.025, glossA: 0.1,
        decor(c, W, H) {
            for (const [x, a] of [[0.1, -0.7], [0.9, 0.7]]) {
                c.save(); c.translate(W * x, H * 0.05); c.rotate(a);
                c.fillStyle = 'rgba(247,214,150,0.82)'; c.fillRect(-W * 0.09, -W * 0.028, W * 0.18, W * 0.056);
                c.strokeStyle = 'rgba(160,120,60,0.35)'; c.lineWidth = Math.max(1, W * 0.003); c.strokeRect(-W * 0.09, -W * 0.028, W * 0.18, W * 0.056);
                c.restore();
            }
        }
    }),
    // 小卡：滿版印刷的圓角卡片，亮面
    photocard: sheet({
        rect: [0.06, 0.03, 0.88, 0.94], r: 0.045, inset: 0, glossA: 0.24,
        decor(c, W, H, bg, path) { c.save(); path(0); c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = Math.max(1, W * 0.008); c.stroke(); c.restore(); }
    }),
    // 貼紙：整張白色的底紙，一圈白邊，右下角被掀起來一角
    sticker: sheet({
        rect: [0.06, 0.06, 0.88, 0.88], r: 0.12, inset: 0.05, fill: ['#ffffff', '#f3f1ec'], glossA: 0.16, shadow: 0.22,
        decor(c, W, H) {
            const x1 = W * 0.94, y1 = H * 0.94, s = W * 0.2;
            c.save(); c.globalCompositeOperation = 'destination-out'; // 掀起的那個角底下是空的
            c.beginPath(); c.moveTo(x1 - s, y1); c.lineTo(x1, y1 - s); c.lineTo(x1, y1); c.closePath(); c.fill(); c.restore();
            c.save(); c.beginPath(); c.moveTo(x1 - s, y1); c.lineTo(x1, y1 - s); c.lineTo(x1 - s, y1 - s); c.closePath(); // 掀起來的背面
            const g = c.createLinearGradient(x1 - s, y1 - s, x1 - s / 2, y1 - s / 2); g.addColorStop(0, '#e4e1da'); g.addColorStop(1, '#fbfaf7');
            c.shadowColor = 'rgba(0,0,0,0.32)'; c.shadowBlur = W * 0.016 * scaleOf(c); c.shadowOffsetX = -W * 0.004 * scaleOf(c); c.shadowOffsetY = -W * 0.004 * scaleOf(c);
            c.fillStyle = g; c.fill(); c.restore();
        }
    }),
    // 便利貼：一疊黃色的便利貼，最上面那張是印刷範圍，底下露出幾張的邊
    sticky: sheet({
        rect: [0.08, 0.08, 0.76, 0.76], r: 0.008, inset: 0.025, fill: ['#fff7b8', '#ffec8a'], glossA: 0.08, shadow: 0.22, slot: [0.105, 0.105, 0.815, 0.815],
        back(c, W, H) {
            for (const i of [3, 2, 1]) { // 疊在底下的幾張，一張比一張往右下偏一點
                c.beginPath(); roundRect(c, W * (0.08 + 0.014 * i), H * 0.08 + W * 0.014 * i, W * 0.76, H * 0.76, W * 0.008);
                c.fillStyle = i % 2 ? '#f4e38a' : '#eed977'; c.fill(); c.strokeStyle = 'rgba(120,90,20,0.25)'; c.lineWidth = Math.max(1, W * 0.003); c.stroke();
            }
        }
    }),
    // 筆記本：左邊一排線圈，封面是印刷範圍（底色就是封面的顏色）
    notebook: sheet({
        rect: [0.07, 0.03, 0.88, 0.94], r: 0.03, art: [0.2, 0.06, 0.72, 0.88], fill: bg => [mix(bg, '#3b2d24', 0.2), mix(bg, '#3b2d24', 0.34)], glossA: 0.16,
        decor(c, W, H) {
            for (let i = 0; i < 9; i++) {
                const y = H * (0.1 + i * 0.1);
                c.beginPath(); c.arc(W * 0.17, y, W * 0.012, 0, TWO_PI); c.fillStyle = 'rgba(0,0,0,0.5)'; c.fill(); // 孔
                c.beginPath(); c.ellipse(W * 0.15, y, W * 0.055, W * 0.02, 0, 0, TWO_PI); // 線圈
                c.strokeStyle = metal(c, W * 0.095, 0, W * 0.205, 0, SILVER); c.lineWidth = Math.max(1.5, W * 0.014); c.stroke();
            }
        }
    }),
    // 資料夾：透明的塑膠夾，左邊是比較白的夾脊
    clearfile: sheet({
        rect: [0.06, 0.03, 0.88, 0.94], r: 0.012, art: [0.13, 0.07, 0.79, 0.86], fill: ['rgba(238,246,251,0.85)', 'rgba(198,221,238,0.75)'], glossA: 0.32, shadow: 0.22,
        decor(c, W, H) {
            c.save(); c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(W * 0.06, H * 0.03, W * 0.05, H * 0.94);
            c.strokeStyle = 'rgba(120,160,190,0.5)'; c.lineWidth = Math.max(1, W * 0.004); c.strokeRect(W * 0.06, H * 0.03, W * 0.05, H * 0.94); c.restore();
        }
    }),
    // 書籤：窄長的厚紙卡，上面一個孔，穿一條繩圈
    bookmark: {
        hole: { x: 0.5, y: 0.145, r: 0.075 }, // y 以高計、r 以寬計
        outer(c, W, H) {
            const h = this.hole; c.beginPath(); roundRect(c, W * 0.14, H * 0.09, W * 0.72, H * 0.89, W * 0.03);
            c.moveTo(W * (h.x + h.r), H * h.y); c.arc(W * h.x, H * h.y, W * h.r, 0, TWO_PI, true);
        },
        art(c, W, H) {
            const h = this.hole, m = W * 0.045; c.beginPath(); roundRect(c, W * 0.14 + m, H * 0.09 + m, W * 0.72 - 2 * m, H * 0.89 - 2 * m, W * 0.02);
            c.moveTo(W * (h.x + h.r + 0.025), H * h.y); c.arc(W * h.x, H * h.y, W * (h.r + 0.025), 0, TWO_PI, true);
        },
        under(c, W, H) {
            const h = this.hole;
            c.save(); c.beginPath(); c.moveTo(W * h.x, H * h.y); c.bezierCurveTo(W * 0.28, H * 0.02, W * 0.72, H * 0.02, W * h.x, H * h.y); // 繩圈：穿過孔、露出卡片上緣
            c.strokeStyle = '#d0584a'; c.lineWidth = Math.max(1.5, W * 0.03); c.lineCap = 'round'; c.stroke(); c.restore();
            shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.28)', W * 0.03, W * 0.01, W * 0.012);
        },
        body(c, W, H) { this.outer(c, W, H); c.fillStyle = '#fffdf6'; c.fill('evenodd'); c.strokeStyle = 'rgba(0,0,0,0.14)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
            c.clip('evenodd'); gloss(c, W, H, 0.16); c.restore();
        }
    },
    // 票券：左右各一個半圓缺口，右邊一截撕線隔開的票根
    ticket: {
        slots: aspect => [boxSlot(aspect, [0.105, 0.18, 0.715, 0.82])], // 票根左邊那一大塊
        outer(c, W, H) { c.beginPath(); ticketPath(c, W, H); },
        art(c, W, H) { c.beginPath(); c.rect(W * 0.105, H * 0.18, W * 0.61, H * 0.64); c.rect(W * 0.765, H * 0.18, W * 0.13, H * 0.64); },
        under(c, W, H) { shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.28)', W * 0.035, W * 0.008, H * 0.014); },
        body(c, W, H) {
            this.outer(c, W, H);
            const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#fffdf6'); g.addColorStop(1, '#efe8d8');
            c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.14)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
        },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); c.clip(); gloss(c, W, H, 0.14); c.restore();
            c.save(); c.beginPath(); c.moveTo(W * 0.735, H * 0.1 + W * 0.04); c.lineTo(W * 0.735, H * 0.9 - W * 0.04); // 撕線
            c.setLineDash([W * 0.012, W * 0.012]); c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); c.restore();
        }
    },
    // 拼圖：4 × 3 片的完整拼圖，滿版印刷，上面看得到每一片的切線
    puzzle: sheet({ rect: [0.04, 0.07, 0.92, 0.86], r: 0.012, inset: 0, glossA: 0.16, decor: puzzleCuts }),

    // ───── 壓克力 ─────
    // 透卡：透明的壓克力卡片，一圈白邊，後面墊著一片淡藍的背板
    acrylic_card: sheet({
        rect: [0.08, 0.03, 0.84, 0.94], r: 0.035, inset: 0.03, fill: ['rgba(255,255,255,0.84)', 'rgba(222,236,246,0.84)'], glossA: 0.34, shadow: 0.26,
        back(c, W, H) { c.beginPath(); roundRect(c, W * 0.08 + W * 0.014, H * 0.03 + W * 0.014, W * 0.84, H * 0.94, W * 0.035); c.fillStyle = 'rgba(125,165,190,0.5)'; c.fill(); },
        decor(c, W, H, bg, path) { c.save(); path(0.03); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = Math.max(1, W * 0.01); c.stroke(); c.restore(); }
    }),
    // 愛心、星形、圓形的吊飾
    charm_heart: charm(outlines.heart, [0, -0.3], [0.32, 0.46, 0.68, 0.76]),
    charm_star: charm(outlines.star, [0, -0.5], [0.34, 0.5, 0.66, 0.74]),
    charm_round: charm(circleOutline, [0, -0.7], [0.3, 0.42, 0.7, 0.8]),
    // 行李吊牌：厚紙的吊牌，上面一個包著金屬圈的孔，穿一條帶子
    luggagetag: sheet({
        rect: [0.1, 0.2, 0.8, 0.76], r: 0.05, art: [0.17, 0.33, 0.66, 0.6], glossA: 0.2, slot: [0.17, 0.33, 0.83, 0.93],
        back(c, W, H) { // 穿過孔的帶子：從孔往上繞出卡片上緣
            c.save(); c.beginPath(); c.moveTo(W * 0.5, H * 0.26); c.bezierCurveTo(W * 0.24, 0, W * 0.76, 0, W * 0.5, H * 0.26);
            c.strokeStyle = '#36486b'; c.lineWidth = Math.max(2, W * 0.035); c.lineCap = 'round'; c.stroke(); c.restore();
        },
        decor(c, W, H) {
            const x = W * 0.5, y = H * 0.26, r = W * 0.05;
            c.beginPath(); c.arc(x, y, r, 0, TWO_PI); c.fillStyle = '#36486b'; c.fill(); // 孔（帶子從裡面穿過）
            c.strokeStyle = metal(c, x - r, 0, x + r, 0); c.lineWidth = Math.max(1.5, W * 0.012); c.stroke(); // 金屬圈
        }
    }),
    // 燈牌：透明壓克力板插在有 LED 燈條的黑色底座上，燈光從底部照亮板子
    lightstand: {
        slots: aspect => [boxSlot(aspect, [0.1, 0.05, 0.9, 0.78])], // 底座以上
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.07, H * 0.02, W * 0.86, H * 0.8, W * 0.06); },
        art(c, W, H) { const m = W * 0.03; c.beginPath(); roundRect(c, W * 0.07 + m, H * 0.02 + m, W * 0.86 - 2 * m, H * 0.8 - 2 * m, W * 0.04); },
        under(c, W, H) {
            groundShadow(c, W / 2, H * 0.96, W * 0.46, H * 0.04, 0.34);
            shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.22)', W * 0.03, W * 0.01, H * 0.012);
        },
        body(c, W, H) { this.outer(c, W, H); acrylicBody(c, W, W * 0.07, H * 0.02, W * 0.86, H * 0.8); },
        over(c, W, H) {
            c.save(); this.outer(c, W, H); c.clip(); gloss(c, W, H, 0.3);
            const g = c.createLinearGradient(0, H * 0.82, 0, H * 0.5); g.addColorStop(0, 'rgba(255,238,170,0.6)'); g.addColorStop(1, 'rgba(255,238,170,0)'); // 燈條照亮板子的底部
            c.fillStyle = g; c.fillRect(0, H * 0.5, W, H * 0.32); c.restore();
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = Math.max(1, W * 0.008); c.stroke(); c.restore();
            c.beginPath(); roundRect(c, W * 0.12, H * 0.8, W * 0.76, H * 0.16, W * 0.04); // 黑色底座
            const b = c.createLinearGradient(0, H * 0.8, 0, H * 0.96); b.addColorStop(0, '#4a4a52'); b.addColorStop(1, '#232329');
            c.fillStyle = b; c.fill();
            c.save(); c.beginPath(); roundRect(c, W * 0.16, H * 0.806, W * 0.68, H * 0.014, W * 0.007); // LED 燈條
            c.shadowColor = 'rgba(255,230,150,0.95)'; c.shadowBlur = W * 0.03 * scaleOf(c); c.fillStyle = '#fff3c4'; c.fill(); c.restore();
        }
    },

    // ───── 生活雜貨 ─────
    // 冰箱貼：厚厚的環氧樹脂，亮得像水滴，底下有一層磁鐵的厚度
    magnet: sheet({
        rect: [0.07, 0.07, 0.86, 0.86], r: 0.06, inset: 0.04, fill: ['#ffffff', '#e9e9ec'], glossA: 0.42, shadow: 0.34,
        back(c, W, H) { c.beginPath(); roundRect(c, W * 0.07 + W * 0.012, H * 0.07 + W * 0.016, W * 0.86, H * 0.86, W * 0.06); c.fillStyle = '#b9bec8'; c.fill(); },
        decor(c, W, H, bg, path) { c.save(); path(0.04); c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = Math.max(1, W * 0.01); c.stroke(); c.restore(); }
    }),
    // 滑鼠墊與桌墊：布面印刷、橡膠底，邊緣一圈縫線（底色就是墊子邊的顏色）
    mousepad: sheet({ rect: [0.04, 0.07, 0.92, 0.86], r: 0.07, inset: 0.026, fill: bg => [mix(bg, '#2b2a30', 0.82), '#1f1e24'], glossA: 0.1, decor: stitched(0.013) }),
    deskmat: sheet({ rect: [0.02, 0.07, 0.96, 0.86], r: 0.03, inset: 0.016, fill: bg => [mix(bg, '#2b2a30', 0.82), '#1f1e24'], glossA: 0.1, decor: stitched(0.008), slot: [0.03, 0.12, 0.97, 0.88] }),
    // 鐵盒：金屬的扁盒，盒蓋是印刷範圍，下面露出盒身的厚度
    tin: sheet({
        rect: [0.06, 0.1, 0.88, 0.72], r: 0.06, art: [0.12, 0.16, 0.76, 0.6], fill: ['#fcfcfd', '#a4abb5'], glossA: 0.3, slot: [0.12, 0.16, 0.88, 0.76],
        back(c, W, H) {
            c.beginPath(); roundRect(c, W * 0.06, H * 0.1 + W * 0.04, W * 0.88, H * 0.72, W * 0.06);
            c.fillStyle = '#868d97'; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
        },
        decor(c, W, H, bg, path) { c.save(); path(0.012); c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = Math.max(1, W * 0.008); c.stroke(); c.restore(); }
    }),
    // 杯墊：軟木的圓墊（外圈一圈軟木、印刷範圍在中間），有一點厚度
    coaster: {
        outer(c, W, H) { c.beginPath(); c.arc(W / 2, H / 2, Math.min(W, H) * 0.44, 0, TWO_PI); },
        art(c, W, H) { c.beginPath(); c.arc(W / 2, H / 2, Math.min(W, H) * 0.44 * 0.86, 0, TWO_PI); },
        under(c, W, H) {
            const S = Math.min(W, H);
            shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.3)', S * 0.045, 0, S * 0.03);
            c.beginPath(); c.arc(W / 2, H / 2 + S * 0.024, S * 0.44, 0, TWO_PI); c.fillStyle = '#a07a4c'; c.fill(); // 側面的厚度
        },
        body(c, W, H) {
            const S = Math.min(W, H), rng = seededRng(11);
            this.outer(c, W, H);
            const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#ebd2a6'); g.addColorStop(1, '#c9a46d');
            c.fillStyle = g; c.fill();
            for (let i = 0; i < 70; i++) { // 軟木的斑點
                const a = rng() * TWO_PI, r = S * 0.44 * (0.84 + rng() * 0.15);
                c.beginPath(); c.arc(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r, S * (0.004 + rng() * 0.006), 0, TWO_PI);
                c.fillStyle = `rgba(120,84,44,${0.25 + rng() * 0.3})`; c.fill();
            }
            this.outer(c, W, H); c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
        },
        over(c, W, H) { c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); c.clip(); gloss(c, W, H, 0.22); c.restore(); }
    },
    // 保溫瓶：不鏽鋼的瓶身（圖印在中段，兩側有圓柱的明暗），上面一個黑色的瓶蓋
    tumbler: {
        slots: aspect => [boxSlot(aspect, [0.25, 0.3, 0.75, 0.82])], // 瓶身中段的印刷範圍
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.2, H * 0.13, W * 0.6, H * 0.83, W * 0.1); },
        art(c, W, H) { c.beginPath(); roundRect(c, W * 0.25, H * 0.3, W * 0.5, H * 0.52, W * 0.015); },
        under(c, W, H) { groundShadow(c, W / 2, H * 0.965, W * 0.36, H * 0.018, 0.3); },
        body(c, W, H) {
            this.outer(c, W, H);
            const g = c.createLinearGradient(W * 0.2, 0, W * 0.8, 0);
            g.addColorStop(0, '#b9bec6'); g.addColorStop(0.28, '#fbfcfd'); g.addColorStop(0.7, '#dfe3e8'); g.addColorStop(1, '#9ea5ae');
            c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
        },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.clip();
            const g = c.createLinearGradient(W * 0.25, 0, W * 0.75, 0);
            g.addColorStop(0, 'rgba(0,0,0,0.3)'); g.addColorStop(0.16, 'rgba(0,0,0,0)'); g.addColorStop(0.3, 'rgba(255,255,255,0.24)'); g.addColorStop(0.42, 'rgba(255,255,255,0)');
            g.addColorStop(0.84, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.32)');
            c.fillStyle = g; c.fillRect(0, 0, W, H); c.restore();
            c.beginPath(); roundRect(c, W * 0.18, H * 0.035, W * 0.64, H * 0.115, W * 0.06); // 瓶蓋
            const lg = c.createLinearGradient(W * 0.18, 0, W * 0.82, 0); lg.addColorStop(0, '#2a2d33'); lg.addColorStop(0.3, '#5a5f69'); lg.addColorStop(1, '#202226');
            c.fillStyle = lg; c.fill();
            c.beginPath(); roundRect(c, W * 0.2, H * 0.145, W * 0.6, H * 0.018, W * 0.01); c.fillStyle = '#16171a'; c.fill(); // 蓋與瓶身的縫
        }
    },
    // 盤子：白色的陶瓷盤，中間的盤面是印刷範圍，外面一圈盤緣
    plate: {
        outer(c, W, H) { c.beginPath(); c.arc(W / 2, H / 2, Math.min(W, H) * 0.46, 0, TWO_PI); },
        art(c, W, H) { c.beginPath(); c.arc(W / 2, H / 2, Math.min(W, H) * 0.46 * 0.82, 0, TWO_PI); },
        under(c, W, H) {
            const S = Math.min(W, H);
            shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.3)', S * 0.045, 0, S * 0.03);
            c.beginPath(); c.arc(W / 2, H / 2 + S * 0.016, S * 0.46, 0, TWO_PI); c.fillStyle = '#cfc9bb'; c.fill(); // 盤底的厚度
        },
        body(c, W, H) {
            this.outer(c, W, H);
            const g = c.createRadialGradient(W * 0.42, H * 0.4, W * 0.05, W / 2, H / 2, W * 0.5); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#e6e1d5');
            c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
        },
        over(c, W, H) {
            const S = Math.min(W, H);
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = Math.max(1, W * 0.005); c.stroke(); c.clip(); gloss(c, W, H, 0.24); c.restore();
            c.save(); c.beginPath(); c.arc(W / 2, H / 2, S * 0.46 * 0.93, 0, TWO_PI); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = Math.max(1, W * 0.006); c.stroke(); c.restore(); // 盤緣的亮線
        }
    },
    // 小圓鏡：金屬的圓盒，盒蓋外面是印刷範圍，上面接著一個小鉸鏈
    mirror: {
        outer(c, W, H) { c.beginPath(); c.arc(W / 2, H * 0.54, Math.min(W, H) * 0.42, 0, TWO_PI); },
        art(c, W, H) { c.beginPath(); c.arc(W / 2, H * 0.54, Math.min(W, H) * 0.42 * 0.88, 0, TWO_PI); },
        under(c, W, H) {
            const S = Math.min(W, H);
            shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.32)', S * 0.04, S * 0.006, S * 0.02);
            c.beginPath(); roundRect(c, W / 2 - S * 0.11, H * 0.54 - S * 0.46, S * 0.22, S * 0.1, S * 0.025); // 鉸鏈
            c.fillStyle = metal(c, W / 2 - S * 0.11, 0, W / 2 + S * 0.11, 0, SILVER); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = Math.max(1, S * 0.004); c.stroke();
        },
        body(c, W, H) { this.outer(c, W, H); c.fillStyle = metal(c, 0, 0, W, H, SILVER); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); },
        over(c, W, H) { c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = Math.max(1, W * 0.008); c.stroke(); c.clip(); gloss(c, W, H, 0.32); c.restore(); }
    },
    // 畫框：木框、白色的裱紙，中間是印刷範圍，上面蓋一層玻璃的反光
    frame: {
        slots: aspect => [boxSlot(aspect, [0.2, 0.04 + 0.14 * aspect, 0.8, 0.96 - 0.14 * aspect])], // 裱紙裡面
        outer(c, W, H) { c.beginPath(); c.rect(W * 0.06, H * 0.04, W * 0.88, H * 0.92); },
        art(c, W, H) { c.beginPath(); c.rect(W * 0.2, H * 0.04 + W * 0.14, W * 0.6, H * 0.92 - W * 0.28); },
        under(c, W, H) { shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.34)', W * 0.045, W * 0.01, H * 0.016); },
        body(c, W, H) {
            const x0 = W * 0.06, x1 = W * 0.94, y0 = H * 0.04, y1 = H * 0.96, ft = W * 0.05;
            this.outer(c, W, H);
            const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#c99b64'); g.addColorStop(0.5, '#a97a46'); g.addColorStop(1, '#85582d');
            c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
            c.beginPath(); c.rect(x0 + ft, y0 + ft, x1 - x0 - 2 * ft, y1 - y0 - 2 * ft); c.fillStyle = '#fbf8f0'; c.fill(); c.stroke(); // 裱紙與框的內緣
            c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + ft, y0 + ft); c.moveTo(x1, y0); c.lineTo(x1 - ft, y0 + ft); // 四個角的斜接線
            c.moveTo(x0, y1); c.lineTo(x0 + ft, y1 - ft); c.moveTo(x1, y1); c.lineTo(x1 - ft, y1 - ft);
            c.strokeStyle = 'rgba(0,0,0,0.28)'; c.stroke();
        },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = Math.max(1, W * 0.005); c.stroke(); c.restore();
            c.save(); c.beginPath(); c.rect(W * 0.11, H * 0.04 + W * 0.05, W * 0.78, H * 0.92 - W * 0.1); c.clip(); gloss(c, W, H, 0.3); c.restore(); // 玻璃的反光
        }
    },

    // ───── 布品 ─────
    // 零錢包：布面的小包（底色就是布的顏色），上緣一條拉鍊與拉片
    pouch: {
        slots: aspect => [boxSlot(aspect, [0.13, 0.37, 0.87, 0.84])], // 拉鍊底下的布面
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.07, H * 0.18, W * 0.86, H * 0.74, W * 0.1); },
        art(c, W, H) { c.beginPath(); roundRect(c, W * 0.13, H * 0.37, W * 0.74, H * 0.47, W * 0.035); },
        under(c, W, H) { shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.3)', W * 0.04, W * 0.01, H * 0.016); },
        body(c, W, H, bg) {
            this.outer(c, W, H);
            const g = c.createLinearGradient(0, H * 0.18, W, H * 0.92); g.addColorStop(0, mix(bg, '#6b5a45', 0.12)); g.addColorStop(1, mix(bg, '#6b5a45', 0.28));
            c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
        },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.clip(); gloss(c, W, H, 0.12); c.restore();
            c.beginPath(); roundRect(c, W * 0.1, H * 0.215, W * 0.8, H * 0.09, W * 0.025); // 拉鍊的布帶
            c.fillStyle = '#2f2f35'; c.fill();
            c.save(); c.beginPath(); c.moveTo(W * 0.13, H * 0.26); c.lineTo(W * 0.87, H * 0.26); // 鍊齒
            c.setLineDash([W * 0.008, W * 0.008]); c.strokeStyle = '#d6d8dc'; c.lineWidth = W * 0.012; c.stroke(); c.restore();
            c.beginPath(); roundRect(c, W * 0.74, H * 0.235, W * 0.07, H * 0.075, W * 0.012); c.fillStyle = metal(c, W * 0.74, 0, W * 0.81, 0); c.fill(); // 拉片
            c.beginPath(); c.arc(W * 0.775, H * 0.325, W * 0.016, 0, TWO_PI); c.strokeStyle = metal(c, W * 0.74, 0, W * 0.81, 0); c.lineWidth = Math.max(1.5, W * 0.01); c.stroke();
        }
    },
    // 束口袋：布面的小袋（底色就是布的顏色），上緣一圈穿繩的褶邊，兩條繩子在中間打成結
    drawstring: {
        slots: aspect => [boxSlot(aspect, [0.18, 0.24 + 0.15 * aspect, 0.82, 0.95 - 0.07 * aspect])], // 褶邊底下的布面
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.12, H * 0.24, W * 0.76, H * 0.71, W * 0.07); },
        art(c, W, H) { c.beginPath(); roundRect(c, W * 0.18, H * 0.24 + W * 0.15, W * 0.64, H * 0.71 - W * 0.22, W * 0.02); },
        under(c, W, H) {
            shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.3)', W * 0.04, W * 0.01, H * 0.016);
            c.save(); c.lineCap = 'round'; c.strokeStyle = '#c9b48c'; c.lineWidth = Math.max(2, W * 0.022); // 繩子往兩邊繞出的圈
            c.beginPath(); c.moveTo(W / 2, H * 0.27); c.bezierCurveTo(W * 0.3, H * 0.02, W * 0.14, H * 0.2, W / 2, H * 0.27);
            c.moveTo(W / 2, H * 0.27); c.bezierCurveTo(W * 0.7, H * 0.02, W * 0.86, H * 0.2, W / 2, H * 0.27); c.stroke(); c.restore();
        },
        body(c, W, H, bg) {
            this.outer(c, W, H);
            const g = c.createLinearGradient(0, H * 0.24, W, H * 0.95); g.addColorStop(0, mix(bg, '#6b5a45', 0.12)); g.addColorStop(1, mix(bg, '#6b5a45', 0.26));
            c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
        },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.clip(); gloss(c, W, H, 0.1); c.restore();
            c.save(); c.beginPath(); roundRect(c, W * 0.12, H * 0.24, W * 0.76, W * 0.12, W * 0.04); c.fillStyle = 'rgba(0,0,0,0.1)'; c.fill(); // 穿繩的褶邊
            c.beginPath(); for (let x = W * 0.16; x < W * 0.86; x += W * 0.04) { c.moveTo(x, H * 0.24 + W * 0.01); c.lineTo(x, H * 0.24 + W * 0.11); } // 抽繩縮起來的褶
            c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
            c.beginPath(); c.moveTo(W * 0.13, H * 0.24 + W * 0.12); c.lineTo(W * 0.87, H * 0.24 + W * 0.12); // 褶邊下緣的縫線
            c.setLineDash([W * 0.014, W * 0.01]); c.strokeStyle = 'rgba(255,255,255,0.55)'; c.stroke(); c.restore();
            c.save(); c.lineCap = 'round'; c.strokeStyle = '#c9b48c'; c.lineWidth = Math.max(2, W * 0.022); // 結與垂下來的繩頭
            c.beginPath(); c.moveTo(W / 2, H * 0.285); c.quadraticCurveTo(W * 0.46, H * 0.32, W * 0.44, H * 0.355); c.moveTo(W / 2, H * 0.285); c.quadraticCurveTo(W * 0.54, H * 0.32, W * 0.56, H * 0.355); c.stroke();
            c.beginPath(); c.arc(W / 2, H * 0.285, W * 0.02, 0, TWO_PI); c.fillStyle = '#b89d70'; c.fill(); c.restore();
        }
    },
    // 毛巾：棉的長毛巾（底色就是毛巾的顏色），印刷範圍在中間，上下各一道縫邊，整條有毛圈的細紋
    towel: sheet({
        rect: [0.12, 0.03, 0.76, 0.94], r: 0.02, art: [0.15, 0.1, 0.7, 0.8], fill: bg => [mix(bg, '#6b5a45', 0.12), mix(bg, '#6b5a45', 0.24)], glossA: 0.06, shadow: 0.26,
        decor(c, W, H) {
            c.save(); c.beginPath(); for (let y = H * 0.03; y < H * 0.97; y += W * 0.02) { c.moveTo(W * 0.12, y); c.lineTo(W * 0.88, y); } // 毛圈的細紋
            c.setLineDash([W * 0.004, W * 0.007]); c.strokeStyle = 'rgba(0,0,0,0.07)'; c.lineWidth = Math.max(0.6, W * 0.005); c.stroke(); c.restore();
            c.save(); c.beginPath(); for (const y of [H * 0.065, H * 0.935]) { c.moveTo(W * 0.14, y); c.lineTo(W * 0.86, y); } // 上下的縫邊
            c.setLineDash([W * 0.014, W * 0.01]); c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); c.restore();
        }
    }),
    // 方巾：棉布的方巾（底色就是布的顏色），邊緣一圈縫線，攤平收著所以有折痕
    bandana: sheet({
        rect: [0.06, 0.06, 0.88, 0.88], r: 0.008, inset: 0.05, fill: bg => [mix(bg, '#6b5a45', 0.12), mix(bg, '#6b5a45', 0.26)], glossA: 0.08,
        decor(c, W, H, bg, path) {
            stitched(0.034)(c, W, H, bg, path);
            c.save(); c.beginPath(); c.moveTo(W / 2, H * 0.06); c.lineTo(W / 2, H * 0.94); c.moveTo(W * 0.06, H / 2); c.lineTo(W * 0.94, H / 2); // 折痕
            c.strokeStyle = 'rgba(0,0,0,0.07)'; c.lineWidth = Math.max(1, W * 0.006); c.stroke(); c.restore();
        }
    }),
    // ───── 再後來加的 10 種 ─────
    // 月曆：上面一張圖，下面是日期格，最上緣是線圈
    calendar: sheet({
        rect: [0.08, 0.03, 0.84, 0.94], r: 0.012, art: [0.13, 0.12, 0.74, 0.46], slot: [0.13, 0.12, 0.87, 0.58], glossA: 0.12,
        decor(c, W, H) {
            c.save(); c.lineCap = 'round';
            for (let i = 0; i < 9; i++) {
                const x = W * (0.16 + i * 0.085);
                c.beginPath(); c.arc(x, H * 0.052, W * 0.011, 0, TWO_PI); c.fillStyle = '#4b4a52'; c.fill(); // 孔
                c.beginPath(); c.moveTo(x, H * 0.024); c.lineTo(x, H * 0.07); c.strokeStyle = metal(c, x - 2, 0, x + 2, 0, SILVER); c.lineWidth = Math.max(1.5, W * 0.01); c.stroke(); // 環
            }
            c.restore();
            c.save(); c.font = `${W * 0.034}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
            '日一二三四五六'.split('').forEach((d, i) => { c.fillStyle = i ? '#9a8f86' : '#c25b5b'; c.fillText(d, W * (0.185 + i * 0.105), H * 0.625); });
            for (let n = 0; n < 30; n++) { c.fillStyle = n % 7 ? '#6f655d' : '#c25b5b'; c.fillText(String(n + 1), W * (0.185 + ((n + 2) % 7) * 0.105), H * (0.685 + Math.floor((n + 2) / 7) * 0.053)); }
            c.restore();
        }
    }),
    // 書籍：設定集與畫集是硬殼書（畫集是橫開本），同人誌是騎馬釘的平裝小冊子
    setting_book: book({ rect: [0.06, 0.03, 0.86, 0.94], art: [0.15, 0.06, 0.74, 0.88], hard: true }),
    art_book: book({ rect: [0.04, 0.05, 0.9, 0.9], art: [0.12, 0.09, 0.8, 0.82], hard: true }),
    zine: book({ rect: [0.07, 0.03, 0.84, 0.94], art: [0.14, 0.06, 0.74, 0.88] }),
    // 紙袋：牛皮紙色的手提袋（底色會染到紙上），上緣有折邊與兩個提把孔，繩子從孔穿出去
    paperbag: sheet({
        rect: [0.12, 0.24, 0.76, 0.72], r: 0.012, art: [0.2, 0.42, 0.6, 0.44], slot: [0.2, 0.42, 0.8, 0.86], glossA: 0.1,
        fill: bg => [mix(bg, '#b08850', 0.5), mix(bg, '#8f6a38', 0.58)],
        back(c, W, H) {
            c.save(); c.lineCap = 'round'; c.lineWidth = Math.max(2, W * 0.024); c.strokeStyle = '#8a6a3f';
            c.beginPath(); c.moveTo(W * 0.36, H * 0.27); c.bezierCurveTo(W * 0.36, H * 0.03, W * 0.64, H * 0.03, W * 0.64, H * 0.27); c.stroke(); c.restore();
        },
        decor(c, W, H) {
            c.save(); c.beginPath(); c.rect(W * 0.12, H * 0.24, W * 0.76, H * 0.07); c.fillStyle = 'rgba(0,0,0,0.1)'; c.fill(); // 上緣的折邊
            c.beginPath(); c.moveTo(W * 0.12, H * 0.31); c.lineTo(W * 0.88, H * 0.31); c.moveTo(W * 0.18, H * 0.31); c.lineTo(W * 0.18, H * 0.96); c.moveTo(W * 0.82, H * 0.31); c.lineTo(W * 0.82, H * 0.96); // 折邊與兩側的摺線
            c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = Math.max(1, W * 0.005); c.stroke();
            for (const x of [0.36, 0.64]) { c.beginPath(); c.arc(W * x, H * 0.27, W * 0.018, 0, TWO_PI); c.fillStyle = '#4a3a26'; c.fill(); } // 提把孔
            c.restore();
        }
    }),
    // 御守：小小的布袋（底色染在袋布上），上緣折下來一塊，紅繩打結後在上面繞成一圈；正面是印刷範圍
    omamori: {
        slots: aspect => [boxSlot(aspect, [0.26, 0.4, 0.74, 0.9])],
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.2, H * 0.2, W * 0.6, H * 0.74, W * 0.04); },
        art(c, W, H) { c.beginPath(); roundRect(c, W * 0.26, H * 0.4, W * 0.48, H * 0.5, W * 0.01); },
        under(c, W, H) {
            shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.3)', W * 0.04, W * 0.01, H * 0.016);
            c.save(); c.lineCap = 'round'; c.lineWidth = Math.max(2, W * 0.02); c.strokeStyle = '#c0463c'; // 繩圈
            c.beginPath(); c.moveTo(W * 0.43, H * 0.25); c.bezierCurveTo(W * 0.28, H * 0.01, W * 0.72, H * 0.01, W * 0.57, H * 0.25); c.stroke(); c.restore();
        },
        body(c, W, H, bg) {
            this.outer(c, W, H);
            const g = c.createLinearGradient(0, H * 0.2, W, H * 0.94); g.addColorStop(0, mix(bg, '#7a3b2e', 0.42)); g.addColorStop(1, mix(bg, '#5a2a22', 0.58));
            c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
        },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.clip(); gloss(c, W, H, 0.16); c.restore();
            c.save(); this.art(c, W, H); c.strokeStyle = metal(c, 0, 0, W, H); c.lineWidth = Math.max(1.5, W * 0.008); c.stroke(); c.restore(); // 正面的金邊
            c.save(); this.outer(c, W, H); c.clip(); // 折下來的一塊
            c.beginPath(); c.rect(W * 0.2, H * 0.2, W * 0.6, H * 0.14); c.fillStyle = 'rgba(255,255,255,0.16)'; c.fill();
            c.beginPath(); c.moveTo(W * 0.2, H * 0.34); c.lineTo(W * 0.8, H * 0.34); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = Math.max(1, W * 0.005); c.stroke(); c.restore();
            c.beginPath(); c.arc(W / 2, H * 0.27, W * 0.03, 0, TWO_PI); c.fillStyle = '#c0463c'; c.fill(); // 繩結
            c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
        }
    },
    // 繪馬：屋形的木牌，上面一個孔穿著繩子；木頭的紋路在外框，印刷範圍是中間
    ema: {
        slots: aspect => [boxSlot(aspect, [0.15, 0.45, 0.85, 0.86])],
        outer(c, W, H) { c.beginPath(); c.moveTo(W / 2, H * 0.05); c.lineTo(W * 0.95, H * 0.32); c.lineTo(W * 0.95, H * 0.95); c.lineTo(W * 0.05, H * 0.95); c.lineTo(W * 0.05, H * 0.32); c.closePath(); },
        art(c, W, H) { c.beginPath(); c.moveTo(W / 2, H * 0.26); c.lineTo(W * 0.88, H * 0.43); c.lineTo(W * 0.88, H * 0.88); c.lineTo(W * 0.12, H * 0.88); c.lineTo(W * 0.12, H * 0.43); c.closePath(); },
        under(c, W, H) { shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.32)', W * 0.04, W * 0.01, H * 0.016); },
        body(c, W, H) {
            this.outer(c, W, H);
            const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#e0b982'); g.addColorStop(1, '#b4854f');
            c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
            c.save(); this.outer(c, W, H); c.clip(); c.beginPath(); // 木紋
            for (let y = H * 0.12; y < H * 0.95; y += H * 0.045) { c.moveTo(W * 0.05, y); c.bezierCurveTo(W * 0.35, y - H * 0.012, W * 0.65, y + H * 0.012, W * 0.95, y); }
            c.strokeStyle = 'rgba(90,55,20,0.16)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); c.restore();
        },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = Math.max(1, W * 0.005); c.stroke(); c.clip(); gloss(c, W, H, 0.12); c.restore();
            c.beginPath(); c.arc(W / 2, H * 0.14, W * 0.017, 0, TWO_PI); c.fillStyle = '#3a2a18'; c.fill(); // 孔
            c.save(); c.lineCap = 'round'; c.lineWidth = Math.max(2, W * 0.016); c.strokeStyle = '#c0463c'; // 紅白的繩子
            c.beginPath(); c.moveTo(W / 2, H * 0.14); c.bezierCurveTo(W * 0.43, H * 0.01, W * 0.57, H * 0.01, W / 2, H * 0.14); c.stroke();
            c.setLineDash([W * 0.012, W * 0.012]); c.strokeStyle = '#fbf8f0'; c.stroke(); c.restore();
        }
    },
    // 金屬名牌：像軍牌的金屬片，上面一個孔，穿著一圈珠鍊；中間是印刷範圍
    dogtag: sheet({
        rect: [0.2, 0.2, 0.6, 0.74], r: 0.1, art: [0.27, 0.34, 0.46, 0.52], slot: [0.27, 0.34, 0.73, 0.86], fill: ['#f3f5f7', '#9aa3ad'], glossA: 0.34,
        back(c, W, H) {
            c.save(); c.lineCap = 'round'; c.lineWidth = Math.max(2.5, W * 0.027); c.setLineDash([0.1, W * 0.036]); c.strokeStyle = metal(c, 0, 0, W, 0, ['#d3d7dc', '#6f7882', '#c6cacf']); // 珠鍊（要比白底深一點才看得到）
            c.beginPath(); c.moveTo(W * 0.5, H * 0.28); c.bezierCurveTo(W * 0.08, -H * 0.02, W * 0.92, -H * 0.02, W * 0.5, H * 0.28); c.stroke(); c.restore();
        },
        decor(c, W, H, bg, path) {
            c.save(); path(0.022); c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = Math.max(1, W * 0.006); c.stroke(); c.restore(); // 壓出來的內框
            c.beginPath(); c.arc(W / 2, H * 0.275, W * 0.034, 0, TWO_PI); c.fillStyle = '#5b626b'; c.fill(); c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = Math.max(1, W * 0.007); c.stroke(); // 孔
        }
    }),
    // 鍵帽：機械鍵盤的鍵帽，從上面看：帽緣與一塊微微凹下的頂面（印刷範圍）
    keycap: sheet({
        rect: [0.06, 0.06, 0.88, 0.88], r: 0.17, art: [0.2, 0.2, 0.6, 0.6], slot: [0.2, 0.2, 0.8, 0.8], fill: ['#f6f3ee', '#cfc9bf'], glossA: 0.3,
        decor(c, W, H, bg, path) { c.save(); path(0.07); c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = Math.max(1, W * 0.007); c.stroke(); c.restore(); } // 頂面的斜邊
    }),
    // 雨傘：從上面看的傘面（滿版印刷），八片傘面的接縫、傘尖，邊上八個骨尖
    umbrella: {
        outer(c, W, H) { c.beginPath(); c.arc(W / 2, H / 2, Math.min(W, H) * 0.46, 0, TWO_PI); },
        art(c, W, H) { c.beginPath(); c.arc(W / 2, H / 2, Math.min(W, H) * 0.46 * 0.97, 0, TWO_PI); },
        under(c, W, H) { const S = Math.min(W, H); shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.32)', S * 0.045, 0, S * 0.025); },
        body(c, W, H) { this.outer(c, W, H); c.fillStyle = '#ebe8e2'; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); },
        over(c, W, H) {
            const S = Math.min(W, H), R = S * 0.46, cx = W / 2, cy = H / 2;
            c.save(); this.art(c, W, H); c.clip(); gloss(c, W, H, 0.22);
            c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * TWO_PI) / 8 + Math.PI / 8; c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); } // 傘面的接縫
            c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = Math.max(1, W * 0.006); c.stroke(); c.restore();
            for (let i = 0; i < 8; i++) { const a = (i * TWO_PI) / 8 + Math.PI / 8; c.beginPath(); c.arc(cx + Math.cos(a) * R * 0.97, cy + Math.sin(a) * R * 0.97, S * 0.012, 0, TWO_PI); c.fillStyle = '#7f8791'; c.fill(); } // 骨尖
            c.beginPath(); c.arc(cx, cy, S * 0.026, 0, TWO_PI); c.fillStyle = metal(c, cx - S * 0.03, cy - S * 0.03, cx + S * 0.03, cy + S * 0.03, SILVER); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); // 傘尖
        }
    },
    // 毛毯：長方形的毛毯（底色染在毯子上），中間是印刷範圍，兩端垂著流蘇，邊上一圈縫線
    blanket: sheet({
        rect: [0.06, 0.12, 0.88, 0.76], r: 0.012, art: [0.12, 0.2, 0.76, 0.6], slot: [0.12, 0.2, 0.88, 0.8], fill: bg => [mix(bg, '#6b5a45', 0.1), mix(bg, '#6b5a45', 0.24)], glossA: 0.06,
        back(c, W, H, bg) {
            c.save(); c.beginPath(); c.lineCap = 'round';
            for (let y = H * 0.14; y <= H * 0.86; y += H * 0.03) { c.moveTo(W * 0.015, y); c.lineTo(W * 0.07, y); c.moveTo(W * 0.93, y); c.lineTo(W * 0.985, y); } // 流蘇
            c.strokeStyle = mix(bg, '#6b5a45', 0.2); c.lineWidth = Math.max(1, W * 0.007); c.stroke(); c.restore();
        },
        decor(c, W, H, bg, path) {
            stitched(0.03)(c, W, H, bg, path);
            c.save(); path(0.055); c.strokeStyle = 'rgba(0,0,0,0.1)'; c.lineWidth = Math.max(1, W * 0.012); c.stroke(); c.restore(); // 一圈織出來的邊
        }
    }),
    // 筆袋：布面的長形小包（底色染在袋布上），上緣一條拉鍊與拉片，正面是印刷範圍
    pencilcase: sheet({
        rect: [0.04, 0.14, 0.92, 0.72], r: 0.09, art: [0.1, 0.4, 0.8, 0.4], slot: [0.1, 0.4, 0.9, 0.8], fill: bg => [mix(bg, '#6b5a45', 0.12), mix(bg, '#6b5a45', 0.28)], glossA: 0.1,
        decor(c, W, H) {
            c.beginPath(); roundRect(c, W * 0.08, H * 0.2, W * 0.84, H * 0.12, W * 0.02); c.fillStyle = '#2f2f35'; c.fill(); // 拉鍊的布帶
            c.save(); c.beginPath(); c.moveTo(W * 0.1, H * 0.26); c.lineTo(W * 0.9, H * 0.26); c.setLineDash([W * 0.008, W * 0.008]); c.strokeStyle = '#d6d8dc'; c.lineWidth = W * 0.012; c.stroke(); c.restore(); // 鍊齒
            c.beginPath(); roundRect(c, W * 0.74, H * 0.215, W * 0.06, H * 0.09, W * 0.012); c.fillStyle = metal(c, W * 0.74, 0, W * 0.8, 0); c.fill(); // 拉片
            c.beginPath(); c.arc(W * 0.77, H * 0.325, W * 0.016, 0, TWO_PI); c.strokeStyle = metal(c, W * 0.74, 0, W * 0.8, 0); c.lineWidth = Math.max(1.5, W * 0.01); c.stroke();
        }
    }),
    // 香氛蠟燭：玻璃杯裡的蠟（蠟的顏色從底色來），金色的杯蓋，杯身貼著標籤（印刷範圍）
    candle: {
        slots: aspect => [boxSlot(aspect, [0.27, 0.42, 0.73, 0.8])],
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.2, H * 0.2, W * 0.6, H * 0.72, W * 0.07); },
        art(c, W, H) { c.beginPath(); roundRect(c, W * 0.27, H * 0.42, W * 0.46, H * 0.38, W * 0.01); },
        under(c, W, H) {
            shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.3)', W * 0.04, W * 0.01, H * 0.016);
            groundShadow(c, W / 2, H * 0.93, W * 0.34, W * 0.05, 0.28);
        },
        body(c, W, H, bg) {
            this.outer(c, W, H);
            const g = c.createLinearGradient(W * 0.2, 0, W * 0.8, 0); g.addColorStop(0, mix(bg, '#fff3df', 0.5)); g.addColorStop(0.5, mix(bg, '#fffaf0', 0.7)); g.addColorStop(1, mix(bg, '#e8dcc4', 0.5));
            c.fillStyle = g; c.fill(); c.strokeStyle = 'rgba(95,135,165,0.55)'; c.lineWidth = Math.max(1, W * 0.006); c.stroke();
        },
        over(c, W, H) {
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(0,0,0,0.14)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); c.clip(); gloss(c, W, H, 0.12); c.restore();
            c.save(); this.outer(c, W, H); c.clip(); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(W * 0.235, H * 0.32, W * 0.03, H * 0.58); c.restore(); // 玻璃的反光
            c.beginPath(); roundRect(c, W * 0.18, H * 0.2, W * 0.64, H * 0.1, W * 0.02); c.fillStyle = metal(c, 0, H * 0.2, 0, H * 0.3, GOLD); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); // 杯蓋
        }
    },

    // 抱枕：布面的方枕（底色就是布的顏色），四個角尖尖的、邊微微鼓出，邊上一圈縫線
    cushion: {
        outer(c, W, H) { c.beginPath(); puffy(c, W, H, 1); },
        art(c, W, H) { c.beginPath(); puffy(c, W, H, 0.88); },
        under(c, W, H) { shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.3)', W * 0.045, 0, H * 0.02); },
        body(c, W, H, bg) { this.outer(c, W, H); c.fillStyle = bg; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); },
        over(c, W, H) {
            c.save(); this.outer(c, W, H); c.clip();
            const r = c.createRadialGradient(W * 0.45, H * 0.42, W * 0.1, W / 2, H / 2, W * 0.62); r.addColorStop(0, 'rgba(255,255,255,0.14)'); r.addColorStop(1, 'rgba(0,0,0,0.13)');
            c.fillStyle = r; c.fillRect(0, 0, W, H);
            for (const [x, y] of [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]]) { // 四個角被縫線拉出來的陰影
                const g = c.createRadialGradient(W * x, H * y, 0, W * x, H * y, W * 0.18); g.addColorStop(0, 'rgba(0,0,0,0.15)'); g.addColorStop(1, 'rgba(0,0,0,0)');
                c.fillStyle = g; c.fillRect(0, 0, W, H);
            }
            c.restore();
            c.save(); c.beginPath(); puffy(c, W, H, 0.93); c.setLineDash([W * 0.014, W * 0.01]); c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); c.restore();
        }
    },
    // T恤：布面（底色就是衣服的顏色），圖印在胸前，領口有羅紋，袖子與下擺有縫線
    tshirt: {
        slots: aspect => [boxSlot(aspect, [0.31, 0.28, 0.69, 0.65])],
        outer(c, W, H) { c.beginPath(); teePath(c, W, H); },
        art(c, W, H) { c.beginPath(); c.rect(W * 0.31, H * 0.28, W * 0.38, H * 0.37); },
        under(c, W, H) { shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.3)', W * 0.04, W * 0.008, H * 0.014); },
        body(c, W, H, bg) { this.outer(c, W, H); c.fillStyle = bg; c.fill(); c.strokeStyle = 'rgba(0,0,0,0.24)'; c.lineWidth = Math.max(1, W * 0.004); c.lineJoin = 'round'; c.stroke(); },
        over(c, W, H, bg) {
            c.save(); this.outer(c, W, H); c.clip();
            const g = c.createLinearGradient(0, 0, W, 0); g.addColorStop(0, 'rgba(0,0,0,0.1)'); g.addColorStop(0.3, 'rgba(255,255,255,0.12)'); g.addColorStop(0.7, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.12)'); // 布的皺褶明暗
            c.fillStyle = g; c.fillRect(0, 0, W, H); c.restore();
            c.save(); c.lineJoin = 'round'; c.lineCap = 'round';
            c.beginPath(); c.moveTo(W * 0.36, H * 0.1); c.quadraticCurveTo(W * 0.5, H * 0.2, W * 0.64, H * 0.1); // 領口的羅紋
            c.strokeStyle = mix(bg, '#6b5a45', 0.3); c.lineWidth = W * 0.032; c.stroke();
            c.beginPath(); c.moveTo(W * 0.86, H * 0.19); c.lineTo(W * 0.77, H * 0.38); c.moveTo(W * 0.14, H * 0.19); c.lineTo(W * 0.23, H * 0.38); // 袖子的縫線
            c.moveTo(W * 0.23, H * 0.89); c.lineTo(W * 0.77, H * 0.89); // 下擺
            c.setLineDash([W * 0.012, W * 0.01]); c.strokeStyle = 'rgba(0,0,0,0.22)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); c.restore();
        }
    }
};
for (const kind of Object.keys(DIECUT)) GEO[kind] = diecutGeo(kind);
Object.assign(GEO, solidGeo({ roundRect, mix, groundShadow, gloss, boxSlot })); // 立體實物（公仔、玩偶、扭蛋、立體方塊）的 2D 正面圖
Object.assign(GEO, discGeo({ roundRect, mix, shadowOnly, groundShadow, gloss, boxSlot })); // 音樂周邊（CD、黑膠、卡帶）的正面（封面）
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

// 棉花娃娃的圖片：整張放進 s × s 的方框，不裁切（全身的 Q 版不能被切掉頭腳），也不剪圓角
function drawImageContain(ctx, img, s) {
    const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.min(s / iw, s / ih);
    ctx.drawImage(img, -(iw * k) / 2, -(ih * k) / 2, iw * k, ih * k);
}

// 棉花娃娃的圖片先去背（cutout.js）：上傳時鋪了白底，去掉才看得出角色的輪廓。依圖片物件記下結果，同一張圖只做一次；
// 不在瀏覽器裡（測試）、讀不了像素（別的網站的圖）、背景不是單色：就用原圖
const cutouts = new WeakMap();
function cutImage(img) {
    if (!img || typeof document === 'undefined') return img;
    if (cutouts.has(img)) return cutouts.get(img);
    let out = img;
    try {
        const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, c = document.createElement('canvas');
        c.width = w; c.height = h;
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0);
        const data = x.getImageData(0, 0, w, h), r = cutout(data.data, w, h);
        if (r.keyed) { x.putImageData(new ImageData(r.rgba, w, h), 0, 0); out = c; }
    } catch (_) { /* 讀不了像素：用原圖 */ }
    cutouts.set(img, out);
    return out;
}

// contain：棉花娃娃的版面，上傳的圖不裁切
function drawLayer(ctx, l, W, H, getImage, contain = false) {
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
        if (img) { if (contain && l.type === 'image') drawImageContain(ctx, img, s); else drawImageCover(ctx, img, s, l.type === 'avatar'); }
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

// 新圖層一開始放哪裡（沒有的商品就照預設，放正中央）：見 design.js 的 placeNew
// 商品的外形（3D 預覽擠出用）：把畫外形的路徑錄成多邊形。which 是 'outer'（整件）或 'art'（印刷範圍）
export function outlineOf(kind, W, H, which = 'outer') {
    const g = GEO[kind] || GEO.card, rec = recordPath();
    g[which](rec.ctx, W, H);
    return shapesOf(rec.polygons());
}

export const slotsOf = kind => GEO[kind]?.slots?.(aspectOf(kind)) ?? null;

// 印刷範圍裡的內容：底色、圖層、工藝（裁在印刷範圍裡）
function paintArt(ctx, g, design, bg, W, H, getImage) {
    ctx.save();
    g.art(ctx, W, H);
    ctx.clip('evenodd');
    if (!g.bare) { ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H); } // bare（棉花娃娃）不填底色：沒畫東西的地方是透明的，3D 靠這個知道娃娃的外形
    const image = g.bare && getImage ? l => (l.type === 'image' ? cutImage(getImage(l)) : getImage(l)) : getImage;
    design.layers.forEach(l => drawLayer(ctx, l, W, H, image, !!g.bare));
    if (g.bare) ctx.globalCompositeOperation = 'source-atop'; // 工藝只畫在已經有東西的地方，不然整張版面都會變成娃娃的一部分
    paintFinish(ctx, design.finish, W, H, g.art.bind(g));
    ctx.restore();
}

// 只畫印刷範圍裡的內容，不畫商品本身的外形與光影。3D 的杯子、瓶子把它捲在圓柱上，光影交給 3D 的燈光
const geoOf = (design, W, H, getImage) => {
    const g = GEO[design.kind] || GEO.card;
    return g.diecut ? diecutGeo(design.kind, contourOfLayers(design, W, H, getImage) || placeholder(design, W, H)) : g;
};

export function drawArtOnly(ctx, design, W, H, { getImage = null } = {}) {
    const g = geoOf(design, W, H, getImage), bg = /^#[0-9a-f]{6}$/i.test(design.bg) ? design.bg : DEFAULT_BG;
    ctx.save(); ctx.clearRect(0, 0, W, H); paintArt(ctx, g, design, bg, W, H, getImage); ctx.restore();
}

// 把設計稿畫在 (0,0)–(W,H)。selectedId 有值時加上選取框（預覽用，匯出與縮圖不要傳）
export function drawDesign(ctx, design, W, H, { getImage = null, selectedId = null } = {}) {
    const g = geoOf(design, W, H, getImage), bg = /^#[0-9a-f]{6}$/i.test(design.bg) ? design.bg : DEFAULT_BG;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    g.under(ctx, W, H, bg, design);
    if (design.finish === 'glow') { // 夜光：整件外圍一圈淡淡的光
        ctx.save(); ctx.shadowColor = 'rgba(255,236,120,0.9)'; ctx.shadowBlur = W * 0.05 * scaleOf(ctx);
        g.outer(ctx, W, H); ctx.fillStyle = 'rgba(255,248,200,0.6)'; ctx.fill('evenodd'); ctx.restore();
    }
    g.body(ctx, W, H, bg, design);
    paintArt(ctx, g, design, bg, W, H, getImage);
    g.over(ctx, W, H, bg, design);
    const sel = selectedId && design.layers.find(l => l.id === selectedId);
    if (sel) drawSelection(ctx, sel, W, H);
    ctx.restore();
}
