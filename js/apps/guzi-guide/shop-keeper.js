// 小店的營業時間、看店的人、櫃檯留言。純函式，不碰資料庫與瀏覽器；存取在 store.js。
// 營業時間：店休時角色不會來逛（不呼叫 AI）。看店的人：NPC（幾句台詞輪流說，不呼叫 AI）或你自己（角色在櫃檯留話，你上線再回）。
// 與角色之間不涉及金錢：留言只是聊天，不是訂單。
export const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];
export const MAX_LINES = 8; // NPC 台詞最多幾句
export const MAX_LINE = 30; // 每句最多幾個字
export const MAX_NOTE = 60; // 角色留言的字數
export const MAX_REPLY = 80; // 你回覆的字數
export const MAX_PENDING_NOTES = 10; // 還沒回的留言最多幾則，滿了角色就不會再留
export const MAX_NOTES_KEPT = 20; // 櫃檯最多保留幾則（先丟掉最舊的、已經回過的）

// 四種個性：各有五句進門時的台詞，輪流說；也可以自己改
export const PERSONAS = {
    gentle: { name: '溫柔', lines: ['歡迎光臨，慢慢看沒關係。', '今天天氣不錯，來逛逛真好。', '有喜歡的可以拿給我看喔。', '需要什麼就叫我一聲。', '新到的東西都擺在前面了，看看吧。'] },
    lively: { name: '活潑', lines: ['歡迎光臨～！今天也很有精神喔！', '哇，你來啦！快進來快進來！', '今天的新品超可愛，絕對要看！', '想要什麼儘管說，我幫你找！', '來得正好，剛整理好貨架呢！'] },
    cool: { name: '冷淡', lines: ['歡迎光臨。', '隨便看。', '價格都標好了。', '有事再叫我。', '……喔，你來了。'] },
    shy: { name: '害羞', lines: ['啊、歡迎光臨……請、請慢慢看。', '那個……有需要的話，可以叫我……。', '今天……人好像不多呢……。', '我、我在這邊，不用在意我……。', '謝、謝謝你來……。'] }
};

const DEFAULT_HOURS = { on: false, open: '10:00', close: '22:00', off: [] }; // 預設全天營業（on 是 false），跟以前一樣
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const mins = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const same = (a, b) => String(a) === String(b);

// 把存起來的設定整理成一定合格的樣子（缺的補預設、壞的丟掉）
export function normalizeShop(raw) {
    const h = raw?.hours || {}, k = raw?.keeper || {};
    const open = TIME.test(h.open) ? h.open : DEFAULT_HOURS.open, close = TIME.test(h.close) ? h.close : DEFAULT_HOURS.close;
    const fine = mins(open) !== mins(close); // 開店比關店晚＝跨午夜（例如 20:00–02:00）
    const lines = (Array.isArray(k.lines) ? k.lines : []).map(l => clip(l, MAX_LINE)).filter(Boolean).slice(0, MAX_LINES);
    return {
        hours: {
            on: h.on === true, open: fine ? open : DEFAULT_HOURS.open, close: fine ? close : DEFAULT_HOURS.close,
            off: [...new Set((Array.isArray(h.off) ? h.off : []).map(Number).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b)
        },
        keeper: {
            mode: k.mode === 'self' ? 'self' : 'npc', name: clip(k.name, 8) || '店員',
            persona: Object.hasOwn(PERSONAS, k.persona) ? k.persona : 'gentle',
            lines: lines.length ? lines : null, // null：用個性預設的台詞
            cursor: Number.isInteger(k.cursor) && k.cursor > 0 ? k.cursor : 0 // 下一句說哪一句（每次逛完 +1）
        },
        fans: { on: raw?.fans?.on === true } // 同擔模式（模擬的粉絲）：預設關；關的時候搶購、盲盒、二手行情、編號全都不會發生
    };
}

// 改營業時間（patch 是 hours 的欄位）。成功回傳 { ok, shop }；填錯回傳 { ok: false, reason }
export function setHours(shop, patch) {
    const h = { ...shop.hours, ...patch };
    if (!TIME.test(h.open) || !TIME.test(h.close)) return { ok: false, reason: '請填寫開店與關店的時間' };
    if (mins(h.open) === mins(h.close)) return { ok: false, reason: '開店與關店不能是同一個時間' };
    if (new Set(h.off).size >= 7) return { ok: false, reason: '一週至少要有一天營業' };
    return { ok: true, shop: normalizeShop({ ...shop, hours: h }) };
}

// 改看店的人（patch 是 keeper 的欄位）
export const setKeeper = (shop, patch) => ({ ok: true, shop: normalizeShop({ ...shop, keeper: { ...shop.keeper, ...patch } }) });

// 開關同擔模式
export const setFans = (shop, on) => ({ ok: true, shop: normalizeShop({ ...shop, fans: { on } }) });

// 現在有沒有營業。沒開「限定時段」就是全天營業
// 跨午夜（開店比關店晚）時，休息日指「開店那一天」：凌晨看的是前一天那一班有沒有開
export function isOpen({ hours: h }, now) {
    if (!h.on) return true;
    const d = new Date(now), t = d.getHours() * 60 + d.getMinutes(), o = mins(h.open), c = mins(h.close);
    if (o < c) return !h.off.includes(d.getDay()) && t >= o && t < c;
    return (!h.off.includes(d.getDay()) && t >= o) || (!h.off.includes((d.getDay() + 6) % 7) && t < c);
}

// 下一次開店的時間（毫秒）；一週都休息時回傳 null
export function nextOpen({ hours: h }, now) {
    if (!h.on) return now;
    const base = new Date(now);
    for (let i = 0; i < 8; i++) {
        const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i, 0, mins(h.open));
        if (!h.off.includes(d.getDay()) && d.getTime() > now) return d.getTime();
    }
    return null;
}

const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const dayLabel = (ts, now) => {
    const d = new Date(ts), n = new Date(now), tomorrow = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1);
    return `${sameDay(d, n) ? '今天' : sameDay(d, tomorrow) ? '明天' : '週' + WEEKDAYS[d.getDay()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// 給畫面看的一句話：全天營業／營業中・10:00–22:00／店休中・下次營業 明天 10:00
export function statusText(shop, now) {
    const h = shop.hours;
    if (!h.on) return '全天營業';
    if (isOpen(shop, now)) return `營業中・${h.open}–${h.close}`;
    const next = nextOpen(shop, now);
    return next ? `店休中・下次營業 ${dayLabel(next, now)}` : '店休中';
}

// NPC 看店：進門時說的話（輪流）。看店的是你自己時回傳 null
export const linesOf = keeper => keeper.lines || PERSONAS[keeper.persona].lines;
export function keeperGreeting({ keeper: k }) {
    if (k.mode !== 'npc') return null;
    const lines = linesOf(k);
    return { name: k.name, persona: PERSONAS[k.persona].name, line: lines[k.cursor % lines.length] };
}
export const advanceKeeper = shop => ({ ...shop, keeper: { ...shop.keeper, cursor: shop.keeper.cursor + 1 } });

// ───── 櫃檯留言（看店的人是你自己時）─────
// 一則：{ id, charId, at, text, reply?, repliedAt?, heard? }。reply 是你回的；heard 是她下次逛店已經知道了
export const normalizeNotes = raw => (Array.isArray(raw) ? raw : [])
    .filter(n => n && n.id != null && n.charId != null && typeof n.text === 'string' && n.text.trim())
    .map(n => ({
        id: String(n.id), charId: n.charId, at: Number(n.at) || 0, text: clip(n.text, MAX_NOTE),
        ...(n.reply ? { reply: clip(n.reply, MAX_REPLY), repliedAt: Number(n.repliedAt) || 0, heard: n.heard === true } : {})
    }));

export const pendingNotes = list => list.filter(n => !n.reply);
export const canLeaveNote = list => pendingNotes(list).length < MAX_PENDING_NOTES;
export const waitingOf = (list, charId) => pendingNotes(list).filter(n => same(n.charId, charId)); // 她留了、你還沒回的
export const heardBy = (list, charId) => list.filter(n => same(n.charId, charId) && n.reply && !n.heard); // 你回了、她還不知道的

// 太多時先丟最舊的已回覆留言（還沒回的不丟）
function trim(list) {
    let out = list;
    while (out.length > MAX_NOTES_KEPT) {
        const i = out.findIndex(n => n.reply);
        if (i < 0) break;
        out = out.filter((_, j) => j !== i);
    }
    return out;
}

// 角色留言。成功回傳 { ok, notes }；空的或已滿回傳 { ok: false, reason }
export function leaveNote(list, charId, text, now = Date.now()) {
    const t = clip(text, MAX_NOTE);
    if (!t) return { ok: false, reason: '沒有留言內容' };
    if (!canLeaveNote(list)) return { ok: false, reason: `還沒回的留言已經有 ${MAX_PENDING_NOTES} 則了` };
    const note = { id: `n${now.toString(36)}${Math.random().toString(36).slice(2, 5)}`, charId, at: now, text: t };
    return { ok: true, notes: trim([...list, note]) };
}

// 你回覆一則還沒回的留言
export function replyNote(list, id, text, now = Date.now()) {
    const note = list.find(n => n.id === String(id));
    if (!note) return { ok: false, reason: '找不到這則留言' };
    if (note.reply) return { ok: false, reason: '這則已經回過了' };
    const t = clip(text, MAX_REPLY);
    if (!t) return { ok: false, reason: '請寫下回覆' };
    return { ok: true, notes: list.map(n => (n === note ? { ...n, reply: t, repliedAt: now, heard: false } : n)) };
}

export const markHeard = (list, ids) => list.map(n => (ids.includes(n.id) ? { ...n, heard: true } : n));
export const removeNote = (list, id) => list.filter(n => n.id !== String(id));
