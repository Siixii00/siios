import test from 'node:test';
import assert from 'node:assert/strict';
import { newBox, drawTicket, drawMany, boxPrizes, lastOnePrize, remainingTickets, isSoldOut, expectedValue, TICKET_PRICE, TIER_IDS } from '../../js/apps/guzi-guide/kuji.js';
import { seededRng } from '../../js/core/seeded.js';

test('newBox：一組 40 張，賞別數量固定；系列依組數輪流', () => {
    const b = newBox(1);
    assert.equal(b.total, 40);
    assert.equal(remainingTickets(b), 40);
    assert.deepEqual(Object.keys(b.remaining), TIER_IDS);
    assert.equal(b.remaining.A, 1);
    assert.equal(b.lastOne, true);
    assert.notEqual(newBox(1).seriesId, newBox(2).seriesId);
    assert.equal(newBox(1).seriesId, newBox(5).seriesId);
    assert.equal(newBox(0).no, 0); // 不合理的組數仍能建出箱子（系列取第一個）
    assert.equal(newBox(0).seriesId, newBox(1).seriesId);
});

test('drawTicket：每次剛好少一張；rng 決定落在哪個賞別（越前面越稀有）；不改原箱子', () => {
    const b = newBox(1);
    const first = drawTicket(b, () => 0);
    assert.equal(first.prize.tier, 'A');
    assert.equal(first.box.remaining.A, 0);
    assert.equal(remainingTickets(first.box), 39);
    assert.equal(b.remaining.A, 1);
    assert.equal(drawTicket(b, () => 0.9999).prize.tier, 'F');
    assert.equal(drawTicket(b, () => 1 / 40).prize.tier, 'B'); // 第 2 張籤起算 B
});

test('抽完一整組：每個賞別剛好出現它的張數；Last One 只在最後一張出現一次', () => {
    for (const no of [1, 2, 3, 4]) {
        const { box, results } = drawMany(newBox(no), 100, seededRng(no * 7919));
        assert.equal(results.length, 40, '抽完就停');
        assert.ok(isSoldOut(box));
        const counts = {};
        results.forEach(r => { counts[r.prize.tier] = (counts[r.prize.tier] || 0) + 1; });
        boxPrizes(newBox(no)).forEach(p => assert.equal(counts[p.tier], p.count, `${no} 組 ${p.tier} 賞`));
        assert.equal(results.filter(r => r.lastOne).length, 1);
        assert.ok(results[39].lastOne, 'Last One 在最後一張');
        assert.equal(results[39].lastOne.id, lastOnePrize(newBox(no)).id);
        assert.equal(box.lastOne, false);
        assert.throws(() => drawTicket(box), /抽完/);
    }
});

test('機率 ＝ 剩餘張數 ÷ 剩餘總張數；小獎被抽走後，大獎機率變高', () => {
    const b = newBox(1);
    const odds = boxPrizes(b);
    assert.ok(Math.abs(odds.reduce((s, p) => s + p.odds, 0) - 1) < 1e-9);
    assert.equal(odds.find(p => p.tier === 'A').odds, 1 / 40);
    assert.equal(odds.find(p => p.tier === 'F').odds, 18 / 40);
    // 一直抽到最後一個賞別（F），抽 18 次後剩 22 張，A 賞還在
    const { box } = drawMany(b, 18, () => 0.9999);
    assert.equal(box.remaining.F, 0);
    const after = boxPrizes(box);
    assert.equal(after.find(p => p.tier === 'A').odds, 1 / 22);
    assert.ok(after.find(p => p.tier === 'A').odds > 1 / 40);
    assert.equal(after.find(p => p.tier === 'F').odds, 0);
});

test('賞別與稀有度：越前面越稀有越貴；A 賞與 Last One 是隱藏款', () => {
    const ps = boxPrizes(newBox(1));
    for (let i = 1; i < ps.length; i++) assert.ok(ps[i - 1].price > ps[i].price, `${ps[i - 1].tier} > ${ps[i].tier}`);
    assert.equal(ps[0].rarity, 'hidden');
    assert.equal(lastOnePrize(newBox(1)).rarity, 'hidden');
    assert.ok(ps.every(p => p.name.startsWith(p.series + '・')));
    assert.ok(ps.every(p => p.id.startsWith(newBox(1).seriesId + ':')));
});

test('票價合理：期望值略低於票價（0.6～1 倍），每個系列都一樣', () => {
    for (const no of [1, 2, 3, 4]) {
        const ratio = expectedValue(newBox(no)) / TICKET_PRICE;
        assert.ok(ratio > 0.6 && ratio < 1, `第 ${no} 組 ${ratio.toFixed(2)}`);
    }
});

test('大量模擬：平均每張籤的獎品價值接近期望值', () => {
    const rng = seededRng(42);
    let sum = 0, n = 0;
    for (let i = 0; i < 300; i++) {
        const { results } = drawMany(newBox(1), 40, rng);
        results.forEach(r => { sum += r.prize.price; n++; });
    }
    // 整組抽完時每個賞別的張數固定，所以平均值就是期望值（不受亂數影響）
    assert.ok(Math.abs(sum / n - expectedValue(newBox(1))) < 1e-9);
});
