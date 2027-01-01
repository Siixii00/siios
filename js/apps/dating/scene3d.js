// 約會的立體場景：每個地點一組擺設、各時段的光線、立體小鎮。只放資料與純函式，不碰 DOM。
// 鏡頭在前面往後看。兩個人站在 z = 0.6、左右各 0.8 的地方；擺設大多放在他們後方。
import { box, cyl, ball, at, table, roundTable, chair, plant, tree, pine, lampPost, bench, flowers, cup, candle, windowOn, picture, shelfUnit } from '../../core/props3d.js';
import { BUILDINGS, SIGN, COLS, ROWS, walkable, buildingAt } from './town.js';
import { furnitureParts } from '../home/room3d.js';

export const STAGE = { w: 10, back: -4.5, front: 3 };
// half：人站的範圍（左右）；over：這個高度以上算掛在頭上，不擋人
// height：約會場景裡的人高；town：小鎮裡的人高（要比門矮，房子才像房子）
export const STAND = { half: 1.6, z: 0.6, x: 0.65, height: 1.45, town: 1, over: 2.6 };

const LIGHTS = {
    morning: { sky: ['#bfe3f5', '#fdeacb'], hemi: 1.75, sun: 1.5, sunColor: '#ffedd0', lamps: false },
    noon: { sky: ['#a5d8ff', '#eaf7ff'], hemi: 1.8, sun: 1.7, sunColor: '#ffffff', lamps: false },
    afternoon: { sky: ['#b3cff0', '#ffe3bd'], hemi: 1.7, sun: 1.55, sunColor: '#ffe4ba', lamps: false },
    evening: { sky: ['#6f6aa8', '#ffb48a'], hemi: 1.3, sun: 1.15, sunColor: '#ffae72', lamps: true },
    night: { sky: ['#1b2444', '#46518a'], hemi: 1.0, sun: 0.6, sunColor: '#aab8ff', lamps: true },
    late: { sky: ['#0d1229', '#2a3258'], hemi: 0.85, sun: 0.45, sunColor: '#9aa8f0', lamps: true }
};
export const lightFor = slot => LIGHTS[slot] || LIGHTS.noon;

// ───── 共用的小組合 ─────
// 室內的牆高過畫面上緣，不會看到天空；牆自己不投影，不然整面後牆會多一道大斜影
const walls = (c, trim = '#a87d5a') => [
    box(10, 9, 0.2, 0, 0, -4.4, c, { cast: false }), box(10, 0.5, 0.06, 0, 0, -4.27, trim),
    box(0.2, 9, 5.5, -4.9, 0, -1.75, c, { cast: false }), box(0.2, 9, 5.5, 4.9, 0, -1.75, c, { cast: false })
];
const rug = (c, c2) => [box(2.9, 0.03, 1.7, 0, 0, 0.75, c), box(2.4, 0.04, 1.3, 0, 0, 0.75, c2)];
const hanging = (x, z, shade = '#c85a54') => [
    box(0.02, 1, 0.02, x, 3.3, z, '#4a4a55'), cyl(0.28, 0.24, x, 3.08, z, shade, { rt: 0.08 }), ball(0.11, x, 2.94, z, '#ffe2a0', { glow: true })
];
const diningSet = (x, z, top, seat) => [
    ...at(roundTable(0.55, 0.66, top, '#6b4a34'), x, z), ...at(cup(), x - 0.16, z, 0.74), ...at(cup(), x + 0.18, z + 0.1, 0.74),
    ...at(chair(seat, 1), x - 0.75, z - 0.1), ...at(chair(seat, 1), x + 0.75, z - 0.1)
];
const stall = (c1, c2, food) => [
    box(1.5, 0.72, 0.7, 0, 0, 0, '#9a6b45'), box(1.6, 0.07, 0.8, 0, 0.72, 0, '#e8d5b5'),
    ...[-0.72, 0.72].map(x => box(0.06, 1.75, 0.06, x, 0, -0.32, '#6b4a34')),
    ...Array.from({ length: 6 }, (_, i) => box(0.28, 0.1, 0.85, -0.7 + i * 0.28, 1.72, -0.02, i % 2 ? c2 : c1)),
    ...Array.from({ length: 5 }, (_, i) => ball(0.11, -0.52 + i * 0.26, 0.79, 0.08, food[i % food.length]))
];
const mirror = () => [box(1.3, 2.4, 0.08, 0, 0.2, 0, '#c9a15a'), box(1.14, 2.24, 0.1, 0, 0.28, 0.02, '#cfeaf2')];
const vase = colors => [cyl(0.14, 0.4, 0, 0, 0, '#f6f1e6', { rt: 0.2 }), ...at(flowers(colors), 0, 0, 0.36)];
const curtain = (x, c) => [0, 1, 2].map(i => box(0.22, 3.4, 0.16 + (i % 2) * 0.08, x + i * 0.22, 0, -4.2, c));

// ───── 各地點 ─────
const SCENE = {
    cafe: () => ({ ground: '#c08a5a', parts: [
        ...walls('#efd8bb'), ...rug('#b5634f', '#d98a72'),
        ...at(windowOn(2, 1.4, 1.2), -1.5, -4.28), ...at(picture('#9fc4b0', 2.3), 0.4, -4.27),
        box(2.4, 0.95, 0.7, 2, 0, -3.65, '#8a5f42'), box(2.55, 0.08, 0.82, 2, 0.95, -3.65, '#f1e2c4'),
        box(0.6, 0.55, 0.42, 2.7, 1.03, -3.7, '#5a5a66'), box(0.4, 0.12, 0.05, 2.7, 1.3, -3.47, '#ff8a5a', { glow: true }),
        ...at(cup(), 1.2, -3.6, 1.03), ...at(cup('#f3c9b0'), 1.45, -3.6, 1.03), cyl(0.22, 0.2, 1.9, 1.03, -3.55, '#f7b7c2'), ball(0.06, 1.9, 1.22, -3.55, '#d94a5a'),
        ...diningSet(-2, -1.4, '#f1e2c4', '#7f9c8a'), ...diningSet(2.1, -1.2, '#f1e2c4', '#d98a72'),
        ...at(plant(1.5), -3.3, -3.8), ...at(plant(1.2), 3.6, -2.6),
        ...hanging(-1.5, -1.6), ...hanging(1.5, -1.6, '#3f6e8e')
    ] }),
    park: () => ({ ground: '#9ccf85', parts: [
        box(2.2, 0.03, 7.4, 0, 0, -0.8, '#e7d5ab'),
        ...at(tree(1.25), -2.7, -2.7), ...at(tree(1.45, '#5a9e60'), 2.8, -3.3), ...at(tree(1.05, '#7dbb6c'), -1.5, -3.8), ...at(tree(0.95), 3.6, -1.3), ...at(tree(1.1, '#5a9e60'), -3.9, -0.9),
        ...at(bench(), -2.4, -1), box(2.3, 0.05, 1.7, 2.9, 0, -1, '#6fc0da'), ball(0.16, 2.5, 0.02, -0.9, '#7fbf6a', { sy: 0.25 }), ball(0.12, 3.3, 0.02, -1.4, '#7fbf6a', { sy: 0.25 }),
        ...at(lampPost(2), 1.7, -2.1), ...at(flowers(), -2.1, 0.3), ...at(flowers(['#b79ad0', '#ffffff', '#ffd166']), 2.1, 0.5),
        ...[-3.4, -0.4, 0.9, 4].map((x, i) => ball(0.42, x, -0.1, -4.05, i % 2 ? '#72b56c' : '#5fa060', { sy: 0.7 }))
    ] }),
    beach: () => ({ ground: '#f2dca8', parts: [
        box(10, 0.05, 2.9, 0, 0, -3.05, '#55b4d4'), box(10, 0.07, 0.18, 0, 0, -1.6, '#ffffff'), box(10, 0.07, 0.07, 0, 0, -2.4, '#bfe9f2'),
        ball(0.5, 1.9, 2.3, -4, '#ffd970', { glow: true }),
        box(0.9, 0.22, 0.34, -1.5, 0.05, -3.3, '#a8443a'), box(0.05, 0.9, 0.05, -1.5, 0.27, -3.3, '#6b4a34'), cyl(0.34, 0.75, -1.5, 0.45, -3.3, '#ffffff', { rt: 0, sides: 4 }),
        cyl(0.04, 1.75, 2.7, 0, -0.6, '#f6f1e6'), cyl(0.95, 0.42, 2.7, 1.6, -0.6, '#e8645a', { rt: 0, sides: 8 }), box(1.2, 0.03, 0.75, 2.8, 0, 0.1, '#f4a0a0'),
        cyl(0.13, 2, -2.9, 0, -0.9, '#a87d5a', { rt: 0.09 }),
        ...[[-0.5, 0.05], [0.5, 0.02], [0.05, -0.15], [-0.25, 0.18], [0.3, 0.2]].map(([dx, dy], i) => ball(0.42, -2.9 + dx, 1.85 + dy, -0.9 + (i % 2 ? 0.2 : -0.15), '#4f9a5a', { sy: 0.34 })),
        ball(0.3, -3.5, -0.08, -1.7, '#9a948c', { sy: 0.7 }), ball(0.2, -3.05, -0.05, -1.55, '#b4aea4', { sy: 0.7 }),
        box(0.6, 0.18, 0.4, -2.1, 0, 0.1, '#e4c888'), box(0.22, 0.2, 0.22, -2.28, 0.18, 0.1, '#e4c888'), box(0.22, 0.2, 0.22, -1.92, 0.18, 0.1, '#e4c888'),
        ball(0.07, -1.9, 0, 1.1, '#f7b7c2', { sy: 0.6 }), ball(0.06, 1.7, 0, 1.3, '#ffffff', { sy: 0.6 }), ball(0.05, -2.4, 0, 1.6, '#ffd0a0', { sy: 0.6 })
    ] }),
    restaurant: () => ({ ground: '#8a5a3c', parts: [
        ...walls('#7b3b44', '#4a2a2e'), ...rug('#5a2a34', '#8a3f4a'),
        ...at(windowOn(1.9, 1.5, 1.2, '#33457a', '#d9bd7a'), 0, -4.28), ...curtain(-1.8, '#a8323f'), ...curtain(1.35, '#a8323f'),
        ...[[-2, -1.4], [2.1, -1.5], [0, -3]].flatMap(([x, z]) => [...diningSet(x, z, '#f8f1e4', '#6b2f36'), ...at(candle(), x, z + 0.05, 0.74), ...at(flowers(['#d94a5a', '#f7b7c2', '#ffffff']), x, z - 0.2, 0.72)]),
        ...at(shelfUnit(1.3, 1.9, 0.4, '#5a3a2a', ['#3f6b4a', '#7a2f3a', '#d9a441']), 3.6, -3.9),
        ...hanging(-1.2, -1.8, '#d9a441'), ...hanging(1.2, -1.8, '#d9a441')
    ] }),
    cinema: () => ({ ground: '#3b2b3e', parts: [
        ...walls('#2a2238', '#1a1428'),
        box(4.5, 2.4, 0.06, 0, 1.15, -4.26, '#101018'), box(4.2, 2.15, 0.08, 0, 1.27, -4.24, '#dbe8ff', { glow: true }),
        ...curtain(-3.1, '#9a2f3a'), ...curtain(2.65, '#9a2f3a'),
        ...[-2.7, -1.5].flatMap(z => [-2.4, -1.6, -0.8, 0, 0.8, 1.6, 2.4].flatMap(x => [box(0.62, 0.34, 0.46, x, 0, z, '#a8323f'), box(0.62, 0.52, 0.14, x, 0.3, z + 0.22, '#c0414e')])),
        box(0.6, 0.85, 0.5, 2.7, 0, -0.3, '#d94a4a'), box(0.66, 0.1, 0.56, 2.7, 0.85, -0.3, '#ffffff'),
        ...[[-0.18, 0], [0, 0.06], [0.18, 0.01], [-0.08, 0.14], [0.1, 0.15]].map(([dx, dy]) => ball(0.1, 2.7 + dx, 0.93 + dy, -0.3, '#ffe08a')),
        ...[-1.9, 1.9].flatMap(x => [-0.4, 0.6, 1.6].map(z => box(0.08, 0.04, 0.2, x, 0, z, '#ffd166', { glow: true })))
    ] }),
    aquarium: () => ({ ground: '#2f4a66', parts: [
        ...walls('#1f3150', '#15233a'),
        box(6.2, 2.9, 0.08, 0, 0.35, -4.27, '#0f1a30'), box(5.8, 2.6, 0.08, 0, 0.5, -4.23, '#3596c8', { glow: true }),
        ...[-2.4, -1.9, 1.7, 2.3].map((x, i) => cyl(0.07, 0.9 + (i % 2) * 0.4, x, 0.52, -4.1, i % 2 ? '#3f9a6a' : '#62b884', { rt: 0.02 })),
        ...[[-1.4, 2.2, '#ff9a4a'], [-0.4, 1.4, '#ffd166'], [0.9, 2.4, '#f7b7c2'], [1.5, 1.2, '#ff9a4a'], [-2.1, 1.7, '#ffffff'], [0.2, 2.7, '#ffd166']].flatMap(([x, y, c]) => [ball(0.16, x, y, -4.12, c, { sy: 0.6, glow: true }), box(0.12, 0.14, 0.04, x - 0.2, y + 0.03, -4.12, c, { glow: true })]),
        ...[[-0.9, 2.6], [1.9, 2], [-1.8, 0.9]].map(([x, y]) => ball(0.05, x, y, -4.1, '#dff6ff', { glow: true })),
        ...at(bench('#4a6a8a'), -2.5, -1.5), ...at(bench('#4a6a8a'), 2.5, -2.4),
        cyl(0.44, 0.24, 3.1, 0, -0.8, '#0f1a30'), cyl(0.36, 1.9, 3.1, 0.24, -0.8, '#5fc0e0', { glow: true }), cyl(0.44, 0.16, 3.1, 2.14, -0.8, '#0f1a30'),
        ...[[-0.1, 0.9], [0.12, 1.4], [-0.02, 1.8]].map(([dx, y]) => ball(0.1, 3.1 + dx, y, -0.4, '#ffb0d0', { glow: true, sy: 0.7 }))
    ] }),
    market: () => ({ ground: '#8f7a68', parts: [
        ...at(stall('#e8564a', '#f8f1e4', ['#f2a03a', '#d94a4a']), -2.4, -1.4), ...at(stall('#3f8e9a', '#f8f1e4', ['#ffe08a', '#a8c86a']), 2.4, -1.4),
        ...at(stall('#d9a441', '#f8f1e4', ['#f7b7c2', '#ffffff']), -1.3, -3.4), ...at(stall('#7a6aa8', '#f8f1e4', ['#8a5a3a', '#f2a03a']), 1.4, -3.5),
        ...[-3.7, 3.7].map(x => box(0.1, 3.3, 0.1, x, 0, -2.2, '#6b4a34')),
        ...Array.from({ length: 9 }, (_, i) => ball(0.17, -3.2 + i * 0.8, 2.75 + Math.abs(i - 4) * 0.07, -2.2, i % 2 ? '#ff8a5a' : '#e8564a', { glow: true, sy: 1.15 })),
        cyl(0.2, 0.36, 3, 0, 0.1, '#9a6b45'), cyl(0.2, 0.36, -3, 0, -0.1, '#9a6b45')
    ] }),
    bookstore: () => ({ ground: '#a9774f', parts: [
        ...walls('#e6d3b0', '#8a6244'), ...rug('#4f6f5a', '#7f9c8a'),
        ...at(shelfUnit(2.2, 2.7), -2.35, -4.05), ...at(shelfUnit(2.2, 2.7), 0, -4.05), ...at(shelfUnit(2.2, 2.7), 2.35, -4.05),
        ...at(shelfUnit(1.4, 1.5), -3.6, -2), ...at(table(1.2, 0.8, 0.5, '#b98a5c', '#7d5836'), -2, -0.9),
        box(0.4, 0.07, 0.3, -2.2, 0.58, -0.9, '#c85a54'), box(0.36, 0.07, 0.28, -2.18, 0.65, -0.9, '#4f7f8f'), box(0.32, 0.07, 0.26, -2.22, 0.72, -0.9, '#d9a441'),
        box(0.9, 0.36, 0.8, 2.4, 0, -1.2, '#8a5f7a'), box(0.9, 0.8, 0.22, 2.4, 0, -1.55, '#8a5f7a'), box(0.16, 0.55, 0.8, 1.92, 0, -1.2, '#9a6f8a'), box(0.16, 0.55, 0.8, 2.88, 0, -1.2, '#9a6f8a'),
        ...[0.95, 1.4].map(x => box(0.06, 2.4, 0.06, x, 0, -3.55, '#7d5836')), ...[0.4, 0.9, 1.4, 1.9].map(y => box(0.46, 0.05, 0.08, 1.18, y, -3.55, '#7d5836')),
        ...at(plant(1.4), 3.6, -3.2), ...hanging(0, -2, '#4f6f5a')
    ] }),
    stars: () => ({ ground: '#3d6248', night: true, parts: [
        box(2.4, 0.03, 1.5, 0, 0, 0.75, '#c0705a'), box(2, 0.04, 1.1, 0, 0, 0.75, '#e8c7a0'),
        ...[[-2.4, 1.2, 1.7], [0.6, 1.45, 2.2], [3, 1.1, 1.5]].map(([x, r, h]) => cyl(r, h, x, 0, -4.48 + r, '#2c4a48', { rt: 0, sides: 6 })),
        ...at(pine(1.15), -3, -1.9), ...at(pine(1.35), 3.3, -2.2), ...at(pine(0.9), -2.1, -2.6), ...at(pine(0.8, '#4a8a62'), 2.3, -2.9),
        ...[-0.18, 0.18].map(dx => box(0.05, 0.95, 0.05, 2.1 + dx, 0, -0.5, '#4a4a55')), box(0.05, 0.95, 0.05, 2.1, 0, -0.75, '#4a4a55'),
        box(0.75, 0.22, 0.22, 2.05, 0.95, -0.55, '#c9a15a'), box(0.16, 0.28, 0.28, 1.66, 0.92, -0.55, '#6b5030'),
        ball(0.15, -1.8, 0, 0.2, '#ffd98a', { glow: true, light: '#ffcf7a' }),
        ball(0.42, -1.6, 3, -4.05, '#fff3c4', { glow: true }),
        ...Array.from({ length: 34 }, (_, i) => ball(0.025 + (i % 3) * 0.012, -4.4 + ((i * 37) % 88) / 10, 2.1 + ((i * 53) % 36) / 10, -4.45, '#ffffff', { glow: true }))
    ] }),
    home: () => ({ ground: '#c99b6a', parts: [
        ...walls('#efe3cc', '#8a6244'), ...rug('#7f8fae', '#aab8d0'),
        ...at(windowOn(1.6, 1.2, 1.5), -2.6, -4.28), ...at(picture('#e8a7a0', 2.2), 0, -4.27), ...at(picture('#9fc4b0', 1.9), 1, -4.27),
        ...at(furnitureParts('sofa3'), -1.5, -3.5), ...at(furnitureParts('tv2'), 2.4, -2.9), ...at(furnitureParts('pl3'), -3.8, -3.7),
        ...at(furnitureParts('lamp2'), 1.8, -4.3), ...at(furnitureParts('shelf1'), -4.4, -2.2),
        ...at(table(1.3, 0.7, 0.34, '#b98a5c', '#7d5836'), 0, -1.6), ...at(cup(), -0.25, -1.6, 0.42), cyl(0.18, 0.07, 0.25, 0.42, -1.55, '#d9a441'),
        ball(0.28, 2.6, 0, -0.5, '#d9a441', { sy: 0.6 })
    ] }),
    bridal: () => ({ ground: '#e9d5d0', parts: [
        ...walls('#f8e6ea', '#d9b9a8'), ...rug('#e8b8c4', '#f7dbe2'),
        ...at(mirror(), -2.4, -4.24), ...at(mirror(), 2.4, -4.24), ...curtain(-0.75, '#ffffff'), ...curtain(0.3, '#ffffff'),
        cyl(0.24, 0.08, -2, 0, -1.8, '#c9a15a'), cyl(0.62, 1.15, -2, 0.08, -1.8, '#ffffff', { rt: 0.17 }), cyl(0.17, 0.46, -2, 1.23, -1.8, '#ffffff', { rt: 0.21 }), ball(0.09, -2, 1.69, -1.8, '#c9a15a'),
        cyl(0.24, 0.08, 2, 0, -1.8, '#c9a15a'), box(0.14, 0.75, 0.16, 1.88, 0.08, -1.8, '#2f3448'), box(0.14, 0.75, 0.16, 2.12, 0.08, -1.8, '#2f3448'),
        box(0.54, 0.66, 0.28, 2, 0.83, -1.8, '#3a4058'), box(0.12, 0.42, 0.05, 2, 1.04, -1.64, '#ffffff'), ball(0.09, 2, 1.49, -1.8, '#c9a15a'),
        cyl(0.9, 0.16, 0, 0, -3, '#f6efe2'), cyl(0.7, 0.14, 0, 0.16, -3, '#ffffff'),
        ...at(vase(['#f28aa0', '#ffffff', '#f7b7c2']), -3.3, -3.1), ...at(vase(['#b79ad0', '#ffffff', '#f7b7c2']), 3.3, -3.1),
        ...hanging(0, -1.8, '#f2c14e')
    ] }),
    newhome: () => ({ ground: '#d2a679', parts: [
        ...walls('#dfe9d8', '#a87d5a'), ...rug('#d98a72', '#f0bba6'),
        box(2.9, 0.92, 0.75, -2.2, 0, -3.9, '#f6efe2'), box(3, 0.08, 0.85, -2.2, 0.92, -3.9, '#8a6244'),
        ...[-3, -2.2, -1.4].map(x => box(0.3, 0.05, 0.05, x, 0.66, -3.49, '#6b4a34')),
        cyl(0.24, 0.24, -2.8, 1, -3.85, '#c85a54', { rt: 0.27 }), ball(0.05, -2.8, 1.24, -3.85, '#4a4a55'), ...at(cup(), -1.5, -3.8, 1),
        ...at(windowOn(1.5, 1, 1.9), -2.2, -4.28),
        box(0.95, 2.15, 0.8, 3.1, 0, -3.85, '#eef2f4'), box(0.05, 0.55, 0.05, 2.75, 1.2, -3.42, '#9aa4b0'), box(0.95, 0.04, 0.82, 3.1, 0.95, -3.85, '#c9d2da'),
        ...at(picture('#f2c9a0', 2), 0.5, -4.27), ...at(picture('#aac4e0', 2.4), 1.35, -4.27),
        ...at(table(1.8, 1, 0.68, '#b98a5c', '#7d5836'), 0.9, -1.8), ...at(chair('#7f9c8a', 1), 0.35, -2.4), ...at(chair('#7f9c8a', 1), 1.45, -2.4),
        cyl(0.19, 0.04, 0.45, 0.76, -1.7, '#ffffff'), cyl(0.19, 0.04, 1.35, 0.76, -1.7, '#ffffff'), ...at(vase(['#ffd166', '#ffffff', '#f28aa0']), 0.9, -1.9, 0.76),
        ...at(plant(1.4), -3.6, -1.4)
    ] }),
    supermarket: () => {
        const goods = ['#e8564a', '#f2c14e', '#5fa060', '#4f8fae', '#f28aa0', '#f6f1e6'];
        return { ground: '#e7e3da', parts: [
            ...walls('#dfeaf0', '#8fa8b8'),
            ...at(shelfUnit(2, 1.9, 0.6, '#c9cdd4', goods, true), -2.5, -2), ...at(shelfUnit(2, 1.9, 0.6, '#c9cdd4', goods.slice().reverse(), true), 2.5, -2),
            ...at(shelfUnit(2.4, 2.4, 0.5, '#c9cdd4', goods, true), -2, -4.05), box(2.6, 2.4, 0.3, 1.9, 0, -4.15, '#7f95a8'), box(2.4, 2.1, 0.08, 1.9, 0.15, -3.99, '#cfefff', { glow: true }),
            ...[0.7, 1.4].flatMap(y => [box(2.4, 0.05, 0.1, 1.9, y, -3.93, '#7f95a8'), ...[1, 1.6, 2.2, 2.8].map((x, i) => cyl(0.11, 0.42, x, y + 0.05, -3.93, goods[(i + (y > 1 ? 2 : 0)) % goods.length]))]),
            box(1.7, 0.4, 0.08, 0, 2.9, -2.4, '#3f8e6a'),
            box(0.62, 0.36, 0.42, 2.25, 0.34, 0.05, '#9aa4b0'), box(0.04, 0.34, 0.44, 2.6, 0.7, 0.05, '#4a4a55'), ...[2.02, 2.48].map(x => cyl(0.07, 0.1, x, 0, 0.05, '#2a2a33')),
            ball(0.11, 2.1, 0.68, 0.05, '#5fa060'), ball(0.11, 2.34, 0.7, 0.08, '#e8564a'),
            box(0.8, 0.4, 0.6, -2.4, 0, -0.2, '#b98a5c'), ...[-2.62, -2.4, -2.18].map((x, i) => ball(0.13, x, 0.38, -0.2, i === 1 ? '#f2a03a' : '#e8564a'))
        ] };
    },
    nailsalon: () => {
        const polish = ['#e86a8a', '#b79ad0', '#8fd0c8', '#f2c14e', '#c8313f', '#f6f1e6'];
        const desk = (x, z, seat) => [
            ...at(table(1.1, 0.7, 0.62, '#ffffff', '#c9a15a'), x, z), ...[-0.3, -0.12, 0.06].map((dx, i) => cyl(0.05, 0.15, x + dx, 0.7, z - 0.12, polish[(i * 2) % polish.length])),
            cyl(0.02, 0.34, x + 0.36, 0.7, z - 0.15, '#4a4a55'), cyl(0.14, 0.13, x + 0.36, 1.02, z - 0.15, '#f7b7c2', { rt: 0.07 }),
            ...at(chair(seat, 1), x - 0.75, z), ...at(chair(seat, 1), x + 0.75, z)
        ];
        return { ground: '#e9d8cf', parts: [
            ...walls('#f6dfe4', '#d9a0ac'), ...rug('#e8a0b0', '#f7cbd4'),
            ...at(windowOn(1.8, 1.4, 1.2), -0.4, -4.28), ...at(shelfUnit(1.9, 1.7, 0.3, '#f6efe2', polish, true), 2.4, -4.1), ...at(mirror(), -2.9, -4.24),
            ...desk(-2, -1.4, '#e89ab0'), ...desk(2.1, -2, '#b79ad0'),
            ...at(plant(1.3), 3.7, -0.9), ...at(vase(['#f28aa0', '#ffffff', '#b79ad0']), -3.6, -2.6), ...hanging(0, -2, '#e89ab0')
        ] };
    },
    mall: () => ({ ground: '#e2ddd6', parts: [
        ...walls('#cfd8e8', '#8a94a8'),
        ...[[-2.6, '#c85a7a'], [0, '#4a6a9a'], [2.6, '#5a8a6a']].flatMap(([x, c]) => [
            box(2.3, 2.5, 0.12, x, 0, -4.23, '#f6f1e6'), box(2.05, 1.75, 0.1, x, 0.2, -4.17, '#fff4d6', { glow: true }), box(2.2, 0.42, 0.22, x, 2.08, -4.12, c),
            cyl(0.22, 0.7, x - 0.42, 0.22, -4, c, { rt: 0.08 }), ball(0.1, x - 0.42, 0.94, -4, '#6b4a34'), box(0.34, 0.5, 0.14, x + 0.42, 0.62, -4, c), ball(0.1, x + 0.42, 1.14, -4, '#6b4a34')
        ]),
        cyl(0.85, 0.3, -2.4, 0, -1.5, '#c9cdd4'), cyl(0.72, 0.04, -2.4, 0.3, -1.5, '#7cc6dd'), cyl(0.09, 0.75, -2.4, 0.3, -1.5, '#c9cdd4'), cyl(0.34, 0.08, -2.4, 1.05, -1.5, '#c9cdd4'), ball(0.14, -2.4, 1.12, -1.5, '#bfe9f2', { glow: true }),
        ...[0, 1, 2, 3, 4].map(i => box(0.9, 0.22 * (i + 1), 0.34, 3.1, 0, -1.2 - i * 0.34, '#9aa4b0')),
        box(0.08, 0.8, 1.9, 3.6, 0.5, -1.9, '#4a4a55'),
        ...at(bench('#c9885a'), 2.6, -0.2), ...at(plant(1.5), -3.6, -2.8), ...at(plant(1.3), 1.4, -3)
    ] })
};

// 自己描述的地點：不知道是哪裡，給一片有樹有路牌的空地
const custom = () => ({ ground: '#a9cf8f', parts: [
    box(2, 0.03, 7.4, 0, 0, -0.8, '#e0d2a8'),
    ...at(tree(1.3), -2.6, -2.6), ...at(tree(1.1, '#7dbb6c'), 2.7, -3.1), ...at(pine(1.1), 3.6, -1.6),
    box(0.1, 1.1, 0.1, 1.9, 0, -0.8, '#8a6244'), box(0.85, 0.26, 0.07, 2.05, 0.92, -0.8, '#e8d5b5'), box(0.75, 0.24, 0.07, 1.75, 0.6, -0.8, '#e8d5b5'),
    ...at(bench(), -2.3, -1), ...at(lampPost(2), -1.7, -2.4), ...at(flowers(), -2, 0.4), ...at(flowers(['#b79ad0', '#ffffff', '#ffd166']), 2.2, 0.3),
    ...[-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6].map(x => box(0.1, 0.55, 0.1, x, 0, -4.1, '#c9a47a')), box(7.6, 0.09, 0.06, 0, 0.34, -4.1, '#c9a47a')
] });

export const sceneSpec = id => (SCENE[id] || custom)();

// ───── 小鎮（座標同平面地圖：10×17 格，z 就是地圖的 y） ─────
const hash = (x, y, i = 0) => {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(i, 2147483647)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const house = roof => [
    box(1.5, 1.55, 1.3, 1, 0, 1, '#f6ecd8'), cyl(1.22, 0.8, 1, 1.55, 1, roof, { rt: 0, sides: 4, turn: Math.PI / 4 }),
    box(0.18, 0.5, 0.18, 1.42, 1.75, 0.75, '#b9876a'),
    box(0.5, 1.05, 0.05, 0.62, 0, 1.67, '#8a5a3a', { door: true }), box(0.66, 0.09, 0.22, 0.62, 1.14, 1.75, roof),
    box(0.45, 0.5, 0.05, 1.33, 0.58, 1.67, '#a8d8ea', { lamp: true }), box(0.54, 0.07, 0.09, 1.33, 0.51, 1.68, '#c9a47a')
];

export function townSpec({ locked = new Set() } = {}) {
    const ground = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        if (walkable(x, y)) { ground.push(box(1, 0.12, 1, x + 0.5, -0.12, y + 0.5, (x + y) % 2 ? '#ead9b4' : '#e5d2aa')); continue; }
        ground.push(box(1, 0.2, 1, x + 0.5, -0.2, y + 0.5, (x + y) % 2 ? '#97c987' : '#8fc27f'));
        if (buildingAt(x, y) || (x === SIGN.x && y === SIGN.y)) continue;
        const r = hash(x, y, 77);
        if (r < 0.4) ground.push(...at(tree(0.8, r < 0.2 ? '#5a9e60' : '#6cae6a'), x + 0.5, y + 0.5));
        else if (r < 0.7) ground.push(...at(flowers(), x + 0.5, y + 0.4));
    }
    // 地圖左右和後面種樹，鏡頭看到邊緣時才不會是一片空地（前面不種，會擋住人）
    for (let y = -3; y < ROWS; y++) for (let x = -3; x < COLS + 3; x++) {
        const r = hash(x + 31, y + 57, 5);
        if ((x >= 0 && x < COLS && y >= 0) || r > 0.5) continue;
        ground.push(...at(r < 0.18 ? pine(1) : tree(0.85, r < 0.34 ? '#5a9e60' : '#6cae6a'), x + 0.5, y + 0.5));
    }
    const houses = BUILDINGS.map(b => {
        const roof = locked.has(b.id) ? '#9a9a9a' : b.roof;
        return { key: b.id, x: b.x, z: b.y, roof, parts: house(roof) };
    });
    return { ground, houses };
}
