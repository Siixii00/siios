import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PITY4, SOFT_PITY_START, SOFT_PITY_STEP, avgPullsFor5, rate5At, rateInfo } from '../../js/apps/arcade/gacha-rates.js';

const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const index = read('js/apps/arcade/index.js');

// 從 index.js 的 GACHA_CONFIGS 讀出每個遊戲的保底與機率（index.js 要碰 DOM，Node 不能直接 import）
const configs = [...index.matchAll(/^\s+(\w+): \{\n\s+name: '([^']+)',[\s\S]*?pity: (\d+),\n\s+rates: \{ rarity5: ([\d.]+), rarity4: ([\d.]+), rarity3: ([\d.]+) \},/gm)]
    .map(m => ({ key: m[1], name: m[2], pity: +m[3], rates: { rarity5: +m[4], rarity4: +m[5], rarity3: +m[6] }, pool: { rarity5: ['甲'], rarity4: ['乙'], rarity3: ['丙'] } }));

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
        assert.ok(text.includes('不代表原遊戲') && text.includes('虛擬貨幣') && text.includes('不涉及真實金流'));
    }
});

test('抽卡程式與機率說明共用同一份規則（4★ 保底的抽數不能各寫各的）', () => {
    assert.ok(index.includes("import { PITY4, rate5At, rateInfo } from './gacha-rates.js'"));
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
