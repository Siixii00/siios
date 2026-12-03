import test from 'node:test';
import assert from 'node:assert/strict';
import { PRICE_MULT, priceRange, isListed, listingsOf, setListing, setDescription, applySale, applyCommission } from '../../js/apps/guzi-guide/shop-core.js';
import { designCost, MAX_DESC } from '../../js/apps/guzi-guide/design.js';

const NOW = new Date(2026, 11, 1, 12).getTime();
const design = { v: 1, kind: 'standee', finish: 'laser', bg: '#ffffff', layers: [] };
const COST = designCost(design); // 立牌 45 × 鐳射 1.6 = 72
const mine = (over = {}) => ({ id: 101, name: '月白茶會', category: '立牌', kind: 'standee', finish: 'laser', source: 'design', design, thumb: 'data:image/png;base64,AA', addedAt: 'x', ...over });

test('priceRange：標價範圍是工藝成本的 1～3 倍', () => {
    assert.deepEqual(PRICE_MULT, [1, 3]);
    assert.deepEqual(priceRange(design), [COST, COST * 3]);
    assert.deepEqual(priceRange({ ...design, kind: 'badge', finish: 'plain' }), [20, 60]);
});

test('setListing：上架設定標價（四捨五入成整數），不改傳入的陣列；null 是下架', () => {
    const items = [mine()];
    const r = setListing(items, 101, COST * 2 + 0.4);
    assert.ok(r.ok);
    assert.equal(r.price, COST * 2);
    assert.equal(r.items[0].listPrice, COST * 2);
    assert.ok(!('listPrice' in items[0]), '原本的資料不能被改到');
    const again = setListing(r.items, 101, COST);
    assert.equal(again.items[0].listPrice, COST, '改價');
    const off = setListing(r.items, 101, null);
    assert.ok(off.ok);
    assert.ok(!('listPrice' in off.items[0]));
    assert.equal(r.items[0].listPrice, COST * 2, '下架也不改原本的資料');
});

test('setListing：價格不在範圍內、不是數字、找不到、不是自己設計的，都不能上架', () => {
    const items = [mine(), mine({ id: 102, design: undefined }), mine({ id: 103, owner: 'c1' })];
    const low = setListing(items, 101, COST - 1);
    assert.equal(low.ok, false);
    assert.match(low.reason, new RegExp(`\\$${COST}～\\$${COST * 3}`));
    assert.equal(setListing(items, 101, COST * 3 + 1).ok, false);
    assert.equal(setListing(items, 101, COST * 3).ok, true, '上限那一格可以');
    for (const bad of ['abc', NaN, undefined, '']) assert.equal(setListing(items, 101, bad).ok, false, String(bad));
    assert.match(setListing(items, 999, COST).reason, /找不到/);
    assert.match(setListing(items, 102, COST).reason, /設計/, '沒有設計稿的（手動新增的收藏）不能上架');
    assert.match(setListing(items, 103, COST).reason, /找不到/, '角色的收藏不是你的設計');
    assert.equal(setListing(items, '101', COST).ok, true, 'id 是字串也找得到');
});

test('isListed／listingsOf：只有你自己、有設計稿、有標價的才算上架', () => {
    const a = mine({ listPrice: 100 }), b = mine({ id: 102 }), c = mine({ id: 103, owner: 'c1', listPrice: 100 }), d = mine({ id: 104, design: undefined, listPrice: 100 });
    assert.deepEqual([a, b, c, d].map(isListed), [true, false, false, false]);
    assert.deepEqual(listingsOf([a, b, c, d]).map(i => i.id), [101]);
    assert.equal(isListed(null), false);
});

test('applySale：角色買上架的設計，複製一份放進她的收藏；不扣錢、不動原本那件', () => {
    const items = [mine({ listPrice: 150 })];
    const r = applySale(items, 101, 'c1', NOW);
    assert.ok(r.ok);
    assert.equal(r.price, 150);
    assert.equal(r.items.length, 2);
    assert.equal(r.items[0], items[0], '原本那件還是你的、還在架上');
    assert.equal(items.length, 1);
    const c = r.item;
    assert.equal(c, r.items[1]);
    assert.deepEqual([c.owner, c.name, c.kind, c.finish, c.rarity, c.source, c.fromId, c.price, c.category], ['c1', '月白茶會', 'standee', 'laser', 'rare', 'user', 101, 150, '立牌']);
    assert.equal(c.design, design);
    assert.equal(c.thumb, 'data:image/png;base64,AA');
    assert.ok(!('listPrice' in c), '她的那份不是上架品');
    assert.notEqual(c.id, 101);
    assert.ok(!isListed(c));
});

test('applySale：同一個角色不能重複買同一件；別的角色可以；下架了或不是你的設計都買不到', () => {
    const items = [mine({ listPrice: 150 })];
    const first = applySale(items, 101, 'c1', NOW);
    const dup = applySale(first.items, 101, 'c1', NOW + 1);
    assert.equal(dup.ok, false);
    assert.match(dup.reason, /已經有/);
    assert.equal(first.items.length, 2, '被拒絕不改資料');
    const other = applySale(first.items, 101, 'c2', NOW + 2);
    assert.ok(other.ok);
    assert.equal(other.items.length, 3);
    assert.notEqual(other.item.id, first.item.id);
    assert.match(applySale([mine()], 101, 'c1', NOW).reason, /沒有上架/);
    assert.match(applySale(items, 999, 'c1', NOW).reason, /沒有上架/);
    assert.match(applySale([mine({ owner: 'c9', listPrice: 100 })], 101, 'c1', NOW).reason, /沒有上架/);
    assert.equal(applySale(items, '101', 'c1', NOW).ok, true, 'AI 回的 id 常是字串');
});

test('applyCommission：按種類與工藝扣零用錢，做出獨一無二的（稀有）收藏，帶著設計稿；不夠就不做', () => {
    const r = applyCommission({ char: { balance: COST + 7, tickAt: NOW }, items: [] }, { design, name: '晚安月亮'.repeat(5), thumb: 'data:image/png;base64,AA' }, 'c1', NOW);
    assert.ok(r.ok);
    assert.equal(r.price, COST);
    assert.equal(r.char.balance, 7);
    assert.deepEqual([r.item.owner, r.item.source, r.item.rarity, r.item.kind, r.item.finish], ['c1', 'design', 'rare', 'standee', 'laser']);
    assert.equal(r.item.category, '立牌');
    assert.equal(r.item.name.length, 14);
    assert.equal(r.item.design, design);
    assert.equal(r.item.thumb, 'data:image/png;base64,AA');
    assert.equal(r.items.length, 1);
    const poor = applyCommission({ char: { balance: COST - 1, tickAt: NOW }, items: [] }, { design, name: 'x' }, 'c1', NOW);
    assert.equal(poor.ok, false);
    assert.match(poor.reason, /零用錢不夠（要 \$\d+，只有 \$\d+）/);
});

test('setDescription：改你自己的設計的敘述（整理空白、夾在上限內），空字串清掉，不改傳入的陣列；角色的收藏與不存在的都改不了', () => {
    const items = [mine(), { ...mine(), id: 202, owner: 'c1' }];
    const r = setDescription(items, 101, '  戴著貓耳的\n月亮 ');
    assert.ok(r.ok);
    assert.equal(r.desc, '戴著貓耳的 月亮');
    assert.equal(r.items[0].design.desc, '戴著貓耳的 月亮');
    assert.equal(items[0].design.desc, undefined, '不改傳入的陣列');
    assert.equal(setDescription(r.items, 101, '字'.repeat(100)).desc.length, MAX_DESC);
    const cleared = setDescription(r.items, 101, '   ');
    assert.ok(cleared.ok);
    assert.equal('desc' in cleared.items[0].design, false);
    assert.equal(setDescription(items, 202, 'x').ok, false, '角色的收藏不能改');
    assert.equal(setDescription(items, 999, 'x').ok, false);
    assert.equal(setDescription([{ ...mine(), design: undefined }], 101, 'x').ok, false, '不是設計出來的不能改');
});

test('敘述會跟著設計複製：角色買了，她收藏裡那件也有敘述', () => {
    const [item] = setDescription([mine({ listPrice: COST * 2 })], 101, '粉色背景的小熊').items;
    const r = applySale([item], 101, 'c1', NOW);
    assert.ok(r.ok);
    assert.equal(r.item.design.desc, '粉色背景的小熊');
});
