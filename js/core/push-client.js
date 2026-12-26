// 推播（設定 → 推播通知，預設關閉）：向瀏覽器訂閱、把「幾點發什麼字」交給使用者自己的推播伺服器（push-worker）。
import { SettingsDB, CharactersDB, MessagesDB } from '../db.js';
import { loadEvents } from './calendar.js';
import { loadOrders } from './orders.js';
import { reminderItems, scheduleItems } from './push-plan.js';
import { KEY_PENDING } from './char-ping-store.js';

const KEY = 'push_config'; // { enabled, url, key, deviceId }

export const loadPushConfig = async () => (await SettingsDB.get(KEY)) || {};
export const pushOn = async () => !!(await loadPushConfig()).enabled;

/** 'ok'；iPhone／iPad 沒加到主畫面回 'install'；瀏覽器不支援回 'no' */
export function pushSupport() {
    if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'ok';
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return ios && !navigator.standalone ? 'install' : 'no';
}

const toBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const sameKey = (buffer, key) => !!buffer && new Uint8Array(buffer).join() === toBytes(key).join();

async function api(cfg, method, path, body) {
    let res;
    try {
        res = await fetch(cfg.url + path, {
            method, keepalive: !!body, // App 切到背景時也要送得出去
            signal: AbortSignal.timeout(15000),
            headers: { Authorization: `Bearer ${cfg.key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
            body: body && JSON.stringify(body)
        });
    } catch { throw new Error('連不到推播伺服器，請檢查網址'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `推播伺服器回應 ${res.status}`);
    return data;
}

// 現在要排的通知。聊天有了新話的主動訊息不算（等重寫）
async function currentItems() {
    const [pending, chars, events, orders] = await Promise.all([SettingsDB.get(KEY_PENDING), CharactersDB.getAll(), loadEvents(), loadOrders('delivery_orders')]);
    const fresh = {};
    for (const [charId, p] of Object.entries(pending || {})) {
        const last = (await MessagesDB.getByChatId(p.chatId)).sort((a, b) => a.timestamp - b.timestamp).pop();
        if (last?.id === p.lastId && p.at > Date.now()) fresh[charId] = p;
    }
    return scheduleItems({ pending: fresh, chars, reminders: reminderItems({ events, orders }) });
}

const subscriptionNow = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();

export async function enablePush(url, key) {
    // iOS 只在使用者點按的當下允許跳出權限詢問，所以放在最前面
    if ((await Notification.requestPermission()) !== 'granted') throw new Error('沒有允許通知');
    const cfg = { url: url.trim().replace(/\/+$/, ''), key: key.trim(), deviceId: (await loadPushConfig()).deviceId || crypto.randomUUID() };
    const { publicKey } = await api(cfg, 'GET', '/key');
    const registration = await navigator.serviceWorker.ready;
    let sub = await registration.pushManager.getSubscription();
    if (sub && !sameKey(sub.options.applicationServerKey, publicKey)) { await sub.unsubscribe(); sub = null; } // 換了伺服器
    sub = sub || await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) });
    await api(cfg, 'PUT', '/device', { id: cfg.deviceId, subscription: sub.toJSON(), items: await currentItems() });
    await SettingsDB.set(KEY, { ...cfg, enabled: true });
}

let lastSent = '';

/** 清單有變才上傳 */
export async function syncPush() {
    const cfg = await loadPushConfig();
    if (!cfg.enabled) return;
    const sub = await subscriptionNow();
    if (!sub) return;
    const items = await currentItems();
    const text = JSON.stringify([sub.endpoint, items]);
    if (text === lastSent) return;
    await api(cfg, 'PUT', '/device', { id: cfg.deviceId, subscription: sub.toJSON(), items });
    lastSent = text;
}

export async function testPush() {
    const cfg = await loadPushConfig();
    await api(cfg, 'POST', '/test', { id: cfg.deviceId });
}

export async function disablePush() {
    const cfg = await loadPushConfig();
    if (!cfg.url) return; // 從來沒設定過
    await SettingsDB.set(KEY, { ...cfg, enabled: false });
    await SettingsDB.set(KEY_PENDING, {});
    lastSent = '';
    await api(cfg, 'DELETE', '/device', { id: cfg.deviceId }).catch(() => {});
    await (await subscriptionNow())?.unsubscribe();
}
