import { SettingsDB } from '../db.js';
import { FREE_DAILY_CAP, freeLeft, useFree } from './wallet-limits.js';

// 沿用支付 app 既有的鍵，舊資料不需遷移
const BALANCE_KEY = 'kakaopay_balance';
const TX_KEY = 'kakaopay_transactions';
const FREE_KEY = 'wallet_free_used';
export const DEFAULT_BALANCE = 10000;
const MAX_TRANSACTIONS = 500;

export class WalletError extends Error {
    constructor(message, code, balance) {
        super(message);
        this.code = code;
        this.balance = balance;
    }
}

// 所有變動排成單一佇列，避免快速連點時讀到舊餘額而重複扣款
let queue = Promise.resolve();
function serial(fn) {
    const run = queue.then(fn);
    queue = run.catch(() => {});
    return run;
}

export const formatMoney = n => '$' + Number(n).toLocaleString();

export async function getBalance() {
    const v = await SettingsDB.get(BALANCE_KEY);
    return typeof v === 'number' && Number.isFinite(v) ? v : DEFAULT_BALANCE;
}

export async function getTransactions(limit = MAX_TRANSACTIONS) {
    const list = await SettingsDB.get(TX_KEY);
    return Array.isArray(list) ? list.slice(-limit).reverse() : [];
}

function validateAmount(amount) {
    const n = Math.round(Number(amount));
    if (!Number.isFinite(n) || n <= 0) throw new WalletError('金額必須是大於 0 的數字', 'invalid_amount');
    return n;
}

const dayStamp = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };

export async function getFreeLeft() { return freeLeft(await SettingsDB.get(FREE_KEY), dayStamp()); }

// 沒有對價的錢（儲值、收款、調高餘額）要先過每日額度；必須在 serial 裡呼叫，才不會連點時同時通過
async function takeFree(amount) {
    const r = useFree(await SettingsDB.get(FREE_KEY), amount, dayStamp());
    if (!r.ok) throw new WalletError(`今天的儲值額度只剩 ${formatMoney(r.left)}（每天最多 ${formatMoney(FREE_DAILY_CAP)}）。想要更多錢，可以去打工、投資或種田`, 'daily_limit');
    await SettingsDB.set(FREE_KEY, r.state);
}

function apply(delta, desc, meta, free = false) {
    return serial(async () => {
        const balance = await getBalance();
        if (balance + delta < 0) {
            throw new WalletError('餘額不足（需要 ' + formatMoney(-delta) + '，目前 ' + formatMoney(balance) + '）。可到「支付」app 儲值', 'insufficient', balance);
        }
        if (free) await takeFree(delta);
        const next = balance + delta;
        const list = (await SettingsDB.get(TX_KEY)) || [];
        list.push({ type: delta < 0 ? 'send' : 'receive', amount: Math.abs(delta), desc, date: Date.now(), ...meta });
        await SettingsDB.set(BALANCE_KEY, next);
        await SettingsDB.set(TX_KEY, list.slice(-MAX_TRANSACTIONS));
        return { balance: next };
    });
}

// meta：{ category, ref } 之類的附註，會一併記在交易紀錄
export function charge(amount, desc, meta = {}) {
    return apply(-validateAmount(amount), desc, meta).then(async result => {
        // 購物、外送、禮物等還沒有自己記憶邏輯的消費，替角色記一筆（失敗不影響扣款）
        import('./activity-memory.js').then(m => m.rememberSpending(amount, desc, meta)).catch(() => {});
        return result;
    });
}

export function credit(amount, desc, meta = {}) {
    return apply(validateAmount(amount), desc, meta);
}

// 沒有對價的入帳（儲值、收款）：每天有額度，見 wallet-limits.js
export function creditFree(amount, desc, meta = {}) {
    return apply(validateAmount(amount), desc, meta, true);
}

// 虛擬錢包：使用者可以自己調整餘額（不涉及真實金流），差額會留下一筆交易紀錄。調低不限；調高要用每日額度
export function setBalance(amount, desc = '手動調整餘額') {
    const target = Math.round(Number(amount));
    if (!Number.isFinite(target) || target < 0) return Promise.reject(new WalletError('餘額必須是 0 或以上的數字', 'invalid_amount'));
    return serial(async () => {
        const balance = await getBalance();
        const delta = target - balance;
        if (delta > 0) await takeFree(delta);
        if (delta !== 0) {
            const list = (await SettingsDB.get(TX_KEY)) || [];
            list.push({ type: delta < 0 ? 'send' : 'receive', amount: Math.abs(delta), desc, date: Date.now(), category: 'adjust' });
            await SettingsDB.set(TX_KEY, list.slice(-MAX_TRANSACTIONS));
        }
        await SettingsDB.set(BALANCE_KEY, target);
        return { balance: target };
    });
}
