import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MASTERY_AT, LUCK_HARVESTS, starsOf, perkOf, masteryReward, goldenChance, rollGolden, visitorOffer, migrateSaved, REMOVED_CROPS, DAILY_GOALS, dailyReward, dailyFor, dailyDone, rollStreak } from '../../js/apps/farm/game.js';

test('作物精通：收成 8／25／60 次依序拿到 1／2／3 星，星星縮短生長時間', () => {
    assert.deepEqual(MASTERY_AT, [8, 25, 60]);
    assert.deepEqual([0, 7, 8, 24, 25, 59, 60, 999].map(starsOf), [0, 0, 1, 1, 2, 2, 3, 3]);
    assert.equal(perkOf(0), 0);
    assert.ok(Math.abs(perkOf(3) - 0.15) < 1e-9);
});

test('作物精通獎金：星星越高越多，賣價越高的作物越多', () => {
    const cheap = { sell: 45 }, dear = { sell: 1500 };
    assert.equal(masteryReward(cheap, 1), 90);
    assert.ok(masteryReward(cheap, 3) > masteryReward(cheap, 1));
    assert.ok(masteryReward(dear, 1) > masteryReward(cheap, 3));
});

test('金色收成：基本機率 8%，有幸運符時變 33%；機率邊界由亂數決定', () => {
    assert.equal(goldenChance(0), 0.08);
    assert.ok(Math.abs(goldenChance(3) - 0.33) < 1e-9);
    assert.equal(rollGolden(() => 0.079, 0), true);
    assert.equal(rollGolden(() => 0.08, 0), false);
    assert.equal(rollGolden(() => 0.2, 0), false);
    assert.equal(rollGolden(() => 0.2, 3), true);
    assert.equal(LUCK_HARVESTS, 5);
});

test('旅行商人：倉庫空的送幸運符；有東西就挑總價值最高的，最多收購 5 個、換幸運符最多收 3 個', () => {
    const price = id => ({ c1: 50, c2: 100, p1: 40 }[id]);
    assert.deepEqual(visitorOffer({}, price), { kind: 'gift' });
    assert.deepEqual(visitorOffer({ c1: 1 }, price), { kind: 'gift' }); // 只有 1 件不夠談生意
    const o = visitorOffer({ c1: 9, c2: 2, p1: 1 }, price);
    assert.equal(o.kind, 'trade');
    assert.equal(o.item, 'c1'); // 9×50 > 2×100
    assert.equal(o.qty, 5);
    assert.equal(o.pay, Math.round(5 * 50 * 1.5));
    assert.equal(o.swap, 3);
    assert.equal(visitorOffer({ c2: 2 }, price).qty, 2);
    assert.equal(visitorOffer({ c2: 2 }, price).swap, 2);
});

test('存檔遷移：下架作物的種子與庫存按原價退錢，其餘原封不動', () => {
    assert.deepEqual(Object.keys(REMOVED_CROPS), ['c9', 'c10', 'c11', 'c12']);
    const saved = {
        plots: [{ cropId: 'c1', plantedAt: 1, cut: 0 }, { cropId: 'c9', plantedAt: 2, cut: 0 }, null],
        inv: { c1: 4, c10: 3, p1: 2, c12: 1 },
        orders: { date: 'd', list: [{ id: 'o1', item: 'c1' }] },
        mastery: { c1: 9, c11: 40 },
        level: 7
    };
    const { saved: out, refund } = migrateSaved(saved);
    assert.equal(refund, 200 + 3 * 540 + 1 * 1500);
    assert.deepEqual(out.plots, [{ cropId: 'c1', plantedAt: 1, cut: 0 }, null, null]);
    assert.deepEqual(out.inv, { c1: 4, p1: 2 });
    assert.deepEqual(out.orders, saved.orders); // 訂單沒用到下架作物就保留
    assert.deepEqual(out.mastery, { c1: 9 });
    assert.equal(out.level, 7);
});

test('存檔遷移：訂單用到下架作物就整批重開；空存檔或沒有下架作物時退款為 0', () => {
    const { saved } = migrateSaved({ orders: { date: 'd', list: [{ id: 'o1', item: 'c9' }] } });
    assert.deepEqual(saved.orders, { date: '', list: [] });
    assert.equal(migrateSaved({}).refund, 0);
    assert.deepEqual(migrateSaved({}).saved.inv, {});
    assert.equal(migrateSaved({ plots: [{ cropId: 'c4' }], inv: { c4: 5 } }).refund, 0);
});

test('今日清單：三件事都做完才算完成；換天重開、同一天保留進度與領獎狀態', () => {
    assert.deepEqual(DAILY_GOALS.map(g => g.id), ['harvest', 'water', 'order']);
    const day = dailyFor(undefined, '2026-11-30');
    assert.deepEqual(day, { date: '2026-11-30', progress: {}, claimed: false });
    assert.equal(dailyDone(day), false);
    const almost = { ...day, progress: { harvest: 3, water: 3, order: 0 } };
    assert.equal(dailyDone(almost), false);
    const done = { ...almost, progress: { harvest: 5, water: 3, order: 1 } };
    assert.equal(dailyDone(done), true, '超過目標也算');
    assert.deepEqual(dailyFor({ ...done, claimed: true }, '2026-11-30'), { ...done, claimed: true });
    assert.deepEqual(dailyFor(done, '2026-12-1'), { date: '2026-12-1', progress: {}, claimed: false });
    const kept = dailyFor(done, '2026-11-30');
    assert.notEqual(kept.progress, done.progress, '回傳的是副本，不會改到原本的存檔物件');
});

test('連續天數：昨天來過 +1、今天已記過不變、中斷從 1 重來；獎金隨天數增加到第 7 天', () => {
    assert.deepEqual(rollStreak(undefined, 'd2', 'd1'), { last: 'd2', n: 1 });
    assert.deepEqual(rollStreak({ last: 'd1', n: 3 }, 'd2', 'd1'), { last: 'd2', n: 4 });
    assert.deepEqual(rollStreak({ last: 'd2', n: 4 }, 'd2', 'd1'), { last: 'd2', n: 4 });
    assert.deepEqual(rollStreak({ last: 'd0', n: 9 }, 'd2', 'd1'), { last: 'd2', n: 1 });
    assert.deepEqual([1, 2, 3, 7, 8, 30].map(dailyReward), [100, 130, 160, 280, 280, 280]);
    assert.equal(dailyReward(0), 100);
    assert.equal(dailyReward(undefined), 100);
});

// ───── 市集每日收購額度 ─────
import { MARKET_CAP_PER_PLOT, marketCap, marketFor, marketLeft, unitsWithin, planSellAll, payoutWithin, dailyReward as dailyRewardFor } from '../../js/apps/farm/game.js';

test('市集額度：每塊農地 $250（6 塊 $1,500、12 塊 $3,000）；換天歸零、同一天保留已賣的錢', () => {
    assert.equal(MARKET_CAP_PER_PLOT, 250);
    assert.equal(marketCap(6), 1500);
    assert.equal(marketCap(12), 3000);
    assert.deepEqual(marketFor(null, '2026-12-1'), { date: '2026-12-1', sold: 0 });
    assert.deepEqual(marketFor({ date: '2026-12-1', sold: 400 }, '2026-12-1'), { date: '2026-12-1', sold: 400 });
    assert.deepEqual(marketFor({ date: '2026-11-30', sold: 1500 }, '2026-12-1'), { date: '2026-12-1', sold: 0 });
    assert.equal(marketLeft({ date: 'x', sold: 400 }, 6), 1100);
    assert.equal(marketLeft({ date: 'x', sold: 9999 }, 6), 0);
    assert.equal(marketLeft(null, 7), 1750);
});

test('額度內最多能賣幾個：不夠一個就是 0，不會賣超過', () => {
    assert.equal(unitsWithin(1000, 300, 10), 3);
    assert.equal(unitsWithin(1000, 50, 10), 10);
    assert.equal(unitsWithin(299, 300, 10), 0);
    assert.equal(unitsWithin(0, 1, 5), 0);
});

test('全部賣出：價錢高的先賣、額度用完為止，沒賣完的貨留在倉庫', () => {
    const price = { c1: 50, c8: 400, p2: 130 };
    const inv = { c1: 20, c8: 3, p2: 4 };
    const full = planSellAll(inv, id => price[id], 1e9);
    assert.equal(full.total, 20 * 50 + 3 * 400 + 4 * 130);
    assert.deepEqual(full.sells.map(s => s.id), ['c8', 'p2', 'c1']);
    const part = planSellAll(inv, id => price[id], 1500);
    assert.deepEqual(part.sells, [{ id: 'c8', qty: 3, amount: 1200 }, { id: 'p2', qty: 2, amount: 260 }]);
    assert.equal(part.total, 1460);
    assert.ok(part.total <= 1500);
    assert.deepEqual(planSellAll(inv, id => price[id], 0), { sells: [], total: 0 });
    assert.deepEqual(planSellAll({}, id => price[id], 1000), { sells: [], total: 0 });
});

test('訂單與商人的報酬固定，額度不夠就只付剩下的', () => {
    assert.equal(payoutWithin(1500, 970), 970);
    assert.equal(payoutWithin(300, 970), 300);
    assert.equal(payoutWithin(0, 970), 0);
});

test('狂點也賺不到更多：連續 3 小時每 90 秒收成賣掉，一天的收入不會超過額度', () => {
    let m = marketFor(null, 'd'), earned = 0;
    const inv = {};
    for (let i = 0; i < 3 * 40; i++) { // 6 塊地的番茄：每 90 秒收成 6 個，立刻全部賣掉
        inv.c1 = (inv.c1 || 0) + 6;
        const { sells, total } = planSellAll(inv, () => 48, marketLeft(m, 6));
        sells.forEach(s => { inv[s.id] -= s.qty; });
        m = { ...m, sold: m.sold + total }; earned += total;
    }
    assert.ok(earned <= marketCap(6), String(earned));
    assert.ok(earned >= marketCap(6) - 48); // 額度幾乎用滿
    assert.ok(inv.c1 > 0, '賣不掉的留在倉庫');
});

test('數字檢查：農場一天的上限（額度＋今日清單獎金）和其他管道同一個量級', () => {
    const maxDay = marketCap(12) + dailyRewardFor(7);
    assert.equal(maxDay, 3000 + 280);
    assert.ok(maxDay < 3500, '不超過主動玩家在其他管道的上限（約 $3,500）');
    assert.ok(marketCap(6) < 2000, '6 塊地的休閒玩家和輕度玩家的新增收入（約 $2,000）差不多');
});
