// 角色主動找你的流程：逐一檢查開了的角色、問 AI、存成一則訊息、記次數、通知。
// 不直接依賴資料庫與 AI（都由呼叫端傳進來），所以可以用假的資料庫與假的 AI 測試；真正的接線在 char-ping-live.js。
import { localParts } from './char-schedule.js';
import { normalizePing, dueNow, inQuiet, textMessages, buildMessages, buildSkyMessages, parseMessage, nextPingAt, MAX_TRIES, MIN_MESSAGES, DAILY_CAP } from './char-ping.js';
import { skyEventOn } from './sky-events.js';

export const KEY_STATE = 'char_ping_state'; // 進度：{ day, counts: { 角色 id: 今天傳了幾則 }, tries: { 角色 id: 今天失敗幾次 } }
export const KEY_SKY = 'char_sky_sent';     // 天象邀約傳過哪一場：{ 角色 id: 天象 key }（跨天要記得，所以另外存）
export const KEY_PENDING = 'char_ping_pending'; // 開了推播時先寫好、時間到才出現：{ 角色 id: { chatId, text, at, lastId } }
export const PREPARE_CAP = 5; // 一天最多替同一個角色預先寫幾次（聊聊停停會重寫）
const IDLE_MS = 45000;        // 聊天停了多久才寫下一則

const latest = messages => [...(messages || [])].sort((a, b) => a.timestamp - b.timestamp).pop();

// deps：kv { get, set }、chars() → 所有角色、chatFor(char) → 要傳進去的單人聊天室（沒有回 null）、messagesIn(chat) → 訊息、
// post({ chat, char, text, at? }) → 存成訊息並更新聊天列表（at＝先寫好那則的排定時間）、complete(messages, options) → 文字、hasApi()、
// contextFor(charId) → { systemPrompt, userName }、statusFor(char) → 角色現在的狀況文字、isViewing(chat) → 使用者正開著這間聊天室、
// notify(info)、clock()、offsetMin（測試用，固定時區）、pushOn() → 有沒有開推播
export function createCharPing({ kv, chars, chatFor, messagesIn, post, complete, pushOn = async () => false, hasApi = async () => true, contextFor = async () => ({}), statusFor = async () => '', isViewing = () => false, notify = () => {}, clock = () => Date.now(), offsetMin } = {}) {
    let busy = false;

    const loadState = async day => {
        const v = await kv.get(KEY_STATE);
        const old = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
        return old.day === day ? { day, counts: old.counts || {}, tries: old.tries || {}, ...(old.prepared ? { prepared: old.prepared } : {}) } : { day, counts: {}, tries: {} };
    };

    const loadPending = async () => (await kv.get(KEY_PENDING)) || {};
    const dropPending = async charId => { const all = await loadPending(); delete all[charId]; await kv.set(KEY_PENDING, all); };

    // 先寫好的那一則：沒有（或排定時間前聊天又有新話、作廢了）回 null；時間到就傳出去。
    // 排定時間之後才出現的新話不算作廢：通知已經發出去了，聊天室裡一定要找得到那一則
    async function settlePending(char, chat, messages) {
        const p = (await loadPending())[char.id];
        if (!p) return null;
        const anchor = messages.find(m => m.id === p.lastId);
        if (!chat || !anchor || messages.some(m => m.timestamp > anchor.timestamp && m.timestamp < p.at)) { await dropPending(char.id); return null; }
        const now = clock();
        if (now < p.at) return { status: 'scheduled' };
        await post({ chat, char, text: p.text, at: p.at });
        await dropPending(char.id);
        const st = await loadState(localParts(now, offsetMin).day);
        st.counts[char.id] = (st.counts[char.id] || 0) + 1;
        await kv.set(KEY_STATE, st);
        try { notify({ char, chat, text: p.text }); } catch (_) { /* 通知失敗不影響已經傳出去的訊息 */ }
        return { status: 'sent', text: p.text };
    }

    // 問 AI 寫一則並傳出去。prompt(共用欄位) → 要送的 messages。失敗記一次，回傳 { status, text | error }
    async function send(char, chat, messages, st, prompt) {
        let text;
        try {
            const ctx = await contextFor(char.id);
            const now = clock();
            const answer = await complete(prompt({
                systemPrompt: ctx.systemPrompt, charName: char.name || '角色', userName: ctx.userName || '用戶', now, offsetMin,
                statusText: await statusFor(char), recent: textMessages(messages).slice(-20)
            }), { temperature: 0.9, maxTokens: 400 });
            text = parseMessage(answer, { charName: char.name });
            if (!text) throw new Error('這次沒有寫成訊息');
            await post({ chat, char, text });
        } catch (e) {
            st.tries[char.id] = (st.tries[char.id] || 0) + 1;
            await kv.set(KEY_STATE, st);
            return { status: 'failed', error: e?.message || String(e) };
        }
        try { notify({ char, chat, text }); } catch (_) { /* 通知失敗不影響已經傳出去的訊息 */ }
        return { status: 'sent', text };
    }

    // 天象邀約：今天沒有天象、或這一場傳過了就回 null
    async function maybeSky(char) {
        const now = clock();
        const event = skyEventOn(now, offsetMin);
        if (!event) return null;
        if ((await kv.get(KEY_SKY))?.[char.id] === event.key) return null;
        const chat = await chatFor(char);
        if (!chat) return { status: 'no_chat' };
        const p = localParts(now, offsetMin);
        if (inQuiet(p.min, { start: char.sleep_start, end: char.sleep_end })) return { status: 'quiet' };
        const st = await loadState(p.day);
        if ((st.tries[char.id] || 0) >= MAX_TRIES) return { status: 'tries' };
        if (isViewing(chat)) return { status: 'viewing' };
        if (!(await hasApi())) return { status: 'no_api' };
        const r = await send(char, chat, await messagesIn(chat), st, base => buildSkyMessages({ ...base, event }));
        if (r.status === 'sent') await kv.set(KEY_SKY, { ...(await kv.get(KEY_SKY)), [char.id]: event.key });
        return r;
    }

    async function maybePing(char) {
        const ping = normalizePing(char.ping);
        const chat = await chatFor(char);
        if (!chat) return { status: 'no_chat' };
        const messages = await messagesIn(chat);
        const scheduled = await settlePending(char, chat, messages);
        if (scheduled) return scheduled;
        const now = clock();
        const day = localParts(now, offsetMin).day;
        const st = await loadState(day);
        const due = dueNow({ ping, state: st, charId: char.id, now, offsetMin, messages, sleep: { start: char.sleep_start, end: char.sleep_end } });
        if (due !== 'ok') return { status: due };
        if (isViewing(chat)) return { status: 'viewing' };
        if (!(await hasApi())) return { status: 'no_api' }; // 沒設 API 不算失敗，設好之後就能傳

        const last = [...messages].sort((a, b) => a.timestamp - b.timestamp).pop();
        const r = await send(char, chat, messages, st, base => buildMessages({ ...base, gapMinutes: (base.now - last.timestamp) / 60000 }));
        if (r.status !== 'sent') return r;
        st.counts[char.id] = (st.counts[char.id] || 0) + 1;
        st.tries[char.id] = 0;
        await kv.set(KEY_STATE, st);
        return r;
    }

    // 開了「主動找你」的角色逐一跑 work(char, ping)；跟 check 共用「同一時間只跑一輪」
    async function eachPinged(work) {
        if (busy) return [];
        busy = true;
        try {
            const out = [];
            for (const char of await chars()) {
                const ping = normalizePing(char?.ping);
                if (!char?.id || !ping.enabled) continue;
                const r = await work(char, ping);
                if (r) out.push({ charId: char.id, ...r });
            }
            return out;
        } finally { busy = false; }
    }

    async function prepareOne(char, ping) {
        const chat = await chatFor(char);
        if (!chat) return null;
        const messages = await messagesIn(chat);
        const last = latest(messages);
        const now = clock();
        if (!last || textMessages(messages).length < MIN_MESSAGES || now - last.timestamp < IDLE_MS) return null;
        if (last.role === 'assistant' && last.meta?.proactive) return null;
        if ((await loadPending())[char.id]?.lastId === last.id) return null;
        const at = nextPingAt({ lastTimestamp: last.timestamp, gapHours: ping.gapHours, sleep: { start: char.sleep_start, end: char.sleep_end }, now, offsetMin });
        const day = localParts(now, offsetMin).day;
        const st = await loadState(day);
        const prepared = st.prepared || {};
        if ((prepared[char.id] || 0) >= PREPARE_CAP) return null;
        if (localParts(at, offsetMin).day === day && (st.counts[char.id] || 0) >= DAILY_CAP) return null;
        if (!(await hasApi())) return null;
        await kv.set(KEY_STATE, { ...st, prepared: { ...prepared, [char.id]: (prepared[char.id] || 0) + 1 } });
        try {
            const ctx = await contextFor(char.id);
            // 提示詞裡的「現在」是預定送出的時間，內容才不會對不上
            const answer = await complete(buildMessages({
                systemPrompt: ctx.systemPrompt, charName: char.name || '角色', userName: ctx.userName || '用戶', now: at, offsetMin,
                statusText: '', recent: textMessages(messages).slice(-20), gapMinutes: (at - last.timestamp) / 60000
            }), { temperature: 0.9, maxTokens: 400 });
            const text = parseMessage(answer, { charName: char.name });
            if (!text) return { status: 'failed' };
            await kv.set(KEY_PENDING, { ...(await loadPending()), [char.id]: { chatId: chat.id, text, at, lastId: last.id } });
            return { status: 'prepared' };
        } catch (e) {
            return { status: 'failed', error: e?.message || String(e) };
        }
    }

    return {
        // 開了推播時：聊天停下來就先把下一則寫好
        async prepare() { return (await pushOn()) ? eachPinged(prepareOne) : []; },
        // 時間到的先寫好訊息放進聊天室
        deliver: () => eachPinged(async char => {
            if (!(await loadPending())[char.id]) return null;
            const chat = await chatFor(char);
            return settlePending(char, chat, chat ? await messagesIn(chat) : []);
        }),

        // 打開 App／回到前景時呼叫：只看開了「主動找你」或「天象邀約」的角色，沒開的不會呼叫 AI。同一時間只跑一輪
        async check() {
            if (busy) return [{ status: 'busy' }];
            busy = true;
            try {
                const out = [];
                for (const char of await chars()) {
                    const ping = normalizePing(char?.ping);
                    if (!char?.id || !(ping.enabled || ping.sky)) continue;
                    if (ping.sky) {
                        const r = await maybeSky(char);
                        if (r) out.push({ charId: char.id, ...r });
                        if (r?.status === 'sent') continue; // 一次只傳一則
                    }
                    if (ping.enabled) out.push({ charId: char.id, ...(await maybePing(char)) });
                }
                return out;
            } finally { busy = false; }
        }
    };
}
