// 我的店的狀態轉換：使用者把自己設計的谷子上架、角色來買、角色訂製自己的設計。純函式，不碰資料庫；
// 規則集中在這裡，不管是 AI 決定的還是畫面上點的，都只能經過這裡改資料（AI 只能「提議」）。
// 使用者與角色之間不涉及金錢：角色買你的設計，只是把一份放進她的收藏（心意），不扣她的零用錢，也不給你錢；標價只是讓她判斷喜不喜歡。
import { KINDS, spendAllowance } from './data.js';
import { designCost, MAX_DESC } from './design.js';

// 標價範圍：工藝成本的 1～3 倍
export const PRICE_MULT = [1, 3];
export const priceRange = design => { const c = designCost(design); return [c, c * PRICE_MULT[1]]; };

// 上架中的設計：你自己的（沒有 owner）、有設計稿、有標價
export const isListed = item => !!item && !item.owner && !!item.design && Number.isFinite(item.listPrice);
export const listingsOf = items => (items || []).filter(isListed);

// 上架、改價、下架（price 是 null）。成功回傳 { ok, items, price }；失敗回傳 { ok: false, reason }。不改傳入的陣列
export function setListing(items, itemId, price) {
    const item = items.find(i => String(i.id) === String(itemId) && !i.owner);
    if (!item) return { ok: false, reason: '找不到這件設計' };
    if (!item.design) return { ok: false, reason: '只有在「設計」做出來的谷子才能上架' };
    const set = patch => items.map(i => (i === item ? patch(i) : i));
    if (price === null) return { ok: true, items: set(({ listPrice, ...rest }) => rest), price: null };
    const [lo, hi] = priceRange(item.design), n = Math.round(Number(price));
    if (price === '' || !Number.isFinite(n) || n < lo || n > hi) return { ok: false, reason: `標價要在 $${lo}～$${hi} 之間（工藝成本的 ${PRICE_MULT[0]}～${PRICE_MULT[1]} 倍）` };
    return { ok: true, items: set(i => ({ ...i, listPrice: n })), price: n };
}

// 改敘述（這張圖畫的是什麼；角色逛店讀的是這句文字，不是圖）：只有你自己的、有設計稿的谷子。空字串是清掉。
// 成功回傳 { ok, items, desc }；失敗回傳 { ok: false, reason }。不改傳入的陣列
export function setDescription(items, itemId, desc) {
    const item = items.find(i => String(i.id) === String(itemId) && !i.owner);
    if (!item?.design) return { ok: false, reason: '找不到這件設計' };
    const text = String(desc ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_DESC);
    const { desc: _old, ...rest } = item.design;
    return { ok: true, desc: text, items: items.map(i => (i === item ? { ...i, design: text ? { ...rest, desc: text } : rest } : i)) };
}

// 角色買你上架的設計：複製一份放進她的收藏（原本那件還是你的、還在架上）。同一個角色不重複買同一件。
// 成功回傳 { ok, items, item, price }；失敗回傳 { ok: false, reason }
// delivery：預購到貨（設計後來下架了也照樣送到；price 是下單當時的標價）
// rarity、serial：同擔模式的盲盒隱藏款、限量品編號
export function applySale(items, itemId, charId, now = Date.now(), { delivery = false, price, rarity, serial } = {}) {
    const source = items.find(i => String(i.id) === String(itemId));
    if (!(delivery ? source && !source.owner && source.design : isListed(source))) return { ok: false, reason: delivery ? '找不到這件設計' : '這件沒有上架' };
    if (items.some(i => i.owner === charId && String(i.fromId) === String(source.id))) return { ok: false, reason: '她已經有這一件了' };
    const item = {
        id: `g${now.toString(36)}s${Math.random().toString(36).slice(2, 5)}`,
        name: source.name, category: KINDS[source.kind]?.category || '其他',
        kind: source.kind, finish: source.finish, rarity: rarity || 'rare', source: 'user', owner: charId, price: price ?? source.listPrice,
        design: source.design, thumb: source.thumb || '', fromId: source.id, addedAt: new Date(now).toISOString(),
        ...(serial ? { serial } : {})
    };
    return { ok: true, items: [...items, item], item, price: price ?? source.listPrice };
}

// 角色訂製自己設計的谷子：費用看種類與工藝（designCost），從她的零用錢扣；做出來是獨一無二的，算「稀有」。
// 成功回傳 { ok, char, items, item, price }；零用錢不夠回傳 { ok: false, reason }
export function applyCommission({ char, items }, { design, name, thumb = '' }, owner, now = Date.now()) {
    const price = designCost(design);
    const paid = spendAllowance(char, price);
    if (!paid) return { ok: false, reason: `零用錢不夠（要 $${price}，只有 $${char?.balance || 0}）` };
    const item = {
        id: `g${now.toString(36)}d${Math.random().toString(36).slice(2, 5)}`,
        name: String(name || '無題').slice(0, 14), category: KINDS[design.kind]?.category || '其他',
        kind: design.kind, finish: design.finish, rarity: 'rare', source: 'design', owner, price, design, thumb,
        addedAt: new Date(now).toISOString()
    };
    return { ok: true, char: paid, price, item, items: [...items, item] };
}
