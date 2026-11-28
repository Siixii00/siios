// 約會的像素小鎮：10×17 格、15 棟建築（對應 15 個約會地點），由上往下大致依序解鎖。
// 版面、路徑搜尋是純函式；drawTown 只在瀏覽器裡用（畫在 canvas 上，不需要任何圖檔）。
import { mix } from './pixel.js';

export const COLS = 10, ROWS = 17, TILE = 16;

// 每棟建築 2×2 格；門在左下，走到門正下方的街道格就算抵達
export const BUILDINGS = [
    { id: 'cafe', x: 1, y: 1, roof: '#b4503f' }, { id: 'park', x: 4, y: 1, roof: '#5b7a52' }, { id: 'bookstore', x: 7, y: 1, roof: '#7a5a3a' },
    { id: 'supermarket', x: 1, y: 4, roof: '#5b9a6a' }, { id: 'nailsalon', x: 4, y: 4, roof: '#e89ab0' }, { id: 'mall', x: 7, y: 4, roof: '#4a5a9a' },
    { id: 'market', x: 1, y: 7, roof: '#d9a441' }, { id: 'cinema', x: 4, y: 7, roof: '#7a6a9a' }, { id: 'restaurant', x: 7, y: 7, roof: '#a8443a' },
    { id: 'beach', x: 1, y: 10, roof: '#4f8fae' }, { id: 'aquarium', x: 4, y: 10, roof: '#3f6e8e' }, { id: 'stars', x: 7, y: 10, roof: '#3f4768' },
    { id: 'home', x: 1, y: 13, roof: '#c58f6a' }, { id: 'bridal', x: 4, y: 13, roof: '#d98aa0' }, { id: 'newhome', x: 7, y: 13, roof: '#b4503f' }
];
export const SIGN = { x: 5, y: 16 }; // 自訂地點的路牌
export const START = { x: 4, y: 16 };

const STREET_ROWS = [3, 6, 9, 12, 15, 16], STREET_COLS = [3, 6];
export const walkable = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS && (STREET_ROWS.includes(y) || (STREET_COLS.includes(x) && y >= 1));

export const buildingById = id => BUILDINGS.find(b => b.id === id) || null;
export const entranceOf = b => ({ x: b.x, y: b.y + 2 });
export const standNear = b => ({ x: b.x + 1, y: b.y + 2 }); // 對方站的位置：門旁邊一格
export const buildingAt = (x, y) => BUILDINGS.find(b => x >= b.x && x < b.x + 2 && y >= b.y && y < b.y + 2) || null;

// 點到哪一格要走去哪裡：建築 → 它的門口；路牌 → 路牌；街道 → 那一格；其他（草地、樹）走不到
export function tileTarget(x, y) {
    const b = buildingAt(x, y);
    if (b) return { ...entranceOf(b), spot: b.id };
    if (x === SIGN.x && y === SIGN.y) return { ...SIGN, spot: 'custom' };
    return walkable(x, y) ? { x, y, spot: null } : null;
}

// 廣度優先搜尋；回傳要走的每一格（不含起點），走不到回傳 null
export function findPath(from, to) {
    if (!walkable(from.x, from.y) || !walkable(to.x, to.y)) return null;
    if (from.x === to.x && from.y === to.y) return [];
    const key = p => p.y * COLS + p.x;
    const prev = new Map([[key(from), null]]);
    const queue = [from];
    while (queue.length) {
        const cur = queue.shift();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const n = { x: cur.x + dx, y: cur.y + dy };
            if (!walkable(n.x, n.y) || prev.has(key(n))) continue;
            prev.set(key(n), cur);
            if (n.x === to.x && n.y === to.y) {
                const path = [];
                for (let p = n; p && !(p.x === from.x && p.y === from.y); p = prev.get(key(p))) path.unshift(p);
                return path;
            }
            queue.push(n);
        }
    }
    return null;
}

// 時段的色調（蓋在地圖上）。用內嵌樣式，不會被外觀的主題色引擎改色
export const TINTS = {
    morning: 'rgba(255, 236, 190, 0.22)', noon: 'rgba(0, 0, 0, 0)', afternoon: 'rgba(255, 214, 160, 0.16)',
    evening: 'rgba(255, 150, 100, 0.28)', night: 'rgba(35, 48, 110, 0.42)', late: 'rgba(18, 24, 66, 0.52)'
};
const LIT = ['evening', 'night', 'late'];

// ───── 畫圖 ─────
const rnd = (x, y, i = 0) => {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(i, 2147483647)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

function grass(c, px, py, tx, ty) {
    c.fillStyle = '#9fcb8f'; c.fillRect(px, py, TILE, TILE);
    c.fillStyle = '#8bbb7c';
    for (let i = 0; i < 5; i++) c.fillRect(px + Math.floor(rnd(tx, ty, i) * 15), py + Math.floor(rnd(tx, ty, i + 9) * 14), 1, 2);
}
function road(c, px, py, tx, ty) {
    c.fillStyle = '#eadfc6'; c.fillRect(px, py, TILE, TILE);
    c.fillStyle = '#dccfb0';
    for (let i = 0; i < 6; i++) c.fillRect(px + Math.floor(rnd(tx, ty, i) * 14), py + Math.floor(rnd(tx, ty, i + 20) * 15), 2, 1);
}
function tree(c, px, py) {
    c.fillStyle = '#7a5a3a'; c.fillRect(px + 7, py + 10, 2, 5);
    c.fillStyle = '#4c8052'; c.fillRect(px + 3, py + 8, 10, 3);
    c.fillStyle = '#5f9a63'; c.fillRect(px + 3, py + 3, 10, 6); c.fillRect(px + 5, py + 1, 6, 2);
    c.fillStyle = '#7bb77e'; c.fillRect(px + 5, py + 3, 3, 2); c.fillRect(px + 9, py + 5, 2, 1);
}
function flowers(c, px, py, tx, ty) {
    const colors = ['#f4a6b5', '#fff3c4', '#ffffff', '#f7c06b'];
    for (let i = 0; i < 4; i++) {
        c.fillStyle = colors[Math.floor(rnd(tx, ty, i + 40) * colors.length)];
        c.fillRect(px + 2 + Math.floor(rnd(tx, ty, i + 50) * 11), py + 2 + Math.floor(rnd(tx, ty, i + 60) * 11), 2, 2);
    }
}
function sign(c, px, py) {
    c.fillStyle = '#7a5a3a'; c.fillRect(px + 7, py + 7, 2, 9);
    c.fillRect(px + 2, py + 1, 12, 7);
    c.fillStyle = '#ecd9ab'; c.fillRect(px + 3, py + 2, 10, 5);
}

function building(c, b, { locked, lit, owned }) {
    const px = b.x * TILE, py = b.y * TILE;
    const roof = locked ? '#a9a49b' : b.roof, roofD = mix(roof, '#000000', 0.25), roofL = mix(roof, '#ffffff', 0.25);
    const wall = locked ? '#d8d3c8' : '#f3ead8', wallD = mix(wall, '#000000', 0.12);
    c.fillStyle = roof; c.fillRect(px + 1, py + 5, 30, 9); c.fillRect(px + 4, py + 2, 24, 3); c.fillRect(px + 2, py + 4, 28, 1);
    c.fillStyle = roofL; c.fillRect(px + 5, py + 3, 22, 1); c.fillRect(px + 3, py + 6, 26, 1);
    c.fillStyle = roofD; c.fillRect(px, py + 14, 32, 2);
    c.fillStyle = wall; c.fillRect(px + 2, py + 16, 28, 16);
    c.fillStyle = wallD; c.fillRect(px + 2, py + 30, 28, 2);
    c.fillStyle = locked ? '#8f8a80' : '#8a5a3a'; c.fillRect(px + 5, py + 21, 7, 11);
    c.fillStyle = '#f1d27a'; c.fillRect(px + 10, py + 27, 1, 1);
    c.fillStyle = '#8a7a68'; c.fillRect(px + 17, py + 20, 9, 7);
    c.fillStyle = locked ? '#bdb8ae' : lit ? '#ffe08a' : '#cfe8f3'; c.fillRect(px + 18, py + 21, 7, 5);
    c.fillStyle = '#8a7a68'; c.fillRect(px + 21, py + 21, 1, 5); c.fillRect(px + 18, py + 23, 7, 1);
    if (owned) { c.fillStyle = '#f7c948'; c.fillRect(px + 26, py + 3, 3, 1); c.fillRect(px + 27, py + 2, 1, 3); }
}

// opts：slot（時段 id）、locked（還不能去的地點 id 集合）、owned（已拿到紀念品的地點 id 集合）
export function drawTown(canvas, { slot = 'noon', locked = new Set(), owned = new Set() } = {}) {
    canvas.width = COLS * TILE; canvas.height = ROWS * TILE;
    const c = canvas.getContext('2d');
    c.imageSmoothingEnabled = false;
    for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
        const px = tx * TILE, py = ty * TILE;
        if (walkable(tx, ty)) { road(c, px, py, tx, ty); continue; }
        grass(c, px, py, tx, ty);
        const r = rnd(tx, ty, 77);
        if (r < 0.45) tree(c, px, py); else if (r < 0.75) flowers(c, px, py, tx, ty);
    }
    sign(c, SIGN.x * TILE, SIGN.y * TILE);
    for (const b of BUILDINGS) building(c, b, { locked: locked.has(b.id), lit: LIT.includes(slot), owned: owned.has(b.id) });
}
