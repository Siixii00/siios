import test from 'node:test';
import assert from 'node:assert/strict';
import {
    MAX_BOX_ITEMS, HIDDEN_RATE, BOX_PREFIX, normalizeBoxes, boxPriceRange, saveBox, removeBox, boxListing, boxText, drawBox, buyBox, marketOf
} from '../../js/apps/guzi-guide/shop-fans.js';
import { hash } from '../../js/apps/guzi-guide/shop-orders.js';

const NOW = new Date(2026, 11, 1, 12).getTime();
const standee = { v: 1, kind: 'standee', finish: 'laser', bg: '#ffffff', layers: [] }; // 成本 72
const badge = { v: 1, kind: 'badge', finish: 'plain', bg: '#ffffff', layers: [] }; // 成本 20
const mk = (id, name, design = badge, over = {}) => ({ id, name, category: '徽章', kind: design.kind, finish: design.finish, source: 'design', design, thumb: 'x', ...over });
const items = [mk(1, '小熊', badge), mk(2, '雲朵', badge), mk(3, '月亮', standee), mk(4, '星星', badge), { id: 'g1', name: '別人的', owner: 'c1', fromId: 99 }];
const box = { id: 'b1', name: '春日盲盒', itemIds: [1, 2, 3], hiddenId: 3, price: 60 };
const seq = (...vals) => { let i = 0; return () => vals[i++ % vals.length]; };

test('boxPriceRange：款式平均成本的 1～3 倍；不是你的設計或找不到的不算；一款都沒有是 null', () => {
    assert.deepEqual(boxPriceRange(items, [1, 2]), [20, 60]);
    assert.deepEqual(boxPriceRange(items, [1, 3]), [46, 138], '(20 + 72) / 2 = 46');
    assert.deepEqual(boxPriceRange(items, [1, 'g1', 999]), [20, 60], '角色的收藏與不存在的不算');
    assert.equal(boxPriceRange(items, ['g1', 999]), null);
    assert.equal(boxPriceRange(items, []), null);
});

test('saveBox：新增一組盲盒——款式去重、整理名稱、隱藏款要是放進去的其中一款；不改傳入的陣列', () => {
    const boxes = [];
    const r = saveBox(boxes, items, { name: '  春日盲盒  ', itemIds: ['1', 2, 3, 3], hiddenId: '3', price: 60.4 }, NOW);
    assert.ok(r.ok);
    assert.equal(boxes.length, 0);
    assert.deepEqual(r.box, { id: r.box.id, name: '春日盲盒', itemIds: [1, 2, 3], hiddenId: 3, price: 60 });
    assert.ok(r.box.id && r.boxes.length === 1 && r.boxes[0] === r.box);
    assert.equal(saveBox(boxes, items, { name: 'a', itemIds: [1, 2], hiddenId: 4, price: 30 }, NOW).box.hiddenId, null, '隱藏款不在盒子裡就當沒有');
    assert.equal(saveBox(boxes, items, { name: 'a', itemIds: [1, 2], hiddenId: '', price: 30 }, NOW).box.hiddenId, null);
    assert.equal(saveBox(boxes, items, { name: '   ', itemIds: [1, 2], price: 30 }, NOW).box.name, '盲盒');
    assert.equal(saveBox(boxes, items, { name: 'x'.repeat(40), itemIds: [1, 2], price: 30 }, NOW).box.name.length, 14);
    const many = saveBox(boxes, items, { name: 'a', itemIds: [1, 2, 3, 4, 1, 2, 3, 4, 'g1'], price: 40 }, NOW);
    assert.deepEqual(many.box.itemIds, [1, 2, 3, 4], '找不到或不是你的設計的款式丟掉');
    assert.ok(MAX_BOX_ITEMS >= 4);
});

test('saveBox：款數不夠、標價超出範圍、找不到要修改的盲盒，都不存並說明原因', () => {
    assert.match(saveBox([], items, { name: 'a', itemIds: [1], price: 20 }).reason, /至少要放 2 款/);
    assert.match(saveBox([], items, { name: 'a', itemIds: [1, 1], price: 20 }).reason, /至少要放 2 款/, '同一款放兩次只算一款');
    assert.match(saveBox([], items, { name: 'a', itemIds: [1, 'g1', 999], price: 20 }).reason, /至少要放 2 款/);
    const low = saveBox([], items, { name: 'a', itemIds: [1, 2], price: 19 });
    assert.match(low.reason, /\$20～\$60/);
    assert.match(saveBox([], items, { name: 'a', itemIds: [1, 2], price: 61 }).reason, /\$20～\$60/);
    for (const bad of ['', 'x', undefined, NaN]) assert.equal(saveBox([], items, { name: 'a', itemIds: [1, 2], price: bad }).ok, false, String(bad));
    assert.equal(saveBox([], items, { name: 'a', itemIds: [1, 2], price: 60 }).ok, true, '上限那一格可以');
    assert.match(saveBox([], items, { id: 'nope', name: 'a', itemIds: [1, 2], price: 30 }).reason, /找不到這組盲盒/);
});

test('saveBox：修改既有的盲盒（換款式、換隱藏款、改價）；removeBox 刪除', () => {
    const boxes = [box, { ...box, id: 'b2', name: '另一組' }];
    const r = saveBox(boxes, items, { id: 'b1', name: '改名', itemIds: [1, 4], hiddenId: 4, price: 25 }, NOW);
    assert.ok(r.ok);
    assert.deepEqual(r.boxes.map(b => b.id), ['b1', 'b2'], '位置不變');
    assert.deepEqual(r.boxes[0], { id: 'b1', name: '改名', itemIds: [1, 4], hiddenId: 4, price: 25 });
    assert.equal(r.boxes[1], boxes[1]);
    assert.equal(boxes[0].name, '春日盲盒', '不改傳入的陣列');
    assert.deepEqual(removeBox(boxes, 'b1').map(b => b.id), ['b2']);
    assert.equal(removeBox(boxes, 'zzz').length, 2);
});

test('normalizeBoxes：壞資料丟掉、款式不超過上限', () => {
    assert.deepEqual(normalizeBoxes(undefined), []);
    assert.deepEqual(normalizeBoxes('壞'), []);
    const clean = normalizeBoxes([null, { id: 'a' }, { id: 'b', itemIds: [1], price: 5 }, { id: 'c', itemIds: [1, 2], price: 'x' }, { id: 7, name: '', itemIds: [1, 2, 3, 4, 5, 6, 7, 8], hiddenId: 2, price: 33.6 }]);
    assert.deepEqual(clean, [{ id: '7', name: '盲盒', itemIds: [1, 2, 3, 4, 5, 6], hiddenId: 2, price: 34 }]);
});

test('boxListing／boxText：給 AI 看的盲盒——id 帶前綴、款數、有沒有隱藏款、她還沒抽到幾款', () => {
    const l = boxListing(box, items, 'c1');
    assert.deepEqual(l, { id: 'box:b1', name: '春日盲盒', listPrice: 60, box: { count: 3, hidden: true, left: 3 } });
    assert.ok(l.id.startsWith(BOX_PREFIX));
    const some = [...items, { id: 'g5', owner: 'c1', fromId: 1 }, { id: 'g6', owner: 'c2', fromId: 2 }];
    assert.equal(boxListing(box, some, 'c1').box.left, 2, '她已經有「小熊」了；別人有什麼不影響她');
    assert.equal(boxListing(box, items.filter(i => i.id !== 3), 'c1').box.hidden, false, '隱藏款的設計被刪掉了就不再說有隱藏款');
    assert.equal(boxListing(box, items.filter(i => i.id !== 3), 'c1').box.count, 2);
    assert.equal(boxText({ count: 3, hidden: true, left: 3 }), '盲盒：內含 3 款（含隱藏款），拆開才知道抽到哪一款');
    assert.equal(boxText({ count: 3, hidden: false, left: 1 }), '盲盒：內含 3 款，拆開才知道抽到哪一款（你還有 1 款沒抽到）');
    assert.match(boxText({ count: 3, hidden: true, left: 0 }), /你已經集滿了/);
});

test('drawBox：隱藏款只有 1/12 的機率；抽過的款不會再抽到；全有了回傳 null；沒有隱藏款就平均抽', () => {
    assert.equal(HIDDEN_RATE, 1 / 12);
    assert.deepEqual(drawBox(items, box, 'c1', seq(0.05, 0.9)), { id: 3, hidden: true }, '亂數落在 1/12 以內：隱藏款');
    assert.deepEqual(drawBox(items, box, 'c1', seq(0.09, 0)), { id: 1, hidden: false }, '剛好超過一點點就是普通款');
    assert.deepEqual(drawBox(items, box, 'c1', seq(0.5, 0.99)), { id: 2, hidden: false }, '普通款只有兩款，亂數 0.99 落在最後一款');
    const hasHidden = [...items, { id: 'g5', owner: 'c1', fromId: 3 }];
    assert.deepEqual(drawBox(hasHidden, box, 'c1', seq(0.01, 0)), { id: 1, hidden: false }, '隱藏款她已經有了：不會再抽到');
    const hasNormals = [...items, { id: 'g5', owner: 'c1', fromId: 1 }, { id: 'g6', owner: 'c1', fromId: 2 }];
    assert.deepEqual(drawBox(hasNormals, box, 'c1', seq(0.99)), { id: 3, hidden: true }, '只剩隱藏款：一定抽到');
    const all = [...hasNormals, { id: 'g7', owner: 'c1', fromId: 3 }];
    assert.equal(drawBox(all, box, 'c1', seq(0)), null);
    assert.deepEqual(drawBox(items, { ...box, hiddenId: null }, 'c1', seq(0.01)), { id: 1, hidden: false }, '沒有隱藏款：亂數很小也只是抽第一款，沒有 1/12 的特例');
    assert.deepEqual(drawBox(items, { ...box, hiddenId: null }, 'c1', seq(0.99)), { id: 3, hidden: false }, '原本的隱藏款變成普通的一款');
    assert.deepEqual(drawBox(items, box, 'c2', seq(0.9, 0)), { id: 1, hidden: false }, '別的角色有什麼不影響');
    const real = new Set(Array.from({ length: 200 }, () => drawBox(items, box, 'c1').id));
    assert.ok([...real].every(id => [1, 2, 3].includes(id)));
});

test('buyBox：抽一款複製進她的收藏、回傳盲盒的標價與抽到什麼；隱藏款稀有度是「隱藏」；id 帶不帶前綴都行', () => {
    const r = buyBox(items, [box], 'box:b1', 'c1', NOW, seq(0.5, 0));
    assert.ok(r.ok);
    assert.equal(r.price, 60, '標價是整組盲盒的');
    assert.deepEqual(r.drew, { name: '小熊', hidden: false });
    assert.equal(r.items.length, items.length + 1);
    assert.deepEqual([r.item.owner, r.item.name, r.item.fromId, r.item.rarity, r.item.source], ['c1', '小熊', 1, 'rare', 'user']);
    assert.equal(r.item.price, 20, '她那份的市價是那款自己的成本，不是盲盒標價');
    assert.ok(!('listPrice' in r.item) && !('serial' in r.item));
    const hid = buyBox(items, [box], 'b1', 'c1', NOW, seq(0.01));
    assert.deepEqual(hid.drew, { name: '月亮', hidden: true });
    assert.equal(hid.item.rarity, 'hidden');
    const listed = buyBox([mk(1, '小熊', badge, { listPrice: 33 }), mk(2, '雲朵')], [{ ...box, itemIds: [1, 2], hiddenId: null }], 'b1', 'c1', NOW, seq(0));
    assert.equal(listed.item.price, 33, '那款有標價就用標價');
    assert.equal(items.length, 5, '不改傳入的陣列');
});

test('buyBox：連買直到集滿；集滿了買不了；盲盒不在了、款式都被刪掉了也買不了', () => {
    let cur = items;
    const got = [];
    for (let i = 0; i < 3; i++) { const r = buyBox(cur, [box], 'b1', 'c1', NOW + i, seq(0.5, 0)); assert.ok(r.ok, `第 ${i + 1} 次`); got.push(r.item.fromId); cur = r.items; }
    assert.deepEqual([...got].sort(), [1, 2, 3], '三次抽到三款各一份');
    assert.match(buyBox(cur, [box], 'b1', 'c1', NOW).reason, /集滿/);
    assert.ok(buyBox(cur, [box], 'b1', 'c2', NOW, seq(0.5, 0)).ok, '別的角色照樣可以');
    assert.match(buyBox(items, [box], 'b9', 'c1', NOW).reason, /不賣了/);
    assert.match(buyBox(items, [], 'box:b1', 'c1', NOW).reason, /不賣了/);
    assert.match(buyBox(items.filter(i => ![1, 2, 3].includes(i.id)), [box], 'b1', 'c1', NOW).reason, /集滿/, '款式都被刪掉了：沒有東西可抽');
});

test('marketOf：限量被搶光（soldOut）的設計 2～5 倍；角色抽到的隱藏款 4～8 倍；其他沒有行情；同一件每次一樣', () => {
    const sold = mk(11, '完售品', badge, { listPrice: 100, soldOut: true });
    const m = marketOf(sold);
    assert.ok([2, 2.5, 3, 4, 5].includes(m.mult));
    assert.equal(m.price, Math.round(100 * m.mult));
    assert.deepEqual(marketOf(sold), m);
    const mults = new Set(Array.from({ length: 40 }, (_, i) => marketOf(mk(100 + i, 'x', badge, { listPrice: 100, soldOut: true })).mult));
    assert.ok(mults.size >= 3, '不同的設計倍數不一樣');
    const hid = marketOf({ id: 'g1abc', owner: 'c1', rarity: 'hidden', price: 50 });
    assert.ok([4, 5, 6, 8].includes(hid.mult));
    assert.equal(hid.price, 50 * hid.mult);
    assert.equal(marketOf({ id: 'g2', owner: 'c1', rarity: 'rare', price: 50 }), null);
    assert.equal(marketOf(mk(12, '一般', badge, { listPrice: 100 })), null);
    assert.equal(marketOf({ id: 13, soldOut: true, owner: 'c1', rarity: 'rare', price: 50 }), null, '角色收藏裡的不看 soldOut');
    assert.equal(marketOf(mk(14, '沒標價', badge, { soldOut: true })), null);
    assert.equal(marketOf(null), null);
    assert.equal(marketOf(sold).mult, [2, 2.5, 3, 4, 5][hash(11) % 5]);
});
