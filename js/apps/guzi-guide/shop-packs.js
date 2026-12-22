// 套組（福袋）：把你自己設計的 2～6 件包成一份上架，角色買了，整組的設計都放進她的收藏（她已經有的那幾件略過）。
// 跟盲盒不一樣：不是抽一款，也不用開同擔模式。純函式，不碰瀏覽器與資料庫。
// 與角色之間不涉及金錢：她買套組不用付錢，標價只是讓她判斷喜歡的程度。
import { applySale, PRICE_MULT } from './shop-core.js';
import { designCost } from './design.js';
import { KINDS } from './data.js';

export const MAX_PACK_ITEMS = 6; // 一個套組最多放幾件
export const PACK_PREFIX = 'pack:'; // 套組在逛店提示詞裡的 id 前綴，跟一般設計、盲盒的 id 分開

const same = (a, b) => String(a) === String(b);
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const designOf = (items, id) => items.find(i => same(i.id, id) && !i.owner && i.design);

// 一個套組：{ id, name, itemIds[]（你自己的設計）, price }
export const normalizePacks = raw => (Array.isArray(raw) ? raw : [])
    .filter(p => p && p.id != null && Array.isArray(p.itemIds) && p.itemIds.length >= 2 && Number.isFinite(p.price))
    .map(p => ({ id: String(p.id), name: clip(p.name, 14) || '套組', itemIds: p.itemIds.slice(0, MAX_PACK_ITEMS), price: Math.round(p.price) }));

// 標價範圍：整組成本合計的 1～3 倍（跟單件設計一樣的算法）；一件都找不到回傳 null
export function packPriceRange(items, itemIds) {
    const costs = itemIds.map(id => designOf(items, id)).filter(Boolean).map(i => designCost(i.design));
    if (!costs.length) return null;
    const sum = costs.reduce((a, b) => a + b, 0);
    return [Math.round(sum * PRICE_MULT[0]), Math.round(sum * PRICE_MULT[1])];
}

// 新增或修改一個套組（draft 有 id 就是修改）。成功回傳 { ok, pack, packs }；失敗回傳 { ok: false, reason }。不改傳入的陣列
export function savePack(packs, items, draft, now = Date.now()) {
    const ids = [...new Set((draft.itemIds || []).map(String))].map(id => designOf(items, id)?.id).filter(id => id !== undefined).slice(0, MAX_PACK_ITEMS);
    if (ids.length < 2) return { ok: false, reason: '套組至少要放 2 件你自己設計的谷子' };
    const range = packPriceRange(items, ids), price = Math.round(Number(draft.price));
    if (!Number.isFinite(price) || price < range[0] || price > range[1]) return { ok: false, reason: `套組標價要在 $${range[0]}～$${range[1]} 之間（整組成本合計的 ${PRICE_MULT[0]}～${PRICE_MULT[1]} 倍）` };
    const old = draft.id != null ? packs.find(p => p.id === String(draft.id)) : null;
    if (draft.id != null && !old) return { ok: false, reason: '找不到這個套組' };
    const pack = { id: old?.id || `p${now.toString(36)}${Math.random().toString(36).slice(2, 5)}`, name: clip(draft.name, 14) || '套組', itemIds: ids, price };
    return { ok: true, pack, packs: old ? packs.map(p => (p === old ? pack : p)) : [...packs, pack] };
}
export const removePack = (packs, id) => packs.filter(p => p.id !== String(id));

// 給 AI 看的套組上架資料（跟一般上架的設計放在一起）：id 帶前綴；names 是現在還找得到的設計（名稱與種類），left 是她還沒有的件數。
// 設計被刪到剩不到 2 件就不成一組，回傳 null（不給角色看）
export function packListing(pack, items, charId) {
    const own = new Set(items.filter(i => i.owner === charId).map(i => String(i.fromId)));
    const members = pack.itemIds.map(id => designOf(items, id)).filter(Boolean);
    if (members.length < 2) return null;
    return {
        id: PACK_PREFIX + pack.id, name: pack.name, listPrice: pack.price,
        pack: { count: members.length, names: members.map(m => `${m.name}（${KINDS[m.kind]?.name || '谷子'}）`), left: members.filter(m => !own.has(String(m.id))).length }
    };
}
export const packText = p => `套組：內含 ${p.count} 件（${p.names.join('、')}），買了整組都會收到${p.left === 0 ? '；你已經集滿了' : p.left < p.count ? `；你還有 ${p.left} 件沒有` : ''}`;

// 角色買一個套組（packId 帶不帶前綴都行）：整組的設計各複製一份進她的收藏，她已經有的略過；一件都沒新增就是失敗。
// 成功回傳 { ok, items, item, price（套組標價）, got（這次收到的設計名稱） }；失敗回傳 { ok: false, reason }
export function buyPack(items, packs, packId, charId, now = Date.now()) {
    const id = String(packId).startsWith(PACK_PREFIX) ? String(packId).slice(PACK_PREFIX.length) : String(packId);
    const pack = packs.find(p => p.id === id);
    if (!pack) return { ok: false, reason: '這個套組已經不賣了' };
    const members = pack.itemIds.map(m => designOf(items, m)).filter(Boolean);
    if (!members.length) return { ok: false, reason: '這個套組裡的設計都不在了' };
    let next = items;
    const got = [];
    for (const m of members) {
        const r = applySale(next, m.id, charId, now, { delivery: true, price: m.listPrice ?? designCost(m.design), via: `買了你的套組「${pack.name}」` });
        if (r.ok) { next = r.items; got.push(r.item.name); }
    }
    if (!got.length) return { ok: false, reason: '她已經有這一整組了' };
    return { ok: true, items: next, item: { name: pack.name, rarity: 'rare' }, price: pack.price, got };
}
