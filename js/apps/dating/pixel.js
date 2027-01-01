// 約會的像素小人：用程式畫的 32×44 小人，臉、髮、衣、飾共 25 個部位都能換。
// 輸出成 SVG 精靈圖（兩格：站著、踏步），畫面用 background 顯示。純函式，不碰 DOM，方便測試。

import { HAIRPINS, CHARMS } from './wardrobe-items.js';

export const W = 32, H = 44;

// ───── 選項（每個欄位存「第幾個選項」，不存顏色字串：存檔小、也不怕被塞奇怪的值）─────
export const SKINS = ['#fbe3d0', '#f3cfae', '#e0ae88', '#c58c63', '#8d5a3b'];
export const SKIN_NAMES = ['白皙', '自然', '小麥', '蜜褐', '深褐'];
export const HAIR_COLORS = ['#2b2420', '#5a3b2a', '#a8714a', '#d9b36a', '#b4503f', '#6e86a8', '#c58fb0', '#e9e4da', '#4a4570', '#7fb58f'];
export const HAIR_COLOR_NAMES = ['墨黑', '栗棕', '淺棕', '奶金', '朱紅', '霧藍', '粉紫', '銀白', '夜紫', '薄荷'];
export const HAIR_TIP_OPTIONS = ['無', '#e58fb0', '#6e9ad6', '#9a7ad0', '#f2eee4', '#7fd1b5'];
export const HAIR_TIP_NAMES = ['無', '粉紅', '天藍', '薰衣草', '銀白', '薄荷'];
export const HAIR_STYLES = ['短髮', '鮑伯', '長直髮', '長捲髮', '馬尾', '雙馬尾', '麻花辮', '丸子頭', '刺刺頭', '精靈短髮'];
export const BANGS = ['齊瀏海', '斜瀏海', '中分', '八字瀏海', '露額頭'];
export const EYES = ['圓眼', '笑眼', '睏睏', '貓眼', '閃亮', '點點'];
export const EYE_COLORS = ['#3b2a22', '#6b4a2f', '#2f5d8a', '#4f8a5b', '#7a5aa0', '#a0453f', '#6e7a82', '#d0a43c'];
export const EYE_COLOR_NAMES = ['深棕', '琥珀', '藍', '綠', '紫', '紅', '灰', '金'];
export const BROWS = ['柔和', '平直', '上揚', '粗眉', '無'];
export const MOUTHS = ['微笑', '平靜', '張口', '貓嘴', '嘟嘴'];
export const BLUSH = ['無', '淡淡', '紅潤'];
export const MARKS = ['無', '雀斑', '淚痣'];
export const TOPS = ['T 恤', '連帽衫', '浴衣', '制服', '毛衣', '襯衫', '洋裝', '外套', '吊帶背心', '水手服', '旗袍'];
export const OUTERS = ['無', '針織開衫', '牛仔外套', '西裝外套', '長版大衣', '背心']; // 外搭：疊在任何上衣、洋裝外面
export const ONEPIECE = [2, 6, 10]; // 浴衣、洋裝、旗袍是一整件，沒有下身
export const NO_PATTERN = [2, 3, 7, 9]; // 浴衣、制服、外套、水手服沒有花紋
export const BOTTOMS = ['長褲', '短褲', '短裙', '長裙', '百褶裙', '寬褲', '吊帶裙', '吊帶褲'];
export const OUTFIT_COLORS = ['#b4503f', '#3f5a6e', '#5b7a52', '#d9a441', '#7a6a9a', '#e9e4da', '#2f2c2a', '#d98aa0', '#8fb3c9', '#c9b48f'];
export const OUTFIT_COLOR_NAMES = ['朱紅', '藍鼠', '松葉綠', '山吹黃', '藤紫', '生成白', '墨黑', '桃粉', '霧藍', '卡其'];
export const PATTERNS = ['純色', '條紋', '格紋', '圓點'];
export const SHOES = ['球鞋', '靴子', '涼鞋', '皮鞋', '木屐', '瑪麗珍鞋', '長靴'];
export const SOCKS = ['無', '白短襪', '黑長襪', '條紋襪'];
export const HEADGEAR = ['無', '眼鏡', '圓框眼鏡', '貓耳', '棒球帽', '毛帽', '髮帶', '小花', '貝雷帽', '大蝴蝶結'];
export const NECKWEAR = ['無', '圍巾', '項圈', '領結', '領帶'];
export const BAGS = ['無', '後背包', '側背包', '手提袋'];

// 編輯器的分組：[欄位, 顯示名稱, 選項, 選項的名稱（顏色類才需要）]
export const LOOK_GROUPS = [
    { name: '臉', fields: [['skin', '膚色', SKINS, SKIN_NAMES], ['eyes', '眼睛', EYES], ['eyeColor', '瞳色', EYE_COLORS, EYE_COLOR_NAMES], ['brows', '眉毛', BROWS], ['mouth', '嘴巴', MOUTHS], ['blush', '腮紅', BLUSH], ['mark', '點綴', MARKS]] },
    { name: '髮', fields: [['hair', '髮型', HAIR_STYLES], ['bangs', '瀏海', BANGS], ['hairColor', '髮色', HAIR_COLORS, HAIR_COLOR_NAMES], ['hairTip', '挑染', HAIR_TIP_OPTIONS, HAIR_TIP_NAMES]] },
    { name: '衣', fields: [['top', '上衣', TOPS], ['topColor', '上衣色', OUTFIT_COLORS, OUTFIT_COLOR_NAMES], ['topPattern', '花紋', PATTERNS], ['outer', '外搭', OUTERS], ['outerColor', '外搭色', OUTFIT_COLORS, OUTFIT_COLOR_NAMES], ['bottom', '下身', BOTTOMS], ['bottomColor', '下身色', OUTFIT_COLORS, OUTFIT_COLOR_NAMES], ['shoes', '鞋子', SHOES], ['shoeColor', '鞋色', OUTFIT_COLORS, OUTFIT_COLOR_NAMES], ['socks', '襪子', SOCKS]] },
    { name: '飾', fields: [['headgear', '頭上', HEADGEAR], ['gearColor', '配件色', OUTFIT_COLORS, OUTFIT_COLOR_NAMES], ['neckwear', '頸部', NECKWEAR], ['bag', '包包', BAGS]] }
];
const FIELDS = LOOK_GROUPS.flatMap(g => g.fields);
const BASE_FIELDS = FIELDS.map(([key, , list]) => [key, list]); // [欄位, 選項]
// 髮飾、吊飾是衣櫥裡收到的東西（見 wardrobe-items.js），不會被隨機、也不由名字決定
const ITEM_FIELDS = [['hairpin', HAIRPINS], ['charm', CHARMS]];

export const DEFAULT_LOOK = {
    skin: 1, eyes: 0, eyeColor: 1, brows: 0, mouth: 0, blush: 1, mark: 0, hair: 0, bangs: 0, hairColor: 1, hairTip: 0,
    top: 0, topColor: 1, topPattern: 0, outer: 0, outerColor: 6, bottom: 0, bottomColor: 6, shoes: 0, shoeColor: 5, socks: 0,
    headgear: 0, gearColor: 0, neckwear: 0, bag: 0, hairpin: 0, charm: 0, nailColor: '', lipColor: '', blushColor: ''
};

// 舊版（16×22 小人）的存檔：髮型 6 種、服裝 5 種、配件 5 種、表情 3 種，換成新版的選項
function fromLegacy(l) {
    const pick = (list, i, d = 0) => list[Number.isInteger(i) && i >= 0 && i < list.length ? i : d];
    return {
        ...l,
        hair: pick([0, 1, 2, 5, 8, 7], l.hair), top: pick([0, 1, 2, 3, 6], l.outfit), topColor: l.outfitColor,
        eyes: l.face, headgear: pick([0, 1, 3, 7, 4], l.accessory), gearColor: l.outfitColor
    };
}

export function sanitizeLook(raw) {
    const src = raw && typeof raw === 'object' ? (raw.top === undefined && raw.outfit !== undefined ? fromLegacy(raw) : raw) : {};
    const out = {};
    for (const [key, list] of [...BASE_FIELDS, ...ITEM_FIELDS]) {
        const n = Math.trunc(Number(src[key]));
        out[key] = Number.isFinite(n) && n >= 0 && n < list.length ? n : DEFAULT_LOOK[key];
    }
    for (const k of ['nailColor', 'lipColor', 'blushColor']) out[k] = /^#[0-9a-f]{6}$/i.test(src[k]) ? src[k].toLowerCase() : ''; // 美甲、妝容會改這幾個顏色
    return out;
}

export const randomLook = (rng = Math.random) => ({
    ...Object.fromEntries(BASE_FIELDS.map(([key, list]) => [key, Math.floor(rng() * list.length)])),
    ...Object.fromEntries(ITEM_FIELDS.map(([key]) => [key, 0])), // 飾品是收到的，不隨機
    nailColor: '', lipColor: '', blushColor: ''
});

export function hashStr(s) {
    let h = 5381;
    for (const ch of String(s ?? '')) h = ((h << 5) + h + ch.codePointAt(0)) >>> 0;
    return h;
}

// 對方的小人：由名字決定，同一個角色永遠長一樣。所以只用最早那批欄位與款式數來算：
// 之後加的外搭、新款式不算進去，不然既有角色會突然換衣服
const SEED_COUNTS = { top: 8, bottom: 5, shoes: 5, headgear: 8, neckwear: 4 };
const ADDED_LATER = ['outer', 'outerColor'];
export function lookFromSeed(seed) {
    let h = hashStr(seed);
    const rng = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; };
    const picked = Object.fromEntries(BASE_FIELDS.filter(([key]) => !ADDED_LATER.includes(key)).map(([key, list]) => [key, Math.floor(rng() * (SEED_COUNTS[key] || list.length))]));
    return { ...sanitizeLook(picked), headgear: 0, neckwear: 0, bag: 0 }; // 預設不戴配件，看起來乾淨一點
}

// 欄位值的文字（顏色類取名稱）
export function optionName(key, i) {
    const f = FIELDS.find(x => x[0] === key);
    if (!f) return '';
    const v = f[2][i];
    return f[3] ? f[3][i] : v;
}

// 這個欄位現在選了也看不出來的原因（空字串＝看得出來）。介面用它把選項弄灰並說明原因，不然會以為選了沒套用；
// 這份規則要和下面畫圖的程式一致，tests/unit/dating-look-visible.test.mjs 會逐一核對「說看不出來的，真的畫不出差別」
export const GEAR_COLORED = { headgear: [4, 5, 6, 8, 9], neckwear: [1, 3, 4] }; // 吃「配件色」的配件：棒球帽、毛帽、髮帶、貝雷帽、大蝴蝶結；圍巾、領結、領帶（眼鏡、貓耳、小花、項圈顏色固定）
export function inactiveReason(look, key) {
    const dress = ONEPIECE.includes(look.top);
    switch (key) {
        case 'eyeColor': return look.eyes === 1 || look.eyes === 5 ? '笑眼、點點看不到瞳孔，換成別的眼睛才看得到瞳色' : '';
        case 'hairTip':
            if (look.hair === 6 && look.bag === 3) return '手提袋剛好蓋住了辮子的髮尾，換個包包才看得到';
            return look.hair >= 1 && look.hair <= 6 ? '' : '這個髮型沒有可以挑染的髮尾，換成鮑伯、長髮、馬尾或麻花辮才看得到';
        case 'topPattern': return NO_PATTERN.includes(look.top) ? '浴衣、制服、外套、水手服沒有花紋' : '';
        case 'outerColor': return look.outer ? '' : '要穿外搭才看得到外搭色';
        case 'bottom': case 'bottomColor': return dress ? '浴衣、洋裝、旗袍是一整件，沒有下身' : '';
        case 'shoeColor': return look.shoes === 4 ? '木屐只有一種顏色' : '';
        case 'socks':
            if (look.shoes === 6) return '長靴蓋住了襪子';
            if (dress) return '';
            return look.bottom === 3 ? '長裙蓋住了襪子' : look.bottom === 5 ? '寬褲蓋住了襪子' : '';
        case 'gearColor': return GEAR_COLORED.headgear.includes(look.headgear) || GEAR_COLORED.neckwear.includes(look.neckwear) ? '' : '要戴帽子、髮帶、蝴蝶結，或圍巾、領結、領帶，才看得到配件色';
        default: return '';
    }
}

// ───── 畫圖 ─────
const INK = '#3b2f2f', WHITE = '#f4f1ea';
const grid = () => Array.from({ length: H }, () => Array(W).fill(null));
const put = (g, x, y, c) => { if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c; };
const rect = (g, x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(g, x + i, y + j, c); };
const inEll = (x, y, cx, cy, rx, ry) => (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2) <= 1;
const ell = (g, cx, cy, rx, ry, c, yMax = H) => { for (let y = 0; y < Math.min(H, yMax + 1); y++) for (let x = 0; x < W; x++) if (inEll(x, y, cx, cy, rx, ry)) g[y][x] = c; };
// 用字串畫一小塊：'#' 填色，其他不畫。x0 是最左邊的欄
const stamp = (g, x0, y, row, c) => { [...row].forEach((ch, i) => { if (ch === '#') put(g, x0 + i, y, c); }); };
const dots = (g, pts, c) => pts.forEach(([x, y]) => put(g, x, y, c));

export function mix(hex, to, t) {
    const a = parseInt(hex.slice(1), 16), b = parseInt(to.slice(1), 16);
    const ch = s => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
    return '#' + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('');
}

// 眼睛：5×5，k 外框、c 瞳色、d 瞳色深、w 高光。畫右眼，左眼左右翻過來（貓眼的尾巴才會在外側）
const EYE_BMP = [
    ['.kkk.', 'kcwck', 'kccck', 'kcddk', '.ddd.'],
    ['.....', '.kkk.', 'k...k', '.....', '.....'],
    ['.....', '.....', 'kkkkk', '.ddd.', '.....'],
    ['....k', '.kkkk', 'kcwck', 'kccck', '.ddd.'],
    ['.kkk.', 'kwwck', 'kwcck', 'kcccd', '.kdk.'],
    ['.....', '.kkk.', '.kkk.', '.kkk.', '.....']
];
// 眉毛：以右眉為準的點座標（相對 x0、第 16 列），左眉左右翻過來
const BROW_PTS = [
    [[0, 0], [1, 0], [2, 0], [3, 0], [4, 1]],
    [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]],
    [[0, 1], [1, 1], [2, 0], [3, 0], [4, 0]],
    [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1]],
    []
];
// 瀏海（第 5–26 欄、第 13–15 列）
const BANG_BMP = [
    ['######################', '######################', '##.##.###.##.###.##.##'],
    ['######################', '#################.....', '##############........'],
    ['######################', '#########....#########', '#######........#######'],
    ['######################', '######..........######', '####..............####'],
    ['####..............####', '###................###', '##..................##']
];

function frame(look, f) {
    const g = grid();
    const skin = SKINS[look.skin], skinD = mix(skin, '#7a3f2a', 0.2);
    const hc = HAIR_COLORS[look.hairColor], hd = mix(hc, '#000000', 0.28), hl = mix(hc, '#ffffff', 0.35);
    const tip = look.hairTip > 0 ? HAIR_TIP_OPTIONS[look.hairTip] : null;
    const tc = OUTFIT_COLORS[look.topColor], td = mix(tc, '#000000', 0.25), tl = mix(tc, '#ffffff', 0.3);
    const bc = OUTFIT_COLORS[look.bottomColor], bd = mix(bc, '#000000', 0.25);
    const sc = OUTFIT_COLORS[look.shoeColor], sd = mix(sc, '#000000', 0.3);
    const gc = OUTFIT_COLORS[look.gearColor], gd = mix(gc, '#000000', 0.25);
    const eyeC = EYE_COLORS[look.eyeColor];
    const oc = OUTFIT_COLORS[look.outerColor], od = mix(oc, '#000000', 0.28), ol = mix(oc, '#ffffff', 0.32);
    const dressLike = ONEPIECE.includes(look.top);
    const longPants = !dressLike && [0, 5, 7].includes(look.bottom);
    const tipFrom = (y0, x0, x1) => { if (tip) for (let y = y0; y < H; y++) for (let x = x0; x <= x1; x++) if (g[y][x] === hc) g[y][x] = tip; };

    // 1) 後面的頭髮（身體後面）
    if (look.hair === 1) { rect(g, 4, 12, 24, 14, hc); tipFrom(23, 4, 27); }
    else if (look.hair === 2) { rect(g, 4, 12, 24, 26, hc); tipFrom(34, 4, 27); }
    else if (look.hair === 3) { rect(g, 3, 12, 26, 27, hc); for (let y = 16; y < 38; y += 4) { put(g, 2, y, hc); put(g, 29, y + 2, hc); } tipFrom(35, 2, 29); }
    else if (look.hair === 4) { rect(g, 4, 12, 24, 6, hc); ell(g, 29, 24, 3, 9, hc); tipFrom(28, 26, 31); }
    else if (look.hair === 5) { ell(g, 3, 25, 3, 9, hc); ell(g, 28, 25, 3, 9, hc); tipFrom(29, 0, 31); }
    else if (look.hair === 6) rect(g, 4, 12, 24, 10, hc);
    else rect(g, 4, 12, 24, 4, hc);

    // 2) 腿、襪子、下身
    const lift = f === 1 ? 1 : 0; // 第二格：右腳抬起來
    const legColor = longPants ? bc : skin;
    rect(g, 11, 37, 4, 5, legColor); rect(g, 17, 37, 4, 5 - lift, legColor);
    if (legColor === skin || look.socks === 1) {
        const rows = look.socks === 1 ? [40, 41] : [38, 39, 40, 41];
        if (look.socks > 0) for (const [x, up] of [[11, 0], [17, lift]]) for (const y of rows) if (y <= 41 - up) rect(g, x, y, 4, 1, look.socks === 2 ? '#2b2830' : look.socks === 3 && y % 2 ? '#b8c4d6' : WHITE);
    }
    if (!dressLike) {
        if (look.bottom === 0 || look.bottom === 7) { rect(g, 11, 41, 4, 1, bd); rect(g, 17, 41 - lift, 4, 1, bd); }
        if (look.bottom === 5) { rect(g, 10, 36, 6, 6, bc); rect(g, 16, 36, 6, 6 - lift, bc); rect(g, 15, 38, 2, 4, bd); } // 寬褲
        if (look.bottom === 6) { rect(g, 10, 36, 12, 1, bc); rect(g, 9, 37, 14, 3, bc); rect(g, 9, 39, 14, 1, bd); } // 吊帶裙的裙襬
        if (look.bottom === 1) { rect(g, 11, 37, 4, 2, bc); rect(g, 17, 37, 4, 2, bc); rect(g, 11, 38, 4, 1, bd); rect(g, 17, 38, 4, 1, bd); }
        if (look.bottom === 2 || look.bottom === 4) {
            rect(g, 10, 36, 12, 1, bc); rect(g, 9, 37, 14, 2, bc); rect(g, 9, 38, 14, 1, bd);
            if (look.bottom === 4) for (let x = 11; x < 22; x += 3) rect(g, x, 36, 1, 3, bd);
        }
        if (look.bottom === 3) { rect(g, 10, 36, 12, 1, bc); rect(g, 9, 37, 14, 3, bc); rect(g, 8, 40, 16, 2, bc); rect(g, 8, 41, 16, 1, bd); }
    }

    // 3) 鞋子（右腳抬起來時鞋子也上移一列）
    const foot = (x, up) => {
        const y = 41 - up;
        if (look.shoes === 0) { rect(g, x, y, 5, 1, sc); rect(g, x, y + 1, 5, 1, WHITE); put(g, x + 1, y, mix(sc, '#ffffff', 0.4)); }
        if (look.shoes === 1) { rect(g, x + 1, y - 2, 4, 3, sc); rect(g, x, y, 5, 2, sc); rect(g, x, y + 1, 5, 1, sd); }
        if (look.shoes === 2) { rect(g, x, y + 1, 5, 1, sc); rect(g, x + 1, y, 3, 1, skin); put(g, x + 2, y, sc); }
        if (look.shoes === 3) { rect(g, x, y, 5, 2, sd); put(g, x + 1, y, mix(sd, '#ffffff', 0.45)); }
        if (look.shoes === 4) { rect(g, x, y, 5, 1, skin); rect(g, x, y + 1, 5, 1, '#8a5a3a'); }
        if (look.shoes === 5) { rect(g, x, y + 1, 5, 1, sc); put(g, x, y, sc); rect(g, x + 3, y, 2, 1, sc); rect(g, x + 2, y - 1, 2, 1, sd); put(g, x + 4, y, mix(sc, '#ffffff', 0.4)); } // 瑪麗珍：淺口加一條帶子，露出襪子
        if (look.shoes === 6) { rect(g, x, y - 3, 5, 4, sc); rect(g, x, y - 3, 5, 1, sd); rect(g, x, y + 1, 5, 1, sd); rect(g, x + 1, y - 2, 1, 2, mix(sc, '#ffffff', 0.35)); } // 長靴（上面留一列露出褲子）
    };
    foot(10, 0); foot(17, lift);

    // 4) 脖子、手臂、手
    rect(g, 14, 26, 4, 2, skinD);
    rect(g, 8, 28, 2, 8, skin); rect(g, 22, 28, 2, 8, skin); rect(g, 8, 36, 2, 2, skin); rect(g, 22, 36, 2, 2, skin);

    // 5) 上衣
    const pattern = (x0, y0, x1, y1) => {
        if (!look.topPattern) return;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            if (g[y][x] !== tc) continue;
            const on = look.topPattern === 1 ? y % 4 < 2 : look.topPattern === 2 ? (x % 6 < 2 || y % 6 < 2) : (x % 4 === 1 && y % 4 === 1);
            if (on) g[y][x] = look.topPattern === 3 ? WHITE : tl;
        }
    };
    if (look.top === 0) { // T 恤：短袖、露出小臂
        rect(g, 10, 27, 12, 10, tc); rect(g, 8, 28, 2, 3, tc); rect(g, 22, 28, 2, 3, tc); rect(g, 10, 36, 12, 1, td); rect(g, 14, 27, 4, 1, td); pattern(10, 27, 21, 35);
    } else if (look.top === 1) { // 連帽衫
        rect(g, 10, 27, 12, 10, tc); rect(g, 8, 28, 2, 8, tc); rect(g, 22, 28, 2, 8, tc); rect(g, 8, 35, 2, 1, td); rect(g, 22, 35, 2, 1, td);
        rect(g, 11, 25, 10, 3, td); rect(g, 14, 29, 1, 4, WHITE); rect(g, 17, 29, 1, 4, WHITE); rect(g, 12, 33, 8, 3, mix(tc, '#000000', 0.12)); pattern(10, 28, 21, 32);
    } else if (look.top === 2) { // 浴衣：寬袖、V 領、腰帶、長下襬
        rect(g, 10, 27, 12, 13, tc); rect(g, 6, 28, 4, 10, tc); rect(g, 22, 28, 4, 10, tc); rect(g, 6, 37, 4, 1, td); rect(g, 22, 37, 4, 1, td);
        dots(g, [[13, 27], [14, 28], [15, 29], [16, 30], [19, 27], [18, 28], [17, 29]], WHITE); rect(g, 14, 27, 4, 1, skinD);
        rect(g, 10, 32, 12, 4, '#d9a441'); rect(g, 10, 35, 12, 1, mix('#d9a441', '#000000', 0.25)); rect(g, 19, 33, 4, 5, '#d9a441'); rect(g, 10, 38, 12, 1, td);
    } else if (look.top === 3) { // 制服：外套、白襯衫、領結
        rect(g, 10, 27, 12, 10, tc); rect(g, 8, 28, 2, 8, tc); rect(g, 22, 28, 2, 8, tc); rect(g, 14, 27, 4, 4, WHITE);
        dots(g, [[13, 27], [13, 28], [14, 29], [14, 30], [18, 27], [18, 28], [17, 29], [17, 30]], td);
        rect(g, 15, 28, 2, 3, look.topColor === 0 || look.topColor === 7 ? '#3f5a6e' : '#b4503f'); rect(g, 10, 36, 12, 1, td);
    } else if (look.top === 4) { // 毛衣：長袖、羅紋領口與下襬
        rect(g, 10, 27, 12, 10, tc); rect(g, 8, 28, 2, 8, tc); rect(g, 22, 28, 2, 8, tc); rect(g, 8, 35, 2, 1, td); rect(g, 22, 35, 2, 1, td);
        rect(g, 13, 26, 6, 2, td); rect(g, 10, 35, 12, 2, td); for (let y = 29; y < 35; y += 2) rect(g, 15, y, 2, 1, tl); pattern(10, 28, 21, 34);
    } else if (look.top === 5) { // 襯衫：領子、釦子
        rect(g, 10, 27, 12, 10, tc); rect(g, 8, 28, 2, 8, tc); rect(g, 22, 28, 2, 8, tc); rect(g, 8, 35, 2, 1, td); rect(g, 22, 35, 2, 1, td);
        rect(g, 13, 26, 6, 2, tl); dots(g, [[15, 29], [15, 31], [15, 33], [15, 35]], tl); pattern(10, 28, 21, 35);
    } else if (look.top === 6) { // 洋裝：小泡泡袖、蓬裙
        rect(g, 10, 27, 12, 5, tc); rect(g, 8, 28, 2, 2, tc); rect(g, 22, 28, 2, 2, tc);
        rect(g, 10, 32, 12, 1, td); rect(g, 9, 33, 14, 2, tc); rect(g, 8, 35, 16, 2, tc); rect(g, 7, 37, 18, 3, tc); rect(g, 7, 39, 18, 1, td); pattern(7, 27, 24, 38);
    } else if (look.top === 8) { // 吊帶背心：露出肩膀和鎖骨
        rect(g, 10, 27, 12, 2, skin); rect(g, 11, 29, 10, 8, tc); rect(g, 12, 27, 1, 2, tc); rect(g, 19, 27, 1, 2, tc); rect(g, 11, 36, 10, 1, td); pattern(11, 29, 20, 35);
    } else if (look.top === 9) { // 水手服：大方領、領巾（淺色衣服配藏青領、深色配白領）
        const light = [3, 4, 5, 7, 8, 9].includes(look.topColor), flap = light ? '#3f5a6e' : WHITE;
        rect(g, 10, 27, 12, 10, tc); rect(g, 8, 28, 2, 4, tc); rect(g, 22, 28, 2, 4, tc); rect(g, 8, 31, 2, 1, WHITE); rect(g, 22, 31, 2, 1, WHITE);
        dots(g, [[10, 27], [11, 27], [12, 27], [13, 27], [11, 28], [12, 28], [13, 28], [14, 28], [13, 29], [14, 29], [21, 27], [20, 27], [19, 27], [18, 27], [20, 28], [19, 28], [18, 28], [17, 28], [18, 29], [17, 29]], flap);
        dots(g, [[12, 29], [19, 29], [15, 30], [16, 30]], light ? WHITE : '#3f5a6e');
        rect(g, 15, 31, 2, 2, look.topColor === 0 || look.topColor === 7 ? '#3f5a6e' : '#b4503f'); rect(g, 10, 36, 12, 1, td);
    } else if (look.top === 10) { // 旗袍：立領、斜襟、盤釦、側開衩
        rect(g, 10, 27, 12, 13, tc); rect(g, 8, 28, 2, 2, tc); rect(g, 22, 28, 2, 2, tc); pattern(10, 28, 21, 38);
        rect(g, 13, 26, 6, 1, tl); dots(g, [[16, 28], [17, 29], [18, 30], [19, 31], [20, 32]], '#d9a441'); rect(g, 10, 39, 12, 1, '#d9a441'); rect(g, 19, 36, 1, 3, skin);
    } else { // 外套：敞開的夾克、裡面是白 T
        rect(g, 10, 27, 12, 10, tc); rect(g, 8, 28, 2, 8, tc); rect(g, 22, 28, 2, 8, tc); rect(g, 8, 35, 2, 1, td); rect(g, 22, 35, 2, 1, td);
        rect(g, 14, 27, 4, 10, WHITE); rect(g, 13, 27, 1, 10, td); rect(g, 18, 27, 1, 10, td); rect(g, 11, 26, 3, 2, tl); rect(g, 18, 26, 3, 2, tl);
    }
    // 吊帶裙、吊帶褲的胸前片和吊帶，穿在上衣外面
    if (!dressLike && (look.bottom === 6 || look.bottom === 7)) {
        rect(g, 12, 33, 8, 4, bc); rect(g, 12, 33, 8, 1, bd); rect(g, 12, 27, 1, 6, bc); rect(g, 19, 27, 1, 6, bc); put(g, 13, 34, '#d9a441'); put(g, 18, 34, '#d9a441');
    }
    // 外搭：前面敞開，裡面的衣服看得到
    const both = (x, y, w, h, c) => { rect(g, x, y, w, h, c); rect(g, 32 - x - w, y, w, h, c); }; // 左右對稱畫
    if (look.outer === 1) { both(10, 27, 3, 11, oc); both(8, 28, 2, 8, oc); both(8, 35, 2, 1, od); both(12, 27, 1, 11, od); both(10, 37, 3, 1, od); put(g, 12, 30, ol); put(g, 12, 33, ol); }
    if (look.outer === 2) { both(10, 27, 3, 6, oc); both(8, 28, 2, 8, oc); both(11, 26, 3, 2, ol); both(10, 30, 3, 1, od); both(10, 32, 3, 1, od); both(8, 35, 2, 1, od); }
    if (look.outer === 3) { both(10, 27, 4, 10, oc); both(8, 28, 2, 9, oc); both(13, 27, 1, 5, od); both(12, 28, 1, 2, od); both(10, 34, 3, 1, od); put(g, 13, 33, '#d9a441'); }
    if (look.outer === 4) { both(9, 27, 5, 14, oc); both(8, 28, 2, 9, oc); both(13, 27, 1, 2, ol); both(12, 29, 1, 2, ol); both(9, 33, 5, 1, od); both(9, 40, 5, 1, od); }
    if (look.outer === 5) { both(10, 28, 4, 8, oc); both(13, 28, 1, 4, od); both(10, 35, 4, 1, od); put(g, 13, 33, ol); }
    if (look.nailColor && look.top !== 2) rect(g, 8, 37, 2, 1, look.nailColor), rect(g, 22, 37, 2, 1, look.nailColor);

    // 6) 頭、臉
    ell(g, 16, 17, 11, 10, skin);
    for (let y = 18; y < 27; y++) for (let x = 0; x < W; x++) if (inEll(x, y, 16, 17, 11, 10) && !inEll(x, y, 15.4, 16.2, 10.2, 9.3)) g[y][x] = skinD;
    if (look.hair === 9) { rect(g, 3, 16, 2, 2, skin); rect(g, 27, 16, 2, 2, skin); put(g, 2, 15, skin); put(g, 29, 15, skin); }
    const blushC = look.blushColor || '#f08a8a';
    if (look.blush === 1 || (look.blush === 0 && look.blushColor)) { rect(g, 9, 23, 3, 1, mix(skin, blushC, 0.5)); rect(g, 20, 23, 3, 1, mix(skin, blushC, 0.5)); }
    if (look.blush === 2) { rect(g, 9, 23, 3, 2, mix(skin, look.blushColor || '#ee6a6a', 0.65)); rect(g, 20, 23, 3, 2, mix(skin, look.blushColor || '#ee6a6a', 0.65)); }
    const eyeLegend = { k: INK, c: eyeC, d: mix(eyeC, '#000000', 0.4), w: '#ffffff' };
    for (const [x0, mirror] of [[9, true], [18, false]]) {
        EYE_BMP[look.eyes].forEach((row, j) => [...row].forEach((ch, i) => { const c = eyeLegend[mirror ? row[4 - i] : ch]; if (c) put(g, x0 + i, 18 + j, c); }));
        BROW_PTS[look.brows].forEach(([i, j]) => put(g, x0 + (mirror ? 4 - i : i), 16 + j, hd));
    }
    put(g, 16, 22, skinD);
    const mc = look.lipColor || '#a0544a';
    if (look.mouth === 0) dots(g, [[14, 24], [15, 25], [16, 25], [17, 25], [18, 24]], mc);
    if (look.mouth === 1) rect(g, 15, 25, 3, 1, mc);
    if (look.mouth === 2) { rect(g, 15, 24, 3, 2, '#7a2f2f'); put(g, 16, 25, '#e58f8f'); }
    if (look.mouth === 3) dots(g, [[14, 25], [15, 24], [16, 25], [17, 24], [18, 25]], mc);
    if (look.mouth === 4) rect(g, 15, 24, 2, 2, look.lipColor || '#c06a6a');
    if (look.mark === 1) dots(g, [[8, 21], [10, 22], [12, 21], [19, 21], [21, 22], [23, 21]], '#b0805e');
    if (look.mark === 2) put(g, 21, 23, '#6b3b2a');

    // 7) 前面的頭髮：頭頂、瀏海、兩側、造型
    ell(g, 16, 14, 12.4, 10.5, hc, 12);
    BANG_BMP[look.bangs].forEach((row, i) => stamp(g, 5, 13 + i, row, hc));
    for (let x = 5; x < 27; x++) if (g[15][x] === hc && look.bangs < 4) g[15][x] = hd; // 瀏海下緣的陰影
    rect(g, 10, 6, 5, 1, hl); rect(g, 11, 7, 3, 1, hl);
    const side = (w, h, extra = null) => { rect(g, 5, 13, w, h, hc); rect(g, 27 - w, 13, w, h, hc); if (extra) extra(); };
    if (look.hair === 1 || look.hair === 2) {
        const h = look.hair === 1 ? 12 : 24, y0 = look.hair === 1 ? 23 : 34;
        side(3, h);
        if (tip) for (const x of [5, 24]) rect(g, x, y0, 3, 13 + h - y0, tip);
    } else if (look.hair === 3) for (let y = 13; y < 38; y++) { const w = 3 + ((y >> 1) & 1), c = tip && y >= 35 ? tip : hc; rect(g, 5, y, w, 1, c); rect(g, 27 - w, y, w, 1, c); }
    else if (look.hair === 9) side(1, 5); else side(2, 6);
    if (look.hair === 4) rect(g, 26, 13, 3, 2, '#e86a8a');
    if (look.hair === 5) { rect(g, 2, 13, 3, 2, '#e86a8a'); rect(g, 27, 13, 3, 2, '#e86a8a'); }
    if (look.hair === 6) {
        for (let y = 22; y < 40; y++) rect(g, 6 + ((y >> 1) & 1), y, 3, 1, tip && y >= 37 ? tip : hc);
        rect(g, 6, 40, 4, 1, '#e86a8a');
    }
    if (look.hair === 7) { ell(g, 16, 4.5, 5.5, 4, hc); rect(g, 11, 8, 10, 1, '#e86a8a'); put(g, 14, 3, hl); put(g, 15, 3, hl); }
    if (look.hair === 8) for (const [x, h] of [[7, 3], [11, 4], [15, 3], [19, 4], [23, 3]]) for (let j = 0; j < h; j++) rect(g, x, 4 - j, 2, 1, hc);

    // 8) 配件
    const hg = look.headgear;
    if (hg === 1 || hg === 2) { // 眼鏡：框住兩隻眼睛。圓框眼鏡四個角削圓，框是黃銅色（只削角的話，外框描邊會把角補回來，和一般眼鏡一模一樣）
        const rim = hg === 2 ? '#a8803a' : INK;
        for (const x0 of [8, 17]) {
            rect(g, x0, 17, 7, 1, rim); rect(g, x0, 23, 7, 1, rim); rect(g, x0, 18, 1, 5, rim); rect(g, x0 + 6, 18, 1, 5, rim);
            if (hg === 2) { put(g, x0, 17, null); put(g, x0 + 6, 17, null); put(g, x0, 23, null); put(g, x0 + 6, 23, null); }
        }
        rect(g, 15, 19, 2, 1, rim);
    }
    if (hg === 3) { // 貓耳
        for (let j = 0; j < 6; j++) { rect(g, 6, 3 + j, j + 2, 1, hc); rect(g, 26 - (j + 2), 3 + j, j + 2, 1, hc); }
        dots(g, [[8, 6], [9, 7], [23, 6], [22, 7]], '#e9a6a6');
    }
    if (hg === 4) { ell(g, 16, 9, 11, 6, gc, 9); rect(g, 5, 10, 22, 2, gd); rect(g, 6, 12, 20, 1, mix(gd, '#000000', 0.2)); put(g, 16, 4, gd); }
    if (hg === 5) { ell(g, 16, 9, 12, 7, gc, 12); rect(g, 4, 10, 24, 3, gd); for (let x = 5; x < 27; x += 2) put(g, x, 11, gc); ell(g, 16, 2.5, 2.5, 1.8, tl); }
    if (hg === 6) { rect(g, 5, 9, 22, 2, gc); rect(g, 22, 6, 5, 6, gc); rect(g, 24, 8, 1, 2, gd); }
    if (hg === 7) { rect(g, 22, 7, 5, 5, '#f7d6e0'); rect(g, 23, 8, 3, 3, '#e86a8a'); put(g, 24, 9, '#f7d36b'); }
    if (hg === 8) { ell(g, 14, 7.5, 11, 4.5, gc); rect(g, 7, 10, 18, 1, gd); rect(g, 12, 2, 2, 2, gd); } // 貝雷帽：歪一邊
    if (hg === 9) { rect(g, 8, 2, 6, 6, gc); rect(g, 18, 2, 6, 6, gc); rect(g, 14, 4, 4, 3, gd); put(g, 8, 4, null); put(g, 23, 4, null); }
    // 衣櫥送的髮飾、吊飾：圖案是 16×22 時代畫的，這裡每格放大成 2×2
    HAIRPINS[look.hairpin]?.px?.forEach(([x, y, c]) => rect(g, x * 2, y * 2, 2, 2, c));
    if (look.neckwear === 1) { rect(g, 11, 26, 10, 3, tc === gc ? tl : gc); rect(g, 19, 28, 3, 6, gc === tc ? td : gd); rect(g, 11, 28, 10, 1, gd); }
    if (look.neckwear === 2) { rect(g, 13, 26, 6, 1, '#2b2830'); put(g, 16, 27, '#e0b84a'); }
    if (look.neckwear === 3) { rect(g, 13, 27, 3, 3, gc); rect(g, 17, 27, 3, 3, gc); rect(g, 16, 28, 1, 1, gd); }
    if (look.neckwear === 4) { const tie = gc === tc ? gd : gc; rect(g, 15, 27, 2, 1, gd); rect(g, 15, 28, 2, 6, tie); put(g, 14, 33, tie); put(g, 17, 33, tie); put(g, 15, 34, tie); }
    if (look.bag === 1) { rect(g, 11, 28, 2, 8, '#6b4a2f'); rect(g, 19, 28, 2, 8, '#6b4a2f'); rect(g, 24, 29, 3, 9, '#8a5a3a'); }
    if (look.bag === 2) { for (let i = 0; i < 9; i++) put(g, 21 - i, 28 + i, '#6b4a2f'); rect(g, 6, 34, 6, 5, '#8a5a3a'); rect(g, 6, 34, 6, 1, '#6b4a2f'); }
    if (look.bag === 3) { rect(g, 4, 37, 6, 5, '#c9b48f'); rect(g, 5, 35, 1, 2, '#6b4a2f'); rect(g, 8, 35, 1, 2, '#6b4a2f'); rect(g, 5, 35, 4, 1, '#6b4a2f'); }
    if (CHARMS[look.charm]?.px) { rect(g, 26, 30, 2, 4, '#c9c0b0'); CHARMS[look.charm].px.forEach(([x, y, c]) => rect(g, x * 2, y * 2, 2, 2, c)); }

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

// scale：1 = 32×44 個螢幕像素；flip：朝左
export const spriteHtml = (look, { scale = 1, flip = false, cls = '' } = {}) =>
    `<span class="dt-sprite${flip ? ' flip' : ''}${cls ? ' ' + cls : ''}" style="--sp:${scale};background-image:${spriteUrl(look)}"></span>`;
