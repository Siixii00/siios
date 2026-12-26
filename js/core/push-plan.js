// 推播要排哪些通知（純函式）。
import { normalizePing } from './char-ping.js';

const DAY = 86400000;

/** 行事曆（沒填時間的在早上 9 點）與外送到貨；只排未來 30 天內的 */
export function reminderItems({ events = [], orders = [], now = Date.now() }) {
    const out = [];
    for (const e of events) {
        const d = new Date(e.date);
        const [h, m] = /^(\d{1,2}):(\d{2})/.exec(e.time || '')?.slice(1).map(Number) || [9, 0];
        d.setHours(h, m, 0, 0);
        out.push({ id: 'ev-' + e.id, at: d.getTime(), title: '行事曆提醒', body: e.time ? `${e.time} ${e.title}` : e.title, url: '#/timetree' });
    }
    for (const o of orders) if (o.date && o.eta) out.push({ id: 'or-' + o.id, at: o.date + o.eta * 60000, title: '外送到了', body: o.restaurant || '外送', url: '#/delivery' });
    return out.filter(i => i.at > now && i.at < now + 30 * DAY).sort((a, b) => a.at - b.at);
}

/** 交給伺服器的清單：先寫好的主動訊息（角色還開著的才算）＋提醒 */
export function scheduleItems({ pending = {}, chars = [], reminders = [] }) {
    const pings = Object.entries(pending).flatMap(([charId, p]) => {
        const char = chars.find(c => c.id === charId);
        return char && normalizePing(char.ping).enabled
            ? [{ id: `ping-${charId}-${p.at}`, at: p.at, title: char.name || '角色', body: p.text, url: '#/chat/' + p.chatId }]
            : [];
    });
    return [...pings, ...reminders].sort((a, b) => a.at - b.at).slice(0, 50);
}
