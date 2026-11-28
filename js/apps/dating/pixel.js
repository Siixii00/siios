// 約會的像素小人：用程式畫的 16×22 小人，髮型、髮色、膚色、服裝、配件、表情都能換。
// 輸出成 SVG 精靈圖（兩格：站著、踏步），畫面用 background 顯示。純函式，不碰 DOM，方便測試。

import { NAILS, HAIRPINS, CHARMS } from './wardrobe-items.js';

export const W = 16, H = 22;

export const SKINS = ['#fbe3d0', '#f3cfae', '#e0ae88', '#c58c63', '#8d5a3b'];
export const HAIR_COLORS = ['#2b2420', '#5a3b2a', '#a8714a', '#d9b36a', '#b4503f', '#6e86a8', '#c58fb0', '#e9e4da'];
export const OUTFIT_COLORS = ['#b4503f', '#3f5a6e', '#5b7a52', '#d9a441', '#7a6a9a', '#e9e4da', '#2f2c2a', '#d98aa0'];
export const HAIR_STYLES = ['短髮', '鮑伯', '長髮', '雙馬尾', '刺刺頭', '丸子頭'];
export const OUTFITS = ['T 恤', '連帽衫', '浴衣', '制服', '洋裝'];
export const OUTFIT_COLOR_NAMES = ['朱紅', '藍鼠', '松葉綠', '山吹黃', '藤紫', '生成白', '墨黑', '桃粉'];
export const ACCESSORIES = ['無', '眼鏡', '貓耳', '小花', '帽子'];
export const FACES = ['圓眼', '笑眼', '睏睏'];

// 每個欄位存「第幾個選項」，不存顏色字串：存檔小、也不怕被塞奇怪的值
const FIELDS = [
    ['skin', SKINS], ['hair', HAIR_STYLES], ['hairColor', HAIR_COLORS],
    ['outfit', OUTFITS], ['outfitColor', OUTFIT_COLORS], ['accessory', ACCESSORIES], ['face', FACES]
];
// 美甲、髮飾、吊飾是衣櫥裡收到的東西（見 wardrobe-items.js），不會被隨機、也不由名字決定
const ITEM_FIELDS = [['nails', NAILS], ['hairpin', HAIRPINS], ['charm', CHARMS]];
export const DEFAULT_LOOK = { skin: 1, hair: 0, hairColor: 1, outfit: 0, outfitColor: 1, accessory: 0, face: 0, nails: 0, hairpin: 0, charm: 0 };

export function sanitizeLook(look) {
    const out = {};
    for (const [key, list] of [...FIELDS, ...ITEM_FIELDS]) {
        const n = Math.trunc(Number(look?.[key]));
        out[key] = Number.isFinite(n) && n >= 0 && n < list.length ? n : DEFAULT_LOOK[key];
    }
    return out;
}

export const randomLook = (rng = Math.random) => ({
    ...Object.fromEntries(FIELDS.map(([key, list]) => [key, Math.floor(rng() * list.length)])),
    ...Object.fromEntries(ITEM_FIELDS.map(([key]) => [key, 0])) // 飾品是收到的，不隨機
});

export function hashStr(s) {
    let h = 5381;
    for (const ch of String(s ?? '')) h = ((h << 5) + h + ch.codePointAt(0)) >>> 0;
    return h;
}

// 對方的小人：由名字決定，同一個角色永遠長一樣
export function lookFromSeed(seed) {
    let h = hashStr(seed);
    const rng = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; };
    return randomLook(rng);
}

// ───── 畫圖 ─────
const INK = '#3b2f2f';
const grid = () => Array.from({ length: H }, () => Array(W).fill(null));
const put = (g, x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c; };
const rect = (g, x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(g, x + i, y + j, c); };
const inEll = (x, y, cx, cy, rx, ry) => (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2) <= 1;
const ell = (g, cx, cy, rx, ry, c, yMax = H) => { for (let y = 0; y < Math.min(H, yMax + 1); y++) for (let x = 0; x < W; x++) if (inEll(x, y, cx, cy, rx, ry)) g[y][x] = c; };
// 用字串畫一小塊：'#' 填色，其他不畫。x0 是最左邊的欄
const stamp = (g, x0, y, row, c) => { [...row].forEach((ch, i) => { if (ch === '#') put(g, x0 + i, y, c); }); };

export function mix(hex, to, t) {
    const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
    const ch = s => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
    return '#' + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('');
}

// 瀏海與兩側的髮（頭在第 4–13 列、第 3–12 欄）
const FRINGE = {
    0: ['##########', '##.#..#.##', '#........#'],
    1: ['##########', '###....###', '##......##', '##......##', '##......##', '##......##'],
    2: ['##########', '###....###', '##......##', '##......##', '##......##', '##......##'],
    3: ['##########', '##.#..#.##', '#........#'],
    4: ['##########', '##.#..#.##', '.#......#.'],
    5: ['##########', '##.#..#.##', '#........#']
};

function frame(look, f) {
    const g = grid();
    const skin = SKINS[look.skin];
    const hc = HAIR_COLORS[look.hairColor], hd = mix(hc, '#000000', 0.25), hl = mix(hc, '#ffffff', 0.35);
    const oc = OUTFIT_COLORS[look.outfitColor], od = mix(oc, '#000000', 0.28);
    const bare = look.outfit === 2 || look.outfit === 4; // 浴衣、洋裝：腿露出來
    const legC = bare ? skin : '#4a4d63';
    const shoe = look.outfit === 2 ? '#7a5a3a' : '#ece6da';

    // 後面的頭髮
    if (look.hair === 1) rect(g, 2, 7, 12, 6, hc);
    if (look.hair === 2) { rect(g, 2, 7, 12, 11, hc); rect(g, 2, 16, 12, 2, hd); }
    if (look.hair === 3) { rect(g, 1, 8, 2, 8, hc); rect(g, 13, 8, 2, 8, hc); }

    // 腿與鞋（第二格右腳抬起來）
    rect(g, 5, 19, 2, 1, legC); rect(g, 9, 19, 2, 1, legC);
    rect(g, 5, 20, 2, 1, shoe);
    if (f === 0) rect(g, 9, 20, 2, 1, shoe); else rect(g, 9, 19, 2, 1, shoe);

    // 身體與衣服
    rect(g, 5, 14, 6, 5, oc);
    rect(g, 4, 15, 1, 3, oc); rect(g, 11, 15, 1, 3, oc);
    put(g, 4, 18, skin); put(g, 11, 18, skin);
    if (look.outfit === 0) rect(g, 5, 18, 6, 1, od);
    if (look.outfit === 1) {
        rect(g, 4, 13, 8, 1, od); rect(g, 6, 17, 4, 1, od);
        rect(g, 7, 15, 2, 2, '#e9e4da');
    }
    if (look.outfit === 2) { // 浴衣：寬袖、V 領、腰帶
        rect(g, 3, 14, 2, 5, oc); rect(g, 11, 14, 2, 5, oc); rect(g, 5, 19, 6, 1, oc);
        rect(g, 7, 14, 2, 1, skin); put(g, 6, 14, '#f4f1ea'); put(g, 9, 14, '#f4f1ea'); put(g, 7, 15, '#f4f1ea'); put(g, 8, 15, '#f4f1ea');
        rect(g, 5, 17, 6, 2, od); rect(g, 7, 17, 2, 2, '#d9a441');
    }
    if (look.outfit === 3) { // 制服：外套、白襯衫、領結
        rect(g, 7, 14, 2, 3, '#f4f1ea');
        rect(g, 7, 15, 2, 2, look.outfitColor === 0 || look.outfitColor === 7 ? '#3f5a6e' : '#b4503f');
    }
    if (look.outfit === 4) { // 洋裝：裙襬
        rect(g, 4, 15, 1, 3, skin); rect(g, 11, 15, 1, 3, skin); rect(g, 4, 14, 1, 1, oc); rect(g, 11, 14, 1, 1, oc);
        rect(g, 5, 17, 6, 1, oc); rect(g, 4, 18, 8, 1, oc); rect(g, 4, 19, 8, 1, od);
    }

    // 頭、臉
    ell(g, 8, 9, 5.4, 4.9, skin);
    put(g, 4, 12, '#f2a7a0'); put(g, 11, 12, '#f2a7a0');
    const mouth = '#a0544a';
    if (look.face === 0) { rect(g, 5, 10, 1, 2, INK); rect(g, 10, 10, 1, 2, INK); rect(g, 7, 12, 2, 1, mouth); }
    if (look.face === 1) { [[4, 11], [5, 10], [6, 11], [9, 11], [10, 10], [11, 11]].forEach(([x, y]) => put(g, x, y, INK)); rect(g, 7, 12, 2, 1, mouth); }
    if (look.face === 2) { rect(g, 4, 11, 3, 1, INK); rect(g, 9, 11, 3, 1, INK); put(g, 8, 12, mouth); }

    // 前面的頭髮
    ell(g, 8, 8.6, 6.2, 5.4, hc, 6);
    const fringe = FRINGE[look.hair];
    fringe.forEach((row, i) => stamp(g, 3, 7 + i, row, hc));
    if (look.hair === 2) { rect(g, 3, 13, 2, 4, hc); rect(g, 11, 13, 2, 4, hc); }
    if (look.hair === 3) { rect(g, 1, 8, 2, 1, '#e86a8a'); rect(g, 13, 8, 2, 1, '#e86a8a'); }
    if (look.hair === 4) [[4, 2], [7, 1], [10, 2], [12, 3]].forEach(([x, y]) => put(g, x, y, hc));
    if (look.hair === 5) { ell(g, 8, 2.6, 2.4, 2, hc); put(g, 7, 2, hl); }
    put(g, 6, 4, hl); put(g, 7, 4, hl);
    put(g, 3, 8, hd); put(g, 12, 8, hd);

    // 配件
    if (look.accessory === 1) { // 圓眼鏡
        [[4, 9], [5, 9], [6, 9], [4, 10], [6, 10], [4, 11], [6, 11], [4, 12], [5, 12], [6, 12],
            [9, 9], [10, 9], [11, 9], [9, 10], [11, 10], [9, 11], [11, 11], [9, 12], [10, 12], [11, 12], [7, 10], [8, 10]].forEach(([x, y]) => put(g, x, y, INK));
    }
    if (look.accessory === 2) { // 貓耳
        [[3, 3], [4, 2], [4, 3], [5, 3], [12, 3], [11, 2], [11, 3], [10, 3]].forEach(([x, y]) => put(g, x, y, hc));
        put(g, 4, 3, '#e9a6a6'); put(g, 11, 3, '#e9a6a6');
    }
    if (look.accessory === 3) { rect(g, 10, 5, 2, 2, '#e86a8a'); put(g, 10, 5, '#f7d36b'); } // 髮飾（小花）
    if (look.accessory === 4) { rect(g, 3, 2, 10, 3, oc); rect(g, 4, 5, 8, 1, od); } // 帽子

    // 衣櫥的飾品：髮飾、吊飾（掛著一條細線）、美甲（浴衣的袖子蓋住手，就不畫）
    HAIRPINS[look.hairpin]?.px?.forEach(([x, y, c]) => put(g, x, y, c));
    if (CHARMS[look.charm]?.px) { put(g, 13, 15, '#c9c0b0'); put(g, 13, 16, '#c9c0b0'); CHARMS[look.charm].px.forEach(([x, y, c]) => put(g, x, y, c)); }
    if (NAILS[look.nails]?.color && look.outfit !== 2) { put(g, 4, 18, NAILS[look.nails].color); put(g, 11, 18, NAILS[look.nails].color); }

    // 外框：輪廓外一圈（先複製再畫，不會一圈圈往外長）
    const edge = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (g[y][x]) continue;
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy]?.[x + dx])) edge.push([x, y]);
    }
    edge.forEach(([x, y]) => { g[y][x] = INK; });
    return g;
}

// 把幾格畫面合成一張 SVG：同一種顏色、同一列相連的像素合成一個長條，字串很小
function toSvg(frames) {
    const byColor = new Map();
    frames.forEach((g, fi) => g.forEach((row, y) => {
        let x = 0;
        while (x < W) {
            const c = row[x];
            if (!c) { x++; continue; }
            let e = x;
            while (e + 1 < W && row[e + 1] === c) e++;
            if (!byColor.has(c)) byColor.set(c, []);
            byColor.get(c).push(`M${x + fi * W} ${y}h${e - x + 1}v1h-${e - x + 1}z`);
            x = e + 1;
        }
    }));
    const paths = [...byColor].map(([c, d]) => `<path fill="${c}" d="${d.join('')}"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W * frames.length} ${H}" shape-rendering="crispEdges">${paths}</svg>`;
}

const cache = new Map();
export function spriteSvg(look) {
    const l = sanitizeLook(look), key = JSON.stringify(l);
    if (!cache.has(key)) cache.set(key, toSvg([frame(l, 0), frame(l, 1)]));
    return cache.get(key);
}

// 可以直接放進 style 的 url(...)：括號、引號、星號都要編碼，才不會把屬性切斷
export const spriteUrl = look => `url(data:image/svg+xml,${encodeURIComponent(spriteSvg(look)).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16))})`;

// scale：1 = 16×22 個螢幕像素；flip：朝左
export const spriteHtml = (look, { scale = 1, flip = false, cls = '' } = {}) =>
    `<span class="dt-sprite${flip ? ' flip' : ''}${cls ? ' ' + cls : ''}" style="--sp:${scale};background-image:${spriteUrl(look)}"></span>`;
