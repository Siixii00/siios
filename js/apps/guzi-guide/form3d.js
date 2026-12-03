// 3D 預覽：每一種商品用哪一種外形與材質。外形取自 2D 的輪廓（canvas-render 的 outlineOf），再擠出厚度。
// 純資料，不碰瀏覽器，方便測試；新增商品種類時，測試會要求在這裡也加上。

// 側面與背面的材質。color 為 null 表示用設計稿的底色（布品）；clear 表示正面再上一層亮膜
export const MATERIALS = {
    paper: { color: '#f4efe4', rough: 0.9, metal: 0 },
    plastic: { color: '#f3f1ec', rough: 0.4, metal: 0, clear: true },
    acrylic: { color: '#d4e8f3', rough: 0.1, metal: 0, clear: true, opacity: 0.82 },
    metal: { color: '#c6ccd4', rough: 0.28, metal: 1, clear: true },
    gold: { color: '#d9b04a', rough: 0.3, metal: 1, clear: true },
    ceramic: { color: '#f1ede4', rough: 0.3, metal: 0, clear: true },
    wood: { color: '#d9b98a', rough: 0.8, metal: 0 },
    cloth: { color: null, rough: 1, metal: 0 }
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
    ['cloth', 0.08, ['omamori']],
    ['wood', 0.04, ['ema', 'coaster']],
    ['metal', 0.02, ['dogtag']],
    ['paper', 0.012, ['poster', 'postcard', 'envelope', 'ticket', 'bookmark', 'card', 'photocard', 'sticker', 'sticky', 'calendar', 'polaroid', 'polaroid_free', 'polaroid_collage', 'polaroid_4', 'photostrip', 'photostrip_2', 'photostrip_3', 'fan']],
    ['paper', 0.02, ['shikishi', 'clearfile']],
    ['paper', 0.03, ['puzzle']],
    ['paper', 0.07, ['notebook']],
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

const FORMS = {};
for (const [material, depth, kinds, extra] of PLATES) for (const k of kinds) FORMS[k] = { type: 'plate', material, depth, ...extra };
for (const [k, f] of Object.entries(CYLINDERS)) FORMS[k] = { type: 'cylinder', ...f };

export const hasForm = kind => kind in FORMS;
// 沒有登記的種類（不該發生，測試會擋）退回薄薄的紙片，跟 2D 畫不出來時退回卡貼一樣
export const formOf = kind => FORMS[kind] || { type: 'plate', material: 'paper', depth: 0.012 };
export const formKinds = () => Object.keys(FORMS);
