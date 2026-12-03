// 谷子圖鑑的資料存取（需要瀏覽器）：收藏（你的、角色的）、各角色的零用錢與逛店紀錄。
// 規則在 shop-core.js，這裡只負責「讀 → 套規則 → 存」，並把所有變動排成單一佇列，避免連點時互相覆蓋。
import { SettingsDB } from '../../db.js';
import { tickAllowance, DEFAULT_WEEKLY, KINDS } from './data.js';
import { setListing, setDescription, applySale, applyCommission } from './shop-core.js';

const ITEMS_KEY = 'guzi_items';
const CHARS_KEY = 'guzi_chars';

let queue = Promise.resolve();
const serial = fn => { const run = queue.then(fn); queue = run.catch(() => {}); return run; };

export async function loadItems() {
    const list = await SettingsDB.get(ITEMS_KEY);
    return Array.isArray(list) ? list : [];
}
export const saveItems = items => SettingsDB.set(ITEMS_KEY, items);

export async function loadCharMap() {
    const v = await SettingsDB.get(CHARS_KEY);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

// 角色目前的狀態（含補發零用錢）。只是算出來，不存檔；沒逛過的角色是空狀態加一週零用錢
export const charStateOf = (map, charId, now = Date.now()) => {
    const s = map[charId] || {};
    return tickAllowance(s, now, s.weekly || DEFAULT_WEEKLY);
};

// 角色訂製：動到她的零用錢與收藏
function transact(charId, fn, now) {
    return serial(async () => {
        const [items, map] = [await loadItems(), await loadCharMap()];
        const r = fn({ char: charStateOf(map, charId, now), items });
        if (!r.ok) return r;
        await saveItems(r.items);
        await SettingsDB.set(CHARS_KEY, { ...map, [charId]: r.char });
        return r;
    });
}
export const commissionFor = (charId, work, now = Date.now()) => transact(charId, s => applyCommission(s, work, charId, now), now);

// 上架、改價、下架（price 是 null）。成功回傳 { ok, price }，失敗回傳 { ok: false, reason }
export const listFor = (itemId, price) => serial(async () => {
    const r = setListing(await loadItems(), itemId, price);
    if (r.ok) await saveItems(r.items);
    return r;
});

// 改敘述。成功回傳 { ok, desc }，失敗回傳 { ok: false, reason }
export const describeItem = (itemId, desc) => serial(async () => {
    const r = setDescription(await loadItems(), itemId, desc);
    if (r.ok) await saveItems(r.items);
    return r;
});

// 角色買你上架的設計：複製一份進她的收藏（不涉及金錢）
export const sellTo = (charId, itemId, now = Date.now()) => serial(async () => {
    const r = applySale(await loadItems(), itemId, charId, now);
    if (r.ok) await saveItems(r.items);
    return r;
});

// 圖鑑自己的新增、刪除也排進同一個佇列，才不會跟別的寫入同時讀寫時互相覆蓋
export const addItem = item => serial(async () => { await saveItems([...await loadItems(), item]); });
export const removeItem = id => serial(async () => { await saveItems((await loadItems()).filter(x => x.id !== id)); });

// 使用者自己設計的谷子存進自己的圖鑑（沒有擁有者欄位）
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
