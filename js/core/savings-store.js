// 零錢罐的資料與錢包連動（需要瀏覽器）。純邏輯在 savings.js。
import { SettingsDB } from '../db.js';
import { charge, credit } from './wallet.js';
import { emptyPot, settle, deposit, withdraw, openFixed, claimFixed, breakFixed } from './savings.js';

const KEY = 'savings_pot';
let queue = Promise.resolve();
const serial = fn => { const run = queue.then(fn); queue = run.catch(() => {}); return run; };

const stored = async () => (await SettingsDB.get(KEY)) || null;

// 只看（算到現在的樣子，不存檔）
export async function loadPot(now = Date.now()) {
    const s = await stored();
    return s ? settle(s, now) : emptyPot(now);
}

// fn(pot) → { pot, ... }；存檔後回傳 fn 的結果
function mutate(fn) {
    return serial(async () => {
        const r = fn((await stored()) || emptyPot());
        await SettingsDB.set(KEY, r.pot);
        return r;
    });
}

// 先扣錢包，存入失敗就退款
export async function depositToPot(amount) {
    await charge(amount, '零錢罐存入', { category: 'savings' });
    try { return await mutate(p => ({ pot: deposit(p, amount) })); }
    catch (e) { await credit(amount, '零錢罐存入失敗退款', { category: 'savings' }).catch(() => {}); throw e; }
}

// 領出：利息與本金分成兩筆入帳，帳單上才看得出利息
async function payOut(r) {
    if (r.interest > 0) await credit(r.interest, '零錢罐利息', { category: 'interest' });
    if (r.principal > 0) await credit(r.principal, '零錢罐領出', { category: 'savings' });
}

export async function withdrawFromPot(amount) {
    const r = await mutate(p => withdraw(p, amount));
    await payOut(r);
    return r;
}

export async function openFixedDeposit(amount) {
    openFixed((await stored()) || emptyPot(), amount); // 先檢查（已有定存、超過上限），沒問題才扣錢
    await charge(amount, '定存存入', { category: 'savings' });
    try { return await mutate(p => ({ pot: openFixed(p, amount) })); }
    catch (e) { await credit(amount, '定存存入失敗退款', { category: 'savings' }).catch(() => {}); throw e; }
}

export async function claimFixedDeposit() {
    const r = await mutate(p => claimFixed(p));
    if (r.interest > 0) await credit(r.interest, '定存利息', { category: 'interest' });
    await credit(r.principal, '定存到期（本金）', { category: 'savings' });
    return r;
}

export async function breakFixedDeposit() {
    const r = await mutate(p => breakFixed(p));
    await credit(r.principal, '定存提前解約（只退本金）', { category: 'savings' });
    return r;
}
