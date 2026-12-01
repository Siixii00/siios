// 「沒有對價的錢」（儲值、收款、把餘額調高）每天有額度，否則所有賺錢的設計都沒有意義。純函式，存取在 wallet.js。
export const FREE_DAILY_CAP = 300;

// state：{ day, used }（今天已經補了多少）；換了一天就從 0 算
export const freeLeft = (state, day, cap = FREE_DAILY_CAP) => Math.max(0, cap - (state && state.day === day ? state.used || 0 : 0));

// 回傳 { ok, left, state }：額度不夠時 ok 為 false，state 不變
export function useFree(state, amount, day, cap = FREE_DAILY_CAP) {
    const left = freeLeft(state, day, cap);
    if (amount > left) return { ok: false, left, state };
    return { ok: true, left: left - amount, state: { day, used: cap - left + amount } };
}
