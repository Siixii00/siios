// 抽賞：一組固定張數的籤，每張必中，賞別 A～F 越前面越稀有、數量越少，
// 抽走一張就少一張（大獎還在、籤變少，大獎機率就越高）；整組抽完的那一張，另外拿到 Last One 賞。
// 純函式：亂數由呼叫端傳入，方便測試。名稱與圖樣全部原創。
import { SERIES, KINDS, FINISHES, RARITIES, priceOf } from './data.js';

export const TICKET_PRICE = 70;

// 賞別：count 是一組裡的張數（合計 40 張）；motif 是系列小圖樣的第幾個
const TIERS = [
    { id: 'A', count: 1, kind: 'standee', finish: 'holo', rarity: 'hidden', label: '隱藏款・異色', motif: 0 },
    { id: 'B', count: 2, kind: 'shikishi', finish: 'laser', rarity: 'limited', label: '限定', motif: 1 },
    { id: 'C', count: 4, kind: 'keychain', finish: 'emboss', rarity: 'rare', label: '燙色', motif: 2 },
    { id: 'D', count: 6, kind: 'badge', finish: 'glitter', rarity: 'rare', label: '閃粉', motif: 3 },
    { id: 'E', count: 9, kind: 'badge', finish: 'laser', rarity: 'common', label: '鐳射', motif: 1 },
    { id: 'F', count: 18, kind: 'card', finish: 'plain', rarity: 'common', label: '日常', motif: 2 }
];
const LAST_ONE = { id: 'LAST', kind: 'standee', finish: 'holo', rarity: 'hidden', label: 'Last One・特別色', motif: 0 };
export const TIER_IDS = TIERS.map(t => t.id);

function prizeOf(series, tier) {
    const motif = series.motifs[tier.motif % series.motifs.length];
    return {
        id: `${series.id}:${tier.id}`, tier: tier.id, seriesId: series.id, series: series.name,
        name: `${series.name}・${motif}${tier.label}${KINDS[tier.kind].name}`,
        kind: tier.kind, finish: tier.finish, rarity: tier.rarity,
        price: priceOf(tier.kind, tier.finish, tier.rarity)
    };
}

// 第 no 組（從 1 開始）：系列依序輪流
export function newBox(no = 1) {
    const series = SERIES[(Math.max(1, no) - 1) % SERIES.length];
    const remaining = Object.fromEntries(TIERS.map(t => [t.id, t.count]));
    return { no, seriesId: series.id, total: TIERS.reduce((n, t) => n + t.count, 0), remaining, lastOne: true, ticket: TICKET_PRICE };
}

const seriesOfBox = box => SERIES.find(s => s.id === box.seriesId) || SERIES[0];

// 這一組的獎品表（給畫面顯示：賞別、獎品、總數、剩餘、目前機率）
export function boxPrizes(box) {
    const series = seriesOfBox(box), left = remainingTickets(box);
    return TIERS.map(t => ({ ...prizeOf(series, t), count: t.count, left: box.remaining[t.id] || 0, odds: left ? (box.remaining[t.id] || 0) / left : 0 }));
}
export const lastOnePrize = box => prizeOf(seriesOfBox(box), LAST_ONE);
export const remainingTickets = box => Object.values(box.remaining).reduce((n, c) => n + c, 0);
export const isSoldOut = box => remainingTickets(box) === 0;

// 抽一張：每個賞別被抽中的機率 ＝ 該賞剩餘張數 ÷ 剩餘總張數。回傳 { box, prize, lastOne }；
// 抽完這一張整組就沒了的話，lastOne 會是 Last One 賞（只給抽到最後一張的人，不是隨機）
export function drawTicket(box, rng = Math.random) {
    const left = remainingTickets(box);
    if (left <= 0) throw new Error('這一組已經抽完了');
    let pick = Math.floor(rng() * left);
    const tier = TIERS.find(t => (pick -= box.remaining[t.id]) < 0);
    const next = { ...box, remaining: { ...box.remaining, [tier.id]: box.remaining[tier.id] - 1 } };
    const emptied = remainingTickets(next) === 0 && box.lastOne;
    if (emptied) next.lastOne = false;
    return { box: next, prize: prizeOf(seriesOfBox(box), tier), lastOne: emptied ? lastOnePrize(box) : null };
}

// 連抽 n 張（抽完就停）。回傳 { box, results: [{ prize, lastOne }] }
export function drawMany(box, n, rng = Math.random) {
    const results = [];
    let cur = box;
    for (let i = 0; i < n && !isSoldOut(cur); i++) {
        const r = drawTicket(cur, rng);
        cur = r.box;
        results.push({ prize: r.prize, lastOne: r.lastOne });
    }
    return { box: cur, results };
}

// 整組的期望值：平均每張籤抽到的獎品價值（不含 Last One）。用來確認票價合理（略低於 1 倍才像真的抽賞）
export function expectedValue(box = newBox(1)) {
    const prizes = boxPrizes(newBox(box.no));
    return prizes.reduce((sum, p) => sum + p.price * p.count, 0) / box.total;
}

export const describeOdds = box => boxPrizes(box).map(p => `${p.tier} 賞 ${p.left}/${p.count} 張（${(p.odds * 100).toFixed(1)}%）`).join('，');

// 給 UI 用的小標示
export const prizeBadge = p => `${RARITIES[p.rarity].mark}｜${FINISHES[p.finish].name}`;
