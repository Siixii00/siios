import test from 'node:test';
import assert from 'node:assert/strict';
import {
    KINDS, FINISHES, RARITIES, CATEGORIES, KIND_GROUPS, priceOf,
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

test('每一種商品都有名字、圖鑑裡的分類與正的基本價', () => {
    for (const [id, k] of Object.entries(KINDS)) {
        assert.ok(k.name && k.icon, id);
        assert.ok(CATEGORIES.includes(k.category), `${id} 的分類 ${k.category}`);
        assert.ok(k.base > 0, id);
    }
    assert.ok(new Set(Object.values(KINDS).map(k => k.name)).size === Object.keys(KINDS).length, '名字不重複');
});

test('每一種商品都屬於編輯器的一個分組，每個分組都有商品', () => {
    for (const [id, k] of Object.entries(KINDS)) assert.ok(KIND_GROUPS.includes(k.group), `${id} 的分組 ${k.group}`);
    for (const g of KIND_GROUPS) assert.ok(Object.values(KINDS).some(k => k.group === g), g);
});
