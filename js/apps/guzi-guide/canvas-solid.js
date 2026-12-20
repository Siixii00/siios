// 立體實物（公仔、絨毛玩偶、扭蛋、亞克力立方）在 2D 預覽與縮圖裡的樣子：正面的示意圖。
// 部位的顏色與款式跟 3D 一樣照設計稿的 parts 畫（部位表在 form3d.js）；圖層印在「臉」（art）裡，底色 bg 是主色。
// 畫圖的小工具（圓角矩形、陰影、反光…）由 canvas-render.js 傳進來，免得兩支檔案互相引用。
import { partsOf } from './form3d.js';

const TWO_PI = Math.PI * 2;

export function solidGeo({ roundRect, mix, groundShadow, gloss, boxSlot }) {
    const fillEllipse = (c, x, y, rx, ry, color, rot = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TWO_PI); c.fillStyle = color; c.fill(); };
    const fillRound = (c, x, y, w, h, r, color) => { c.beginPath(); roundRect(c, x, y, w, h, r); c.fillStyle = color; c.fill(); };
    const rim = (c, W) => { c.strokeStyle = 'rgba(0,0,0,0.14)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); };
    const glow = (c, W, H, art) => { c.save(); art(c, W, H); c.clip(); gloss(c, W, H, 0.16); c.restore(); }; // 臉上一道反光
    // 臉的新圖層預設位置：box 是畫布比例（W = 1、H = 1 / aspect 算出來的圓或方的外框），文字放臉的下半
    const faceSlot = (aspect, [x, y, rx, ry]) => boxSlot(aspect, [x - rx, (y - ry) * aspect, x + rx, (y + ry) * aspect], (y + ry * 0.45) * aspect);

    // 公仔：大頭小身體站在圓底座上。臉是頭正面的一個圓
    const fig = (W, H) => ({ cx: W / 2, hy: H * 0.33, r: W * 0.36, fy: H * 0.33 + W * 0.36 * 0.14, fr: W * 0.36 * 0.7 });
    const figure = {
        slots: aspect => { const g = fig(1, 1 / aspect); return [faceSlot(aspect, [g.cx, g.fy, g.fr, g.fr])]; },
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.08, H * 0.02, W * 0.84, H * 0.96, W * 0.3); },
        art(c, W, H) { const g = fig(W, H); c.beginPath(); c.arc(g.cx, g.fy, g.fr, 0, TWO_PI); },
        under(c, W, H) { groundShadow(c, W / 2, H * 0.92, W * 0.42, H * 0.045, 0.32); },
        body(c, W, H, bg, design) {
            const p = partsOf(design), { cx, hy, r } = fig(W, H);
            fillEllipse(c, cx, H * 0.925, W * 0.4, H * 0.04, mix(p.base, '#000000', 0.18)); // 底座（先畫側面，再畫上面）
            fillEllipse(c, cx, H * 0.91, W * 0.4, H * 0.04, p.base);
            [-1, 1].forEach(s => fillRound(c, cx + s * W * 0.1 - W * 0.055, H * 0.75, W * 0.11, H * 0.15, W * 0.04, mix(p.outfit, '#000000', 0.25))); // 腿
            if (p.style === 'twin') [-1, 1].forEach(s => fillEllipse(c, cx + s * r * 1.02, hy + r * 0.35, r * 0.28, r * 0.62, p.hair)); // 馬尾（在頭後面）
            if (p.style === 'bun') fillEllipse(c, cx, hy - r * 1.0, r * 0.32, r * 0.32, p.hair);
            c.beginPath(); c.moveTo(W * 0.34, H * 0.57); c.lineTo(W * 0.66, H * 0.57); c.lineTo(W * 0.71, H * 0.77); c.lineTo(W * 0.29, H * 0.77); c.closePath();
            c.fillStyle = p.outfit; c.fill(); rim(c, W); // 身體
            [-1, 1].forEach(s => { fillEllipse(c, cx + s * W * 0.23, H * 0.655, W * 0.055, H * 0.08, p.outfit, s * -0.25); fillEllipse(c, cx + s * W * 0.265, H * 0.73, W * 0.045, W * 0.045, bg); }); // 手與手掌
            fillEllipse(c, cx, hy, r, r, bg); rim(c, W); // 頭
        },
        over(c, W, H, bg, design) {
            const p = partsOf(design), { cx, hy, r } = fig(W, H);
            c.save(); c.beginPath(); c.arc(cx, hy, r * 1.04, 0, TWO_PI); c.clip(); // 瀏海：頭上半部蓋一層髮色，下緣是波浪
            c.beginPath(); c.moveTo(cx - r * 1.2, hy + r * 0.3); c.lineTo(cx - r * 1.2, hy - r * 1.2); c.lineTo(cx + r * 1.2, hy - r * 1.2); c.lineTo(cx + r * 1.2, hy + r * 0.3);
            c.quadraticCurveTo(cx + r * 0.75, hy - r * 0.1, cx + r * 0.45, hy - r * 0.4); c.quadraticCurveTo(cx + r * 0.2, hy - r * 0.12, cx, hy - r * 0.44);
            c.quadraticCurveTo(cx - r * 0.25, hy - r * 0.12, cx - r * 0.5, hy - r * 0.42); c.quadraticCurveTo(cx - r * 0.8, hy - r * 0.1, cx - r * 1.2, hy + r * 0.3);
            c.closePath(); c.fillStyle = p.hair; c.fill(); c.restore();
            glow(c, W, H, this.art);
        }
    };

    // 絨毛玩偶：圓圓的頭、胖胖的身體、耳朵三種款式。臉是頭正面的一個圓
    const plushGeo = (W, H) => ({ cx: W / 2, hy: H * 0.4, rx: W * 0.36, ry: H * 0.27, fy: H * 0.43, fr: W * 0.25 });
    const plush = {
        slots: aspect => { const g = plushGeo(1, 1 / aspect); return [faceSlot(aspect, [g.cx, g.fy, g.fr, g.fr])]; },
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.06, H * 0.02, W * 0.88, H * 0.96, W * 0.3); },
        art(c, W, H) { const g = plushGeo(W, H); c.beginPath(); c.arc(g.cx, g.fy, g.fr, 0, TWO_PI); },
        under(c, W, H) { groundShadow(c, W / 2, H * 0.955, W * 0.4, H * 0.035, 0.3); },
        body(c, W, H, bg, design) {
            const p = partsOf(design), { cx, hy, rx, ry } = plushGeo(W, H);
            [-1, 1].forEach(s => { // 耳朵（在頭後面）
                const ex = cx + s * W * 0.26;
                if (p.style === 'cat') { // 三角形的耳朵：外面毛色、裡面耳朵內側色（往中心縮小）
                    const out = [[cx + s * W * 0.08, H * 0.2], [cx + s * W * 0.33, H * 0.27], [cx + s * W * 0.3, H * 0.05]], mid = [0, 1].map(i => (out[0][i] + out[1][i] + out[2][i]) / 3);
                    [[out, bg], [out.map(([x, y]) => [mid[0] + (x - mid[0]) * 0.55, mid[1] + (y - mid[1]) * 0.55]), p.inner]].forEach(([pts, col]) => {
                        c.beginPath(); pts.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x, y)); c.closePath(); c.fillStyle = col; c.fill();
                    });
                } else if (p.style === 'bunny') {
                    fillEllipse(c, cx + s * W * 0.15, H * 0.12, W * 0.075, H * 0.13, bg, s * 0.15); fillEllipse(c, cx + s * W * 0.15, H * 0.13, W * 0.04, H * 0.09, p.inner, s * 0.15);
                } else { fillEllipse(c, ex, H * 0.17, W * 0.1, W * 0.1, bg); fillEllipse(c, ex, H * 0.175, W * 0.055, W * 0.055, p.inner); }
            });
            [-1, 1].forEach(s => { fillEllipse(c, cx + s * W * 0.3, H * 0.69, W * 0.085, H * 0.12, bg, s * -0.5); fillEllipse(c, cx + s * W * 0.335, H * 0.77, W * 0.05, H * 0.04, p.paw); }); // 手與掌心
            [-1, 1].forEach(s => fillEllipse(c, cx + s * W * 0.16, H * 0.93, W * 0.13, H * 0.055, p.paw)); // 腳
            fillEllipse(c, cx, H * 0.72, W * 0.3, H * 0.23, bg); rim(c, W); // 身體
            fillEllipse(c, cx, H * 0.75, W * 0.18, H * 0.14, p.belly); // 肚皮
            fillEllipse(c, cx, hy, rx, ry, bg); rim(c, W); // 頭
        },
        over(c, W, H) { glow(c, W, H, this.art); }
    };

    // 扭蛋：上半透明、下半不透明的球，中間一圈接縫，下面一個底座；臉是下半殼正面的圓形貼紙，上半殼裡看得到小東西
    const cap = (W, H) => ({ cx: W / 2, cy: H * 0.47, R: W * 0.42, fy: H * 0.47 + W * 0.42 * 0.55, fr: W * 0.42 * 0.4 });
    const capsule = {
        slots: aspect => { const g = cap(1, 1 / aspect); return [faceSlot(aspect, [g.cx, g.fy, g.fr, g.fr])]; },
        outer(c, W, H) { c.beginPath(); roundRect(c, W * 0.06, H * 0.02, W * 0.88, H * 0.96, W * 0.4); },
        art(c, W, H) { const g = cap(W, H); c.beginPath(); c.arc(g.cx, g.fy, g.fr, 0, TWO_PI); },
        under(c, W, H) { groundShadow(c, W / 2, H * 0.94, W * 0.38, H * 0.035, 0.3); },
        body(c, W, H, bg, design) {
            const p = partsOf(design), { cx, cy, R } = cap(W, H);
            fillRound(c, cx - W * 0.3, cy + R * 0.88, W * 0.6, H * 0.93 - (cy + R * 0.88), W * 0.06, mix(p.ring, '#000000', 0.12)); // 底座
            c.beginPath(); c.arc(cx, cy, R, 0, Math.PI); c.closePath(); c.fillStyle = bg; c.fill(); rim(c, W); // 下半殼
            fillEllipse(c, cx, cy - R * 0.36, R * 0.3, R * 0.3, p.prize); // 裡面的小東西
            c.save(); c.globalAlpha = 0.6; c.beginPath(); c.arc(cx, cy, R, Math.PI, TWO_PI); c.closePath(); c.fillStyle = p.top; c.fill(); c.restore(); // 上半殼（透明）
            c.beginPath(); c.arc(cx, cy, R, Math.PI, TWO_PI); rim(c, W);
            fillEllipse(c, cx, cy, R * 1.01, R * 0.085, p.ring); // 接縫
        },
        over(c, W, H) {
            const { cx, cy, R } = cap(W, H);
            glow(c, W, H, this.art);
            c.save(); c.beginPath(); this.art(c, W, H); c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = Math.max(1.5, W * 0.01); c.stroke(); c.restore(); // 貼紙的白邊
            fillEllipse(c, cx - R * 0.42, cy - R * 0.55, R * 0.17, R * 0.09, 'rgba(255,255,255,0.65)', -0.6); // 球面的反光
        }
    };

    // 亞克力立方：透明的方塊，中間浮著一張插片（臉），底下是有燈的底座
    const cube = { x: 0.13, y: 0.05, s: 0.74 }; // 方塊的位置與邊長（以寬計）
    const card = { x: 0.22, y: 0.13, w: 0.56, h: 0.58 }; // 插片
    const acrylicCube = {
        slots: aspect => [boxSlot(aspect, [card.x, card.y * aspect, card.x + card.w, (card.y + card.h) * aspect])],
        outer(c, W) { c.beginPath(); roundRect(c, W * 0.08, W * 0.05, W * 0.84, W * 0.88, W * 0.05); },
        art(c, W) { c.beginPath(); roundRect(c, W * card.x, W * card.y, W * card.w, W * card.h, W * 0.03); },
        under(c, W, H) { groundShadow(c, W / 2, H * 0.955, W * 0.42, H * 0.03, 0.3); },
        body(c, W, H, bg, design) {
            const p = partsOf(design);
            fillRound(c, W * 0.08, W * 0.79, W * 0.84, W * 0.14, W * 0.03, p.base); // 底座
            fillRound(c, W * 0.1, W * 0.79, W * 0.8, W * 0.03, W * 0.015, mix(p.base, '#ffffff', 0.7)); // 燈
            c.save(); c.globalAlpha = 0.4; fillRound(c, W * cube.x, W * cube.y, W * cube.s, W * cube.s, W * 0.05, p.tint); c.restore(); // 方塊
            c.beginPath(); roundRect(c, W * cube.x, W * cube.y, W * cube.s, W * cube.s, W * 0.05); c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = Math.max(1.5, W * 0.012); c.stroke();
            c.beginPath(); roundRect(c, W * (cube.x + 0.05), W * (cube.y + 0.05), W * (cube.s - 0.1), W * (cube.s - 0.1), W * 0.03); c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = Math.max(1, W * 0.006); c.stroke(); // 後面那一圈邊
        },
        over(c, W, H) {
            c.save(); c.beginPath(); roundRect(c, W * cube.x, W * cube.y, W * cube.s, W * cube.s, W * 0.05); c.clip(); gloss(c, W, H, 0.32); c.restore(); // 方塊表面的反光
            c.save(); this.art(c, W, H); c.strokeStyle = 'rgba(0,0,0,0.12)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); c.restore();
        }
    };

    // 棉花娃娃：版面是整張畫布，沒有底色，沒畫東西的地方是透明的（3D 的外形就是畫出來的輪廓，見 three-doll.js）。
    // 2D 只是排版用的畫布，切到 3D 才看得到娃娃。bare 讓 canvas-render 不填底色、把上傳的圖去背並整張放進去（不裁成正方形），工藝只畫在有東西的地方
    const cottonDoll = {
        bare: true,
        slots: aspect => [boxSlot(aspect, [0.06, 0.05, 0.94, 0.95], 0.88)],
        outer(c, W, H) { c.beginPath(); c.rect(0, 0, W, H); },
        art(c, W, H) { c.beginPath(); c.rect(0, 0, W, H); },
        under() {},
        body(c, W, H, bg) { // 排版用的底（背面的布色淡淡的）與一圈虛線
            c.save();
            c.beginPath(); roundRect(c, W * 0.02, H * 0.02, W * 0.96, H * 0.96, W * 0.05); c.fillStyle = mix(bg, '#ffffff', 0.45); c.fill();
            c.setLineDash([W * 0.025, W * 0.02]); c.strokeStyle = 'rgba(120,95,70,0.35)'; c.lineWidth = Math.max(1, W * 0.004); c.stroke();
            c.restore();
        },
        over() {}
    };

    return { figure, plush, capsule, acrylic_cube: acrylicCube, cotton_doll: cottonDoll };
}
