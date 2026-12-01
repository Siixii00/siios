// 農場的遊戲性規則：幸運收成、作物精通、旅行商人的提案。只放純函式，不碰 DOM，方便測試。
export const MASTERY_AT = [8, 25, 60]; // 同一種作物收成幾次，拿到 1、2、3 星
export const LUCK_HARVESTS = 5; // 幸運符可以用幾次收成
const GOLDEN_BASE = 0.08; // 金色收成（產量 ×3）的基本機率
const GOLDEN_LUCK = 0.25; // 幸運符期間的額外機率

export const starsOf = count => MASTERY_AT.filter(t => count >= t).length;
export const perkOf = stars => 0.05 * stars; // 每顆星讓這種作物縮短 5% 生長時間
export const masteryReward = (crop, star) => Math.round(crop.sell * 2 * star);
export const goldenChance = luck => GOLDEN_BASE + (luck > 0 ? GOLDEN_LUCK : 0);
export const rollGolden = (rng, luck) => rng() < goldenChance(luck);

// 像素版改版後下架的作物（素材沒有對應的圖）。舊存檔裡這些作物的種子與庫存，按原價退錢。
export const REMOVED_CROPS = { c9: { seed: 200, sell: 700 }, c10: { seed: 160, sell: 540 }, c11: { seed: 280, sell: 1000 }, c12: { seed: 400, sell: 1500 } };

export function migrateSaved(saved) {
  let refund = 0;
  const out = { ...saved };
  out.plots = (saved.plots || []).map(p => { if (p && REMOVED_CROPS[p.cropId]) { refund += REMOVED_CROPS[p.cropId].seed; return null; } return p; });
  out.inv = {};
  for (const [id, n] of Object.entries(saved.inv || {})) { if (REMOVED_CROPS[id]) refund += REMOVED_CROPS[id].sell * n; else out.inv[id] = n; }
  if ((saved.orders?.list || []).some(o => REMOVED_CROPS[o.item])) out.orders = { date: '', list: [] }; // 訂單要下架的作物：整批重開
  if (saved.mastery) out.mastery = Object.fromEntries(Object.entries(saved.mastery).filter(([id]) => !REMOVED_CROPS[id]));
  return { saved: out, refund };
}

// 旅行商人每天來一次。倉庫裡有 2 件以上的東西，就開價收購或換幸運符；否則直接送幸運符。
export function visitorOffer(inv, priceOf) {
  const best = Object.keys(inv).filter(id => inv[id] >= 2).sort((a, b) => inv[b] * priceOf(b) - inv[a] * priceOf(a))[0];
  if (!best) return { kind: 'gift' };
  const qty = Math.min(inv[best], 5);
  return { kind: 'trade', item: best, qty, pay: Math.round(qty * priceOf(best) * 1.5), swap: Math.min(inv[best], 3) };
}

// ───── 今日清單與連續天數 ─────
// 每天固定三件事；全部做完才能領獎。獎金隨連續開農場的天數增加，連續到第 7 天之後不再增加。
export const DAILY_GOALS = [
  { id: 'harvest', text: '收成 3 次', goal: 3 },
  { id: 'water', text: '澆水 3 次', goal: 3 },
  { id: 'order', text: '完成 1 張訂單', goal: 1 }
];
export const MAX_STREAK_BONUS = 7;
export const dailyReward = streak => 100 + 30 * (Math.min(Math.max(streak || 1, 1), MAX_STREAK_BONUS) - 1);

// 換了一天就重開；同一天保留進度與是否已領獎
export const dailyFor = (daily, date) => daily?.date === date
  ? { date, progress: { ...(daily.progress || {}) }, claimed: !!daily.claimed }
  : { date, progress: {}, claimed: false };
export const dailyDone = daily => DAILY_GOALS.every(g => (daily?.progress?.[g.id] || 0) >= g.goal);

// ───── 市集每日收購額度 ─────
// 賣出、訂單、旅行商人換來的錢合計，每天最多 $250 × 農地塊數（6 塊 $1,500、12 塊 $3,000），超過的貨留到明天再賣。
// 價格不動，早期玩法不受影響；擋住的是狂點與高階作物的無限收入。作物精通與今日清單的獎金不算（各有自己的上限）。
export const MARKET_CAP_PER_PLOT = 250;
export const marketCap = plots => MARKET_CAP_PER_PLOT * plots;
export const marketFor = (m, date) => (m?.date === date ? { date, sold: Math.max(0, m.sold || 0) } : { date, sold: 0 });
export const marketLeft = (m, plots) => Math.max(0, marketCap(plots) - (m?.sold || 0));
// 額度內最多能賣幾個
export const unitsWithin = (left, unitPrice, qty) => Math.max(0, Math.min(qty, Math.floor(left / unitPrice)));
// 全部賣出：價錢高的先賣，額度用完為止（沒賣完的貨留在倉庫）。回傳 { sells: [{ id, qty, amount }], total }
export function planSellAll(inv, priceOf, left) {
  const sells = [];
  let total = 0;
  for (const id of Object.keys(inv).sort((a, b) => priceOf(b) - priceOf(a))) {
    const qty = unitsWithin(left - total, priceOf(id), inv[id]);
    if (qty > 0) { const amount = qty * priceOf(id); sells.push({ id, qty, amount }); total += amount; }
  }
  return { sells, total };
}
// 訂單、商人的報酬是固定的，額度不夠就只付剩下的
export const payoutWithin = (left, reward) => Math.max(0, Math.min(left, reward));

// 連續天數：昨天來過就 +1；今天已經記過不變；中斷了從 1 重來
export function rollStreak(streak, today, yesterday) {
  if (streak?.last === today) return { last: today, n: Math.max(1, streak.n || 1) };
  return { last: today, n: streak?.last === yesterday ? (streak.n || 0) + 1 : 1 };
}
