// 宅家的立體房間：每件家具的造型和整個房間。只放資料與純函式，不碰 DOM。
// 座標和平面版一樣：7×6 格，z = 0 靠後牆；每件家具的零件以它佔的格子左後角為原點。
import { COLS, ROWS, ART, footprint } from './room.js';
import { box, cyl, ball, shelfUnit, windowOn, picture, at } from '../../core/props3d.js';

const WOOD = '#b98a5c', DARK = '#7d5836', WHITE = '#f6f1e6', METAL = '#4a4a55';

// 單人／雙人／大床：床頭在左邊
const bed = (w, blanket, head, pillows, extra = []) => [
    box(w - 0.1, 0.2, 0.9, w / 2, 0, 0.5, DARK),
    box(w - 0.18, 0.16, 0.84, w / 2, 0.2, 0.5, WHITE),
    box((w - 0.18) * 0.66, 0.09, 0.88, w - 0.09 - (w - 0.18) * 0.33, 0.31, 0.5, blanket),
    box(0.1, head, 0.92, 0.07, 0, 0.5, DARK),
    ...pillows.map(([z, d, c]) => box(0.24, 0.12, d, 0.28, 0.36, z, c)),
    ...extra
];
const deskBase = (w, top, leg, h = 0.62) => [
    ...[0.14, w - 0.14].flatMap(x => [0.2, 0.72].map(z => box(0.08, h, 0.08, x, 0, z, leg))),
    box(w - 0.08, 0.08, 0.72, w / 2, h, 0.46, top)
];
const sofa = (w, c, seat, o = {}) => [
    box(w - 0.08, 0.26, 0.78, w / 2, 0.08, 0.52, c),
    box(w - 0.08, o.back ?? 0.62, 0.22, w / 2, 0.08, 0.16, c),
    ...[0.13, w - 0.13].map(x => box(0.18, 0.46, 0.8, x, 0.08, 0.52, c)),
    ...Array.from({ length: Math.max(1, Math.round(w - 0.4)) }, (_, i, n) => {
        const span = (w - 0.46) / Math.max(1, Math.round(w - 0.4));
        return box(span - 0.04, 0.14, 0.56, 0.23 + span * (i + 0.5), 0.3, 0.6, seat);
    }),
    ...[0.12, w - 0.12].flatMap(x => [0.2, 0.84].map(z => box(0.07, 0.08, 0.07, x, 0, z, DARK)))
];

const FURNITURE = {
    bed1: () => bed(1, '#8fb0c9', 0.55, [[0.5, 0.5, WHITE]]),
    bed2: () => bed(2, '#d98a7a', 0.66, [[0.3, 0.34, WHITE], [0.7, 0.34, '#f3d9d2']]),
    bed3: () => bed(2, '#7a6aa8', 0.95, [[0.26, 0.3, '#f1e9ff'], [0.72, 0.3, '#f1e9ff']], [box(0.16, 0.16, 0.24, 0.5, 0.36, 0.5, '#f2c14e'), box(0.04, 0.06, 0.94, 0.07, 0.95, 0.5, '#e6b84c')]),
    desk1: () => [
        ...deskBase(2, WOOD, DARK),
        box(0.34, 0.06, 0.26, 0.55, 0.7, 0.46, '#c85a54'), box(0.3, 0.05, 0.24, 0.57, 0.76, 0.48, '#4f7f8f'),
        cyl(0.08, 0.15, 1.45, 0.7, 0.4, WHITE, { rt: 0.095 }), box(0.46, 0.34, 0.36, 1.0, 0, 0.8, '#8a9a7a')
    ],
    desk2: () => [
        ...deskBase(3, '#34343f', METAL),
        ...[0.75, 1.85].flatMap(x => [box(0.8, 0.5, 0.05, x, 0.86, 0.3, '#1c1c24'), box(0.72, 0.42, 0.06, x, 0.9, 0.31, '#5fd0ff', { glow: true }), box(0.08, 0.18, 0.08, x, 0.7, 0.3, METAL)]),
        box(0.7, 0.04, 0.22, 1.1, 0.7, 0.66, '#5a5a66'), box(0.16, 0.05, 0.2, 1.75, 0.7, 0.66, '#ff5a8a', { glow: true }),
        box(0.3, 0.6, 0.56, 2.68, 0, 0.46, '#2a2a33'), box(0.04, 0.4, 0.02, 2.62, 0.1, 0.75, '#8affc1', { glow: true })
    ],
    sofa1: () => [ball(0.42, 0.5, 0, 0.52, '#d9a441', { sy: 0.62 }), ball(0.28, 0.5, 0.28, 0.4, '#e6b84c', { sy: 0.8 })],
    sofa2: () => sofa(2, '#7f9c8a', '#93b09d'),
    sofa3: () => sofa(3, '#6b4434', '#815341', { back: 0.74 }),
    tv1: () => [box(0.76, 0.34, 0.5, 0.5, 0, 0.4, WOOD), box(0.62, 0.48, 0.34, 0.5, 0.34, 0.38, '#5a5a66'), box(0.46, 0.34, 0.04, 0.46, 0.41, 0.56, '#9fd8e8', { glow: true }),
        ball(0.025, 0.76, 0.6, 0.56, '#ffd166'), cyl(0.012, 0.3, 0.38, 0.82, 0.34, METAL), cyl(0.012, 0.24, 0.62, 0.82, 0.34, METAL)],
    tv2: () => [box(0.96, 0.26, 0.46, 0.5, 0, 0.36, '#4a3a30'), box(0.24, 0.04, 0.2, 0.5, 0.26, 0.36, METAL), box(0.07, 0.16, 0.07, 0.5, 0.3, 0.34, METAL),
        box(0.98, 0.62, 0.07, 0.5, 0.44, 0.34, '#17171f'), box(0.9, 0.54, 0.08, 0.5, 0.48, 0.35, '#8fb8ff', { glow: true }), box(0.3, 0.1, 0.22, 0.2, 0.26, 0.42, '#2a2a33')],
    pl1: () => [cyl(0.16, 0.24, 0.5, 0, 0.5, '#d9825c', { rt: 0.2 }), cyl(0.12, 0.5, 0.5, 0.24, 0.5, '#5fa060', { rt: 0.1 }), ball(0.11, 0.5, 0.64, 0.5, '#5fa060'),
        cyl(0.06, 0.22, 0.33, 0.44, 0.5, '#6fb070'), cyl(0.06, 0.18, 0.67, 0.52, 0.5, '#6fb070'), ball(0.05, 0.5, 0.86, 0.5, '#f28aa0')],
    pl2: () => [cyl(0.17, 0.26, 0.5, 0, 0.5, WHITE, { rt: 0.23 }), ball(0.27, 0.5, 0.22, 0.5, '#5fa060'), ball(0.18, 0.33, 0.44, 0.55, '#72b56c'), ball(0.18, 0.68, 0.5, 0.45, '#4e8f55'), ball(0.14, 0.5, 0.66, 0.5, '#72b56c')],
    pl3: () => [cyl(0.2, 0.32, 0.5, 0, 0.5, '#b9876a', { rt: 0.26 }), cyl(0.035, 0.9, 0.5, 0.3, 0.5, DARK),
        ...[[0.34, 0.78, 0.55, 0.19], [0.68, 0.9, 0.45, 0.19], [0.42, 1.12, 0.42, 0.18], [0.62, 1.28, 0.56, 0.17], [0.5, 1.46, 0.5, 0.2]].map(([x, y, z, r], i) => ball(r, x, y, z, i % 2 ? '#3f7d4a' : '#55985c', { sy: 0.75 }))],
    rug1: () => [box(0.94, 0.03, 0.9, 0.5, 0, 0.5, '#c0705a'), box(0.7, 0.04, 0.66, 0.5, 0, 0.5, '#e8c7a0'), box(0.34, 0.05, 0.32, 0.5, 0, 0.5, '#c0705a')],
    rug2: () => [box(2.9, 0.05, 0.72, 1.5, 0, 0.5, '#8a6aa8'), box(0.18, 0.06, 0.72, 0.3, 0, 0.5, '#b79ad0'), cyl(0.09, 0.09, 2.78, 0, 0.5, '#8a6aa8')],
    lamp1: () => [box(0.5, 0.42, 0.44, 0.5, 0, 0.42, WOOD), cyl(0.13, 0.05, 0.5, 0.42, 0.42, METAL), cyl(0.025, 0.28, 0.5, 0.46, 0.42, METAL),
        cyl(0.24, 0.24, 0.5, 0.7, 0.42, '#ffd98a', { rt: 0.13, glow: true, light: '#ffcf7a' })],
    lamp2: () => [cyl(0.2, 0.06, 0.5, 0, 0.5, DARK), cyl(0.028, 0.9, 0.5, 0.05, 0.5, DARK),
        ball(0.28, 0.5, 0.86, 0.5, '#ffb46b', { sy: 1.25, glow: true, light: '#ff9c5a' }), cyl(0.12, 0.05, 0.5, 1.54, 0.5, DARK)],
    shelf1: () => at(shelfUnit(1.86, 1.55, 0.46), 1, 0.25)
};

export const furnitureParts = id => FURNITURE[id]?.() || [];

// 地板上的一點落在哪一格；在房間外回傳 null
export const cellAt = (x, z) => (x >= 0 && x < COLS && z >= 0 && z < ROWS ? [Math.floor(x), Math.floor(z)] : null);

const WALL_H = 2.5;
// 地板、三面牆、踢腳板、牆上的窗和畫
function shell(wall) {
    const planks = Array.from({ length: ROWS * 2 }, (_, i) => box(COLS, 0.1, 0.5, COLS / 2, -0.1, i * 0.5 + 0.25, i % 2 ? '#c99b6a' : '#c19262'));
    return [
        ...planks,
        box(COLS + 0.3, WALL_H, 0.15, COLS / 2, 0, -0.075, wall),
        box(0.15, WALL_H, ROWS, -0.075, 0, ROWS / 2, wall), box(0.15, WALL_H, ROWS, COLS + 0.075, 0, ROWS / 2, wall),
        box(COLS, 0.14, 0.06, COLS / 2, 0, 0.03, DARK), box(0.06, 0.14, ROWS, 0.03, 0, ROWS / 2, DARK), box(0.06, 0.14, ROWS, COLS - 0.03, 0, ROWS / 2, DARK),
        ...at(windowOn(1.5, 0.95, 1.2), 2.2, 0.04), ...at(picture('#e8a7a0', 1.55), 5.6, 0.05), ...at(picture('#9fc4b0', 1.35), 4.6, 0.05)
    ];
}

// 整件家具順時針轉 dir 個 90 度（從上面看）。w×h 是轉之前佔的格子；盒子每轉一次寬和深對調
function turned(parts, w, h, dir) {
    for (let i = 0; i < dir; i++) {
        parts = parts.map(q => ({ ...q, p: [h - q.p[2], q.p[1], q.p[0]], ...(q.s && { s: [q.s[2], q.s[1], q.s[0]] }) }));
        [w, h] = [h, w];
    }
    return parts;
}

// r：房間存檔 { placed: {格子: 家具 id}, pos }
export function roomSpec(r, wall) {
    const items = Object.keys(r.placed).filter(slot => r.pos[slot] && ART[r.placed[slot]]).map(slot => {
        const id = r.placed[slot], p = r.pos[slot], f = footprint(id, p.dir);
        return { key: slot, x: p.x, z: p.y, w: f.w, d: f.h, parts: turned(furnitureParts(id), ART[id].w, ART[id].h, p.dir || 0) };
    });
    return { shell: shell(wall), items };
}
