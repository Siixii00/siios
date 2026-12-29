// 谷子圖鑑的共用資料與定價：種類、工藝、稀有度、角色零用錢（角色訂製自己設計的谷子才會花）。
// 全是純資料與純函式（不碰瀏覽器與資料庫），方便測試。調查依據見 docs/GUZI_RESEARCH.md。

// 圖鑑原有的分類（谷子的種類會對應到其中一個）
export const CATEGORIES = ['徽章', '立牌', '海報', '吊卡', '其他'];

// 編輯器裡商品按鈕的分組（跟圖鑑的 category 分開：category 是收藏的分類，group 只是選商品時分組方便找）
export const KIND_GROUPS = ['徽章', '立牌吊飾', '紙品', '書籍', '拍立得', '生活雜貨', '布品包袋', '立體實物', '音樂周邊'];
// 新的設計能不能選這個種類：舊款（legacy）只有已經是這個種類的設計稿還看得到（才知道自己在哪、也才能切走）
export const selectable = (id, current = '') => !KINDS[id].legacy || id === current;

// 種類：base 是一般工藝、常見款的單價（$）；group 是編輯器裡的分組
export const KINDS = {
    badge: { name: '吧唧', category: '徽章', base: 20, group: '徽章', icon: '🔘' },
    badge_square: { name: '方形吧唧', category: '徽章', base: 22, group: '徽章', icon: '🟦' },
    badge_heart: { name: '愛心吧唧', category: '徽章', base: 24, group: '徽章', icon: '💗' },
    badge_star: { name: '星形吧唧', category: '徽章', base: 24, group: '徽章', icon: '⭐' },
    badge_flower: { name: '花邊吧唧', category: '徽章', base: 24, group: '徽章', icon: '🌸' },
    pin: { name: '琺瑯徽章', category: '徽章', base: 60, group: '徽章', icon: '🛡️' },
    badge_hex: { name: '六角吧唧', category: '徽章', base: 22, group: '徽章', icon: '🔶' },
    badge_cat: { name: '貓咪吧唧', category: '徽章', base: 26, group: '徽章', icon: '🐱' },
    badge_bear: { name: '熊熊吧唧', category: '徽章', base: 24, group: '徽章', icon: '🐻' },
    badge_bunny: { name: '兔耳吧唧', category: '徽章', base: 26, group: '徽章', icon: '🐰' },
    standee: { name: '立牌', category: '立牌', base: 45, group: '立牌吊飾', icon: '🧍' },
    lightstand: { name: '燈牌', category: '立牌', base: 85, group: '立牌吊飾', icon: '💡' },
    block: { name: '亞克力磚', category: '立牌', base: 48, group: '立牌吊飾', icon: '🧊' },
    acrylic_card: { name: '透卡', category: '其他', base: 26, group: '立牌吊飾', icon: '💎' },
    keychain: { name: '掛件', category: '吊卡', base: 28, group: '立牌吊飾', icon: '🔗' },
    diecut_charm: { name: '異形掛件', category: '吊卡', base: 35, group: '立牌吊飾', icon: '✂️' },
    diecut_stand: { name: '異形立牌', category: '立牌', base: 52, group: '立牌吊飾', icon: '🕴️' },
    charm_heart: { name: '愛心吊飾', category: '吊卡', base: 30, group: '立牌吊飾', icon: '💕' },
    charm_star: { name: '星形吊飾', category: '吊卡', base: 30, group: '立牌吊飾', icon: '🌟' },
    charm_round: { name: '圓形吊飾', category: '吊卡', base: 28, group: '立牌吊飾', icon: '🔵' },
    luggagetag: { name: '行李吊牌', category: '吊卡', base: 24, group: '立牌吊飾', icon: '🧳' },
    omamori: { name: '御守', category: '吊卡', base: 38, group: '立牌吊飾', icon: '⛩️' },
    ema: { name: '繪馬', category: '吊卡', base: 42, group: '立牌吊飾', icon: '🐴' },
    dogtag: { name: '金屬名牌', category: '吊卡', base: 36, group: '立牌吊飾', icon: '🪪' },
    shikishi: { name: '色紙', category: '海報', base: 38, group: '紙品', icon: '🖼️' },
    poster: { name: '海報', category: '海報', base: 32, group: '紙品', icon: '📜' },
    postcard: { name: '明信片', category: '海報', base: 15, group: '紙品', icon: '✉️' },
    envelope: { name: '信封', category: '其他', base: 8, group: '紙品', icon: '💌' },
    ticket: { name: '票券', category: '其他', base: 14, group: '紙品', icon: '🎫' },
    bookmark: { name: '書籤', category: '海報', base: 12, group: '紙品', icon: '🔖' },
    card: { name: '卡貼', category: '其他', base: 12, group: '紙品', icon: '🃏' },
    photocard: { name: '小卡', category: '其他', base: 16, group: '紙品', icon: '🎴' },
    sticker: { name: '貼紙', category: '其他', base: 10, group: '紙品', icon: '🏷️' },
    diecut_sticker: { name: '異形貼紙', category: '其他', base: 12, group: '紙品', icon: '💠' },
    sticky: { name: '便利貼', category: '其他', base: 14, group: '紙品', icon: '📝' },
    calendar: { name: '月曆', category: '海報', base: 45, group: '紙品', icon: '📅' },
    paperbag: { name: '紙袋', category: '其他', base: 18, group: '紙品', icon: '🎁' },
    notebook: { name: '筆記本', category: '其他', base: 50, group: '紙品', icon: '📓' },
    clearfile: { name: '資料夾', category: '其他', base: 40, group: '紙品', icon: '📁' },
    polaroid: { name: '拍立得', category: '其他', base: 14, group: '拍立得', icon: '📷' },
    polaroid_free: { name: '滿版拍立得', category: '其他', base: 16, group: '拍立得', icon: '📸' },
    polaroid_collage: { name: '拼貼拍立得', category: '其他', base: 16, group: '拍立得', icon: '🗂️' },
    polaroid_4: { name: '四格拍立得', category: '其他', base: 18, group: '拍立得', icon: '🔲' },
    photostrip: { name: '拍貼機四格', category: '其他', base: 16, group: '拍立得', icon: '🎞️' },
    photostrip_2: { name: '拍貼機二格', category: '其他', base: 14, group: '拍立得', icon: '📽️' },
    photostrip_3: { name: '拍貼機三格', category: '其他', base: 15, group: '拍立得', icon: '🎬' },
    mug: { name: '馬克杯', category: '其他', base: 60, group: '生活雜貨', icon: '☕' },
    tumbler: { name: '保溫瓶', category: '其他', base: 85, group: '生活雜貨', icon: '🥤' },
    coaster: { name: '杯墊', category: '其他', base: 26, group: '生活雜貨', icon: '🪵' },
    plate: { name: '盤子', category: '其他', base: 52, group: '生活雜貨', icon: '🍽️' },
    magnet: { name: '冰箱貼', category: '其他', base: 22, group: '生活雜貨', icon: '🧲' },
    mirror: { name: '小圓鏡', category: '其他', base: 45, group: '生活雜貨', icon: '🪞' },
    keycap: { name: '鍵帽', category: '其他', base: 48, group: '生活雜貨', icon: '⌨️' },
    umbrella: { name: '雨傘', category: '其他', base: 98, group: '生活雜貨', icon: '☂️' },
    candle: { name: '香氛蠟燭', category: '其他', base: 68, group: '生活雜貨', icon: '🕯️' },
    mousepad: { name: '滑鼠墊', category: '其他', base: 55, group: '生活雜貨', icon: '🖱️' },
    deskmat: { name: '桌墊', category: '其他', base: 110, group: '生活雜貨', icon: '🗒️' },
    tin: { name: '鐵盒', category: '其他', base: 58, group: '生活雜貨', icon: '📦' },
    puzzle: { name: '拼圖', category: '其他', base: 62, group: '生活雜貨', icon: '🧩' },
    frame: { name: '畫框', category: '其他', base: 78, group: '生活雜貨', icon: '🏞️' },
    fan: { name: '應援扇', category: '其他', base: 55, group: '生活雜貨', icon: '🎐' },
    phonecase: { name: '手機殼', category: '其他', base: 65, group: '生活雜貨', icon: '📱' },
    tote: { name: '帆布袋', category: '其他', base: 70, group: '布品包袋', icon: '🛍️' },
    bag: { name: '痛包', category: '其他', base: 120, group: '布品包袋', icon: '👜' },
    pouch: { name: '零錢包', category: '其他', base: 68, group: '布品包袋', icon: '👝' },
    drawstring: { name: '束口袋', category: '其他', base: 48, group: '布品包袋', icon: '🎒' },
    pencilcase: { name: '筆袋', category: '其他', base: 46, group: '布品包袋', icon: '✏️' },
    blanket: { name: '毛毯', category: '其他', base: 120, group: '布品包袋', icon: '🧶' },
    tshirt: { name: 'T恤', category: '其他', base: 130, group: '布品包袋', icon: '👕' },
    towel: { name: '毛巾', category: '其他', base: 58, group: '布品包袋', icon: '🛁' },
    bandana: { name: '方巾', category: '其他', base: 40, group: '布品包袋', icon: '🧣' },
    cushion: { name: '抱枕', category: '其他', base: 95, group: '布品包袋', icon: '🛋️' },
    figure: { name: '公仔', category: '其他', base: 150, group: '立體實物', icon: '🪆', legacy: true }, // legacy：被棉花娃娃取代，新的設計與 AI 不再選它；已經存下來的還是照樣顯示與 3D
    plush: { name: '絨毛玩偶', category: '其他', base: 110, group: '立體實物', icon: '🧸', legacy: true },
    capsule: { name: '扭蛋', category: '其他', base: 45, group: '立體實物', icon: '🥚' },
    acrylic_cube: { name: '亞克力立方', category: '其他', base: 85, group: '立體實物', icon: '💠' },
    cotton_doll: { name: '棉花娃娃', category: '其他', base: 120, group: '立體實物', icon: '🐻' },
    cd: { name: 'CD', category: '其他', base: 80, group: '音樂周邊', icon: '💿' },
    vinyl: { name: '黑膠唱片', category: '其他', base: 180, group: '音樂周邊', icon: '📀' },
    cassette: { name: '卡帶', category: '其他', base: 70, group: '音樂周邊', icon: '📼' },
    setting_book: { name: '設定集', category: '其他', base: 88, group: '書籍', icon: '📘' },
    art_book: { name: '畫集', category: '其他', base: 96, group: '書籍', icon: '📖' },
    zine: { name: '同人誌', category: '其他', base: 40, group: '書籍', icon: '📒' }
};

// 工藝：同一張圖換工藝就是另一個「款」，價格倍率越高越有質感
export const FINISHES = {
    plain: { name: '一般', mult: 1 },
    glitter: { name: '閃粉', mult: 1.4 },
    laser: { name: '鐳射', mult: 1.6 },
    emboss: { name: '燙色', mult: 2 },
    glow: { name: '夜光', mult: 2.2 },
    holo: { name: '雙閃', mult: 2.6 }
};

// 稀有度：常見／稀有靠工藝與貨架；限定靠數量（賣完就沒了）；隱藏款只在抽賞裡抽得到
export const RARITIES = {
    common: { name: '常見', mark: 'N', mult: 1 },
    rare: { name: '稀有', mark: 'R', mult: 1.8 },
    limited: { name: '限定', mark: 'LTD', mult: 3 },
    hidden: { name: '隱藏', mark: 'SECRET', mult: 5 }
};
export const RARITY_ORDER = ['common', 'rare', 'limited', 'hidden'];
export const rarityRank = id => Math.max(0, RARITY_ORDER.indexOf(id));

// 定價：種類基本價 × 工藝倍率 × 稀有度倍率；100 以上取到 5 的倍數，看起來比較像標價
export function priceOf(kind, finish = 'plain', rarity = 'common') {
    const k = KINDS[kind], f = FINISHES[finish], r = RARITIES[rarity];
    if (!k || !f || !r) return 0;
    const raw = k.base * f.mult * r.mult;
    return raw >= 100 ? Math.round(raw / 5) * 5 : Math.round(raw);
}

// ───── 角色零用錢（虛擬，不動使用者的錢包）─────
export const DEFAULT_WEEKLY = 150;
export const WEEKLY_RANGE = [60, 400];
export const ALLOWANCE_CAP_WEEKS = 4; // 最多存 4 週的額度，免得久沒來逛就有一大筆
const WEEK_MS = 7 * 86400000;

export const clampWeekly = v => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(WEEKLY_RANGE[1], Math.max(WEEKLY_RANGE[0], n)) : DEFAULT_WEEKLY; };

// 補發零用錢：第一次先給 1 週；之後每過滿 1 週補 1 週，餘額封頂。回傳新的角色狀態（不改原物件）
export function tickAllowance(state, now = Date.now(), weekly = DEFAULT_WEEKLY) {
    const s = { balance: 0, tickAt: null, ...state };
    const cap = weekly * ALLOWANCE_CAP_WEEKS;
    if (s.tickAt === null || s.tickAt === undefined) return { ...s, balance: Math.min(cap, weekly), tickAt: now };
    const weeks = Math.floor((now - s.tickAt) / WEEK_MS);
    if (weeks <= 0) return s;
    return { ...s, balance: Math.min(cap, s.balance + weeks * weekly), tickAt: s.tickAt + weeks * WEEK_MS };
}

// 扣款：餘額不足回傳 null（不扣），否則回傳新狀態
export function spendAllowance(state, amount) {
    const n = Math.round(Number(amount));
    if (!(n > 0) || n > (state?.balance || 0)) return null;
    return { ...state, balance: state.balance - n };
}
