import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../js/apps/invest/market.js';

const T0 = Date.UTC(2026, 11, 1);
const DAY = M.DAY_MS, STEP = M.STEP_MS;
const prices = m => Object.fromEntries(Object.entries(m.assets).map(([s, a]) => [s, a.price]));

test('行情是時間的函數：一次補 10 天、每 5 分鐘補一次、亂數長度補，價格完全一樣', () => {
    const a = M.newMarket(T0, 777); M.advance(a, T0 + 10 * DAY);
    const b = M.newMarket(T0, 777); for (let k = 1; k <= 10 * M.STEPS_PER_DAY; k++) M.advance(b, T0 + k * STEP);
    const c = M.newMarket(T0, 777); let t = T0, i = 1;
    while (t < T0 + 10 * DAY) { t = Math.min(T0 + 10 * DAY, t + ((i++ * 7919) % 41) * STEP + 1000); M.advance(c, t); }
    assert.deepEqual(prices(a), prices(b));
    assert.deepEqual(prices(a), prices(c));
    assert.equal(M.newMarket(T0, 1).t, M.newMarket(T0 + STEP - 1, 1).t);
});

test('不同種子的走勢不同；時間沒往前就不動', () => {
    const a = M.newMarket(T0, 1), b = M.newMarket(T0, 2);
    M.advance(a, T0 + 3 * DAY); M.advance(b, T0 + 3 * DAY);
    assert.notEqual(a.assets.TSMX.price, b.assets.TSMX.price);
    const before = JSON.stringify(a);
    assert.deepEqual(M.advance(a, T0), []);
    assert.equal(JSON.stringify(a), before);
});

test('走勢圖只留最近 24 小時（288 點）', () => {
    const m = M.newMarket(T0, 3); M.advance(m, T0 + 5 * DAY);
    assert.ok(Object.values(m.assets).every(a => a.hist.length === M.HIST));
});

test('離開太久最多補 60 天，而且不會跑太久', () => {
    const t = Date.now();
    const m = M.newMarket(T0, 5); M.advance(m, T0 + 400 * DAY);
    assert.ok(Date.now() - t < 3000);
    assert.equal(m.t, Math.floor((T0 + 400 * DAY) / STEP) * STEP);
    assert.ok(Object.values(m.assets).every(a => a.price > 0 && Number.isFinite(a.price)));
});

test('統計：實際的平均日報酬接近設定的 drift，波動在合理範圍', () => {
    for (const sym of ['BOND', 'ETF0']) {
        const meta = M.metaOf(sym), rs = [];
        for (let s = 1; s <= 8; s++) {
            const m = M.newMarket(T0, s * 31); let last = m.assets[sym].price;
            for (let d = 1; d <= 60; d++) { M.advance(m, T0 + d * DAY); rs.push(m.assets[sym].price / last - 1); last = m.assets[sym].price; }
        }
        const mean = rs.reduce((x, y) => x + y) / rs.length, sd = Math.sqrt(rs.reduce((x, y) => x + (y - mean) ** 2, 0) / rs.length);
        assert.ok(Math.abs(mean - meta.drift) < 0.003, `${sym} mean ${mean}`);
        assert.ok(sd > meta.vol * 0.8 && sd < meta.vol * 1.5, `${sym} sd ${sd}`);
    }
});

// 一邊走一邊交易的策略，扣手續費後的每日對數報酬。每次補 1 天，走勢圖（hist）剛好是那一天每個點的價格
function paths(syms, seeds, days) {
    const out = {};
    for (const sym of syms) out[sym] = [];
    for (let s = 1; s <= seeds; s++) {
        const m = M.newMarket(T0, s * 7919), p = Object.fromEntries(syms.map(sym => [sym, [m.assets[sym].price]]));
        for (let d = 1; d <= days; d++) { M.advance(m, T0 + d * DAY); for (const sym of syms) p[sym].push(...m.assets[sym].hist.slice(-M.STEPS_PER_DAY)); }
        for (const sym of syms) out[sym].push(p[sym]);
    }
    return out;
}
function growth(strategy, list, days) {
    let sum = 0;
    for (const p of list) {
        let w = 1, pos = 0;
        for (let i = 1; i < p.length; i++) {
            const want = strategy(p, i - 1, pos);
            if (want !== pos) { w *= 1 - M.FEE_RATE; pos = want; }
            if (pos) w *= p[i] / p[i - 1];
        }
        sum += Math.log(w) / days;
    }
    return sum / list.length;
}

test('沒有靠點擊爆賺的方法：來回狂買賣只會被手續費吃掉；低買高賣、追漲都贏不過單純持有', () => {
    const hold = () => 1;
    const churn = (p, i) => i % 2;
    const dip = (p, i, pos) => { if (i < 288) return 0; const mean = p.slice(i - 288, i).reduce((x, y) => x + y) / 288; return p[i] < mean * 0.98 ? 1 : p[i] > mean * 1.02 ? 0 : pos; };
    const momentum = (p, i) => (i < 288 ? 0 : p[i] > p[i - 288] ? 1 : 0);
    const syms = ['BOND', 'TSMX', 'GAME'], DAYS = 40, all = paths(syms, 16, DAYS);
    let h = 0, d = 0, mo = 0;
    for (const sym of syms) {
        assert.ok(growth(churn, all[sym].slice(0, 2).map(p => p.slice(0, 289)), 1) < -0.05, sym + ' churn');
        h += growth(hold, all[sym], DAYS); d += growth(dip, all[sym], DAYS); mo += growth(momentum, all[sym], DAYS);
    }
    assert.ok(h > 0, 'hold ' + h);
    assert.ok(d < h + 0.003 * 3, `dip ${d} vs hold ${h}`);
    assert.ok(mo < h + 0.003 * 3, `momentum ${mo} vs hold ${h}`);
});

test('世界事件讓該板塊的價格往那個方向走（同一個種子比較）', () => {
    const a = M.newMarket(T0, 42), b = M.newMarket(T0, 42);
    M.advance(a, T0 + 3 * DAY); M.advance(b, T0 + 3 * DAY, () => ({ 半導體: 0.1 }));
    const ratio = b.assets.TSMX.price / a.assets.TSMX.price;
    assert.ok(Math.abs(ratio - Math.pow(1 + 0.6 * 0.1, 3)) < 1e-6, String(ratio));
    assert.equal(b.assets.BOND.price < a.assets.BOND.price * 1.05, true); // 債券基金只吃大盤，而且吃得很少
    assert.equal(b.assets.FOOD.price, a.assets.FOOD.price);
});

test('倒閉：只有高風險的三檔會倒，清算價 10%，3 天後重新上市；很罕見', () => {
    let delists = 0, relists = 0, sawLiq = false;
    for (let s = 1; s <= 15; s++) {
        const m = M.newMarket(T0, s * 101);
        for (let d = 1; d <= 6; d++) { // 6 次 60 天
            const ev = M.advance(m, T0 + d * 60 * DAY);
            for (const e of ev) {
                if (e.type === 'delist') { delists++; assert.ok(['EVAU', 'GAME', 'PHAR'].includes(e.sym)); assert.equal(m.assets[e.sym].status === 'delisted' || m.assets[e.sym].status === 'listed', true); sawLiq = sawLiq || e.price > 0; }
                if (e.type === 'relist') { relists++; }
            }
        }
    }
    const years = 15 * 360 / 365;
    assert.ok(delists > 0 && delists / years < 8, `delists ${delists}`); // 3 檔 × 0.2%／天 ≈ 每年 2.2 次
    assert.ok(relists > 0 && sawLiq);
    // 倒閉後 3 天內不能交易、清算價是倒閉前的 10%：直接造一個狀態驗證
    const m = M.newMarket(T0, 1); m.assets.GAME.price = 200;
    const dayIdx = Math.floor(T0 / DAY);
    let seed = 1; // 找一個第二天就倒閉的種子
    for (; seed < 200000; seed++) { const t = M.newMarket(T0, seed); t.assets.GAME.price = 200; const ev = M.advance(t, T0 + 1.5 * DAY); if (ev.some(e => e.type === 'delist' && e.sym === 'GAME')) break; }
    assert.ok(seed < 200000, 'found a bankrupt seed');
    const t = M.newMarket(T0, seed); t.assets.GAME.price = 200;
    M.advance(t, T0 + 1.5 * DAY);
    assert.equal(t.assets.GAME.status, 'delisted');
    assert.ok(t.assets.GAME.price < 40, 'liquidation price ' + t.assets.GAME.price);
    M.advance(t, T0 + 2.5 * DAY);
    assert.equal(t.assets.GAME.status, 'delisted');
    M.advance(t, T0 + 5 * DAY);
    assert.equal(t.assets.GAME.status, 'listed');
    assert.equal(Math.round(t.assets.GAME.hist[0]), Math.round(M.metaOf('GAME').base * M.RELIST_PRICE));
    assert.ok(dayIdx > 0);
});

test('買進：手續費、均價包含手續費、持股上限、現金不夠', () => {
    const meta = M.metaOf('TSMX'), now = T0;
    const r = M.planBuy({ meta, price: 500, qty: 10, cash: 100000, now });
    assert.equal(r.gross, 5000);
    assert.equal(r.fee, 5);
    assert.equal(r.total, 5005);
    assert.equal(r.holding.qty, 10);
    assert.equal(r.holding.avgCost, 500.5);
    assert.equal(r.holding.lastBuy, now);
    const r2 = M.planBuy({ meta, price: 500, qty: 10, cash: 100000, holding: r.holding, now: now + 1 });
    assert.equal(r2.holding.qty, 20);
    assert.equal(r2.holding.divAt, now); // 加碼不重設配息起點（先把已累積的配息領掉，由呼叫端處理）
    assert.throws(() => M.planBuy({ meta, price: 500, qty: 31, cash: 1e9 }), /持股上限/);
    assert.throws(() => M.planBuy({ meta, price: 500, qty: 10, cash: 100 }), /現金不夠/);
    assert.throws(() => M.planBuy({ meta, price: 500, qty: 0, cash: 1e9 }), /至少要 1/);
    assert.equal(M.maxBuy(meta, 500, 1e9, 0), 30);
    assert.equal(M.maxBuy(meta, 500, 1e9, 28), 2);
    assert.equal(M.maxBuy(meta, 500, 1000, 0), 1);
    assert.equal(M.maxBuy(M.metaOf('BOND'), 100, 1e9, 0), 400); // 基金上限 $40,000
});

test('賣出：買進後 30 分鐘內不能賣、持股不足、已實現損益', () => {
    const meta = M.metaOf('FOOD'), now = T0;
    const buy = M.planBuy({ meta, price: 100, qty: 100, cash: 1e6, now });
    assert.throws(() => M.planSell({ price: 110, qty: 10, holding: buy.holding, now: now + 10 * 60000 }), /等 20 分鐘/);
    assert.throws(() => M.planSell({ price: 110, qty: 101, holding: buy.holding, now: now + 3600000 }), /持股不足/);
    const r = M.planSell({ price: 110, qty: 100, holding: buy.holding, now: now + 31 * 60000 });
    assert.equal(r.gross, 11000);
    assert.equal(r.fee, 11);
    assert.equal(r.net, 10989);
    assert.equal(r.realized, 10989 - 10010);
    assert.equal(r.holding, null);
    const part = M.planSell({ price: 110, qty: 40, holding: buy.holding, now: now + 31 * 60000 });
    assert.equal(part.holding.qty, 60);
});

test('配息：只算整天、補算最多 30 天、不配息的標的是 0', () => {
    const food = M.metaOf('FOOD'), tsmx = M.metaOf('TSMX');
    const h = { qty: 100, avgCost: 90, divAt: T0 };
    assert.equal(M.dividendDue(h, 90, food, T0 + DAY - 1).amount, 0);
    const one = M.dividendDue(h, 90, food, T0 + DAY + 5000);
    assert.equal(one.days, 1);
    assert.equal(one.amount, Math.floor(100 * 90 * food.yield));
    assert.equal(one.divAt, T0 + DAY);
    const long = M.dividendDue(h, 90, food, T0 + 90 * DAY);
    assert.equal(long.days, 30);
    assert.equal(long.divAt, T0 + 90 * DAY);
    assert.equal(M.dividendDue(h, 500, tsmx, T0 + 10 * DAY).amount, 0);
});

test('倒閉清算：持股依清算價換成現金', () => {
    assert.equal(M.liquidationValue({ qty: 50 }, 20), 1000);
});

test('舊存檔轉換：沿用價格與跳空日期；新存檔補上新標的', () => {
    const old = { ts: 1, assets: { TSMX: { price: 600, hist: [580, 600] }, GAME: { price: 5000, hist: [5000] } }, gapDate: '2026-11-30', news: [] };
    const m = M.migrateMarket(old, T0);
    assert.equal(m.v, 2);
    assert.equal(m.assets.TSMX.price, 600);
    assert.equal(m.assets.GAME.price, 210 * 5); // 超過舊版的上限就夾回來
    assert.equal(m.assets.BOND.price, 100);
    assert.equal(m.gapDate, '2026-11-30');
    assert.equal(M.migrateMarket(null, T0).v, 2);
    const v2 = { v: 2, assets: { TSMX: { price: 1, hist: [1], status: 'listed' } } };
    assert.equal(M.migrateMarket(v2, T0), v2);
    assert.ok(v2.assets.PHAR);
});

test('金額尺度：所有標的都買到上限，一天期望的報酬也有明確天花板', () => {
    const perDay = M.ASSETS.reduce((s, m) => s + M.capFor(m) * (m.drift + m.yield), 0);
    assert.ok(perDay < 2500, String(perDay)); // 要累積到約 $255,000 才做得到
    const capital = M.ASSETS.reduce((s, m) => s + M.capFor(m), 0);
    assert.equal(capital, 3 * M.FUND_CAP + 9 * M.STOCK_CAP);
    assert.ok(M.ASSETS.every(m => m.drift + m.yield >= 0.0055 && m.drift + m.yield <= 0.012));
    // 風險越高報酬越高，基金的報酬低於股票
    const fundMax = Math.max(...M.ASSETS.filter(m => m.kind === 'fund').map(m => m.drift + m.yield));
    const stockMin = Math.min(...M.ASSETS.filter(m => m.kind === 'stock').map(m => m.drift + m.yield));
    assert.ok(fundMax <= stockMin);
});
