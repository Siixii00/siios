// 角色行程的接線（需要瀏覽器：資料庫、AI、記憶）。邏輯在 char-schedule.js 與 char-schedule-store.js。
// 只有設定了工作時間的角色才會用到這裡；沒設定的角色不會載入它，行為完全不變。
import { SettingsDB, MessagesDB } from '../db.js';
import APIClient from '../api.js';
import { buildAppContext } from './app-context-builder.js';
import { saveInteractionMemory } from './memory-saver.js';
import { createSchedules } from './char-schedule-store.js';

export const schedules = createSchedules({
    kv: { get: k => SettingsDB.get(k), set: (k, v) => SettingsDB.set(k, v) },
    complete: (messages, options) => APIClient.complete(messages, options),
    hasApi: async () => { const s = await APIClient.getSettings(); return !!(s.api_url && s.api_key); },
    contextFor: async charId => {
        const ctx = await buildAppContext({ characterId: charId, userMessage: '今天的日常' });
        return { systemPrompt: ctx.systemPrompt, userName: ctx.user?.name || '' };
    },
    remember: ({ characterId, text }) => saveInteractionMemory({
        characterId, sourceApp: 'char-schedule', sourceType: 'interaction', sourceSubtype: 'schedule',
        content: text, metaContent: '角色自己的日常', importance: 0.3
    }).catch(() => {})
});

export const statusPromptFor = char => schedules.statusText(char);
export const dayPromptFor = char => schedules.dayText(char); // 約會用：今天的日常（不說「現在在上班」）

// 進入聊天室時：補算今天的日常，還沒給過的話在聊天室留一張「今天的行程」卡片。回傳新的訊息（沒有就 null）；失敗一律安靜
export async function cardForChat(chat, char, canPost = () => true) {
    try {
        const pending = await schedules.pendingCard(char);
        if (!pending || !canPost()) return null; // 沒有、或這個時候不適合插（下次進來再給）
        const msg = await MessagesDB.create(chat.id, 'assistant', pending.card.title, null, { type: 'card', meta: { title: pending.card.title, desc: pending.card.desc } });
        await schedules.markCarded(char.id, pending.day);
        return msg;
    } catch (e) {
        console.warn('[角色行程] 今天的行程卡片失敗（略過）：', e);
        return null;
    }
}
