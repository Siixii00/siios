// 谷子圖鑑的資料存取（需要瀏覽器）：收藏（你的、角色的）、各角色的零用錢與逛店紀錄。
// 規則在 shop-core.js，這裡只負責「讀 → 套規則 → 存」，並把所有變動排成單一佇列，避免連點時互相覆蓋。
import { SettingsDB } from '../../db.js';
import { tickAllowance, DEFAULT_WEEKLY, KINDS } from './data.js';
import { setListing, setDescription, setBonus, applyCommission } from './shop-core.js';
import { setSupply, buyItem, recordMissed, settle } from './shop-orders.js';
import { normalizeBoxes, saveBox, removeBox, buyBox, BOX_PREFIX } from './shop-fans.js';
import { normalizePacks, savePack, removePack, buyPack, PACK_PREFIX } from './shop-packs.js';
import { setSeries } from './album-core.js';
import { normalizeShop, advanceKeeper, normalizeNotes, leaveNote, replyNote, markHeard, removeNote } from './shop-keeper.js';
import { normalizeBoard, addComment, togglePin } from './shop-board.js';
import { SONGS_KEY, ALBUMS_KEY, normalizeSongs, normalizeAlbums } from '../../core/music-library.js';

const ITEMS_KEY = 'guzi_items';
const CHARS_KEY = 'guzi_chars';
const SHOP_KEY = 'guzi_shop'; // 營業時間與看店的人
const NOTES_KEY = 'guzi_counter'; // 櫃檯留言（看店的人是你自己時）
const BOARD_KEY = 'guzi_board'; // 顧客留言板
const ORDERS_KEY = 'guzi_orders'; // 預購訂單
const BOXES_KEY = 'guzi_boxes'; // 盲盒組（同擔模式）
const PACKS_KEY = 'guzi_packs'; // 套組（福袋）

let queue = Promise.resolve();
const serial = fn => { const run = queue.then(fn); queue = run.catch(() => {}); return run; };

export async function loadItems() {
    const list = await SettingsDB.get(ITEMS_KEY);
    return Array.isArray(list) ? list : [];
}
export const saveItems = items => SettingsDB.set(ITEMS_KEY, items);

// 音樂 App 做好的曲子與專輯（只讀；CD、黑膠、卡帶選專輯時用，整理函式是音樂那邊的）
export async function loadMusic() {
    const [songList, albumList] = await Promise.all([SettingsDB.get(SONGS_KEY), SettingsDB.get(ALBUMS_KEY)]);
    const songs = normalizeSongs(songList);
    return { songs, albums: normalizeAlbums(albumList, songs) };
}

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

// 改系列（你自己的收藏；itemIds 是一個 id 或一串 id，一次存好）。成功回傳 { ok, series, count }，失敗回傳 { ok: false, reason }
export const seriesFor = (itemIds, name) => serial(async () => {
    const r = setSeries(await loadItems(), itemIds, name);
    if (r.ok) await saveItems(r.items);
    return r;
});

// 設定購入特典（ids 空的就是取消）。成功回傳 { ok, bonus }，失敗回傳 { ok: false, reason }
export const bonusFor = (itemId, ids) => serial(async () => {
    const r = setBonus(await loadItems(), itemId, ids);
    if (r.ok) await saveItems(r.items);
    return r;
});

// 改敘述。成功回傳 { ok, desc }，失敗回傳 { ok: false, reason }
export const describeItem = (itemId, desc) => serial(async () => {
    const r = setDescription(await loadItems(), itemId, desc);
    if (r.ok) await saveItems(r.items);
    return r;
});

// 角色買你上架的設計（不涉及金錢）。現貨：複製一份進她的收藏；預購：下一張訂單，等到貨日才收到；預購額滿：記下她來不及買。
// 盲盒（id 帶 box: 前綴，只有同擔模式開著才賣）：抽一款複製進她的收藏。套組（id 帶 pack: 前綴，不用同擔模式）：整組複製進她的收藏。
// 回傳 shop-orders 的 buyItem、shop-fans 的 buyBox 或 shop-packs 的 buyPack 結果
export const sellTo = (charId, itemId, now = Date.now()) => serial(async () => {
    const [items, orders, shop] = [await loadItems(), await loadOrders(), await loadShop()];
    if (String(itemId).startsWith(PACK_PREFIX)) {
        const r = buyPack(items, await loadPacks(), itemId, charId, now);
        if (r.ok) await saveItems(r.items);
        return r;
    }
    if (String(itemId).startsWith(BOX_PREFIX)) {
        const r = shop.fans.on ? buyBox(items, await loadBoxes(), itemId, charId, now) : { ok: false, reason: '這組盲盒已經不賣了' };
        if (r.ok) await saveItems(r.items);
        return r;
    }
    const r = buyItem(items, orders, itemId, charId, now, { fans: shop.fans.on });
    if (r.ok) { await saveItems(r.items); await SettingsDB.set(ORDERS_KEY, r.orders); }
    else if (r.full) await saveItems(recordMissed(items, itemId, charId));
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
// ───── 營業時間、看店的人、櫃檯留言（規則在 shop-keeper.js）─────
export async function loadShop() { return normalizeShop(await SettingsDB.get(SHOP_KEY)); }
// fn 收到目前的設定，回傳 { ok, shop }（shop-keeper 的 setHours／setKeeper）；ok 才存
export const updateShop = fn => serial(async () => {
    const r = fn(await loadShop());
    if (r.ok) await SettingsDB.set(SHOP_KEY, r.shop);
    return r;
});
// NPC 逛完一次店，下次說下一句
export const advanceKeeperLine = () => serial(async () => { await SettingsDB.set(SHOP_KEY, advanceKeeper(await loadShop())); });

export async function loadNotes() { return normalizeNotes(await SettingsDB.get(NOTES_KEY)); }
const editNotes = fn => serial(async () => {
    const r = fn(await loadNotes());
    if (r.ok) await SettingsDB.set(NOTES_KEY, r.notes);
    return r;
});
export const leaveCounterNote = (charId, text, now = Date.now()) => editNotes(list => leaveNote(list, charId, text, now));
export const replyCounterNote = (id, text, now = Date.now()) => editNotes(list => replyNote(list, id, text, now));
export const markNotesHeard = ids => editNotes(list => ({ ok: true, notes: markHeard(list, ids) }));
export const deleteCounterNote = id => editNotes(list => ({ ok: true, notes: removeNote(list, id) }));

// ───── 顧客留言板（規則在 shop-board.js；回覆、知道了、刪除用 shop-keeper.js 同一套）─────
export async function loadBoard() { return normalizeBoard(await SettingsDB.get(BOARD_KEY)); }
const editBoard = fn => serial(async () => {
    const r = fn(await loadBoard());
    if (r.ok) await SettingsDB.set(BOARD_KEY, r.comments);
    return r;
});
export const postComment = (entry, now = Date.now()) => editBoard(list => addComment(list, entry, now));
export const replyComment = (id, text, now = Date.now()) => editBoard(list => { const r = replyNote(list, id, text, now); return r.ok ? { ok: true, comments: r.notes } : r; });
export const markCommentsHeard = ids => editBoard(list => ({ ok: true, comments: markHeard(list, ids) }));
export const pinComment = id => editBoard(list => togglePin(list, id));
export const deleteComment = id => editBoard(list => ({ ok: true, comments: removeNote(list, id) }));

// ───── 現貨與預購（規則在 shop-orders.js）─────
export async function loadOrders() {
    const v = await SettingsDB.get(ORDERS_KEY);
    return Array.isArray(v) ? v : [];
}
// 設成現貨或預購。成功回傳 { ok, preorder }，失敗回傳 { ok: false, reason }
export const supplyFor = (itemId, supply, now = Date.now()) => serial(async () => {
    const r = setSupply(await loadItems(), itemId, supply, now);
    if (r.ok) await saveItems(r.items);
    return r;
});
// 到貨日到了的預購到貨（把設計放進下過單的角色收藏）。回傳 shop-orders 的 settle 結果，沒變動就不寫檔
export const settleOrders = (now = Date.now()) => serial(async () => {
    const r = settle(await loadItems(), await loadOrders(), now, { fans: (await loadShop()).fans.on });
    if (r.changed) { await saveItems(r.items); await SettingsDB.set(ORDERS_KEY, r.orders); }
    return r;
});

// ───── 盲盒組（同擔模式；規則在 shop-fans.js）─────
export async function loadBoxes() { return normalizeBoxes(await SettingsDB.get(BOXES_KEY)); }
// 新增或修改（draft 有 id 就是修改）。成功回傳 { ok, box }，失敗回傳 { ok: false, reason }
export const saveBoxFor = (draft, now = Date.now()) => serial(async () => {
    const r = saveBox(await loadBoxes(), await loadItems(), draft, now);
    if (r.ok) await SettingsDB.set(BOXES_KEY, r.boxes);
    return r;
});
export const deleteBox = id => serial(async () => { await SettingsDB.set(BOXES_KEY, removeBox(await loadBoxes(), id)); });

// ───── 套組（福袋；規則在 shop-packs.js，不用開同擔模式）─────
export async function loadPacks() { return normalizePacks(await SettingsDB.get(PACKS_KEY)); }
// 新增或修改（draft 有 id 就是修改）。成功回傳 { ok, pack }，失敗回傳 { ok: false, reason }
export const savePackFor = (draft, now = Date.now()) => serial(async () => {
    const r = savePack(await loadPacks(), await loadItems(), draft, now);
    if (r.ok) await SettingsDB.set(PACKS_KEY, r.packs);
    return r;
});
export const deletePack = id => serial(async () => { await SettingsDB.set(PACKS_KEY, removePack(await loadPacks(), id)); });
