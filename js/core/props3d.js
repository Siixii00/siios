// 立體場景的零件：全部是純資料（不碰 three.js），方便測試。畫成畫面的是 diorama.js。
// 單位是「一格」。p 是 [中心 x, 底部 y, 中心 z]；x 往右、y 往上、z 往鏡頭。

export const box = (w, h, d, x, y, z, c, o) => ({ t: 'box', s: [w, h, d], p: [x, y, z], c, ...o });
// rt：頂面半徑（0 就是尖的）；sides: 4 是方錐（屋頂）
export const cyl = (r, h, x, y, z, c, o) => ({ t: 'cyl', r, h, p: [x, y, z], c, ...o });
// sy：上下壓扁或拉長
export const ball = (r, x, y, z, c, o) => ({ t: 'ball', r, p: [x, y, z], c, ...o });

// 整組搬位置
export const at = (parts, x, z, y = 0) => parts.map(q => ({ ...q, p: [q.p[0] + x, q.p[1] + y, q.p[2] + z] }));

export function boundsOf(q) {
    const [x, y, z] = q.p;
    let hx, h, hz;
    if (q.t === 'box') { hx = q.s[0] / 2; h = q.s[1]; hz = q.s[2] / 2; }
    else if (q.t === 'cyl') { const r = Math.max(q.r, q.rt ?? q.r); hx = hz = q.sides === 4 ? r * Math.SQRT1_2 : r; h = q.h; }
    else { hx = hz = q.r; h = 2 * q.r * (q.sy ?? 1); }
    return { min: [x - hx, y, z - hz], max: [x + hx, y + h, z + hz] };
}

// ───── 常用擺設（原點在底部中央） ─────

const legs = (w, d, h, c, t = 0.08) => [-1, 1].flatMap(i => [-1, 1].map(k => box(t, h, t, i * (w / 2 - t), 0, k * (d / 2 - t), c)));

export const table = (w, d, h, top, leg = top) => [...legs(w, d, h, leg), box(w, 0.08, d, 0, h, 0, top)];
export const roundTable = (r, h, top, leg) => [cyl(r * 0.5, 0.05, 0, 0, 0, leg), cyl(0.06, h, 0, 0, 0, leg), cyl(r, 0.08, 0, h, 0, top)];
// face: 1 面向鏡頭（椅背在後）、-1 背對鏡頭
export const chair = (c, face = 1) => [...legs(0.48, 0.48, 0.36, '#8a6244', 0.06), box(0.52, 0.09, 0.52, 0, 0.36, 0, c), box(0.52, 0.5, 0.08, 0, 0.45, -0.22 * face, c)];

export const plant = (s = 1, leaf = '#5fa060', pot = '#c9795a') => [
    cyl(0.16 * s, 0.28 * s, 0, 0, 0, pot, { rt: 0.21 * s }),
    ball(0.26 * s, 0, 0.24 * s, 0, leaf), ball(0.17 * s, -0.16 * s, 0.38 * s, 0.05 * s, leaf), ball(0.17 * s, 0.15 * s, 0.5 * s, -0.04 * s, leaf)
];
export const tree = (s = 1, leaf = '#6cae6a') => [
    cyl(0.14 * s, 0.8 * s, 0, 0, 0, '#8a6244'),
    ball(0.58 * s, 0, 0.6 * s, 0, leaf), ball(0.4 * s, -0.34 * s, 1.15 * s, 0.1 * s, leaf), ball(0.38 * s, 0.3 * s, 1.35 * s, -0.08 * s, leaf)
];
export const pine = (s = 1, leaf = '#3f7d58') => [
    cyl(0.1 * s, 0.35 * s, 0, 0, 0, '#6b4a34'),
    cyl(0.52 * s, 0.7 * s, 0, 0.3 * s, 0, leaf, { rt: 0 }), cyl(0.42 * s, 0.65 * s, 0, 0.7 * s, 0, leaf, { rt: 0 }), cyl(0.3 * s, 0.55 * s, 0, 1.1 * s, 0, leaf, { rt: 0 })
];
export const lampPost = (h = 2.2) => [cyl(0.12, 0.08, 0, 0, 0, '#4a4a55'), cyl(0.04, h, 0, 0, 0, '#4a4a55'), ball(0.17, 0, h, 0, '#ffe9a8', { glow: true })];
export const bench = (c = '#b98a5c') => [
    ...legs(1.5, 0.5, 0.34, '#5a5a62', 0.08), box(1.6, 0.08, 0.55, 0, 0.34, 0, c), box(1.6, 0.34, 0.08, 0, 0.55, -0.23, c)
];
export const flowers = (colors = ['#f28aa0', '#ffd166', '#ffffff']) => colors.flatMap((c, i) => [
    cyl(0.015, 0.14, (i - 1) * 0.16, 0, (i % 2) * 0.12, '#4f8a4f'), ball(0.07, (i - 1) * 0.16, 0.12, (i % 2) * 0.12, c)
]);
export const cup = (c = '#ffffff') => [cyl(0.07, 0.14, 0, 0, 0, c, { rt: 0.085 })];
export const candle = () => [cyl(0.05, 0.16, 0, 0, 0, '#f7f0e2'), ball(0.045, 0, 0.16, 0, '#ffc861', { glow: true, sy: 1.5 })];

// 貼在後牆上的窗：frame 外框、glass 玻璃（亮的）
export const windowOn = (w, h, y, glass = '#bfe6f5', frame = '#f6efe2') => [
    box(w + 0.16, h + 0.16, 0.06, 0, y - 0.08, 0, frame), box(w, h, 0.08, 0, y, 0.01, glass, { sky: true }),
    box(0.07, h, 0.1, 0, y, 0.02, frame), box(w, 0.07, 0.1, 0, y + h / 2, 0.02, frame)
];
export const picture = (c, y = 1.5) => [box(0.6, 0.5, 0.05, 0, y, 0, '#8a6244'), box(0.48, 0.38, 0.07, 0, y + 0.06, 0.01, c)];

const BOOKS = ['#c85a54', '#4f7f8f', '#d9a441', '#6a8f5a', '#8a6aa8', '#e8dcc0'];
// 一座放滿書的櫃子；round：放的是瓶瓶罐罐
export function shelfUnit(w, h, d = 0.4, wood = '#9a6b45', items = BOOKS, round = false) {
    const out = [box(w, h, 0.06, 0, 0, -d / 2 + 0.03, wood), box(0.07, h, d, -w / 2 + 0.035, 0, 0, wood), box(0.07, h, d, w / 2 - 0.035, 0, 0, wood)];
    const levels = Math.max(2, Math.round(h / 0.55)), step = (h - 0.07) / levels;
    for (let k = 0; k <= levels; k++) out.push(box(w, 0.07, d, 0, k * step, 0, wood));
    for (let k = 0; k < levels; k++) {
        let x = -w / 2 + 0.1, i = k * 2;
        while (x < w / 2 - 0.22) {
            if (round) {
                const c = items[i % items.length], ch = step * 0.46, r = Math.min(0.09, d * 0.3);
                out.push(cyl(r, ch, x + r, k * step + 0.07, 0.04, c), cyl(r * 0.45, step * 0.14, x + r, k * step + 0.07 + ch, 0.04, '#f6f1e6'));
                x += r * 2 + 0.07; i++;
                continue;
            }
            const bw = 0.11 + ((i * 7) % 3) * 0.03, bh = step * (0.52 + ((i * 5) % 4) * 0.08);
            out.push(box(bw, bh, d * 0.6, x + bw / 2, k * step + 0.07, 0.02, items[i % items.length]));
            x += bw + 0.025; i++;
        }
    }
    return out;
}
