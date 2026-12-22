// 現貨與預購：你可以把上架的設計設成預購（等到某一天才到貨）。角色下單後要等到到貨日才會收到設計（現實的日子）；
// 到貨日到了、下次打開谷子圖鑑或逛店時整理一次（settle）：把設計放進下過單的角色收藏。純函式，不碰資料庫與瀏覽器。
// 與角色之間不涉及金錢：預購只是「等」，沒有付款；標價仍然只是心意。到貨的反應是固定的話（不呼叫 AI）。
import { applySale, isListed, grantBonus } from './shop-core.js';

export const DAY = 86400000;
export const PREORDER_DAYS = [14, 30, 90]; // 常用的等待天數：2 週、1 個月、3 個月
export const MAX_PREORDER_DAYS = 365;
export const MAX_LIMIT = 999;
export const MAX_ARRIVED_KEPT = 20; // 已到貨的訂單最多留幾筆（顯示最近的）

const same = (a, b) => String(a) === String(b);
const sourceOf = (items, id) => items.find(i => same(i.id, id) && !i.owner);
export const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const HOUR = 3600000;
const pick = (list, seed) => list[hash(seed) % list.length];

// 預購中：設計有 preorder { days, limit, until, missed[] }，而且到貨日還沒到
export const isPreorder = (item, now = Date.now()) => !!item?.preorder && item.preorder.until > now;
export const pendingOrders = orders => orders.filter(o => !o.arrivedAt); // 訂單 { id, itemId, itemName, charId, at, price, arrivedAt?, reaction? }

// ───── 同擔（模擬的粉絲，不是真人）：只有同擔模式開著才會用到 ─────
// 限量預購被同擔搶走幾份：每件設計各有搶光的速度（2～23 小時），從預購開始按比例搶，
// 最多搶到「限量扣掉真正的訂單」（已經成立的訂單不會被搶走）。pendingCount 是真正的訂單數
export function fanTaken(item, pendingCount, now = Date.now()) {
    const p = item?.preorder;
    if (!p?.limit) return 0;
    const start = p.start ?? p.until - p.days * DAY, hours = 2 + hash(item.id) % 22; // start：預購開始的時間（提早結束預購時 until 會改，所以要另外記）
    const sold = Math.min(p.limit, Math.floor(Math.max(0, now - start) / (hours * HOUR) * p.limit));
    return Math.min(sold, Math.max(0, p.limit - pendingCount));
}

// 編號：限量品到貨時每份有個隨機編號（No.037/100），不重複；同一張訂單每次算出來都一樣。taken 是已經被用掉的編號
export function serialFor(seed, limit, taken) {
    for (let n = hash(seed) % limit, i = 0; i < limit; i++, n = (n + 1) % limit) if (!taken.has(n + 1)) return n + 1;
    return null;
}
const LUCKY = [1, 7, 8, 77, 88, 777, 888];
export const isLucky = ({ no, of }) => no === of || LUCKY.includes(no); // 幸運號：第一份、最後一份、吉祥數字
export const serialText = s => `No.${String(s.no).padStart(String(s.of).length, '0')}/${s.of}`;

// 設定供貨。supply：{ mode: 'stock' } 或 { mode: 'preorder', days, limit }（limit 空的或 0 是不限量）。
// 成功回傳 { ok, items, preorder }（preorder 是新的預購設定，現貨是 null）；失敗回傳 { ok: false, reason }。不改傳入的陣列
export function setSupply(items, itemId, supply, now = Date.now()) {
    const item = sourceOf(items, itemId);
    if (!item?.design) return { ok: false, reason: '找不到這件設計' };
    const set = patch => items.map(i => (i === item ? patch(i) : i));
    // 改回現貨：還在預購的話就是提早結束，下一次整理時把已經訂的預購到貨
    if (supply?.mode !== 'preorder') return { ok: true, preorder: null, items: item.preorder ? set(i => ({ ...i, preorder: { ...i.preorder, until: Math.min(i.preorder.until, now) } })) : items };
    const days = Math.round(Number(supply.days)), limit = supply.limit ? Math.round(Number(supply.limit)) : null;
    if (!(days >= 1 && days <= MAX_PREORDER_DAYS)) return { ok: false, reason: `預購要等 1～${MAX_PREORDER_DAYS} 天` };
    if (limit !== null && !(limit >= 1 && limit <= MAX_LIMIT)) return { ok: false, reason: `限量要是 1～${MAX_LIMIT} 的整數（不限量就留空）` };
    const cur = isPreorder(item, now) ? item.preorder : null;
    // 等待天數沒變就只改限量（到貨日不重算，不然每次存檔都會往後延）
    const preorder = cur && cur.days === days ? { ...cur, limit } : { days, limit, until: now + days * DAY, start: now, missed: cur?.missed || [] };
    return { ok: true, preorder, items: set(i => ({ ...i, preorder })) };
}

// 預購中的設計，對某個角色來說的狀況（給 AI 看）：到貨日、還剩幾天、限量與已訂幾份、是否額滿、她自己訂了沒。現貨回傳 null
// fans：同擔模式開著的話，限量預購還要算上被同擔搶走的份數
export function supplyOf(item, orders, charId, now = Date.now(), fans = false) {
    if (!isPreorder(item, now)) return null;
    const mine = pendingOrders(orders).filter(o => same(o.itemId, item.id));
    const { until, limit } = item.preorder;
    const taken = fans ? fanTaken(item, mine.length, now) : 0, ordered = mine.length + taken;
    return { until, left: Math.max(1, Math.ceil((until - now) / DAY)), limit, ordered, fans: taken, full: !!limit && ordered >= limit, mine: mine.some(o => same(o.charId, charId)) };
}

export function supplyText(s) {
    if (!s) return '';
    const d = new Date(s.until);
    return `預購：${d.getMonth() + 1}/${d.getDate()} 到貨（約 ${s.left} 天後${s.limit ? `，限量 ${s.limit} 份、已訂 ${s.ordered} 份${s.fans ? `（同擔搶走 ${s.fans} 份）` : ''}` : ''}）${s.full ? '，已額滿不能再訂' : ''}${s.mine ? '，你已經訂了' : ''}`;
}

// 角色買你上架的設計。現貨：像以前一樣，馬上複製一份進她的收藏；預購：下一張訂單，等到貨日才收到。
// 成功回傳 { ok, items, orders, item, price, until? }（until 只有預購才有）；失敗回傳 { ok: false, reason }，預購額滿另外帶 full: true
export function buyItem(items, orders, itemId, charId, now = Date.now(), { fans = false } = {}) {
    const source = items.find(i => same(i.id, itemId));
    if (!isPreorder(source, now) || !isListed(source)) {
        const r = applySale(items, itemId, charId, now);
        if (!r.ok) return r;
        const b = grantBonus(r.items, source, charId, now);
        return { ...r, items: b.items, orders, ...(b.names.length ? { bonus: b.names } : {}) };
    }
    if (items.some(i => i.owner === charId && same(i.fromId, source.id))) return { ok: false, reason: '她已經有這一件了' };
    const pending = pendingOrders(orders).filter(o => same(o.itemId, source.id));
    if (pending.some(o => same(o.charId, charId))) return { ok: false, reason: '她已經預購過這一件了' };
    if (source.preorder.limit && pending.length + (fans ? fanTaken(source, pending.length, now) : 0) >= source.preorder.limit) return { ok: false, reason: '預購已經額滿了', full: true };
    const order = { id: `o${now.toString(36)}${Math.random().toString(36).slice(2, 5)}`, itemId: source.id, itemName: source.name, charId, at: now, price: source.listPrice };
    return { ok: true, items, orders: [...orders, order], item: { name: source.name, rarity: 'rare' }, price: source.listPrice, until: source.preorder.until, order };
}

// 她想訂但額滿了：記在預購上，到貨時她會留一則「來不及買」的留言
export function recordMissed(items, itemId, charId) {
    const item = sourceOf(items, itemId);
    if (!item?.preorder || item.preorder.missed?.some(c => c === charId)) return items;
    return items.map(i => (i === item ? { ...i, preorder: { ...i.preorder, missed: [...(i.preorder.missed || []), charId] } } : i));
}

// 到貨的反應（固定的話，不呼叫 AI）：等得越久，口氣越不一樣
const ARRIVAL = {
    short: ['這麼快就到了！拿到手比想像中還要精緻。', '到貨了到貨了，馬上拆開來看！', '收到了，跟預覽圖一樣可愛。'],
    long: ['等了好久，終於拿到了……值得！', '都快忘了有訂，打開的瞬間又心動了。', '等待的時間有點長，不過實物很好看。'],
    huge: ['整整等了好幾個月，終於見面了！', '等到都快放棄了，還好沒有白等。', '好幾個月的等待，值得。']
};
const REGRET = ['實物比預覽圖好看太多了……可惜我來不及預購。', '到貨照一出來我就後悔了，早知道多搶一份。', '好看到犯規，下次一定要早點下手！'];
export const arrivalLine = (days, seed) => pick(days >= 90 ? ARRIVAL.huge : days >= 30 ? ARRIVAL.long : ARRIVAL.short, seed);
export const regretLine = seed => pick(REGRET, seed);

export const arrivalMemoryText = (charName, itemName, reaction, userName = '用戶') => `${charName}預購的${userName}設計「${itemName}」到貨了，收進她的收藏：${reaction}`.slice(0, 300);
export const regretMemoryText = (charName, itemName, text, userName = '用戶') => `${userName}設計的「${itemName}」到貨了，${charName}當初想預購卻額滿沒買到，看到實物心想：${text}`.slice(0, 300);

// 整理預購：到貨日到了（或你改回現貨提早結束）的預購，把設計放進下過單的角色收藏、訂單標成已到貨、預購設定拿掉；
// 想訂卻額滿、也沒訂到的角色回傳在 regrets 裡（呼叫端幫她在留言板留言）。設計已經被刪掉的訂單直接丟掉。
// 回傳 { items, orders, arrivals: [{ order, delivered, days, reaction }], regrets: [{ charId, itemId, itemName, text }], changed }；changed 是 false 就不用存
// fans：同擔模式開著的話，限量品到貨時每份有隨機編號（稀有度升成「限定」），而且限量被搶光的設計標成 soldOut（之後有二手行情）
export function settle(items, orders, now = Date.now(), { fans = false } = {}) {
    const ended = items.filter(i => !i.owner && i.preorder && i.preorder.until <= now);
    const due = pendingOrders(orders).filter(o => { const s = sourceOf(items, o.itemId); return s && !isPreorder(s, now); });
    const orphan = pendingOrders(orders).filter(o => !sourceOf(items, o.itemId));
    if (!ended.length && !due.length && !orphan.length) return { items, orders, arrivals: [], regrets: [], changed: false };

    let nextItems = items;
    const usedNo = new Map(); // 每件設計已經發出去的編號
    const arrivals = due.map(order => {
        const source = sourceOf(items, order.itemId);
        const limit = fans ? source.preorder?.limit : null, taken = usedNo.get(String(source.id)) || new Set();
        const no = limit ? serialFor(order.id, limit, taken) : null;
        if (no) { taken.add(no); usedNo.set(String(source.id), taken); }
        const r = applySale(nextItems, order.itemId, order.charId, now, { delivery: true, price: order.price, ...(no ? { rarity: 'limited', serial: { no, of: limit } } : {}) });
        if (r.ok) nextItems = grantBonus(r.items, source, order.charId, now).items;
        const days = Math.max(1, Math.round(((source.preorder?.until ?? now) - order.at) / DAY));
        return { order, delivered: r.ok, days, reaction: arrivalLine(days, order.id) };
    });
    const regrets = ended.flatMap(item => (item.preorder.missed || [])
        .filter(charId => !orders.some(o => same(o.itemId, item.id) && same(o.charId, charId)) && !items.some(i => i.owner === charId && same(i.fromId, item.id)))
        .map(charId => ({ charId, itemId: item.id, itemName: item.name, text: regretLine(`${charId}${item.id}`) })));
    const soldOut = item => { // 限量被搶光：真正的訂單加上同擔搶走的，在預購結束時滿了
        const n = pendingOrders(orders).filter(o => same(o.itemId, item.id)).length;
        return fans && !!item.preorder.limit && n + fanTaken(item, n, item.preorder.until) >= item.preorder.limit;
    };
    if (ended.length) nextItems = nextItems.map(i => (ended.includes(i) ? (({ preorder, ...rest }) => (soldOut(i) ? { ...rest, soldOut: true } : rest))(i) : i));

    const arrived = new Map(arrivals.map(a => [a.order, a]));
    let nextOrders = orders.filter(o => !orphan.includes(o)).map(o => (arrived.has(o) ? { ...o, arrivedAt: now, reaction: arrived.get(o).reaction } : o));
    const done = nextOrders.filter(o => o.arrivedAt);
    if (done.length > MAX_ARRIVED_KEPT) { const drop = new Set(done.slice(0, done.length - MAX_ARRIVED_KEPT)); nextOrders = nextOrders.filter(o => !drop.has(o)); }
    return { items: nextItems, orders: nextOrders, arrivals, regrets, changed: true };
}
