// 抽卡機率說明：數字與規則都從設定算出來（畫面上的說明和實際抽卡用同一份），不會各寫各的。
// 實際規則在 arcade/index.js 的 pull()：每抽先算這一抽的 5★ 機率（基礎機率，從第 SOFT_PITY_START 抽起每抽增加 SOFT_PITY_STEP，就是原遊戲的軟保底）來決定星級；
// 連續 pity-1 抽沒出 5★ 時，第 pity 抽必出 5★；距離上一個 4★ 已經 PITY4-1 抽沒出 4★ 時，下一抽至少是 4★（出 5★ 不會重設這個計數）。純資料與純函式，Node 也能讀。

export const PITY4 = 10; // 每連續幾抽，至少有一個 4★（含）以上
export const SOFT_PITY_START = 74; // 5★ 軟保底：從距離上一個 5★ 的第 74 抽起，5★ 的機率逐抽增加（和原遊戲一樣）
export const SOFT_PITY_STEP = 0.06; // 軟保底起，每多抽一次增加的 5★ 機率
export const UP_RATE = 0.5; // 小保底：出 5★ 時有 50% 是 UP 限定角色，沒中就「歪」，下一個 5★ 一定是 UP（大保底）

// 抽卡紀錄新的推在最後面，存檔只留最新的 HISTORY_KEEP 筆（祈願紀錄頁顯示最近 40 筆）；以前存的是最舊的 50 筆，超過 50 抽後重新載入，最近的紀錄就不見了
export const HISTORY_KEEP = 50;
export const recentHistory = history => history.slice(-HISTORY_KEEP);

// 現在的 UP 角色：用玩家選的，沒選或選的不在名單裡就用名單最後一位
export const upOf = (cfg, chosen) => cfg.pool.limited5.includes(chosen) ? chosen : cfg.pool.limited5[cfg.pool.limited5.length - 1];

// 這個 5★ 是誰：大保底（上一個歪了）一定是 UP；否則 UP_RATE 的機率是 UP，沒中就從常駐 5★ 裡隨機一位（不是固定哪一個），下一個 5★ 進大保底。
// 回傳 { name, tag: 'UP' | '歪', guarantee: 抽完之後是不是在大保底 }。rnd 預設 Math.random，測試可以換成固定亂數
export function pick5(cfg, up, guarantee, rnd = Math.random) {
    if (guarantee || rnd() < UP_RATE) return { name: up, tag: 'UP', guarantee: false };
    const std = cfg.pool.rarity5;
    return { name: std[Math.floor(rnd() * std.length)], tag: '歪', guarantee: true };
}

const pct = r => (r * 100).toFixed(1).replace(/\.0$/, '') + '%';

// 距離上一個 5★ 的第 n 抽（1 起算）的 5★ 機率：基礎機率 base；軟保底起每抽增加，最高 100%
export const rate5At = (base, n) => Math.min(1, base + Math.max(0, n - SOFT_PITY_START + 1) * SOFT_PITY_STEP);

// 含保底，平均幾抽出一個 5★：等待抽數的期望值 = Σ(k=0..pity-1) 「前 k 抽都沒出 5★」的機率（第 pity 抽必出，所以加到 pity-1 為止）
export function avgPullsFor5(p, pity) {
    let alive = 1, total = 0;
    for (let k = 0; k < pity; k++) { total += alive; alive *= 1 - rate5At(p, k + 1); }
    return total;
}

// cfg：GACHA_CONFIGS 裡的一個遊戲（pity、rates、pool）
export function rateInfo(cfg) {
    const { rarity5: r5, rarity4: r4, rarity3: r3 } = cfg.rates, { rarity5: p5, rarity4: p4, rarity3: p3 } = cfg.pool;
    const avg5 = avgPullsFor5(r5, cfg.pity);
    return {
        line: `5★ ${pct(r5)}・4★ ${pct(r4)}・3★ ${pct(r3)}`,
        pityLine: `${cfg.pity} 抽內必出 5★（第 ${SOFT_PITY_START} 抽起機率上升）・每 ${PITY4} 抽至少 1 個 4★`,
        rows: [
            { star: 5, pct: pct(r5), kind: '角色', names: p5 },
            { star: 4, pct: pct(r4), kind: '角色', names: p4 },
            { star: 3, pct: pct(r3), kind: '裝備', names: p3 }
        ],
        avg5,
        limited: cfg.pool.limited5,
        rules: [
            `每一抽的基礎機率：5★ ${pct(r5)}、4★ ${pct(r4)}、3★ ${pct(r3)}。4★、3★ 同一星級裡每個角色（或裝備）的機會均等；5★ 有限定 UP 規則（見下）。`,
            `5★ 限定 UP（小保底）：出 5★ 時有 ${pct(UP_RATE)} 直接是你選的 UP 限定角色；另外 ${pct(1 - UP_RATE)} 會「歪」，從常駐 5★（${p5.length} 位）裡隨機出一位，每一位機會均等。`,
            '5★ 大保底：上一個 5★ 歪了，下一個 5★ 一定是 UP 限定角色，所以不用每次都等到大保底，小保底就可能直接出；最多連出 2 個 5★ 就一定拿到 UP。',
            '限定 5★ 可以在祈願畫面自己選一位當 UP；換 UP 不會重設大保底。限定名單依實裝先後排列，可能還沒跟上遊戲的最新版本。',
            `5★ 軟保底：從第 ${SOFT_PITY_START} 抽起，5★ 的機率每抽增加 ${pct(SOFT_PITY_STEP)}（第 ${SOFT_PITY_START} 抽 ${pct(rate5At(r5, SOFT_PITY_START))}、第 ${cfg.pity - 1} 抽 ${pct(rate5At(r5, cfg.pity - 1))}），出 5★ 後重新計算。`,
            `5★ 保底：連續 ${cfg.pity - 1} 抽沒出 5★，第 ${cfg.pity} 抽一定是 5★；出 5★ 後重新計算。`,
            `4★ 保底：距離上一個 4★ 已經 ${PITY4 - 1} 抽沒出 4★，下一抽至少是 4★（5★ 也算；出 5★ 不會重設這個計數）。所以每連續 ${PITY4} 抽，至少會有 1 個 4★ 或 5★。`,
            `含保底，平均約每 ${avg5.toFixed(1)} 抽出 1 個 5★（約 ${(100 / avg5).toFixed(2)}%）。`,
            '切換祈願遊戲時，保底進度（含大保底）會歸零。',
            '這是模擬：機率與保底只適用於這個 App，不代表原遊戲的實際規則。祈願用的是遊戲裡模擬的點數（可以用虛擬錢包兌換），沒有現實價值；SIIOS 本體與你的金流沒有任何交集，祈願不需要也不接受任何付款。'
        ]
    };
}
