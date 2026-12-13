// 抽卡機率說明：數字與規則都從設定算出來（畫面上的說明和實際抽卡用同一份），不會各寫各的。
// 實際規則在 arcade/index.js 的 pull()：每抽先照基礎機率決定星級；連續 pity-1 抽沒出 5★ 時，第 pity 抽必出 5★；
// 距離上一個 4★ 已經 PITY4-1 抽沒出 4★ 時，下一抽至少是 4★（出 5★ 不會重設這個計數）。純資料與純函式，Node 也能讀。

export const PITY4 = 10; // 每連續幾抽，至少有一個 4★（含）以上

const pct = r => (r * 100).toFixed(1).replace(/\.0$/, '') + '%';

// 含保底，平均幾抽出一個 5★：基礎機率 p、第 pity 抽必出，等待抽數的期望值 = Σ(k=0..pity-1) (1-p)^k
export const avgPullsFor5 = (p, pity) => (1 - (1 - p) ** pity) / p;

// cfg：GACHA_CONFIGS 裡的一個遊戲（pity、rates、pool）
export function rateInfo(cfg) {
    const { rarity5: r5, rarity4: r4, rarity3: r3 } = cfg.rates, { rarity5: p5, rarity4: p4, rarity3: p3 } = cfg.pool;
    const avg5 = avgPullsFor5(r5, cfg.pity);
    return {
        line: `5★ ${pct(r5)}・4★ ${pct(r4)}・3★ ${pct(r3)}`,
        pityLine: `${cfg.pity} 抽內必出 5★・每 ${PITY4} 抽至少 1 個 4★`,
        rows: [
            { star: 5, pct: pct(r5), kind: '角色', names: p5 },
            { star: 4, pct: pct(r4), kind: '角色', names: p4 },
            { star: 3, pct: pct(r3), kind: '裝備', names: p3 }
        ],
        avg5,
        rules: [
            `每一抽的基礎機率：5★ ${pct(r5)}、4★ ${pct(r4)}、3★ ${pct(r3)}。同一星級裡，每個角色（或裝備）的機會均等，沒有「UP」或限定。`,
            `5★ 保底：連續 ${cfg.pity - 1} 抽沒出 5★，第 ${cfg.pity} 抽一定是 5★；出 5★ 後重新計算。`,
            `4★ 保底：距離上一個 4★ 已經 ${PITY4 - 1} 抽沒出 4★，下一抽至少是 4★（5★ 也算；出 5★ 不會重設這個計數）。所以每連續 ${PITY4} 抽，至少會有 1 個 4★ 或 5★。`,
            `含保底，平均約每 ${avg5.toFixed(1)} 抽出 1 個 5★（約 ${(100 / avg5).toFixed(2)}%）。`,
            '切換祈願遊戲時，保底進度會歸零。',
            '這是模擬：機率與保底只適用於這個 App，不代表原遊戲的實際規則。祈願用的是遊戲內的虛擬貨幣（可以用虛擬錢包兌換），沒有現實價值，不涉及真實金流。'
        ]
    };
}
