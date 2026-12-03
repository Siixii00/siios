import test from 'node:test';
import assert from 'node:assert/strict';
import {
    DAY, PREORDER_DAYS, MAX_PREORDER_DAYS, MAX_LIMIT, MAX_ARRIVED_KEPT, isPreorder, pendingOrders, setSupply, supplyOf, supplyText,
    buyItem, recordMissed, settle, arrivalLine, regretLine, arrivalMemoryText, regretMemoryText
} from '../../js/apps/guzi-guide/shop-orders.js';
import { applySale } from '../../js/apps/guzi-guide/shop-core.js';

const NOW = new Date(2026, 11, 1, 12).getTime();
const design = { v: 1, kind: 'standee', finish: 'laser', bg: '#ffffff', layers: [] };
const mine = (over = {}) => ({ id: 101, name: '月白茶會', category: '立牌', kind: 'standee', finish: 'laser', source: 'design', design, thumb: 'x', listPrice: 150, ...over });
const pre = (days = 30, over = {}) => ({ days, limit: null, until: NOW + days * DAY, missed: [], ...over });

test('常用等待天數：2 週、1 個月、3 個月', () => {
    assert.deepEqual(PREORDER_DAYS, [14, 30, 90]);
});

test('isPreorder：有預購設定而且到貨日還沒到才算；剛好到貨那一刻就不算', () => {
    assert.ok(isPreorder(mine({ preorder: pre() }), NOW));
    assert.ok(!isPreorder(mine({ preorder: pre() }), NOW + 30 * DAY));
    assert.ok(!isPreorder(mine({ preorder: pre() }), NOW + 31 * DAY));
    assert.ok(!isPreorder(mine(), NOW));
    assert.ok(!isPreorder(undefined, NOW));
});

test('setSupply：設成預購——算出到貨日、限量；不改傳入的陣列', () => {
    const items = [mine()];
    const r = setSupply(items, 101, { mode: 'preorder', days: 90, limit: 5 }, NOW);
    assert.ok(r.ok);
    assert.deepEqual(r.preorder, { days: 90, limit: 5, until: NOW + 90 * DAY, missed: [] });
    assert.equal(r.items[0].preorder, r.preorder);
    assert.ok(!('preorder' in items[0]));
    assert.equal(setSupply(items, 101, { mode: 'preorder', days: 14.4, limit: '' }, NOW).preorder.limit, null, '限量留空是不限量');
    assert.equal(setSupply(items, 101, { mode: 'preorder', days: '30', limit: 0 }, NOW).preorder.days, 30);
    assert.equal(setSupply(items, '101', { mode: 'preorder', days: 30 }, NOW).ok, true, 'id 是字串也找得到');
});

test('setSupply：填錯會說明原因；找不到或不是自己的設計不能設', () => {
    const items = [mine(), mine({ id: 102, design: undefined }), mine({ id: 103, owner: 'c1' })];
    for (const days of [0, -3, 'x', undefined, MAX_PREORDER_DAYS + 1]) assert.match(setSupply(items, 101, { mode: 'preorder', days }, NOW).reason, /1～365 天/, String(days));
    assert.equal(setSupply(items, 101, { mode: 'preorder', days: MAX_PREORDER_DAYS }, NOW).ok, true);
    for (const limit of ['x', -1, MAX_LIMIT + 1]) assert.match(setSupply(items, 101, { mode: 'preorder', days: 30, limit }, NOW).reason, /限量/, String(limit));
    assert.match(setSupply(items, 999, { mode: 'stock' }, NOW).reason, /找不到/);
    assert.match(setSupply(items, 102, { mode: 'stock' }, NOW).reason, /找不到/);
    assert.match(setSupply(items, 103, { mode: 'stock' }, NOW).reason, /找不到/);
});

test('setSupply：等待天數沒變只改限量（到貨日不往後延）；天數變了重算到貨日但保留來不及買的名單', () => {
    const items = [mine({ preorder: pre(30, { missed: ['c9'] }) })];
    const later = NOW + 10 * DAY;
    const sameDays = setSupply(items, 101, { mode: 'preorder', days: 30, limit: 3 }, later).preorder;
    assert.equal(sameDays.until, NOW + 30 * DAY);
    assert.equal(sameDays.limit, 3);
    assert.deepEqual(sameDays.missed, ['c9']);
    const changed = setSupply(items, 101, { mode: 'preorder', days: 90, limit: null }, later).preorder;
    assert.equal(changed.until, later + 90 * DAY);
    assert.deepEqual(changed.missed, ['c9']);
    const over = [mine({ preorder: pre(30, { until: NOW - DAY }) })];
    assert.equal(setSupply(over, 101, { mode: 'preorder', days: 30 }, NOW).preorder.until, NOW + 30 * DAY, '上一輪已經結束，這是新的一輪');
    assert.deepEqual(setSupply(over, 101, { mode: 'preorder', days: 30 }, NOW).preorder.missed, [], '上一輪已經結束，來不及買的名單不帶過來');
});

test('setSupply：改回現貨——預購中就是提早結束（到貨日改成現在），沒有預購就不動', () => {
    const items = [mine({ preorder: pre(30) })];
    const r = setSupply(items, 101, { mode: 'stock' }, NOW + 5 * DAY);
    assert.ok(r.ok);
    assert.equal(r.preorder, null);
    assert.equal(r.items[0].preorder.until, NOW + 5 * DAY);
    assert.ok(!isPreorder(r.items[0], NOW + 5 * DAY));
    assert.equal(items[0].preorder.until, NOW + 30 * DAY, '不改傳入的陣列');
    const plain = [mine()];
    assert.equal(setSupply(plain, 101, { mode: 'stock' }, NOW).items, plain);
    const done = [mine({ preorder: pre(30, { until: NOW - DAY }) })];
    assert.equal(setSupply(done, 101, { mode: 'stock' }, NOW).items[0].preorder.until, NOW - DAY, '已經結束的不再往後改');
});

test('supplyOf／supplyText：到貨日、還剩幾天、限量與已訂、額滿、她自己訂了沒；現貨是 null', () => {
    const item = mine({ preorder: pre(30, { limit: 2 }) });
    const orders = [{ id: 'o1', itemId: 101, charId: 'c1', at: NOW }, { id: 'o2', itemId: '101', charId: 'c2', at: NOW, arrivedAt: NOW }, { id: 'o3', itemId: 999, charId: 'c3', at: NOW }];
    const s = supplyOf(item, orders, 'c1', NOW);
    assert.deepEqual({ ...s, until: undefined }, { until: undefined, left: 30, limit: 2, ordered: 1, full: false, mine: true });
    assert.equal(supplyOf(item, orders, 'c2', NOW).mine, false, '已經到貨的訂單不算在等的');
    assert.ok(supplyOf(item, [...orders, { id: 'o4', itemId: 101, charId: 'c4', at: NOW }], 'c9', NOW).full);
    assert.equal(supplyOf(item, [], 'c1', NOW + 29.5 * DAY).left, 1, '最後半天也算 1 天');
    assert.equal(supplyOf(mine(), orders, 'c1', NOW), null);
    assert.equal(supplyOf(item, orders, 'c1', NOW + 31 * DAY), null);
    const d = new Date(item.preorder.until);
    assert.equal(supplyText(s), `預購：${d.getMonth() + 1}/${d.getDate()} 到貨（約 30 天後，限量 2 份、已訂 1 份），你已經訂了`);
    assert.match(supplyText({ ...s, ordered: 2, full: true, mine: false }), /已額滿不能再訂/);
    assert.doesNotMatch(supplyText({ ...s, limit: null, mine: false }), /限量|你已經訂了/);
    assert.equal(supplyText(null), '');
});

test('buyItem：現貨跟以前一樣（馬上複製一份進她的收藏、沒有 until）', () => {
    const items = [mine()];
    const r = buyItem(items, [], 101, 'c1', NOW);
    assert.ok(r.ok);
    assert.equal(r.items.length, 2);
    assert.equal(r.item.owner, 'c1');
    assert.deepEqual(r.orders, []);
    assert.ok(!('until' in r));
    assert.equal(r.price, 150);
    assert.match(buyItem([mine({ listPrice: undefined })], [], 101, 'c1', NOW).reason, /沒有上架/);
});

test('buyItem：預購下一張訂單，不進收藏、不動設計；訂單記得名稱與下單時的標價', () => {
    const items = [mine({ preorder: pre(30) })];
    const r = buyItem(items, [], 101, 'c1', NOW);
    assert.ok(r.ok);
    assert.equal(r.items, items, '收藏不變');
    assert.equal(r.until, NOW + 30 * DAY);
    assert.equal(r.price, 150);
    assert.deepEqual(r.item, { name: '月白茶會', rarity: 'rare' });
    assert.equal(r.orders.length, 1);
    assert.deepEqual({ ...r.order, id: undefined }, { id: undefined, itemId: 101, itemName: '月白茶會', charId: 'c1', at: NOW, price: 150 });
    assert.ok(r.order.id);
    assert.equal(r.orders[0], r.order);
    assert.deepEqual(pendingOrders(r.orders), r.orders);
});

test('buyItem：已經有了、已經訂過不能再訂；額滿了不能訂（回傳 full）；沒上架的預購也不能訂；別的角色可以', () => {
    const owned = [mine({ preorder: pre(30) }), { id: 'g1', owner: 'c1', fromId: 101 }];
    assert.match(buyItem(owned, [], 101, 'c1', NOW).reason, /已經有這一件/);
    const items = [mine({ preorder: pre(30, { limit: 2 }) })];
    const first = buyItem(items, [], 101, 'c1', NOW);
    assert.match(buyItem(items, first.orders, 101, 'c1', NOW).reason, /已經預購過/);
    const second = buyItem(items, first.orders, 101, 'c2', NOW);
    assert.ok(second.ok, '別的角色可以');
    const full = buyItem(items, second.orders, 101, 'c3', NOW);
    assert.equal(full.ok, false);
    assert.equal(full.full, true);
    assert.match(full.reason, /額滿/);
    assert.ok(!('full' in buyItem(owned, [], 101, 'c1', NOW)));
    assert.match(buyItem([mine({ preorder: pre(30), listPrice: undefined })], [], 101, 'c1', NOW).reason, /沒有上架/);
    const arrivedOnly = [{ id: 'o1', itemId: 101, charId: 'c1', at: NOW, arrivedAt: NOW }];
    assert.ok(buyItem(items, arrivedOnly, 101, 'c1', NOW).ok, '已經到貨的舊訂單不擋');
    assert.ok(buyItem([mine({ preorder: pre(30, { limit: 1 }) })], [{ id: 'o9', itemId: 101, charId: 'c9', at: NOW, arrivedAt: NOW }], 101, 'c1', NOW).ok, '已經到貨的不佔限量');
    assert.ok(buyItem([mine({ preorder: pre(30, { until: NOW }) })], [], 101, 'c1', NOW).item.owner, '到貨日一到就是現貨');
});

test('recordMissed：額滿來不及買的角色記在預購上，同一個只記一次；沒有預購就不動', () => {
    const items = [mine({ preorder: pre(30) })];
    const r = recordMissed(items, 101, 'c1');
    assert.deepEqual(r[0].preorder.missed, ['c1']);
    assert.deepEqual(items[0].preorder.missed, [], '不改傳入的陣列');
    assert.equal(recordMissed(r, 101, 'c1'), r);
    assert.deepEqual(recordMissed(r, '101', 'c2')[0].preorder.missed, ['c1', 'c2']);
    const plain = [mine()];
    assert.equal(recordMissed(plain, 101, 'c1'), plain);
    assert.equal(recordMissed(plain, 999, 'c1'), plain);
});

test('settle：沒有到貨日到了的預購就什麼都不做', () => {
    const items = [mine({ preorder: pre(30) })], orders = buyItem(items, [], 101, 'c1', NOW).orders;
    const r = settle(items, orders, NOW + DAY);
    assert.equal(r.changed, false);
    assert.equal(r.items, items);
    assert.equal(r.orders, orders);
    assert.deepEqual([r.arrivals, r.regrets], [[], []]);
    assert.equal(settle([mine()], [], NOW).changed, false);
});

test('settle：到貨日到了，把設計放進每位下過單的角色收藏、訂單標成已到貨並帶固定的反應、預購設定拿掉', () => {
    let items = [mine({ preorder: pre(30) })], orders = [];
    for (const c of ['c1', 'c2']) { const r = buyItem(items, orders, 101, c, NOW + (c === 'c1' ? 0 : DAY)); orders = r.orders; }
    const later = NOW + 40 * DAY;
    const r = settle(items, orders, later);
    assert.ok(r.changed);
    assert.equal(r.arrivals.length, 2);
    assert.deepEqual(r.arrivals.map(a => a.order.charId), ['c1', 'c2']);
    assert.ok(r.arrivals.every(a => a.delivered));
    assert.deepEqual(r.arrivals.map(a => a.days), [30, 29], '等了幾天（從下單到貨日）');
    const copies = r.items.filter(i => i.owner);
    assert.deepEqual(copies.map(i => [i.owner, i.name, i.fromId, i.price, i.source]), [['c1', '月白茶會', 101, 150, 'user'], ['c2', '月白茶會', 101, 150, 'user']]);
    assert.ok(copies.every(i => !('preorder' in i) && !('listPrice' in i)));
    assert.ok(!('preorder' in r.items[0]), '預購設定拿掉，之後就是現貨');
    assert.equal(r.items[0].listPrice, 150, '還在架上');
    assert.ok(r.orders.every(o => o.arrivedAt === later && typeof o.reaction === 'string' && o.reaction));
    assert.deepEqual(pendingOrders(r.orders), []);
    assert.ok(items[0].preorder && orders.every(o => !o.arrivedAt), '不改傳入的資料');
    assert.equal(settle(r.items, r.orders, later + DAY).changed, false, '整理過就不會再來一次');
});

test('settle：設計下架了也照樣送到，用下單當時的標價；她已經有一份就不重複送，但訂單還是結案', () => {
    const items = [mine({ listPrice: undefined, preorder: pre(30, { until: NOW }) }), { id: 'g1', owner: 'c2', fromId: 101, name: '月白茶會' }];
    const orders = [{ id: 'o1', itemId: 101, itemName: '月白茶會', charId: 'c1', at: NOW - 30 * DAY, price: 120 }, { id: 'o2', itemId: 101, itemName: '月白茶會', charId: 'c2', at: NOW - 30 * DAY, price: 120 }];
    const r = settle(items, orders, NOW);
    assert.equal(r.items.filter(i => i.owner === 'c1').length, 1);
    assert.equal(r.items.find(i => i.owner === 'c1').price, 120);
    assert.equal(r.items.filter(i => i.owner === 'c2').length, 1, '沒有重複送');
    assert.deepEqual(r.arrivals.map(a => a.delivered), [true, false]);
    assert.ok(r.orders.every(o => o.arrivedAt));
});

test('settle：改回現貨提早結束，已經訂的也會到貨；設計被刪掉的訂單直接丟掉', () => {
    const items = [mine({ preorder: pre(90) })];
    const orders = buyItem(items, [], 101, 'c1', NOW).orders;
    const ended = setSupply(items, 101, { mode: 'stock' }, NOW + 3 * DAY).items;
    const r = settle(ended, orders, NOW + 3 * DAY);
    assert.equal(r.arrivals.length, 1);
    assert.equal(r.arrivals[0].days, 3);
    assert.ok(r.items.some(i => i.owner === 'c1'));
    const gone = settle([], [{ id: 'o1', itemId: 5, itemName: '沒了', charId: 'c1', at: NOW }, { id: 'o2', itemId: 5, charId: 'c1', at: NOW, arrivedAt: NOW, reaction: '好' }], NOW);
    assert.ok(gone.changed);
    assert.deepEqual(gone.orders.map(o => o.id), ['o2'], '還在等的丟掉、已到貨的歷史留著');
    assert.deepEqual(gone.arrivals, []);
});

test('settle：額滿來不及買、也沒訂到的角色，到貨時留一則「來不及買」；訂到了或已經有的不留', () => {
    const items = [mine({ preorder: pre(30, { limit: 1, missed: ['c2', 'c3', 'c4'] }) }), { id: 'g9', owner: 'c4', fromId: 101 }];
    const orders = buyItem(items, [], 101, 'c1', NOW).orders.concat([{ id: 'oz', itemId: 101, itemName: 'x', charId: 'c3', at: NOW }]);
    const r = settle(items, orders, NOW + 31 * DAY);
    assert.deepEqual(r.regrets.map(g => g.charId), ['c2'], '只有 c2：c3 後來訂到、c4 已經有了');
    const g = r.regrets[0];
    assert.deepEqual([g.itemId, g.itemName], [101, '月白茶會']);
    assert.equal(g.text, regretLine('c2101'));
    assert.deepEqual(settle([mine({ preorder: pre(30, { until: NOW }) })], [], NOW).regrets, [], '沒有人來不及買就沒有');
});

test('settle：已到貨的訂單最多留 20 筆，先丟最舊的', () => {
    const items = [mine({ preorder: pre(30, { until: NOW }) })];
    const old = Array.from({ length: MAX_ARRIVED_KEPT + 3 }, (_, i) => ({ id: `old${i}`, itemId: 101, itemName: 'x', charId: `c${i}`, at: NOW - 40 * DAY, arrivedAt: NOW - 20 * DAY + i }));
    const r = settle(items, [...old, { id: 'new', itemId: 101, itemName: 'x', charId: 'cz', at: NOW - 30 * DAY }], NOW);
    assert.equal(r.orders.filter(o => o.arrivedAt).length, MAX_ARRIVED_KEPT);
    assert.ok(r.orders.some(o => o.id === 'new'), '剛到貨的留著');
    assert.ok(!r.orders.some(o => o.id === 'old0') && !r.orders.some(o => o.id === 'old3'), '最舊的先丟');
    assert.ok(r.orders.some(o => o.id === 'old4'));
});

test('到貨與來不及買的話：固定的、依等待天數分口氣、同一張訂單每次都一樣', () => {
    const bucket = days => new Set(Array.from({ length: 40 }, (_, i) => arrivalLine(days, `s${i}`)));
    assert.equal(arrivalLine(14, 'o1'), arrivalLine(14, 'o1'));
    const [short, long, huge] = [bucket(14), bucket(60), bucket(120)];
    assert.ok(short.size >= 2 && long.size >= 2 && huge.size >= 2, '不同訂單會挑到不同句');
    for (const [a, b] of [[short, long], [short, huge], [long, huge]]) assert.equal([...a].filter(x => b.has(x)).length, 0, '短、長、很久的口氣不一樣');
    assert.deepEqual(bucket(29), short, '29 天還算「很快」');
    assert.deepEqual(bucket(30), long, '30 天起算「等了很久」');
    assert.deepEqual(bucket(89), long);
    assert.deepEqual(bucket(90), huge, '90 天起算「好幾個月」');
    assert.ok(regretLine('a') && regretLine('a') === regretLine('a'));
    assert.match(regretLine('x'), /預覽圖|後悔|好看/);
});

test('記憶的文字：到貨與來不及買，寫進角色記憶', () => {
    assert.equal(arrivalMemoryText('小晴', '月白茶會', '等了好久，終於拿到了……值得！', '阿花'), '小晴預購的阿花設計「月白茶會」到貨了，收進她的收藏：等了好久，終於拿到了……值得！');
    assert.match(regretMemoryText('小晴', '月白茶會', '好看到犯規', '阿花'), /阿花設計的「月白茶會」到貨了，小晴當初想預購卻額滿沒買到.*好看到犯規/);
    assert.match(arrivalMemoryText('小晴', 'x', 'y'), /用戶設計/);
    assert.ok(arrivalMemoryText('小晴', 'x', 'y'.repeat(999)).length <= 300);
});

test('applySale 的 delivery：已經下架的設計也能送到、用指定的標價；一般購買還是要上架', () => {
    const unlisted = [mine({ listPrice: undefined })];
    assert.match(applySale(unlisted, 101, 'c1', NOW).reason, /沒有上架/);
    const r = applySale(unlisted, 101, 'c1', NOW, { delivery: true, price: 99 });
    assert.ok(r.ok);
    assert.equal(r.price, 99);
    assert.equal(r.item.price, 99);
    assert.equal(applySale([mine()], 101, 'c1', NOW, { delivery: true }).price, 150, '沒指定就用目前標價');
    assert.match(applySale(unlisted, 999, 'c1', NOW, { delivery: true }).reason, /找不到/);
    assert.match(applySale([mine({ owner: 'c9' })], 101, 'c1', NOW, { delivery: true }).reason, /找不到/);
    assert.match(applySale([mine({ design: undefined })], 101, 'c1', NOW, { delivery: true }).reason, /找不到/);
    const dup = applySale(r.items, 101, 'c1', NOW + 1, { delivery: true });
    assert.match(dup.reason, /已經有這一件/);
});
