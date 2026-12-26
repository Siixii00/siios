// 角色主動找你的純邏輯（不碰資料庫與 AI）：什麼時候該傳、怎麼問 AI、怎麼把回答變成一則訊息。
// 流程與存取在 char-ping-store.js，接線在 char-ping-live.js。
import { localParts, toMin, fmt, dayLabel } from './char-schedule.js';

export const GAP_MIN = 2, GAP_MAX = 48, GAP_DEFAULT = 8; // 隔幾小時沒聊才找你
export const DAILY_CAP = 2;       // 同一個角色一天最多主動傳幾則
export const MIN_MESSAGES = 6;    // 單人聊天至少聊過幾則文字訊息才會主動找你（剛認識就轟炸很怪）
export const MAX_TRIES = 2;       // 同一個角色一天最多試幾次（失敗也算），避免壞掉的 API 一直被打
export const MAX_LEN = 100;       // 訊息最長幾個字（要求 AI 50 字內，超過的在句號切掉）
const SLEEP_DEFAULT = { start: '23:00', end: '07:00' };
const RECENT_BUDGET = 1500, LINE_MAX = 120;
const H = 3600000;

const clampInt = (v, lo, hi, dflt) => {
    if (v == null || v === '') return dflt;
    const n = Math.floor(Number(v));
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};

// 角色身上的設定（char.ping）一律先整理再用：只有明確的 true 才算開；間隔限制在範圍內
export function normalizePing(raw) {
    const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    // sky：天象時約我一起看（另一個開關；沒開就不帶這個欄位）
    return { enabled: r.enabled === true, gapHours: clampInt(r.gapHours, GAP_MIN, GAP_MAX, GAP_DEFAULT), ...(r.sky === true ? { sky: true } : {}) };
}

// 現在（當天第幾分鐘）是不是角色的睡覺時間；沿用角色自己的睡覺時段，沒設或壞掉就用 23:00–07:00。可以跨午夜
export function inQuiet(min, sleep) {
    let s = toMin(sleep?.start), e = toMin(sleep?.end);
    if (s === null || e === null || s === e) { s = toMin(SLEEP_DEFAULT.start); e = toMin(SLEEP_DEFAULT.end); }
    return s < e ? min >= s && min < e : min >= s || min < e;
}

const isText = m => (m?.role === 'user' || m?.role === 'assistant') && (!m.type || m.type === 'text');
export const textMessages = messages => (messages || []).filter(isText).sort((a, b) => a.timestamp - b.timestamp);

// 推播：下一則主動訊息排在什麼時候（隔夠久、避開睡覺時間）
export function nextPingAt({ lastTimestamp, gapHours, sleep, now, offsetMin }) {
    let at = Math.max(lastTimestamp + gapHours * H, now + 60000);
    for (let i = 0; i < 600 && inQuiet(localParts(at, offsetMin).min, sleep); i++) at += 5 * 60000;
    return at;
}

// state：{ day, counts: { [角色 id]: 今天傳了幾則 }, tries: { [角色 id]: 今天失敗幾次 } }。不是今天的狀態就當作全部歸零
// 依序判斷：開關、則數、上一則還沒被回、間隔、睡覺、每天上限、失敗次數。回傳 'ok' 或不傳的原因
export function dueNow({ ping, state, charId, now, offsetMin, messages, sleep }) {
    if (!ping?.enabled) return 'off';
    if (textMessages(messages).length < MIN_MESSAGES) return 'few';
    const all = [...(messages || [])].sort((a, b) => a.timestamp - b.timestamp);
    const last = all[all.length - 1];
    if (last.role === 'assistant' && last.meta?.proactive) return 'waiting';
    if (now - last.timestamp < ping.gapHours * H) return 'gap';
    const p = localParts(now, offsetMin);
    if (inQuiet(p.min, sleep)) return 'quiet';
    const s = state && state.day === p.day ? state : {};
    if ((s.counts?.[charId] || 0) >= DAILY_CAP) return 'cap';
    if ((s.tries?.[charId] || 0) >= MAX_TRIES) return 'tries';
    return 'ok';
}

const gapText = min => (min < 60 ? `${Math.max(1, Math.floor(min))} 分鐘` : min < 1440 ? `${Math.floor(min / 60)} 小時` : `${Math.floor(min / 1440)} 天`);

// 最近的對話（從舊到新）；從最新的往回取，直到用完預算
function recentLines(recent, charName, userName) {
    const lines = [];
    let used = 0;
    for (const m of [...(recent || [])].reverse()) {
        const t = String(m.content || '').replace(/\s+/g, ' ').trim();
        if (!t) continue;
        const line = (m.role === 'user' ? userName : charName) + '：' + (t.length > LINE_MAX ? t.slice(0, LINE_MAX) + '…' : t);
        if (used + line.length > RECENT_BUDGET) break;
        lines.unshift(line);
        used += line.length;
    }
    return lines.join('\n') || '（沒有最近的對話）';
}

// recent：最近的對話（只取文字訊息）；statusText：角色現在的狀況（沒開日常行程就是空字串）
export function buildMessages({ systemPrompt, charName, userName, now, offsetMin, gapMinutes, statusText, recent }) {
    const p = localParts(now, offsetMin);
    const system = [systemPrompt || '', statusText || '', `【現在的任務】你是「${charName}」。你和「${userName}」隔了一陣子沒說話，你想主動傳一則訊息給對方。`].filter(Boolean).join('\n\n');
    const user = [
        `現在是 ${dayLabel(p.day)} ${fmt(p.min)}，距離你們上次說話已經 ${gapText(gapMinutes)}。`,
        '',
        '你們最近的對話（從舊到新）：',
        recentLines(recent, charName, userName),
        '',
        `請以「${charName}」的口吻，像平常在通訊軟體上那樣自然地開口：可以接著上次聊到的事、關心對方、分享此刻發生的小事，或隨口問一句。`,
        '只寫訊息本身，50 字內，一段話；不要解釋你為什麼傳這則訊息，不要說自己是 AI，不要加引號或括號動作描述。'
    ].join('\n');
    return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

// 天象邀約。event 來自 sky-events.js 的 skyEventOn
export function buildSkyMessages({ systemPrompt, charName, userName, now, offsetMin, statusText, recent, event }) {
    const p = localParts(now, offsetMin);
    const what = event.kind === 'eclipse'
        ? `${event.name}，${event.tonight ? '今天' : '明天'} ${dayLabel(event.day)} ${fmt(event.min)} 左右最明顯（${userName}那邊的時間）。只有部分地區看得到：${event.where}`
        : `${event.name}，高峰在${event.tonight ? '今晚' : '明晚'}（${dayLabel(event.day)}）${event.note ? '，' + event.note : ''}`;
    const system = [systemPrompt || '', statusText || '', `【現在的任務】你是「${charName}」。有一個天象快到了，你想傳訊息約「${userName}」一起看。`].filter(Boolean).join('\n\n');
    const user = [
        `現在是 ${dayLabel(p.day)} ${fmt(p.min)}。`,
        `天象：${what}。`,
        '',
        '你們最近的對話（從舊到新）：',
        recentLines(recent, charName, userName),
        '',
        `請以「${charName}」的口吻，像平常在通訊軟體上那樣自然地約對方一起看，要提到天象的名字和大概什麼時候。你不知道對方住哪裡，不要假設一定看得到；只有部分地區看得到的，可以說看不到就一起看直播。`,
        '只寫訊息本身，60 字內，一段話；不要解釋你為什麼傳這則訊息，不要說自己是 AI，不要加引號或括號動作描述。'
    ].join('\n');
    return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

const escapeRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// AI 的回答 → 一則訊息（去掉程式碼框、「角色名：」前綴、外層引號；太長在句號切掉）；什麼都沒有回 null
export function parseMessage(text, { charName } = {}) {
    if (typeof text !== 'string') return null;
    let t = text.replace(/\r/g, '').trim().replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/, '').trim();
    if (charName) t = t.replace(new RegExp('^' + escapeRe(charName) + '\\s*[:：]\\s*'), '');
    t = t.replace(/^[「『"“](.*)[」』"”]$/s, '$1').trim().replace(/\n{2,}/g, '\n');
    if (!t) return null;
    if (t.length > MAX_LEN) {
        const cut = t.slice(0, MAX_LEN);
        const end = Math.max(...['。', '！', '？', '!', '?', '…'].map(c => cut.lastIndexOf(c)));
        t = end >= 20 ? cut.slice(0, end + 1) : cut.trimEnd() + '…';
    }
    return t;
}
