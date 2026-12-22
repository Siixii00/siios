// 谷子圖鑑的整理：搜尋、排序、篩選、系列、統計，以及詳情頁要顯示的資料。純函式，不碰瀏覽器與資料庫。
// 系列：只有你自己的收藏有 series（你替每件設）；角色買的、訂製的那份不另外存，直接看她那份對應的原設計（fromId），所以你之後改系列，她的收藏也跟著變。
import { KINDS, FINISHES, RARITIES, RARITY_ORDER, rarityRank } from './data.js';
import { isListed } from './shop-core.js';
import { isPreorder, supplyOf, pendingOrders, serialText, isLucky } from './shop-orders.js';
import { marketOf } from './shop-fans.js';
import { partsText } from './form3d.js';
import { discText } from './disc-core.js';

export const MAX_SERIES = 10; // 系列名稱的字數上限
export const SORTS = [['new', '最新'], ['old', '最舊'], ['name', '名稱'], ['rarity', '稀有度'], ['price', '價格']];

const same = (a, b) => String(a) === String(b);
const priceOf = i => i.price ?? i.listPrice ?? 0;
const rarityOf = i => i.rarity || 'common';
const md = at => { const d = new Date(at); return `${d.getMonth() + 1}/${d.getDate()}`; };

// 一件收藏的系列。自己的看自己設的；角色的看她買的那件原設計（fromId，用 findDesign 找）；找不到就是沒有
const seriesBy = (item, findDesign) => {
    if (!item) return '';
    if (!item.owner) return item.series || '';
    if (item.fromId == null) return '';
    return findDesign(item.fromId)?.series || '';
};
export const seriesOf = (item, all) => seriesBy(item, id => all.find(i => !i.owner && same(i.id, id)));

// 一口氣查很多件的系列時用：先把「原設計 id → 設計」建成對照表（重複 id 取第一件，跟 seriesOf 一樣），之後每件都是直接查。每次呼叫重建，不跨呼叫存著
const seriesLookup = all => {
    const byId = new Map();
    for (const i of all) if (!i.owner && !byId.has(String(i.id))) byId.set(String(i.id), i);
    return item => seriesBy(item, id => byId.get(String(id)));
};

// 搜尋（名稱、系列、敘述，不分大小寫）與篩選（分類、稀有度、系列；'all' 或沒給就是不篩）。all 是整本圖鑑（查角色那份的系列用）
export function filterItems(items, f = {}, all = items) {
    const q = String(f.query || '').trim().toLowerCase();
    const on = v => v && v !== 'all';
    const seriesAt = seriesLookup(all);
    return items.filter(i => (!on(f.category) || i.category === f.category)
        && (!on(f.rarity) || rarityOf(i) === f.rarity)
        && (!on(f.series) || seriesAt(i) === f.series)
        && (!q || [i.name, seriesAt(i), i.design?.desc].some(t => String(t || '').toLowerCase().includes(q))));
}

// 排序：最新（後加的在前）、最舊、名稱、稀有度（再比價格）、價格；一樣的就新的在前。不改傳入的陣列
export function sortItems(items, sort = 'new') {
    const list = [...items];
    if (sort === 'old') return list;
    if (sort === 'name') return list.sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-Hant'));
    list.reverse();
    if (sort === 'rarity') return list.sort((a, b) => rarityRank(rarityOf(b)) - rarityRank(rarityOf(a)) || priceOf(b) - priceOf(a));
    if (sort === 'price') return list.sort((a, b) => priceOf(b) - priceOf(a));
    return list;
}

// 清單一次只畫一批（收藏很多時才不會卡）：從第 from 件開始畫 size 件，rest 是後面還沒畫的件數。不改傳入的陣列
export const PAGE_SIZE = 50;
export const pageOf = (list, from = 0, size = PAGE_SIZE) => ({ items: list.slice(from, from + size), rest: Math.max(0, list.length - from - size) });

// 這批收藏裡有哪些系列、各幾件（照名稱排）
export function seriesList(items, all = items) {
    const count = new Map(), seriesAt = seriesLookup(all);
    for (const i of items) { const s = seriesAt(i); if (s) count.set(s, (count.get(s) || 0) + 1); }
    return [...count].map(([name, n]) => ({ name, count: n })).sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
}

// 稀有度各幾件（只列有的，照稀有度排）
export const rarityCounts = items => RARITY_ORDER.map(id => ({ id, name: RARITIES[id].name, count: items.filter(i => rarityOf(i) === id).length })).filter(r => r.count);

// 角色收集系列的進度：你的每個系列有幾件設計，她有幾件（同一件設計買兩次只算一件）；她一件都沒有的系列不列。完成度高的在前
export function seriesProgress(items, all) {
    const total = new Map(), owned = new Map(), seriesAt = seriesLookup(all); // owned：系列 → 她有的設計 id（不重複）
    for (const i of all) if (!i.owner && i.series) total.set(i.series, (total.get(i.series) || 0) + 1);
    for (const i of items) {
        const s = i.fromId != null && seriesAt(i);
        if (s) owned.set(s, (owned.get(s) || new Set()).add(String(i.fromId)));
    }
    return [...total].map(([name, n]) => ({ name, have: owned.get(name)?.size || 0, total: n }))
        .filter(s => s.have > 0).sort((a, b) => b.have / b.total - a.have / a.total || a.name.localeCompare(b.name, 'zh-Hant'));
}

// 角色收藏的統計：件數、稀有度、總市價、有編號幾件（幸運號幾件）、系列進度
export function statsOfChar(items, all) {
    const numbered = items.filter(i => i.serial);
    return {
        count: items.length, rarity: rarityCounts(items), worth: items.reduce((sum, i) => sum + (Number.isFinite(i.price) ? i.price : 0), 0),
        numbered: numbered.length, lucky: numbered.filter(i => isLucky(i.serial)).length, series: seriesProgress(items, all)
    };
}

// 你自己的圖鑑的統計：件數、自己設計幾件、上架中幾件、被角色收藏幾份、系列
export function statsOfMine(items, all) {
    const ids = new Set(items.map(i => String(i.id)));
    return {
        count: items.length, designs: items.filter(i => i.design).length, listed: items.filter(isListed).length,
        collected: all.filter(i => i.owner && i.fromId != null && ids.has(String(i.fromId))).length, series: seriesList(items, all)
    };
}

// 改系列（只有你自己的收藏；itemIds 是一個 id 或一串 id，一次全改；空字串是清掉）。
// 成功回傳 { ok, items, series, count }（count 是實際改到幾件，角色的與找不到的略過）；一件都沒改到回傳 { ok: false, reason }。不改傳入的陣列
export function setSeries(items, itemIds, name) {
    const ids = new Set([].concat(itemIds).map(String));
    const hit = i => !i.owner && ids.has(String(i.id));
    const count = items.filter(hit).length;
    if (!count) return { ok: false, reason: '找不到這件收藏' };
    const series = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_SERIES);
    return {
        ok: true, series, count,
        items: items.map(i => { if (!hit(i)) return i; const { series: _old, ...rest } = i; return series ? { ...rest, series } : rest; })
    };
}

const dateText = at => { const d = new Date(at); return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };

// 詳情頁的資料：[[名稱, 內容], …]，沒有的就不列。opts：all 整本圖鑑、nameOf 角色 id → 名字、fans 同擔模式、orders 預購訂單
export function detailRows(item, { all = [], nameOf = () => '角色', fans = false, orders = [], now = Date.now() } = {}) {
    const rows = [], add = (label, value) => { if (value) rows.push([label, value]); };
    const mine = !item.owner;
    add('種類', KINDS[item.kind] ? `${FINISHES[item.finish]?.name || ''}${KINDS[item.kind].name}` : item.category);
    if (item.design) add('外觀', partsText(item.design)); // 立體實物才有（主色與各部位的顏色、款式）
    const disc = item.design?.disc; // 音樂周邊才有：印在背面的專輯
    if (disc && discText(disc)) add('專輯', `${disc.name || '無題'}${disc.artist ? `（${disc.artist}）` : ''}・${disc.tracks.length ? `共 ${disc.tracks.length} 首：${disc.tracks.map(t => t.name).join('、')}` : '還沒填曲目'}`);
    add('稀有度', RARITIES[rarityOf(item)]?.name || '常見');
    if (!mine && Number.isFinite(item.price)) add('市價', `$${item.price}`);
    if (mine && item.design) add('標價', isListed(item) ? `$${item.listPrice}（上架中）` : '還沒上架');
    if (item.serial) add('編號', `${serialText(item.serial)}${isLucky(item.serial) ? '・幸運號 ✨' : ''}`);
    const market = fans ? marketOf(item) : null;
    if (market) add('二手行情', `約 $${market.price}（${market.mult} 倍；只是行情，不能買賣）`);
    add('系列', seriesOf(item, all) || '沒有');
    add('來源', mine ? (item.source === 'design' ? '你自己設計' : '你自己新增')
        : item.via ? `${nameOf(item.owner)}${item.via}`
        : item.source === 'user' ? `${nameOf(item.owner)}買了你的設計` : item.source === 'design' ? `${nameOf(item.owner)}自己設計、訂製` : `${nameOf(item.owner)}的收藏`);
    add('入手', item.addedAt ? dateText(item.addedAt) : '');
    if (mine && isListed(item)) {
        const s = isPreorder(item, now) ? supplyOf(item, orders, null, now, fans) : null;
        add('供貨', s ? `預購・${md(s.until)} 到貨・已訂 ${s.ordered}${s.limit ? `/${s.limit}` : ''}${s.fans ? `（同擔 ${s.fans}）` : ''}` : '現貨');
    }
    if (mine && item.design) {
        const buyers = [...all.filter(i => i.owner && i.fromId != null && same(i.fromId, item.id)).map(i => nameOf(i.owner)),
            ...pendingOrders(orders).filter(o => same(o.itemId, item.id)).map(o => `${nameOf(o.charId)}（預購中）`)];
        add('買家', buyers.length ? buyers.join('、') : '還沒人買');
    }
    const bonus = mine ? (item.bonus || []).map(id => all.find(i => !i.owner && same(i.id, id))?.name).filter(Boolean) : [];
    if (bonus.length) add('購入特典', `${bonus.join('、')}（買了就附贈，不單賣）`);
    add('敘述', item.design?.desc);
    return rows;
}
