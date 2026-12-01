import test from 'node:test';
import assert from 'node:assert/strict';
import {
    CATEGORIES, KINDS, FINISHES, RARITIES, CATALOG, SERIES, priceOf, itemById, weekKey, shelfOf, stockLeft,
    DEFAULT_WEEKLY, ALLOWANCE_CAP_WEEKS, clampWeekly, tickAllowance, spendAllowance
} from '../../js/apps/guzi-guide/data.js';

const T0 = 1_700_000_000_000;
const WEEK = 7 * 86400000;

test('priceOf：種類 × 工藝 × 稀有度；100 以上取 5 的倍數；不認得的回傳 0', () => {
    assert.equal(priceOf('badge'), 20);
    assert.equal(priceOf('badge', 'glitter'), 28);
    assert.equal(priceOf('keychain', 'emboss', 'limited'), 170); // 28 × 2 × 3 = 168 → 170
    assert.equal(priceOf('standee', 'holo', 'hidden'), 585);
    assert.equal(priceOf('nope'), 0);
    assert.equal(priceOf('badge', 'nope'), 0);
    assert.equal(priceOf('badge', 'plain', 'nope'), 0);
});

test('價格依工藝與稀有度單調上升', () => {
    const finishes = Object.keys(FINISHES).sort((a, b) => FINISHES[a].mult - FINISHES[b].mult);
    const prices = finishes.map(f => priceOf('standee', f));
    assert.deepEqual(prices, prices.slice().sort((a, b) => a - b));
    const rarities = Object.keys(RARITIES).sort((a, b) => RARITIES[a].mult - RARITIES[b].mult);
    const rp = rarities.map(r => priceOf('badge', 'plain', r));
    assert.deepEqual(rp, rp.slice().sort((a, b) => a - b));
});

test('商品目錄：id 不重複、種類／工藝／稀有度都合法、有價格、分類對得上圖鑑；隱藏款不上貨架', () => {
    assert.equal(CATALOG.length, SERIES.length * 6);
    assert.equal(new Set(CATALOG.map(i => i.id)).size, CATALOG.length);
    for (const i of CATALOG) {
        assert.ok(KINDS[i.kind] && FINISHES[i.finish] && RARITIES[i.rarity], i.id);
        assert.ok(i.price > 0, i.id);
        assert.ok(CATEGORIES.includes(KINDS[i.kind].category), i.id);
        assert.notEqual(i.rarity, 'hidden', '隱藏款只能從抽賞得到');
        assert.equal(i.rarity === 'limited', i.stock > 0, '限定款才有庫存限制：' + i.id);
    }
    assert.equal(itemById(CATALOG[3].id), CATALOG[3]);
    assert.equal(itemById('zzz'), null);
});

test('weekKey：ISO 週，跨年那幾天算進前一年的第 53 週', () => {
    assert.equal(weekKey(new Date(2021, 0, 3)), '2020-W53');
    assert.equal(weekKey(new Date(2021, 0, 4)), '2021-W1');
    assert.equal(weekKey(new Date(2026, 11, 1)), weekKey(new Date(2026, 11, 6)));
    assert.notEqual(weekKey(new Date(2026, 11, 6)), weekKey(new Date(2026, 11, 7)));
});

test('shelfOf：同一週永遠一樣、8 件不重複、至少 1 件限定、換週會換貨', () => {
    const a = shelfOf('2026-W49');
    assert.deepEqual(a.map(i => i.id), shelfOf('2026-W49').map(i => i.id));
    assert.equal(a.length, 8);
    assert.equal(new Set(a.map(i => i.id)).size, 8);
    for (let w = 1; w <= 52; w++) assert.ok(shelfOf(`2026-W${w}`).some(i => i.rarity === 'limited'), 'W' + w);
    const sets = new Set(Array.from({ length: 10 }, (_, w) => shelfOf(`2026-W${w + 1}`).map(i => i.id).sort().join()));
    assert.ok(sets.size > 5, '每週的貨架應該不太一樣');
});

test('stockLeft：限定款扣掉已賣的；沒有庫存限制的回傳 null', () => {
    const ltd = CATALOG.find(i => i.stock), normal = CATALOG.find(i => !i.stock);
    assert.equal(stockLeft(ltd, {}), ltd.stock);
    assert.equal(stockLeft(ltd, { [ltd.id]: 1 }), ltd.stock - 1);
    assert.equal(stockLeft(ltd, { [ltd.id]: 99 }), 0);
    assert.equal(stockLeft(normal, {}), null);
});

test('tickAllowance：第一次給 1 週；每滿 1 週補 1 週（餘數保留）；封頂；不改原物件', () => {
    const first = tickAllowance({}, T0, 150);
    assert.equal(first.balance, 150);
    assert.equal(first.tickAt, T0);
    const same = tickAllowance(first, T0 + WEEK - 1, 150);
    assert.equal(same.balance, 150);
    const two = tickAllowance(first, T0 + 2 * WEEK + 1000, 150);
    assert.equal(two.balance, 450);
    assert.equal(two.tickAt, T0 + 2 * WEEK);
    const capped = tickAllowance({ balance: 500, tickAt: T0 }, T0 + 10 * WEEK, 150);
    assert.equal(capped.balance, 150 * ALLOWANCE_CAP_WEEKS);
    assert.equal(first.balance, 150);
});

test('spendAllowance：不夠就回傳 null（不扣）；夠就扣；金額不合法回傳 null', () => {
    const s = { balance: 100, tickAt: T0 };
    assert.equal(spendAllowance(s, 101), null);
    assert.equal(spendAllowance(s, 0), null);
    assert.equal(spendAllowance(s, -5), null);
    assert.equal(spendAllowance(s, 'abc'), null);
    assert.equal(spendAllowance(s, 40).balance, 60);
    assert.equal(spendAllowance(s, 100).balance, 0);
    assert.equal(s.balance, 100);
});

test('clampWeekly：夾在 60～400，不是數字就用預設值', () => {
    assert.equal(clampWeekly(10), 60);
    assert.equal(clampWeekly(9999), 400);
    assert.equal(clampWeekly('220'), 220);
    assert.equal(clampWeekly('x'), DEFAULT_WEEKLY);
    assert.equal(clampWeekly(undefined), DEFAULT_WEEKLY);
});
