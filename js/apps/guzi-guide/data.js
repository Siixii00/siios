// 谷子圖鑑的共用資料與定價：種類、工藝、稀有度、角色零用錢（角色訂製自己設計的谷子才會花）。
// 全是純資料與純函式（不碰瀏覽器與資料庫），方便測試。調查依據見 docs/GUZI_RESEARCH.md。

// 圖鑑原有的分類（谷子的種類會對應到其中一個）
export const CATEGORIES = ['徽章', '立牌', '海報', '吊卡', '其他'];

// 種類：base 是一般工藝、常見款的單價（$）
export const KINDS = {
    badge: { name: '吧唧', category: '徽章', base: 20, icon: '🔘' },
    badge_square: { name: '方形吧唧', category: '徽章', base: 22, icon: '🟦' },
    badge_heart: { name: '愛心吧唧', category: '徽章', base: 24, icon: '💗' },
    badge_star: { name: '星形吧唧', category: '徽章', base: 24, icon: '⭐' },
    badge_flower: { name: '花邊吧唧', category: '徽章', base: 24, icon: '🌸' },
    pin: { name: '琺瑯徽章', category: '徽章', base: 60, icon: '🛡️' },
    standee: { name: '立牌', category: '立牌', base: 45, icon: '🧍' },
    block: { name: '亞克力磚', category: '立牌', base: 48, icon: '🧊' },
    keychain: { name: '掛件', category: '吊卡', base: 28, icon: '🔗' },
    shikishi: { name: '色紙', category: '海報', base: 38, icon: '🖼️' },
    card: { name: '卡貼', category: '其他', base: 12, icon: '🃏' },
    polaroid: { name: '拍立得', category: '其他', base: 14, icon: '📷' },
    polaroid_free: { name: '滿版拍立得', category: '其他', base: 16, icon: '📸' },
    polaroid_collage: { name: '拼貼拍立得', category: '其他', base: 16, icon: '🗂️' },
    polaroid_4: { name: '四格拍立得', category: '其他', base: 18, icon: '🔲' },
    photostrip: { name: '拍貼機四格', category: '其他', base: 16, icon: '🎞️' },
    fan: { name: '應援扇', category: '其他', base: 55, icon: '🎐' },
    mug: { name: '馬克杯', category: '其他', base: 60, icon: '☕' },
    tote: { name: '帆布袋', category: '其他', base: 70, icon: '🛍️' },
    phonecase: { name: '手機殼', category: '其他', base: 65, icon: '📱' },
    bag: { name: '痛包', category: '其他', base: 120, icon: '👜' }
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
