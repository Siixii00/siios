import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PITY4, SOFT_PITY_START, SOFT_PITY_STEP, UP_RATE, avgPullsFor5, rate5At, rateInfo, pick5, upOf } from '../../js/apps/arcade/gacha-rates.js';

const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const index = read('js/apps/arcade/index.js');

// 從 index.js 的 GACHA_CONFIGS 讀出每個遊戲的保底與機率（index.js 要碰 DOM，Node 不能直接 import）
const configs = [...index.matchAll(/^\s+(\w+): \{\n\s+name: '([^']+)',[\s\S]*?pity: (\d+),\n\s+rates: \{ rarity5: ([\d.]+), rarity4: ([\d.]+), rarity3: ([\d.]+) \},/gm)]
    .map(m => ({ key: m[1], name: m[2], pity: +m[3], rates: { rarity5: +m[4], rarity4: +m[5], rarity3: +m[6] }, pool: { rarity5: ['甲'], limited5: ['丁'], rarity4: ['乙'], rarity3: ['丙'] } }));

test('抽卡設定：三個遊戲，每個遊戲的三種機率加起來是 100%', () => {
    assert.equal(configs.length, 3);
    for (const c of configs) assert.ok(Math.abs(c.rates.rarity5 + c.rates.rarity4 + c.rates.rarity3 - 1) < 1e-9, c.name);
});

test('機率說明的數字都來自設定：基礎機率、保底抽數、每幾抽至少一個 4★', () => {
    for (const c of configs) {
        const r = rateInfo(c);
        assert.equal(r.line, '5★ 0.6%・4★ 5.1%・3★ 94.3%');
        assert.ok(r.pityLine.includes(`${c.pity} 抽內必出 5★`) && r.pityLine.includes(`每 ${PITY4} 抽至少 1 個 4★`));
        assert.deepEqual(r.rows.map(x => x.pct), ['0.6%', '5.1%', '94.3%']);
        const text = r.rules.join('\n');
        assert.ok(text.includes(`連續 ${c.pity - 1} 抽沒出 5★，第 ${c.pity} 抽一定是 5★`));
        assert.ok(r.pityLine.includes(`第 ${SOFT_PITY_START} 抽起機率上升`) && text.includes(`5★ 軟保底：從第 ${SOFT_PITY_START} 抽起`));
        assert.ok(text.includes(`已經 ${PITY4 - 1} 抽沒出 4★`));
        assert.ok(text.includes('不代表原遊戲') && text.includes('與你的金流沒有任何交集') && !text.includes('虛擬貨幣'));
    }
});

test('抽卡程式與機率說明共用同一份規則（4★ 保底的抽數不能各寫各的）', () => {
    assert.ok(index.includes("import { PITY4, rate5At, rateInfo, pick5, upOf, recentHistory } from './gacha-rates.js'"));
    assert.ok(index.includes('rate5At(config.rates.rarity5, n)') && index.includes('getRandomRarity(config, gachaState.pity5 + 1)'), '5★ 軟保底：抽卡用同一個 rate5At，並傳入第幾抽');
    assert.ok(index.includes('gachaState.pity5 >= config.pity - 1'), '5★ 保底：第 pity 抽必出');
    assert.ok(index.includes('gachaState.pity4 >= PITY4 - 1'), '4★ 保底：用同一個常數');
    assert.ok(!/pity4 >= \d/.test(index), '不要再寫死數字');
});

// 把 index.js pull() 的規則照抄一份（固定亂數種子），量實際的「平均幾抽出一個 5★」，和公式比
function simulate(cfg, pulls, seed) {
    let a = seed >>> 0;
    const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    let pity5 = 0, pity4 = 0, five = 0;
    for (let i = 0; i < pulls; i++) {
        const x = rnd();
        const p5 = rate5At(cfg.rates.rarity5, pity5 + 1);
        let rarity = x < p5 ? 5 : x < p5 + cfg.rates.rarity4 ? 4 : 3;
        if (pity5 >= cfg.pity - 1) rarity = 5; else if (pity4 >= PITY4 - 1) rarity = Math.max(rarity, 4);
        if (rarity === 5) { pity5 = 0; five++; } else pity5++;
        if (rarity === 4) pity4 = 0; else pity4++;
    }
    return pulls / five;
}

test('公式「含保底平均幾抽出一個 5★」和照抄的抽卡規則模擬結果一致（40 萬抽，誤差 1.5 抽以內）', () => {
    const c = configs[0], formula = avgPullsFor5(c.rates.rarity5, c.pity), sim = simulate(c, 400000, 12345);
    console.log(`    公式 ${formula.toFixed(2)} 抽／5★；模擬 ${sim.toFixed(2)} 抽／5★`);
    assert.ok(Math.abs(formula - 62.30) < 0.05, `公式 ${formula}`);
    assert.ok(Math.abs(formula - sim) < 1.5, `公式 ${formula}、模擬 ${sim}`);
});

test('5★ 軟保底：第 74 抽起機率每抽增加 6%，之前是基礎機率，第 90 抽 100%', () => {
    assert.equal(SOFT_PITY_START, 74);
    assert.equal(SOFT_PITY_STEP, 0.06);
    assert.equal(rate5At(0.006, 1), 0.006);
    assert.equal(rate5At(0.006, 73), 0.006);
    assert.ok(Math.abs(rate5At(0.006, 74) - 0.066) < 1e-9);
    assert.ok(Math.abs(rate5At(0.006, 80) - 0.426) < 1e-9);
    assert.ok(Math.abs(rate5At(0.006, 89) - 0.966) < 1e-9);
    assert.equal(rate5At(0.006, 90), 1);
    for (let n = 2; n <= 90; n++) assert.ok(rate5At(0.006, n) >= rate5At(0.006, n - 1), '機率不會往下掉');
});

test('不再有一半以上的 5★ 拖到第 90 抽保底才出（沒有軟保底時是 58.6%）', () => {
    let alive = 1; // 前 89 抽都沒出 5★ 的機率
    for (let n = 1; n < 90; n++) alive *= 1 - rate5At(0.006, n);
    assert.ok(alive < 0.01, `前 89 抽都沒出的機率 ${(alive * 100).toFixed(3)}%`);
});

test('祈願畫面有「機率說明」按鈕與畫面，主畫面的機率字不再是 11px 半透明', () => {
    const wish = read('js/apps/arcade/gacha-wish.js'), css = read('js/apps/arcade/style.css');
    assert.ok(wish.includes('data-act="rates"') && wish.includes("case 'rates'") && wish.includes('ratesHtml()'));
    assert.ok(/\.wish-pity small \{ font-size: 12px;/.test(css) && !/\.wish-pity small \{ font-size: 11px/.test(css));
});

// ---- 限定 UP：小保底 50%、歪了從常駐隨機、大保底 ----
// 把 index.js 的 GACHA_CONFIGS 原封不動讀出來（index.js 要碰 DOM，Node 不能直接 import）
const REAL = new Function('return ' + /const GACHA_CONFIGS = (\{[\s\S]*?\n\});/.exec(index)[1])();
const seeded = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

test('三個遊戲都有常駐 5★ 與限定 5★ 名單，沒有重複、也沒有同名卻不同星級', () => {
    assert.deepEqual(Object.keys(REAL), ['genshin', 'starrail', 'zzz']);
    for (const [k, c] of Object.entries(REAL)) {
        const { rarity5, limited5, rarity4, rarity3 } = c.pool;
        assert.ok(rarity5.length >= 5 && limited5.length >= 15, k + ' 名單太短');
        const all = [...rarity5, ...limited5, ...rarity4, ...rarity3];
        assert.equal(new Set(all).size, all.length, k + ' 有重複的名字：' + all.filter((n, i) => all.indexOf(n) !== i));
    }
    // 之前 4★ 名單裡放了 5★ 的希兒
    assert.ok(REAL.starrail.pool.limited5.includes('希兒') && !REAL.starrail.pool.rarity4.includes('希兒'));
});

test('大保底：上一個 5★ 歪了，下一個 5★ 一定是 UP', () => {
    const c = REAL.genshin, rnd = seeded(1);
    for (let i = 0; i < 2000; i++) {
        const r = pick5(c, '胡桃', true, rnd);
        assert.deepEqual([r.name, r.tag, r.guarantee], ['胡桃', 'UP', false]);
    }
});

test('小保底：沒有大保底時，約一半直接出 UP；歪了才進大保底', () => {
    const c = REAL.genshin, rnd = seeded(2);
    let up = 0, lose = 0; const N = 200000;
    for (let i = 0; i < N; i++) {
        const r = pick5(c, '胡桃', false, rnd);
        if (r.tag === 'UP') { up++; assert.equal(r.guarantee, false); } else { lose++; assert.equal(r.guarantee, true); assert.ok(c.pool.rarity5.includes(r.name)); }
    }
    assert.ok(Math.abs(up / N - UP_RATE) < 0.01, '小保底直接出 UP 的比例 ' + up / N);
    assert.equal(up + lose, N);
});

test('歪了出的是常駐 5★ 裡「隨機」一位：每一位都有機會，不是固定同一個', () => {
    for (const [k, c] of Object.entries(REAL)) {
        const rnd = seeded(3), count = Object.fromEntries(c.pool.rarity5.map(n => [n, 0])); let lose = 0;
        for (let i = 0; i < 100000; i++) { const r = pick5(c, c.pool.limited5[0], false, rnd); if (r.tag === '歪') { count[r.name]++; lose++; } }
        const expect = lose / c.pool.rarity5.length;
        for (const [n, v] of Object.entries(count)) assert.ok(Math.abs(v - expect) / expect < 0.08, k + ' ' + n + ' 歪到 ' + v + ' 次，平均應為 ' + expect.toFixed(0));
    }
});

test('整段流程（小保底→歪→大保底）：連續 20 萬個 5★ 裡，UP 占 2/3；連續兩次歪不會發生', () => {
    const c = REAL.genshin, rnd = seeded(4); let g = false, up = 0, prevLose = false; const N = 200000;
    for (let i = 0; i < N; i++) {
        const r = pick5(c, '胡桃', g, rnd); g = r.guarantee;
        if (r.tag === 'UP') up++; else assert.ok(!prevLose, '連續兩個歪');
        prevLose = r.tag === '歪';
    }
    assert.ok(Math.abs(up / N - 2 / 3) < 0.01, 'UP 比例 ' + up / N);
});

test('UP 角色：用玩家選的，沒選或選的不在名單裡就用名單最後一位', () => {
    const c = REAL.genshin;
    assert.equal(upOf(c, '胡桃'), '胡桃');
    assert.equal(upOf(c, undefined), c.pool.limited5.at(-1));
    assert.equal(upOf(c, '刻晴'), c.pool.limited5.at(-1)); // 常駐角色不能當 UP
});

test('抽卡程式：5★ 用 pick5，大保底存在狀態裡，換遊戲時歸零；說明頁有限定名單與大小保底規則', () => {
    assert.ok(index.includes('pick5(config, upOf(config, gachaState.upChar?.[gachaState.currentGame]), gachaState.guarantee)'));
    assert.ok(index.includes('gachaState.guarantee = r.guarantee'));
    assert.equal(index.split('gachaState.guarantee = false;').length - 1, 2, '兩個換遊戲的地方都要把大保底歸零');
    const r = rateInfo(REAL.genshin), text = r.rules.join('\n');
    assert.deepEqual(r.limited, REAL.genshin.pool.limited5);
    assert.ok(text.includes('小保底') && text.includes('大保底') && text.includes('隨機出一位') && text.includes('含大保底'));
});
