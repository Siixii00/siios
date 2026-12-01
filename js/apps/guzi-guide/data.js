// 谷子圖鑑的共用資料與定價：種類、工藝、稀有度、商品目錄、每週貨架、角色零用錢。
// 全是純資料與純函式（不碰瀏覽器與資料庫），方便測試。調查依據見 docs/GUZI_RESEARCH.md。
// 所有名稱與圖樣都是原創，不使用任何真實 IP。
import { hashString, seededRng } from '../../core/seeded.js';

// 圖鑑原有的分類（商店的種類會對應到其中一個）
export const CATEGORIES = ['徽章', '立牌', '海報', '吊卡', '其他'];

// 種類：base 是一般工藝、常見款的單價（$）
export const KINDS = {
    badge: { name: '吧唧', category: '徽章', base: 20, icon: '🔘' },
    standee: { name: '立牌', category: '立牌', base: 45, icon: '🧍' },
    keychain: { name: '掛件', category: '吊卡', base: 28, icon: '🔗' },
    shikishi: { name: '色紙', category: '海報', base: 38, icon: '🖼️' },
    card: { name: '卡貼', category: '其他', base: 12, icon: '🃏' },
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

// 系列：每個系列有自己的主題與一組小圖樣（emoji）
export const SERIES = [
    { id: 'moon', name: '月白茶會', motifs: ['月兔', '茶壺', '團子', '燈籠'], colors: ['#fdf6e3', '#f4d9a6'] },
    { id: 'cloud', name: '雲朵郵局', motifs: ['雲貓', '信封', '郵差鳥', '雨傘'], colors: ['#e8f1f8', '#b9d4ea'] },
    { id: 'sea', name: '深海書店', motifs: ['小鯨', '水母', '書蟲', '海星'], colors: ['#e3f0ee', '#9cc9c1'] },
    { id: 'star', name: '星屑旅行社', motifs: ['流星', '列車', '行李貓', '指南針'], colors: ['#ece8f6', '#c4b8e4'] }
];
const MOTIF_ICONS = { moon: ['🐰', '🍵', '🍡', '🏮'], cloud: ['🐱', '✉️', '🐦', '☂️'], sea: ['🐳', '🪼', '📖', '⭐'], star: ['🌠', '🚂', '🧳', '🧭'] };

// 每個系列都有這 6 款（隱藏款不在這裡，只在抽賞）
const TEMPLATES = [
    { kind: 'badge', finish: 'plain', rarity: 'common', label: '日常' },
    { kind: 'card', finish: 'laser', rarity: 'common', label: '鐳射' },
    { kind: 'keychain', finish: 'glitter', rarity: 'rare', label: '閃粉' },
    { kind: 'standee', finish: 'emboss', rarity: 'rare', label: '燙色' },
    { kind: 'shikishi', finish: 'laser', rarity: 'limited', label: '限定', stock: 3 },
    { kind: 'standee', finish: 'holo', rarity: 'limited', label: '雙閃限定', stock: 2 }
];

function makeItem(series, tpl, i) {
    const motif = series.motifs[i % series.motifs.length];
    return {
        id: `${series.id}-${i}`, seriesId: series.id, series: series.name,
        name: `${series.name}・${motif}${tpl.label}${KINDS[tpl.kind].name}`,
        kind: tpl.kind, finish: tpl.finish, rarity: tpl.rarity, stock: tpl.stock || null,
        icon: MOTIF_ICONS[series.id][i % series.motifs.length], colors: series.colors,
        price: priceOf(tpl.kind, tpl.finish, tpl.rarity)
    };
}

export const CATALOG = SERIES.flatMap(s => TEMPLATES.map((t, i) => makeItem(s, t, i)));
export const itemById = id => CATALOG.find(i => i.id === id) || null;

// 年-週（ISO 週）
export function weekKey(date = new Date()) {
    const t = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const y = t.getUTCFullYear();
    return `${y}-W${Math.ceil(((t - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7)}`;
}

// 本週貨架：8 件，一定有 1～2 件限定款；同一週永遠一樣，換週就換一批
export function shelfOf(week, size = 8) {
    const rng = seededRng(hashString('guzi-shelf|' + week));
    const shuffle = list => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const limited = shuffle(CATALOG.filter(i => i.rarity === 'limited'));
    const rest = shuffle(CATALOG.filter(i => i.rarity !== 'limited'));
    const nLimited = 1 + (rng() < 0.5 ? 1 : 0);
    return shuffle([...limited.slice(0, nLimited), ...rest.slice(0, size - nLimited)]);
}

// 剩餘數量：限定款有庫存（sold 是這週已賣出的份數）；沒有庫存限制的回傳 null
export const stockLeft = (item, sold = {}) => (item.stock ? Math.max(0, item.stock - (sold[item.id] || 0)) : null);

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
