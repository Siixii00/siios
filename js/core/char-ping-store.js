// 角色主動找你的流程：逐一檢查開了的角色、問 AI、存成一則訊息、記次數、通知。
// 不直接依賴資料庫與 AI（都由呼叫端傳進來），所以可以用假的資料庫與假的 AI 測試；真正的接線在 char-ping-live.js。
import { localParts } from './char-schedule.js';
import { normalizePing, dueNow, textMessages, buildMessages, parseMessage } from './char-ping.js';

export const KEY_STATE = 'char_ping_state'; // 進度：{ day, counts: { 角色 id: 今天傳了幾則 }, tries: { 角色 id: 今天失敗幾次 } }

// deps：kv { get, set }、chars() → 所有角色、chatFor(char) → 要傳進去的單人聊天室（沒有回 null）、messagesIn(chat) → 訊息、
// post({ chat, char, text }) → 存成訊息並更新聊天列表、complete(messages, options) → 文字、hasApi()、
// contextFor(charId) → { systemPrompt, userName }、statusFor(char) → 角色現在的狀況文字、isViewing(chat) → 使用者正開著這間聊天室、
// notify(info)、clock()、offsetMin（測試用，固定時區）
export function createCharPing({ kv, chars, chatFor, messagesIn, post, complete, hasApi = async () => true, contextFor = async () => ({}), statusFor = async () => '', isViewing = () => false, notify = () => {}, clock = () => Date.now(), offsetMin } = {}) {
    let busy = false;

    const loadState = async day => {
        const v = await kv.get(KEY_STATE);
        const old = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
        return old.day === day ? { day, counts: old.counts || {}, tries: old.tries || {} } : { day, counts: {}, tries: {} };
    };

    async function maybePing(char) {
        const ping = normalizePing(char.ping);
        const chat = await chatFor(char);
        if (!chat) return { status: 'no_chat' };
        const messages = await messagesIn(chat);
        const now = clock();
        const day = localParts(now, offsetMin).day;
        const st = await loadState(day);
        const due = dueNow({ ping, state: st, charId: char.id, now, offsetMin, messages, sleep: { start: char.sleep_start, end: char.sleep_end } });
        if (due !== 'ok') return { status: due };
        if (isViewing(chat)) return { status: 'viewing' };
        if (!(await hasApi())) return { status: 'no_api' }; // 沒設 API 不算失敗，設好之後就能傳

        let text;
        try {
            const ctx = await contextFor(char.id);
            const last = [...messages].sort((a, b) => a.timestamp - b.timestamp).pop();
            const answer = await complete(buildMessages({
                systemPrompt: ctx.systemPrompt, charName: char.name || '角色', userName: ctx.userName || '用戶', now, offsetMin,
                gapMinutes: (now - last.timestamp) / 60000, statusText: await statusFor(char), recent: textMessages(messages).slice(-20)
            }), { temperature: 0.9, maxTokens: 400 });
            text = parseMessage(answer, { charName: char.name });
            if (!text) throw new Error('這次沒有寫成訊息');
            await post({ chat, char, text });
        } catch (e) {
            st.tries[char.id] = (st.tries[char.id] || 0) + 1;
            await kv.set(KEY_STATE, st);
            return { status: 'failed', error: e?.message || String(e) };
        }
        st.counts[char.id] = (st.counts[char.id] || 0) + 1;
        st.tries[char.id] = 0;
        await kv.set(KEY_STATE, st);
        try { notify({ char, chat, text }); } catch (_) { /* 通知失敗不影響已經傳出去的訊息 */ }
        return { status: 'sent', text };
    }

    return {
        // 打開 App／回到前景時呼叫：只看開了「主動找你」的角色，沒開的不會呼叫 AI。同一時間只跑一輪
        async check() {
            if (busy) return [{ status: 'busy' }];
            busy = true;
            try {
                const out = [];
                for (const char of await chars()) {
                    if (!char?.id || !normalizePing(char.ping).enabled) continue;
                    out.push({ charId: char.id, ...(await maybePing(char)) });
                }
                return out;
            } finally { busy = false; }
        }
    };
}
