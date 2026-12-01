// 零錢罐（利息）的純邏輯：活存按時間算利息，另外可以開一筆 7 天定存。不碰瀏覽器與資料庫，存取與錢包連動在 savings-store.js。
// 遊戲裡的虛擬利率，不是真實的金融產品。時間一律用時間戳，App 沒開也照算（補算最多 30 天）。
export const DAY = 86400000;
export const RATE_PER_DAY = 0.005;      // 活存日息 0.5%（利息會滾進去）
export const EARN_CAP = 20000;          // 只有罐子裡前 $20,000 會生利息，一天最多約 $100
export const CATCHUP_DAYS = 30;         // 很久沒開 App 也最多補 30 天的利息
export const FIXED_DAYS = 7;
export const FIXED_RATE = 0.05;         // 定存 7 天 +5%
export const FIXED_MAX = 20000;

export const emptyPot = (now = Date.now()) => ({ principal: 0, interest: 0, at: now, fixed: null });

// 把時間推進到 now，算出這段時間的利息（不改動傳進來的物件）
export function settle(pot, now = Date.now()) {
    const out = { ...pot, fixed: pot.fixed ? { ...pot.fixed } : null };
    const elapsed = Math.min(Math.max(0, now - (pot.at || now)), CATCHUP_DAYS * DAY);
    const base = Math.min(pot.principal + pot.interest, EARN_CAP);
    out.interest = pot.interest + base * RATE_PER_DAY * (elapsed / DAY);
    out.at = now;
    return out;
}

const amountOf = v => { const n = Math.round(Number(v)); if (!Number.isFinite(n) || n <= 0) throw new Error('金額必須是大於 0 的數字'); return n; };

export function deposit(pot, amount, now = Date.now()) {
    const out = settle(pot, now);
    out.principal += amountOf(amount);
    return out;
}

export const totalOf = pot => Math.floor(pot.principal + pot.interest);

// 領出：先領利息，再領本金。回傳 { pot, interest, principal }，錢包那邊分兩筆記帳（利息、本金）
export function withdraw(pot, amount, now = Date.now()) {
    const n = amountOf(amount), out = settle(pot, now);
    if (n > totalOf(out)) throw new Error(`零錢罐只有 $${totalOf(out).toLocaleString()}，不夠領 $${n.toLocaleString()}`);
    const interest = Math.min(n, Math.floor(out.interest)), principal = n - interest;
    out.interest -= interest;
    out.principal -= principal;
    return { pot: out, interest, principal };
}

// 每天大約會長多少利息（給畫面看）
export const perDay = pot => Math.floor(Math.min(pot.principal + pot.interest, EARN_CAP) * RATE_PER_DAY);

// ───── 定存：一次一筆，滿 7 天才有利息；提前解約只退本金 ─────
export function openFixed(pot, amount, now = Date.now()) {
    if (pot.fixed) throw new Error('已經有一筆定存了，到期領出之後才能再開');
    const n = amountOf(amount);
    if (n > FIXED_MAX) throw new Error(`定存最多 $${FIXED_MAX.toLocaleString()}`);
    const out = settle(pot, now);
    out.fixed = { amount: n, start: now, end: now + FIXED_DAYS * DAY };
    return out;
}

export function fixedStatus(pot, now = Date.now()) {
    const f = pot.fixed;
    if (!f) return null;
    return { amount: f.amount, interest: Math.round(f.amount * FIXED_RATE), end: f.end, mature: now >= f.end };
}

// 到期領出：回傳 { pot, principal, interest }；還沒到期不能領利息
export function claimFixed(pot, now = Date.now()) {
    const st = fixedStatus(pot, now);
    if (!st || !st.mature) throw new Error('定存還沒到期');
    return { pot: { ...settle(pot, now), fixed: null }, principal: st.amount, interest: st.interest };
}

// 提前解約：只退本金
export function breakFixed(pot, now = Date.now()) {
    if (!pot.fixed) throw new Error('沒有定存');
    return { pot: { ...settle(pot, now), fixed: null }, principal: pot.fixed.amount };
}
