// 角色主動找你的接線（需要瀏覽器：資料庫、AI、聊天、通知）。邏輯在 char-ping.js 與 char-ping-store.js。
// 只有在 Char 設定裡打開「主動找你」的角色才會被處理；沒有角色開啟時，pingTick 只讀一次角色清單就結束，不會呼叫 AI。
import { sharedChats } from './chat-rooms.js';
import { SettingsDB, CharactersDB, ChatsDB, MessagesDB } from '../db.js';
import APIClient from '../api.js';
import { createToast } from '../components.js';
import Router from '../router.js';
import { buildAppContext } from './app-context-builder.js';
import { createCharPing } from './char-ping-store.js';
import { pushOn, syncPush } from './push-client.js';

export const charPing = createCharPing({
    kv: { get: k => SettingsDB.get(k), set: (k, v) => SettingsDB.set(k, v) },
    chars: () => CharactersDB.getAll(),
    // 這個角色最近有動靜的單人聊天室（群聊不算）
    chatFor: async char => sharedChats(await ChatsDB.getAll(), char.id)
        .sort((a, b) => (b.last_updated || 0) - (a.last_updated || 0))[0] || null,
    messagesIn: chat => MessagesDB.getByChatId(chat.id),
    // 存成一般的角色訊息（meta.proactive 讓下次檢查知道「這一則你還沒回」），聊天列表出現紅點與預覽
    post: async ({ chat, text, at }) => {
        const msg = await MessagesDB.create(chat.id, 'assistant', text, null, { meta: { proactive: true }, timestamp: at });
        const fresh = await ChatsDB.getById(chat.id);
        await ChatsDB.update(chat.id, { last_message: text.substring(0, 50), unread: (fresh?.unread || 0) + 1 });
        // 先寫好的那則到時間時你正開著這間聊天室：重畫讓它出現（打到一半的字不清掉，有字就等下次進來）
        if (at && window.location.hash.startsWith('#/chat/' + chat.id) && !document.querySelector('.kakao-chat-textarea')?.value) Router.handleRoute();
        return msg;
    },
    complete: (messages, options) => APIClient.complete(messages, options),
    pushOn,
    hasApi: async () => { const s = await APIClient.getSettings(); return !!(s.api_url && s.api_key); },
    contextFor: async charId => {
        const ctx = await buildAppContext({ characterId: charId, userMessage: '主動傳訊息給對方' });
        return { systemPrompt: ctx.systemPrompt, userName: ctx.user?.name || '' };
    },
    // 有開日常行程的角色，把她現在的狀況帶進去；沒開的就沒有
    statusFor: async char => (char.work?.enabled ? (await import('./char-schedule-live.js')).statusPromptFor(char) : ''),
    isViewing: chat => window.location.hash.startsWith('#/chat/' + chat.id),
    notify: ({ char }) => createToast(`💬 ${char.name || '角色'}傳來一則訊息`, 'success')
});

// 推播開著時每 30 秒與切換前後景時呼叫：時間到的訊息放進聊天、聊天停下來就寫下一則、清單有變就交給伺服器。
// 切到背景時只上傳清單（手機很快就會暫停 App，來不及等 AI）
export async function pushTick() {
    try {
        if (!(await pushOn())) return;
        if (!document.hidden) { await charPing.deliver(); await charPing.prepare(); }
        await syncPush();
    } catch (e) { console.warn('[推播] 略過：', e?.message || e); }
}

const MIN_GAP_MS = 10 * 60 * 1000;
let lastRun = 0;

// 啟動後與回到前景時呼叫。10 分鐘內不重複；畫面不在前景就不檢查（回到前景時會再來一次）
export async function pingTick() {
    if (document.hidden || Date.now() - lastRun < MIN_GAP_MS) return [];
    lastRun = Date.now();
    try { return await charPing.check(); }
    catch (e) { console.warn('[角色主動找你] 檢查失敗（略過）：', e); return []; }
}
