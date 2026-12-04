// 同擔模式（預設關）：開了之後店裡多了一群模擬的粉絲（不是真人玩家，App 沒有伺服器）——限量預購會被搶光、可以賣盲盒、
// 完售的限量品在二手市場被炒高（只是行情，不能買賣）、限量品到貨有隨機編號。關掉的時候這些全都不會發生。
// 這裡是盲盒與二手行情的純函式（搶購與編號在 shop-orders.js，開關在 shop-keeper.js 的 fans）。
// 與角色之間不涉及金錢：盲盒只用你自己的設計，二手行情只是數字。
import { applySale, PRICE_MULT } from './shop-core.js';
import { designCost } from './design.js';
import { hash } from './shop-orders.js';

export const MAX_BOX_ITEMS = 6; // 一組盲盒最多放幾款
export const HIDDEN_RATE = 1 / 12; // 抽到隱藏款的機率
export const BOX_PREFIX = 'box:'; // 盲盒在逛店提示詞裡的 id 前綴，跟一般設計的 id 分開

const same = (a, b) => String(a) === String(b);
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const designOf = (items, id) => items.find(i => same(i.id, id) && !i.owner && i.design);

// 一組盲盒：{ id, name, itemIds[]（你自己的設計）, hiddenId（隱藏款，沒有就是 null）, price }
export const normalizeBoxes = raw => (Array.isArray(raw) ? raw : [])
    .filter(b => b && b.id != null && Array.isArray(b.itemIds) && b.itemIds.length >= 2 && Number.isFinite(b.price))
    .map(b => ({ id: String(b.id), name: clip(b.name, 14) || '盲盒', itemIds: b.itemIds.slice(0, MAX_BOX_ITEMS), hiddenId: b.hiddenId ?? null, price: Math.round(b.price) }));

// 盲盒標價範圍：放進去的款式平均成本的 1～3 倍（跟單件設計一樣的算法）；一款都找不到回傳 null
export function boxPriceRange(items, itemIds) {
    const costs = itemIds.map(id => designOf(items, id)).filter(Boolean).map(i => designCost(i.design));
    if (!costs.length) return null;
    const avg = costs.reduce((a, b) => a + b, 0) / costs.length;
    return [Math.round(avg * PRICE_MULT[0]), Math.round(avg * PRICE_MULT[1])];
}

// 新增或修改一組盲盒（draft 有 id 就是修改）。成功回傳 { ok, boxes, box }；失敗回傳 { ok: false, reason }。不改傳入的陣列
export function saveBox(boxes, items, draft, now = Date.now()) {
    const ids = [...new Set((draft.itemIds || []).map(String))].map(id => designOf(items, id)?.id).filter(id => id !== undefined).slice(0, MAX_BOX_ITEMS);
    if (ids.length < 2) return { ok: false, reason: '盲盒至少要放 2 款你自己設計的谷子' };
    const range = boxPriceRange(items, ids), price = Math.round(Number(draft.price));
    if (!Number.isFinite(price) || price < range[0] || price > range[1]) return { ok: false, reason: `盲盒標價要在 $${range[0]}～$${range[1]} 之間（款式平均成本的 ${PRICE_MULT[0]}～${PRICE_MULT[1]} 倍）` };
    const hiddenId = draft.hiddenId != null && draft.hiddenId !== '' && ids.some(id => same(id, draft.hiddenId)) ? ids.find(id => same(id, draft.hiddenId)) : null;
    const old = draft.id != null ? boxes.find(b => b.id === String(draft.id)) : null;
    if (draft.id != null && !old) return { ok: false, reason: '找不到這組盲盒' };
    const box = { id: old?.id || `x${now.toString(36)}${Math.random().toString(36).slice(2, 5)}`, name: clip(draft.name, 14) || '盲盒', itemIds: ids, hiddenId, price };
    return { ok: true, box, boxes: old ? boxes.map(b => (b === old ? box : b)) : [...boxes, box] };
}
export const removeBox = (boxes, id) => boxes.filter(b => b.id !== String(id));

// 給 AI 看的盲盒上架資料（跟一般上架的設計放在一起）：id 帶前綴；count 是現在還找得到的款數，left 是她還沒抽到的款數
export function boxListing(box, items, charId) {
    const own = new Set(items.filter(i => i.owner === charId).map(i => String(i.fromId)));
    const members = box.itemIds.filter(id => designOf(items, id));
    return {
        id: BOX_PREFIX + box.id, name: box.name, listPrice: box.price,
        box: { count: members.length, hidden: box.hiddenId != null && members.some(id => same(id, box.hiddenId)), left: members.filter(id => !own.has(String(id))).length }
    };
}
export const boxText = b => `盲盒：內含 ${b.count} 款${b.hidden ? '（含隱藏款）' : ''}，拆開才知道抽到哪一款${b.left === 0 ? '，你已經集滿了' : b.left < b.count ? `（你還有 ${b.left} 款沒抽到）` : ''}`;

// 抽一款：她已經有的款不會再抽到；有隱藏款（而且她還沒有）時有 HIDDEN_RATE 的機率抽到它；全都有了回傳 null。rand 給測試用
export function drawBox(items, box, charId, rand = Math.random) {
    const own = new Set(items.filter(i => i.owner === charId).map(i => String(i.fromId)));
    const pool = box.itemIds.filter(id => !own.has(String(id)) && designOf(items, id));
    if (!pool.length) return null;
    const hidden = box.hiddenId != null ? pool.find(id => same(id, box.hiddenId)) : undefined, normal = pool.filter(id => id !== hidden);
    if (hidden !== undefined && (!normal.length || rand() < HIDDEN_RATE)) return { id: hidden, hidden: true };
    return { id: normal[Math.floor(rand() * normal.length)], hidden: false };
}

// 角色買一組盲盒（boxId 帶不帶前綴都行）：抽一款複製進她的收藏（隱藏款稀有度是「隱藏」）。
// 成功回傳 { ok, items, item, price（盲盒標價）, drew: { name, hidden } }；失敗回傳 { ok: false, reason }
export function buyBox(items, boxes, boxId, charId, now = Date.now(), rand = Math.random) {
    const id = String(boxId).startsWith(BOX_PREFIX) ? String(boxId).slice(BOX_PREFIX.length) : String(boxId);
    const box = boxes.find(b => b.id === id);
    if (!box) return { ok: false, reason: '這組盲盒已經不賣了' };
    const pick = drawBox(items, box, charId, rand);
    if (!pick) return { ok: false, reason: '她已經集滿這組盲盒了' };
    const member = designOf(items, pick.id);
    const r = applySale(items, pick.id, charId, now, { delivery: true, price: member.listPrice ?? designCost(member.design), ...(pick.hidden ? { rarity: 'hidden' } : {}) });
    return r.ok ? { ...r, price: box.price, drew: { name: r.item.name, hidden: pick.hidden } } : r;
}

// 二手行情（只是數字，不能買賣）：限量被搶光的設計炒到 2～5 倍；角色抽到的隱藏款炒到 4～8 倍；其他沒有行情（回傳 null）。
// 倍數由 id 決定，同一件每次看到都一樣
export function marketOf(item) {
    const base = item?.listPrice ?? item?.price;
    if (!(base > 0)) return null;
    const mult = item.soldOut && !item.owner ? [2, 2.5, 3, 4, 5][hash(item.id) % 5]
        : item.owner && item.rarity === 'hidden' ? [4, 5, 6, 8][hash(item.id) % 4] : null;
    return mult ? { mult, price: Math.round(base * mult) } : null;
}
