// 谷子店的狀態轉換：角色買東西、抽賞。純函式，不碰資料庫；錢、庫存、換組的規則都集中在這裡，
// 不管是 AI 決定的還是畫面上點的，都只能經過這裡改資料（AI 只能「提議」，超過零用錢或庫存就做不到）。
import { KINDS, RARITIES, shelfOf, stockLeft, spendAllowance, weekKey } from './data.js';
import { newBox, drawMany, isSoldOut, remainingTickets } from './kuji.js';
import { designCost } from './design.js';

// 使用者自己買、抽的時候，錢在錢包裡（由 wallet.js 扣），這裡只檢查庫存與抽賞箱，所以給無限的「零用錢」
export const PAID_BY_WALLET = Object.freeze({ balance: Infinity });

// shop：{ week, sold: { 商品id: 本週賣出份數 }, box: 目前的抽賞箱 }
export const emptyShop = () => ({ week: null, sold: {}, box: newBox(1) });

// 換週時限定款的銷量歸零；抽賞箱不受影響（抽完才換下一組）
export function rollShop(shop, now = Date.now()) {
    const base = { ...emptyShop(), ...(shop || {}) };
    const week = weekKey(new Date(now));
    return base.week === week ? base : { ...base, week, sold: {} };
}

// 收藏裡的一筆（跟圖鑑原本的格式相容：name、category、id、addedAt，多了幾個選填欄位）
export function collected(src, owner, now = Date.now(), seq = 0) {
    return {
        id: `g${now.toString(36)}${seq}${Math.random().toString(36).slice(2, 5)}`,
        name: src.name, category: KINDS[src.kind]?.category || '其他',
        kind: src.kind, finish: src.finish, rarity: src.rarity, source: src.source, ...(owner ? { owner } : {}), // 沒有擁有者＝使用者自己的
        ...(src.id ? { ref: src.id } : {}), ...(src.tier ? { tier: src.tier } : {}), ...(src.price ? { price: src.price } : {}),
        addedAt: new Date(now).toISOString()
    };
}

// 使用者自己買、抽之後，留給角色（共用記憶）的一句話
export const userBuyText = (item, price) => `用戶在谷子店買了「${item.name}」（${RARITIES[item.rarity]?.name || '常見'}，$${price}）`;
export function userKujiText(results, spent) {
    const lastOne = results.find(r => r.lastOne)?.lastOne;
    return `用戶去谷子店抽賞，抽了 ${results.length} 張（花 $${spent}），抽到 ${results.map(r => `${r.prize.tier} 賞`).join('、')}${lastOne ? `，還拿到 Last One 賞「${lastOne.name}」` : ''}`;
}

// 買貨架上的東西。成功回傳 { ok, char, shop, items, item, price }；失敗回傳 { ok: false, reason }
export function applyPurchase({ char, shop, items }, itemId, owner, now = Date.now()) {
    const s = rollShop(shop, now);
    const product = shelfOf(s.week).find(i => i.id === itemId);
    if (!product) return { ok: false, reason: '這週貨架上沒有這一件' };
    if (stockLeft(product, s.sold) === 0) return { ok: false, reason: '已經賣完了' };
    const paid = spendAllowance(char, product.price);
    if (!paid) return { ok: false, reason: '零用錢不夠' };
    const item = collected({ ...product, source: 'shop' }, owner, now);
    return {
        ok: true, char: paid, price: product.price, item, items: [...items, item],
        shop: product.stock ? { ...s, sold: { ...s.sold, [product.id]: (s.sold[product.id] || 0) + 1 } } : s
    };
}

// 角色訂製自己設計的谷子：費用看種類與工藝（designCost），從零用錢扣；做出來是獨一無二的，算「稀有」。
// 成功回傳 { ok, char, shop, items, item, price }；零用錢不夠回傳 { ok: false, reason }
export function applyCommission({ char, shop, items }, { design, name, thumb = '' }, owner, now = Date.now()) {
    const price = designCost(design);
    const paid = spendAllowance(char, price);
    if (!paid) return { ok: false, reason: `零用錢不夠（要 $${price}，只有 $${char?.balance || 0}）` };
    const item = {
        id: `g${now.toString(36)}d${Math.random().toString(36).slice(2, 5)}`,
        name: String(name || '無題').slice(0, 14), category: KINDS[design.kind]?.category || '其他',
        kind: design.kind, finish: design.finish, rarity: 'rare', source: 'design', owner, price, design, thumb,
        addedAt: new Date(now).toISOString()
    };
    return { ok: true, char: paid, price, item, shop, items: [...items, item] };
}

// 抽 tickets 張（受零用錢限制，最多抽到整組抽完）。成功回傳 { ok, char, shop, items, results, spent, finishedBox }；
// 整組抽完時，抽到最後一張的人另外拿 Last One 賞，並且馬上換下一組（finishedBox 是剛抽完的那一組）
export function applyKuji({ char, shop, items }, owner, tickets, rng = Math.random, now = Date.now()) {
    const s = rollShop(shop, now);
    const affordable = Math.floor((char?.balance || 0) / s.box.ticket);
    const n = Math.min(Math.max(0, Math.floor(Number(tickets) || 0)), affordable, remainingTickets(s.box));
    if (n <= 0) return { ok: false, reason: affordable <= 0 ? `零用錢不夠買一張（一張 $${s.box.ticket}）` : '沒有要抽' };
    const { box, results } = drawMany(s.box, n, rng);
    const spent = n * s.box.ticket;
    const got = [];
    results.forEach(r => {
        got.push(collected({ ...r.prize, source: 'kuji' }, owner, now, got.length));
        if (r.lastOne) got.push(collected({ ...r.lastOne, source: 'kuji' }, owner, now, got.length));
    });
    const finishedBox = isSoldOut(box) ? box : null;
    return {
        ok: true, spent, results, finishedBox, char: spendAllowance(char, spent), items: [...items, ...got],
        shop: { ...s, box: finishedBox ? newBox(box.no + 1) : box }
    };
}
