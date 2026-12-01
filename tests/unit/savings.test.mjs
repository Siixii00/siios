import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, RATE_PER_DAY, EARN_CAP, CATCHUP_DAYS, FIXED_DAYS, FIXED_RATE, FIXED_MAX, emptyPot, settle, deposit, withdraw, totalOf, perDay, openFixed, fixedStatus, claimFixed, breakFixed } from '../../js/core/savings.js';

const T0 = Date.UTC(2026, 11, 1);

test('活存：放一天利息 0.5%，利息會滾進去', () => {
    let p = deposit(emptyPot(T0), 10000, T0);
    p = settle(p, T0 + DAY);
    assert.equal(Math.round(p.interest), 50);
    p = settle(p, T0 + 2 * DAY);
    assert.equal(Math.round(p.interest * 100) / 100, 100.25); // 第二天的利息算在 10050 上
});

test('頻繁開關 App 不會少算也不會多算（利息只看經過的時間）', () => {
    let a = deposit(emptyPot(T0), 8000, T0);
    let b = a;
    for (let i = 1; i <= 1440; i++) b = settle(b, T0 + i * 60000); // 一天每分鐘看一次
    a = settle(a, T0 + DAY);
    assert.ok(Math.abs(a.interest - b.interest) < 0.5, `${a.interest} vs ${b.interest}`);
});

test('只有前 $20,000 生利息，一天最多約 $100', () => {
    const p = settle(deposit(emptyPot(T0), 500000, T0), T0 + DAY);
    assert.equal(Math.round(p.interest), Math.round(EARN_CAP * RATE_PER_DAY));
    assert.equal(perDay(p), 100);
});

test('很久沒開 App，最多補 30 天', () => {
    const p = settle(deposit(emptyPot(T0), 1000, T0), T0 + 400 * DAY);
    const thirty = settle(deposit(emptyPot(T0), 1000, T0), T0 + CATCHUP_DAYS * DAY);
    assert.equal(p.interest, thirty.interest);
});

test('時鐘倒退不會產生負利息', () => {
    const p = settle(deposit(emptyPot(T0), 1000, T0), T0 - DAY);
    assert.equal(p.interest, 0);
});

test('領出先領利息、再領本金；不夠領會報錯', () => {
    let p = settle(deposit(emptyPot(T0), 10000, T0), T0 + DAY); // 利息 50
    const r = withdraw(p, 80, T0 + DAY);
    assert.equal(r.interest, 50);
    assert.equal(r.principal, 30);
    assert.equal(totalOf(r.pot), 10050 - 80);
    assert.throws(() => withdraw(p, 20000, T0 + DAY), /不夠領/);
    assert.throws(() => withdraw(p, 0, T0 + DAY));
});

test('定存：一次一筆、有上限、7 天後 +5%', () => {
    let p = openFixed(emptyPot(T0), 10000, T0);
    assert.throws(() => openFixed(p, 100, T0), /已經有一筆/);
    assert.throws(() => openFixed(emptyPot(T0), FIXED_MAX + 1, T0), /最多/);
    let st = fixedStatus(p, T0 + 3 * DAY);
    assert.equal(st.mature, false);
    assert.equal(st.interest, 10000 * FIXED_RATE);
    assert.throws(() => claimFixed(p, T0 + 3 * DAY), /還沒到期/);
    const r = claimFixed(p, T0 + FIXED_DAYS * DAY);
    assert.equal(r.principal, 10000);
    assert.equal(r.interest, 500);
    assert.equal(r.pot.fixed, null);
});

test('定存提前解約只退本金', () => {
    const p = openFixed(emptyPot(T0), 5000, T0);
    const r = breakFixed(p, T0 + 2 * DAY);
    assert.equal(r.principal, 5000);
    assert.equal(r.pot.fixed, null);
    assert.throws(() => breakFixed(r.pot, T0 + 3 * DAY), /沒有定存/);
});

test('定存的本金不算在活存裡（開定存之後，活存不會重複生息）', () => {
    let p = deposit(emptyPot(T0), 1000, T0);
    p = openFixed(p, 10000, T0);
    p = settle(p, T0 + DAY);
    assert.equal(Math.round(p.interest), 5); // 只有活存的 $1,000 生息
});

test('每天最多從零錢罐＋定存拿到的利息，有明確上限', () => {
    // 活存 $100／天 + 定存 $20,000 × 5% ÷ 7 天 ≈ $143／天
    const perDayMax = EARN_CAP * RATE_PER_DAY + FIXED_MAX * FIXED_RATE / FIXED_DAYS;
    assert.ok(perDayMax < 250, String(perDayMax));
});
