// 角色零用錢與紅包的純邏輯：關係到「曖昧」以上、最近 14 天有約會過的角色，每週給一次零用錢；生日、紀念日、節日給紅包。
// 不碰瀏覽器與資料庫（存取在 allowance-store.js）。時間用時間戳，沒開 App 也照算；全部角色合計每 7 天有上限，所以多開角色也沒用。
export const DAY = 86400000;
export const WEEK = 7 * DAY;
export const RECENT_DATE_DAYS = 14;     // 最近一次約會要在 14 天內，不是設成「已婚」就能領
export const MAX_PERIODS = 2;           // 很久沒開 App 最多補 2 週
export const WEEKLY_CAP = 2500;         // 全部角色的零用錢＋紅包，每 7 天合計最多這麼多
export const STAGE_WEEKLY = { close: 200, lover: 500, engaged: 800, married: 800 }; // 曖昧／交往中／訂婚／已婚
export const ENVELOPE_MULT = { user_birthday: 2, anniversary: 1.5, festival: 1 };  // 紅包 = 每週零用錢 × 倍率
export const CLAIM_WINDOW_DAYS = 3;     // 紅包在當天起 3 天內可以收

// 角色設了月入、而且夠高，給的零用錢與紅包多一點（倍率最高 ×1.5：最大的紅包 $1,200 × 2 仍小於上面的每週上限，才收得下來）
export const INCOME_TIERS = [[120000, 1.5], [60000, 1.25]];
export const incomeMult = income => (INCOME_TIERS.find(([min]) => income >= min) || [0, 1])[1];

export const weeklyFor = (stageId, income = 0) => Math.round((STAGE_WEEKLY[stageId] || 0) * incomeMult(Number(income) || 0));
export const isEligible = (c, now) => weeklyFor(c.stageId) > 0 && !!c.lastDate && now - c.lastDate <= RECENT_DATE_DAYS * DAY && now >= c.lastDate - DAY;

export const emptyState = () => ({ next: {}, done: [], paid: [] });

// 最近 7 天已經領了多少、還能領多少
export const paidInWeek = (state, now) => (state.paid || []).filter(p => now - p.at < WEEK && p.at <= now + DAY).reduce((s, p) => s + p.amount, 0);
export const capLeft = (state, now) => Math.max(0, WEEKLY_CAP - paidInWeek(state, now));

// chars：[{ id, name, stageId, lastDate, occasions, income }]，occasions 是 gift-ideas.js 的 detectOccasions 結果（只用 type、key、label、diff）；income 是角色設定的月入（沒設 = null）
// 回傳 { items, state }：items 是現在可以收的（還沒收的）；state 補上第一次看到的角色的計時、清掉不符資格的角色
export function plan(chars, state, now = Date.now()) {
    const st = { next: { ...(state.next || {}) }, done: [...(state.done || [])], paid: [...(state.paid || [])] };
    const items = [];
    for (const c of chars) {
        if (!isEligible(c, now)) { delete st.next[c.id]; continue; }
        const weekly = weeklyFor(c.stageId, c.income);
        if (st.next[c.id] === undefined) st.next[c.id] = now + WEEK; // 第一次符合資格：一週後才有第一筆
        else if (now >= st.next[c.id]) {
            const periods = Math.min(MAX_PERIODS, Math.floor((now - st.next[c.id]) / WEEK) + 1);
            items.push({ id: `a:${c.id}`, kind: 'allowance', charId: c.id, name: c.name, stageId: c.stageId, amount: weekly * periods, periods, label: periods > 1 ? `${periods} 週的零用錢` : '這週的零用錢' });
        }
        for (const o of c.occasions || []) {
            const mult = ENVELOPE_MULT[o.type], id = `e:${c.id}:${o.key}`;
            if (!mult || o.diff > 0 || o.diff < -CLAIM_WINDOW_DAYS || st.done.includes(id)) continue;
            items.push({ id, kind: 'envelope', charId: c.id, name: c.name, stageId: c.stageId, amount: Math.round(weekly * mult), label: o.label });
        }
    }
    return { items, state: st };
}

// 收下一筆：回傳 { state, amount }。這週額度不夠就報錯（留著，過幾天再收）
export function claim(state, item, now = Date.now()) {
    const left = capLeft(state, now);
    if (item.amount > left) throw new Error(left > 0 ? `這週的額度只剩 ${left}，這筆 ${item.amount} 先留著，過幾天再收` : '這週的零用錢額度已經滿了，過幾天再收');
    const st = { next: { ...state.next }, done: [...state.done], paid: [...state.paid, { at: now, amount: item.amount }].filter(p => now - p.at < 2 * WEEK) };
    if (item.kind === 'envelope') st.done = [...st.done, item.id].slice(-200);
    else {
        const due = st.next[item.charId] ?? now;
        const elapsed = Math.floor((now - due) / WEEK) + 1;
        st.next[item.charId] = elapsed > MAX_PERIODS ? now + WEEK : due + item.periods * WEEK; // 補滿上限以上就從現在重算，不留舊帳
    }
    return { state: st, amount: item.amount };
}

// 收下之後寫進那個角色的記憶（只有給錢的角色記得）
export const allowanceMemoryText = item => (item.kind === 'envelope'
    ? `${item.name}在「${item.label}」給了用戶一個 $${item.amount.toLocaleString()} 的紅包。`
    : `${item.name}給了用戶「${item.label}」$${item.amount.toLocaleString()}。`);
export const allowanceImportance = item => (item.kind === 'envelope' ? 0.6 : 0.35);

// 收下時角色說的一句話（固定的幾句，不呼叫 AI，也不花 API 額度）
const LINES = {
    allowance: ['這週也辛苦了，拿去買點好吃的。', '給你，不准說不要。', '收好，想買什麼就買。'],
    envelope: ['一點小心意，要開心喔。', '特別的日子，當然要給你紅包。', '收下吧，這是我的心意。']
};
export const lineFor = (kind, seed = 0) => { const a = LINES[kind] || LINES.allowance; return a[Math.abs(Math.floor(seed)) % a.length]; };
