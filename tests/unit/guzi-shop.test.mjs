import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyShop, rollShop, applyPurchase, applyKuji, applyCommission, collected, userBuyText, userKujiText, PAID_BY_WALLET } from '../../js/apps/guzi-guide/shop-core.js';
import { designCost } from '../../js/apps/guzi-guide/design.js';
import { shelfOf, weekKey, CATALOG, CATEGORIES, KINDS } from '../../js/apps/guzi-guide/data.js';
import { newBox, remainingTickets, TICKET_PRICE, lastOnePrize } from '../../js/apps/guzi-guide/kuji.js';
import { seededRng } from '../../js/core/seeded.js';

const NOW = new Date(2026, 11, 1, 12).getTime();
const WK = weekKey(new Date(NOW));
const shelf = shelfOf(WK);
const limited = shelf.find(i => i.stock), common = shelf.find(i => !i.stock);
const rich = { balance: 5000, tickAt: NOW };
const ctx = (char = rich, shop = rollShop(null, NOW), items = []) => ({ char, shop, items });

test('rollShop：換週時限定款銷量歸零，抽賞箱保留', () => {
    const shop = { week: '2020-W1', sold: { x: 3 }, box: { ...newBox(3), remaining: { ...newBox(3).remaining, F: 1 } } };
    const r = rollShop(shop, NOW);
    assert.equal(r.week, WK);
    assert.deepEqual(r.sold, {});
    assert.equal(r.box.no, 3);
    assert.deepEqual(rollShop(r, NOW), r, '同一週不重算');
    assert.equal(rollShop(null, NOW).box.no, 1);
});

test('applyPurchase：扣零用錢、放進收藏（擁有者、來源、分類）、限定款扣庫存', () => {
    const r = applyPurchase(ctx(), limited.id, 'c1', NOW);
    assert.ok(r.ok);
    assert.equal(r.char.balance, 5000 - limited.price);
    assert.equal(r.price, limited.price);
    assert.equal(r.items.length, 1);
    assert.deepEqual([r.item.owner, r.item.source, r.item.rarity, r.item.kind], ['c1', 'shop', limited.rarity, limited.kind]);
    assert.ok(CATEGORIES.includes(r.item.category));
    assert.equal(r.item.category, KINDS[limited.kind].category);
    assert.equal(r.shop.sold[limited.id], 1);
    const c = applyPurchase(ctx(), common.id, 'c1', NOW);
    assert.deepEqual(c.shop.sold, {}, '沒有庫存限制的不記銷量');
});

test('applyPurchase：賣完了、零用錢不夠、不在這週貨架上，都不會扣錢也不會改資料', () => {
    let state = ctx();
    for (let i = 0; i < limited.stock; i++) { const r = applyPurchase(state, limited.id, 'c1', NOW); assert.ok(r.ok); state = { char: r.char, shop: r.shop, items: r.items }; }
    const soldOut = applyPurchase(state, limited.id, 'c1', NOW);
    assert.equal(soldOut.ok, false);
    assert.match(soldOut.reason, /賣完/);
    const poor = applyPurchase(ctx({ balance: common.price - 1, tickAt: NOW }), common.id, 'c1', NOW);
    assert.equal(poor.ok, false);
    assert.match(poor.reason, /不夠/);
    const notThere = CATALOG.find(i => !shelf.some(s => s.id === i.id));
    assert.match(applyPurchase(ctx(), notThere.id, 'c1', NOW).reason, /貨架/);
    assert.match(applyPurchase(ctx(), 'zzz', 'c1', NOW).reason, /貨架/);
});

test('下一週限定款補貨：銷量歸零後又能買', () => {
    let state = ctx();
    for (let i = 0; i < limited.stock; i++) { const r = applyPurchase(state, limited.id, 'c1', NOW); state = { char: r.char, shop: r.shop, items: r.items }; }
    assert.equal(applyPurchase(state, limited.id, 'c1', NOW).ok, false);
    const nextWeek = NOW + 7 * 86400000;
    const again = shelfOf(weekKey(new Date(nextWeek))).find(i => i.id === limited.id);
    if (again) assert.ok(applyPurchase(state, limited.id, 'c1', nextWeek).ok);
});

test('applyKuji：抽 n 張扣 n × 票價，獎品全進收藏；受零用錢限制', () => {
    const r = applyKuji(ctx({ balance: TICKET_PRICE * 3 + 5, tickAt: NOW }), 'c1', 10, seededRng(1), NOW);
    assert.ok(r.ok);
    assert.equal(r.results.length, 3);
    assert.equal(r.spent, TICKET_PRICE * 3);
    assert.equal(r.char.balance, 5);
    assert.equal(r.items.length, 3);
    assert.ok(r.items.every(i => i.owner === 'c1' && i.source === 'kuji' && i.tier));
    assert.equal(remainingTickets(r.shop.box), 37);
    assert.equal(r.finishedBox, null);
});

test('applyKuji：零用錢買不起一張／張數是 0，不扣錢', () => {
    const poor = applyKuji(ctx({ balance: TICKET_PRICE - 1, tickAt: NOW }), 'c1', 1, Math.random, NOW);
    assert.equal(poor.ok, false);
    assert.match(poor.reason, /零用錢不夠/);
    assert.equal(applyKuji(ctx(), 'c1', 0, Math.random, NOW).ok, false);
    assert.equal(applyKuji(ctx(), 'c1', -3, Math.random, NOW).ok, false);
    assert.equal(applyKuji(ctx(), 'c1', 'abc', Math.random, NOW).ok, false);
});

test('applyKuji：抽到整組最後一張，另外拿 Last One 賞，並且換下一組', () => {
    const nearEnd = { ...newBox(1), remaining: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 2 } };
    const first = applyKuji(ctx(rich, { ...rollShop(null, NOW), box: nearEnd }), 'c1', 1, Math.random, NOW);
    assert.equal(first.items.length, 1);
    assert.equal(first.finishedBox, null);
    const second = applyKuji({ char: first.char, shop: first.shop, items: first.items }, 'c1', 1, Math.random, NOW);
    assert.equal(second.items.length, 3, '前一張 + 最後一張 + Last One');
    const last = second.items.find(i => i.tier === 'LAST');
    assert.ok(last);
    assert.equal(last.name, lastOnePrize(nearEnd).name);
    assert.equal(last.rarity, 'hidden');
    assert.ok(second.finishedBox);
    assert.equal(second.finishedBox.no, 1);
    assert.equal(second.shop.box.no, 2, '馬上換下一組');
    assert.equal(remainingTickets(second.shop.box), 40);
});

test('一次抽超過剩餘張數，只會抽到整組抽完為止', () => {
    const nearEnd = { ...newBox(1), remaining: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 3 } };
    const r = applyKuji(ctx(rich, { ...rollShop(null, NOW), box: nearEnd }), 'c1', 10, Math.random, NOW);
    assert.equal(r.results.length, 3);
    assert.equal(r.spent, TICKET_PRICE * 3);
    assert.equal(r.items.length, 4);
});

test('applyCommission：按種類與工藝扣零用錢，做出獨一無二的（稀有）收藏，帶著設計稿；不夠就不做', () => {
    const design = { v: 1, kind: 'standee', finish: 'laser', bg: '#ffffff', layers: [] };
    const price = designCost(design);
    const r = applyCommission(ctx({ balance: price + 7, tickAt: NOW }), { design, name: '晚安月亮'.repeat(5), thumb: 'data:image/png;base64,AA' }, 'c1', NOW);
    assert.ok(r.ok);
    assert.equal(r.price, price);
    assert.equal(r.char.balance, 7);
    assert.deepEqual([r.item.owner, r.item.source, r.item.rarity, r.item.kind, r.item.finish], ['c1', 'design', 'rare', 'standee', 'laser']);
    assert.equal(r.item.category, '立牌');
    assert.equal(r.item.name.length, 14);
    assert.equal(r.item.design, design);
    assert.equal(r.item.thumb, 'data:image/png;base64,AA');
    assert.equal(r.items.length, 1);
    const poor = applyCommission(ctx({ balance: price - 1, tickAt: NOW }), { design, name: 'x' }, 'c1', NOW);
    assert.equal(poor.ok, false);
    assert.match(poor.reason, /零用錢不夠（要 \$\d+，只有 \$\d+）/);
});

test('使用者自己買、抽（錢由錢包扣）：只檢查庫存與抽賞箱，收藏沒有 owner 欄位＝自己的', () => {
    const bought = applyPurchase({ char: PAID_BY_WALLET, shop: rollShop(null, NOW), items: [] }, limited.id, null, NOW);
    assert.ok(bought.ok);
    assert.ok(!('owner' in bought.item), '使用者的收藏不帶 owner');
    assert.equal(bought.price, limited.price);
    assert.equal(bought.shop.sold[limited.id], 1, '庫存與角色共用');
    // 角色把限定款買完之後，使用者也買不到
    let state = ctx();
    for (let i = 0; i < limited.stock; i++) { const r = applyPurchase(state, limited.id, 'c1', NOW); state = { char: r.char, shop: r.shop, items: r.items }; }
    const late = applyPurchase({ char: PAID_BY_WALLET, shop: state.shop, items: state.items }, limited.id, null, NOW);
    assert.equal(late.ok, false);
    assert.match(late.reason, /賣完/);
    // 抽賞：不受零用錢限制，只抽到整組抽完為止；獎品也沒有 owner
    const k = applyKuji({ char: PAID_BY_WALLET, shop: rollShop(null, NOW), items: [] }, null, 5, seededRng(3), NOW);
    assert.ok(k.ok);
    assert.equal(k.results.length, 5);
    assert.equal(k.spent, TICKET_PRICE * 5);
    assert.ok(k.items.every(i => !('owner' in i) && i.source === 'kuji'));
    assert.equal(remainingTickets(k.shop.box), 35);
    const nearEnd = { ...newBox(1), remaining: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 2 } };
    const all = applyKuji({ char: PAID_BY_WALLET, shop: { ...rollShop(null, NOW), box: nearEnd }, items: [] }, null, 99, Math.random, NOW);
    assert.equal(all.results.length, 2);
    assert.ok(all.items.some(i => i.tier === 'LAST' && !('owner' in i)));
    assert.equal(all.shop.box.no, 2);
});

test('使用者自己買、抽之後，留給角色的記憶文字：買了什麼、抽了幾張抽到哪幾賞、拿到 Last One', () => {
    const bought = applyPurchase({ char: PAID_BY_WALLET, shop: rollShop(null, NOW), items: [] }, limited.id, null, NOW);
    assert.equal(userBuyText(bought.item, bought.price), `用戶在谷子店買了「${limited.name}」（限定，$${limited.price}）`);
    const k = applyKuji({ char: PAID_BY_WALLET, shop: rollShop(null, NOW), items: [] }, null, 3, seededRng(3), NOW);
    const text = userKujiText(k.results, k.spent);
    assert.ok(text.includes(`抽了 3 張（花 $${TICKET_PRICE * 3}）`));
    assert.ok(k.results.every(r => text.includes(`${r.prize.tier} 賞`)));
    assert.ok(!text.includes('Last One'), '沒抽完整組就沒有 Last One');
    const nearEnd = { ...newBox(1), remaining: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 1 } };
    const last = applyKuji({ char: PAID_BY_WALLET, shop: { ...rollShop(null, NOW), box: nearEnd }, items: [] }, null, 1, Math.random, NOW);
    assert.ok(userKujiText(last.results, last.spent).includes(`Last One 賞「${lastOnePrize(nearEnd).name}」`));
});

test('collected：id 不重複；沒有分類的種類落到「其他」；不改傳入物件', () => {
    const src = { name: '甲', kind: 'nope', finish: 'plain', rarity: 'common', source: 'shop' };
    const a = collected(src, 'c1', NOW, 0), b = collected(src, 'c1', NOW, 1);
    assert.notEqual(a.id, b.id);
    assert.equal(a.category, '其他');
    assert.equal(src.id, undefined);
    assert.ok(!('tier' in a) && !('price' in a));
});

test('emptyShop 有可用的第 1 組抽賞箱', () => {
    assert.equal(emptyShop().box.no, 1);
    assert.equal(emptyShop().week, null);
});
