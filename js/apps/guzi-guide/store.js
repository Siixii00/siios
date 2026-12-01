// 谷子圖鑑的資料存取（需要瀏覽器）：收藏、商店狀態（每週貨架銷量與抽賞箱）、各角色的零用錢與逛店紀錄。
// 規則在 shop-core.js，這裡只負責「讀 → 套規則 → 存」，並把所有變動排成單一佇列，避免連點時互相覆蓋。
import { SettingsDB } from '../../db.js';
import { tickAllowance, DEFAULT_WEEKLY, KINDS } from './data.js';
import { charge, credit, getBalance } from '../../core/wallet.js';
import { rollShop, applyPurchase, applyKuji, applyCommission, PAID_BY_WALLET } from './shop-core.js';

const ITEMS_KEY = 'guzi_items';
const SHOP_KEY = 'guzi_shop';
const CHARS_KEY = 'guzi_chars';

let queue = Promise.resolve();
const serial = fn => { const run = queue.then(fn); queue = run.catch(() => {}); return run; };

export async function loadItems() {
    const list = await SettingsDB.get(ITEMS_KEY);
    return Array.isArray(list) ? list : [];
}
export const saveItems = items => SettingsDB.set(ITEMS_KEY, items);

export async function loadShop(now = Date.now()) { return rollShop(await SettingsDB.get(SHOP_KEY), now); }

export async function loadCharMap() {
    const v = await SettingsDB.get(CHARS_KEY);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

// 角色目前的狀態（含補發零用錢）。只是算出來，不存檔；沒逛過的角色是空狀態加一週零用錢
export const charStateOf = (map, charId, now = Date.now()) => {
    const s = map[charId] || {};
    return tickAllowance(s, now, s.weekly || DEFAULT_WEEKLY);
};

async function transact(charId, fn, now) {
    return serial(async () => {
        const [items, shop, map] = [await loadItems(), await loadShop(now), await loadCharMap()];
        const r = fn({ char: charStateOf(map, charId, now), shop, items });
        if (!r.ok) return r;
        await saveItems(r.items);
        await SettingsDB.set(SHOP_KEY, r.shop);
        await SettingsDB.set(CHARS_KEY, { ...map, [charId]: r.char });
        return r;
    });
}

export const buyFor = (charId, itemId, now = Date.now()) => transact(charId, s => applyPurchase(s, itemId, charId, now), now);
export const kujiFor = (charId, tickets, rng = Math.random, now = Date.now()) => transact(charId, s => applyKuji(s, charId, tickets, rng, now), now);

// 使用者自己買、抽：庫存與抽賞箱跟角色共用同一套規則（shop-core），錢從錢包扣（wallet.js）。
// 先確認做得到才扣款；存檔失敗會退款。成功回傳 shop-core 的結果，失敗回傳 { ok: false, reason }
function userTransact(run, cost, desc, now) {
    return serial(async () => {
        const [items, shop] = [await loadItems(), await loadShop(now)];
        const r = run({ char: PAID_BY_WALLET, shop, items });
        if (!r.ok) return r;
        try { await charge(cost(r), desc(r), { category: 'guzi' }); }
        catch (e) { return { ok: false, reason: e?.message || '扣款失敗' }; }
        try { await saveItems(r.items); await SettingsDB.set(SHOP_KEY, r.shop); }
        catch (e) { await credit(cost(r), '谷子購買失敗退款', { category: 'guzi' }).catch(() => {}); throw e; }
        return r;
    });
}

export const buyForUser = (itemId, now = Date.now()) =>
    userTransact(s => applyPurchase(s, itemId, null, now), r => r.price, r => `購買谷子「${r.item.name}」`, now);

export async function kujiForUser(tickets, rng = Math.random, now = Date.now()) {
    const { box } = await loadShop(now);
    const n = Math.min(Math.floor(Number(tickets) || 0), Math.floor((await getBalance()) / box.ticket));
    if (n <= 0) return { ok: false, reason: `錢包餘額不夠買一張（一張 $${box.ticket}）。可到「支付」app 儲值` };
    return userTransact(s => applyKuji(s, null, n, rng, now), r => r.spent, r => `谷子抽賞 ${r.results.length} 張`, now);
}

export const commissionFor =(charId, work, now = Date.now()) => transact(charId, s => applyCommission(s, work, charId, now), now);

// 圖鑑自己的新增、刪除也排進同一個佇列，才不會跟買、抽同時讀寫時互相覆蓋
export const addItem = item => serial(async () => { await saveItems([...await loadItems(), item]); });
export const removeItem = id => serial(async () => { await saveItems((await loadItems()).filter(x => x.id !== id)); });

// 使用者自己設計的谷子存進自己的圖鑑（不花錢，沒有擁有者欄位）
export function addMyDesign({ name, design, thumb = '' }, now = Date.now()) {
    return serial(async () => {
        const items = await loadItems();
        const item = { id: now, name: String(name || '我的設計').slice(0, 14), category: KINDS[design.kind]?.category || '其他', kind: design.kind, finish: design.finish, source: 'design', design, thumb, addedAt: new Date(now).toISOString() };
        await saveItems([...items, item]);
        return item;
    });
}

// 更新角色狀態的欄位（最愛、花錢個性、逛店紀錄…）；順便把補發的零用錢存起來
export function patchChar(charId, patchFn, now = Date.now()) {
    return serial(async () => {
        const map = await loadCharMap();
        const cur = charStateOf(map, charId, now);
        const next = { ...cur, ...patchFn(cur) };
        await SettingsDB.set(CHARS_KEY, { ...map, [charId]: next });
        return next;
    });
}
