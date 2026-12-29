// 3D 預覽：每一種商品用哪一種外形與材質。外形取自 2D 的輪廓（canvas-render 的 outlineOf），再擠出厚度。
// 純資料，不碰瀏覽器，方便測試；新增商品種類時，測試會要求在這裡也加上。

// 側面與背面的材質（也是展示台「材質」的底材庫，name 是按鈕上的名稱）。color 為 null 表示用設計稿的底色（布品）；clear 表示正面再上一層亮膜。
// 前八種是商品登記用的；後六種（皮革、橡膠、玻璃、玫瑰金、銀、珍珠）只給展示台換著看，沒有商品登記它們
export const MATERIALS = {
    paper: { name: '紙', color: '#f4efe4', rough: 0.9, metal: 0 },
    plastic: { name: '塑膠', color: '#f3f1ec', rough: 0.4, metal: 0, clear: true },
    acrylic: { name: '亞克力', color: '#d4e8f3', rough: 0.1, metal: 0, clear: true, opacity: 0.82 },
    metal: { name: '不鏽鋼', color: '#c6ccd4', rough: 0.28, metal: 1, clear: true },
    gold: { name: '金', color: '#d9b04a', rough: 0.3, metal: 1, clear: true },
    ceramic: { name: '陶瓷', color: '#f1ede4', rough: 0.3, metal: 0, clear: true },
    wood: { name: '木', color: '#d9b98a', rough: 0.8, metal: 0 },
    cloth: { name: '布', color: null, rough: 1, metal: 0 },
    leather: { name: '皮革', color: '#8a5a3c', rough: 0.55, metal: 0 },
    rubber: { name: '橡膠', color: '#2f3135', rough: 0.95, metal: 0 },
    glass: { name: '玻璃', color: '#dff1f5', rough: 0.03, metal: 0, clear: true, opacity: 0.55 },
    copper: { name: '玫瑰金', color: '#d99a85', rough: 0.3, metal: 1, clear: true },
    silver: { name: '銀', color: '#e6e8ec', rough: 0.18, metal: 1, clear: true },
    pearl: { name: '珍珠', color: '#f6efe8', rough: 0.22, metal: 0.35, clear: true }
};

// 板狀：輪廓擠出 depth 的厚度（單位是最長邊的比例）。base 是立牌的底座
const PLATES = [
    ['metal', 0.05, ['badge', 'badge_square', 'badge_heart', 'badge_star', 'badge_flower', 'badge_hex', 'badge_cat', 'badge_bear', 'badge_bunny']],
    ['gold', 0.04, ['pin']],
    ['acrylic', 0.04, ['standee'], { base: 'disc' }],
    ['acrylic', 0.05, ['lightstand'], { base: 'box' }],
    ['acrylic', 0.3, ['block']],
    ['acrylic', 0.025, ['acrylic_card', 'luggagetag']],
    ['acrylic', 0.035, ['keychain', 'charm_heart', 'charm_star', 'charm_round']],
    ['acrylic', 0.035, ['diecut_charm']],
    ['acrylic', 0.04, ['diecut_stand'], { base: 'disc' }],
    ['paper', 0.012, ['diecut_sticker']],
    ['cloth', 0.08, ['omamori']],
    ['wood', 0.04, ['ema', 'coaster']],
    ['metal', 0.02, ['dogtag']],
    ['paper', 0.012, ['poster', 'postcard', 'envelope', 'ticket', 'bookmark', 'card', 'photocard', 'sticker', 'sticky', 'calendar', 'polaroid', 'polaroid_free', 'polaroid_collage', 'polaroid_4', 'photostrip', 'photostrip_2', 'photostrip_3', 'fan']],
    ['paper', 0.02, ['shikishi', 'clearfile', 'zine']],
    ['paper', 0.03, ['puzzle']],
    ['paper', 0.07, ['notebook', 'setting_book', 'art_book']],
    ['paper', 0.1, ['paperbag']],
    ['plastic', 0.04, ['magnet', 'phonecase']],
    ['plastic', 0.18, ['keycap']],
    ['ceramic', 0.05, ['plate']],
    ['metal', 0.04, ['mirror']],
    ['wood', 0.07, ['frame']],
    ['metal', 0.22, ['tin']],
    ['cloth', 0.02, ['umbrella', 'mousepad', 'deskmat', 'blanket']],
    ['cloth', 0.04, ['tote', 'tshirt']],
    ['cloth', 0.025, ['towel']],
    ['cloth', 0.01, ['bandana']],
    ['cloth', 0.08, ['bag']],
    ['cloth', 0.1, ['pouch', 'drawstring', 'pencilcase']],
    ['cloth', 0.2, ['cushion']]
];

// 圓柱：印刷範圍（商品的 art）捲在圓柱正面，其餘是 wrap 的顏色。lid 是蓋子，handle 是把手
const CYLINDERS = {
    mug: { material: 'ceramic', wrap: '#f1ede4', handle: true },
    tumbler: { material: 'metal', wrap: '#dfe3e8', lid: { color: '#2f3238', h: 0.14, over: true } },
    candle: { material: 'ceramic', wrap: '#f3ecdc', lid: { color: '#d9b04a', h: 0.14, metal: true } }
};

// 立體實物（公仔、絨毛玩偶、扭蛋、亞克力立方）：外形不是從 2D 輪廓擠出來，而是 three-solid.js 用球、圓柱、方塊這些基本形狀組起來。
// 設計稿的底色 bg 就是主色（main：名稱與預設色），圖層印在「臉」（印刷範圍）上；其他部位寫在 parts：
// { key, label, def } 是顏色，多了 choices（[id, 名稱]…）的是款式。face 是臉貼在球面上的位置（el 仰角、half 半個張角，單位是度；
// 亞克力立方沒有，它是浮在方塊中間的一張插片）。要改部位，這裡、canvas-solid.js（2D 正面圖）與 three-solid.js（3D）要一起改。
const SOLIDS = {
    figure: {
        main: { label: '膚色', def: '#fbe3d0' }, face: { el: -6, half: 46 },
        parts: [
            { key: 'hair', label: '髮色', def: '#5b4636' }, { key: 'outfit', label: '衣服', def: '#8fb8de' }, { key: 'base', label: '底座', def: '#f2e4cf' },
            { key: 'style', label: '髮型', def: 'cap', choices: [['cap', '短髮'], ['twin', '雙馬尾'], ['bun', '包包頭']] }
        ]
    },
    plush: {
        main: { label: '毛色', def: '#f1d6b8' }, face: { el: -6, half: 44 },
        parts: [
            { key: 'inner', label: '耳朵內側', def: '#f2b5b5' }, { key: 'belly', label: '肚皮', def: '#fff3df' }, { key: 'paw', label: '手腳', def: '#d9a679' },
            { key: 'style', label: '耳朵', def: 'bear', choices: [['bear', '熊耳'], ['cat', '貓耳'], ['bunny', '兔耳']] }
        ]
    },
    capsule: {
        main: { label: '下半殼', def: '#ffd0dc' }, face: { el: -33, half: 24 },
        parts: [{ key: 'top', label: '上半殼', def: '#bfe3f5' }, { key: 'ring', label: '接縫與底座', def: '#f6f2ea' }, { key: 'prize', label: '裡面的小東西', def: '#ffd34f' }]
    },
    acrylic_cube: {
        main: { label: '插片底色', def: '#fff8f0' }, face: null,
        parts: [{ key: 'tint', label: '方塊的顏色', def: '#cfe8f7' }, { key: 'base', label: '燈座', def: '#2f2f36' }]
    },
    // 棉花娃娃：不是用基本形狀組的，而是把使用者上傳的 Q 版圖去背後的輪廓吹氣鼓起來（cutout.js、inflate.js、three-doll.js）。
    // 主色 bg 是背面的布色；整張版面都能印，沒畫東西的地方是透明的，畫出來的輪廓就是娃娃的外形；cutout 為真：編輯器上傳的圖片一開始放大到幾乎填滿版面
    cotton_doll: {
        main: { label: '背面布色', def: '#f6e8d8' }, face: null, cutout: true,
        parts: [{ key: 'style', label: '背面', def: 'plain', choices: [['plain', '純色背面'], ['print', '背面也印圖（鏡像）']] }]
    },
    // 音樂周邊（CD、黑膠、卡帶）：disc 為真表示背面印專輯的曲目表（設計稿的 disc，見 disc-core.js），back 是背面那一面的寬高比（寬 ÷ 高）。
    // 主色 bg 是正面封面（標籤）的底色，背面也用它；圖層印在封面（卡帶是標籤）上，所以沒有 face
    cd: {
        main: { label: '封面底色', def: '#fff8f0' }, face: null, disc: true, back: 1.14,
        parts: [{ key: 'box', label: '盒子', def: '#d9eef7' }, { key: 'spine', label: '書脊', def: '#2f2f36' }, { key: 'disc', label: '光碟', def: '#e3e6ee' }]
    },
    vinyl: {
        main: { label: '封套底色', def: '#fff3e0' }, face: null, disc: true, back: 1,
        parts: [
            { key: 'record', label: '唱片顏色', def: '#1d1d22' }, { key: 'label', label: '唱片標籤', def: '#e8b4a0' },
            { key: 'style', label: '唱片位置', def: 'out', choices: [['out', '抽出一半'], ['in', '收在封套裡']] }
        ]
    },
    cassette: {
        main: { label: '標籤底色', def: '#fff3d6' }, face: null, disc: true, back: 1.57,
        parts: [{ key: 'shell', label: '外殼', def: '#f2b5b5' }, { key: 'style', label: '外殼質感', def: 'solid', choices: [['solid', '不透明'], ['clear', '透明']] }]
    }
};

const FORMS = {};
for (const [material, depth, kinds, extra] of PLATES) for (const k of kinds) FORMS[k] = { type: 'plate', material, depth, ...extra };
for (const [k, f] of Object.entries(CYLINDERS)) FORMS[k] = { type: 'cylinder', ...f };
for (const [k, f] of Object.entries(SOLIDS)) FORMS[k] = { type: 'solid', ...f };

export const hasForm = kind => kind in FORMS;
// 沒有登記的種類（不該發生，測試會擋）退回薄薄的紙片，跟 2D 畫不出來時退回卡貼一樣
export const formOf = kind => FORMS[kind] || { type: 'plate', material: 'paper', depth: 0.012 };
export const formKinds = () => Object.keys(FORMS);

// ───── 真實尺寸與掛件（展示台的「擺放與尺寸」）─────
// [最長邊（毫米，量商品整體，含底座與把手）, 厚度（毫米，只有板狀商品；圓柱與立體實物的厚度直接從 3D 模型量）, 商品…]。
// 常見規格的估計，不是哪一家廠商的規格。新增商品時，測試會要求在這裡也加上
const SIZE_ROWS = [
    [58, 5, ['badge', 'badge_square', 'badge_heart', 'badge_star', 'badge_flower', 'badge_hex', 'badge_cat', 'badge_bear', 'badge_bunny']],
    [30, 2, ['pin']], [150, 3, ['standee']], [180, 5, ['lightstand']], [70, 25, ['block']],
    [86, 2, ['acrylic_card']], [100, 2, ['luggagetag']], [60, 3, ['keychain']], [50, 3, ['charm_heart', 'charm_star', 'charm_round']],
    [60, 3, ['diecut_charm']], [150, 3, ['diecut_stand']], [80, 0.2, ['diecut_sticker']],
    [90, 10, ['omamori']], [130, 5, ['ema']], [50, 1.5, ['dogtag']],
    [273, 2, ['shikishi']], [594, 0.2, ['poster']], [148, 0.3, ['postcard']], [162, 1, ['envelope']], [180, 0.3, ['ticket']], [150, 0.5, ['bookmark']],
    [86, 0.3, ['card']], [89, 0.3, ['photocard']], [80, 0.2, ['sticker']], [76, 5, ['sticky']], [297, 6, ['calendar']],
    [320, 80, ['paperbag']], [210, 12, ['notebook']], [310, 2, ['clearfile']],
    [108, 0.6, ['polaroid', 'polaroid_free', 'polaroid_collage', 'polaroid_4']], [150, 0.3, ['photostrip', 'photostrip_2', 'photostrip_3']],
    [240, 1, ['fan']], [300, 3, ['puzzle']],
    [100, 4, ['coaster']], [200, 20, ['plate']], [60, 5, ['magnet']], [70, 8, ['mirror']], [20, 12, ['keycap']], [600, 5, ['umbrella']],
    [240, 3, ['mousepad']], [800, 3, ['deskmat']], [100, 25, ['tin']], [210, 20, ['frame']], [160, 8, ['phonecase']],
    [400, 3, ['tote']], [300, 90, ['bag']], [120, 20, ['pouch']], [280, 30, ['drawstring']], [200, 40, ['pencilcase']],
    [1500, 5, ['blanket']], [700, 4, ['tshirt']], [750, 3, ['towel']], [550, 1, ['bandana']], [450, 120, ['cushion']],
    [110, null, ['mug']], [250, null, ['tumbler']], [90, null, ['candle']],
    [150, null, ['figure']], [200, null, ['plush']], [65, null, ['capsule']], [60, null, ['acrylic_cube']], [200, null, ['cotton_doll']], [142, null, ['cd']], [315, null, ['vinyl']], [108, null, ['cassette']],
    [285, 18, ['setting_book']], [260, 16, ['art_book']], [210, 4, ['zine']]
];
const SIZES = {};
for (const [long, thick, kinds] of SIZE_ROWS) for (const k of kinds) SIZES[k] = { long, thick };
// 沒登記的種類（測試會擋）當 10 公分、不知道厚度
export const sizeMm = kind => SIZES[kind] || { long: 100, thick: null };

// 能不能掛起來（鑰匙圈、鏈條…）：小的（最長邊 20 公分內）、薄的、沒有底座的板狀商品，加上扭蛋與絨毛玩偶（本來就常做成吊飾）
export function hangable(kind) {
    const f = FORMS[kind];
    if (f?.type === 'plate') return !f.base && f.depth <= 0.1 && sizeMm(kind).long <= 200;
    return kind === 'capsule' || kind === 'plush';
}

// 能不能包裝（台紙＋透明袋）：掛得起來的板狀小物
export const packable = kind => formOf(kind).type === 'plate' && hangable(kind);

// ───── 立體實物的部位 ─────
const HEX = /^#[0-9a-f]{6}$/i;
export const isSolid = kind => FORMS[kind]?.type === 'solid';
export const solidOf = kind => (isSolid(kind) ? FORMS[kind] : null);
export const mainOf = kind => solidOf(kind)?.main.def ?? null;
export const isDisc = kind => !!solidOf(kind)?.disc; // 音樂周邊：背面有曲目表
export const backAspectOf = kind => solidOf(kind)?.back ?? null;

// 把來路不明的 parts 整理成這一種商品該有的部位：沒有的用預設、顏色要是 #rrggbb、款式要在選項裡；不是立體商品回傳 null
export function normalizeParts(kind, raw) {
    const s = solidOf(kind);
    if (!s) return null;
    return Object.fromEntries(s.parts.map(p => {
        const v = raw?.[p.key];
        return [p.key, p.choices ? (p.choices.some(([id]) => id === v) ? v : p.def) : (HEX.test(String(v)) ? String(v).toLowerCase() : p.def)];
    }));
}
export const partsOf = design => normalizeParts(design.kind, design.parts);

// 顏色大致叫什麼（只給 AI 看個大概，不求精準）
export function colorName(hex) {
    const n = parseInt(String(hex).slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    if (l < 0.16) return '黑';
    if (l > 0.94) return '白';
    if (s < 0.14) return l < 0.35 ? '深灰' : l > 0.75 ? '淺灰' : '灰';
    const h = ((((max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60) % 360) + 360) % 360;
    const base = h < 15 || h >= 345 ? '紅' : h < 40 ? '橘' : h < 65 ? '黃' : h < 165 ? '綠' : h < 200 ? '青' : h < 255 ? '藍' : h < 290 ? '紫' : '粉紅';
    if (base === '粉紅') return l > 0.6 ? '粉紅' : '紫紅';
    if (base === '紅' && l > 0.7) return '粉紅';
    if (base === '橘' && l < 0.45) return (l < 0.3 ? '深' : '') + '棕';
    return (l > 0.78 ? '淺' : l < 0.3 ? '深' : '') + base;
}

// 給記憶或 AI 看的：主色與各部位（顏色用名稱，款式用選項名稱），例如「膚色淺橘、髮色深棕、衣服藍、底座淺橘、雙馬尾」；不是立體商品回傳空字串
export function partsText(design) {
    const s = solidOf(design.kind), p = partsOf(design);
    if (!s) return '';
    return [`${s.main.label}${colorName(HEX.test(String(design.bg)) ? design.bg : s.main.def)}`,
        ...s.parts.map(x => (x.choices ? x.choices.find(([id]) => id === p[x.key])[1] : `${x.label}${colorName(p[x.key])}`))].join('、');
}
