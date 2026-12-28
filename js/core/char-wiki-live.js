// 角色自己寫 Wiki 的接線（需要瀏覽器：資料庫、AI、Wiki、Notion、通知）。邏輯在 char-wiki.js 與 char-wiki-store.js。
// 只有在「角色 Wiki」設定裡開了、而且勾選這個角色，聊天室才會載入這裡；沒開的人行為完全不變。
import { sharedChats } from './chat-rooms.js';
import { SettingsDB, MessagesDB, ChatsDB, WikiRecordsDB } from '../db.js';
import APIClient from '../api.js';
import { createToast } from '../components.js';
import { buildAppContext } from './app-context-builder.js';
import { buildCharacterAutoBlocks } from '../apps/personal-wiki/sync-engine.js';
import { createCharWiki } from './char-wiki-store.js';

export const charWiki = createCharWiki({
    kv: { get: k => SettingsDB.get(k), set: (k, v) => SettingsDB.set(k, v) },
    wiki: {
        forChar: id => WikiRecordsDB.getByCharacterId(id),
        // 角色自己寫的頁面掛在她的「角色檔案」底下；還沒按過「同步角色數據」的話先建一個（之後同步會照常補齊內容）
        ensureCharPage: async char => {
            const found = (await WikiRecordsDB.getByCharacterId(char.id)).find(r => r.page_type === 'character');
            return found || WikiRecordsDB.create({
                page_type: 'character', title: char.name || 'Untitled', character_id: char.id, source_type: 'auto', source_ids: [char.id],
                confidence: 'EXTRACTED', blocks: buildCharacterAutoBlocks(char), cover_image: char.avatar || null, icon: '🧑'
            });
        },
        create: data => WikiRecordsDB.create(data),
        update: (id, data) => WikiRecordsDB.update(id, data)
    },
    complete: (messages, options) => APIClient.complete(messages, options),
    hasApi: async () => { const s = await APIClient.getSettings(); return !!(s.api_url && s.api_key); },
    contextFor: async charId => {
        const ctx = await buildAppContext({ characterId: charId, userMessage: '寫 Wiki 條目' });
        return { systemPrompt: ctx.systemPrompt, userName: ctx.user?.name || '' };
    },
    // 這個角色的所有單人聊天室（群聊不算）
    messagesFor: async char => {
        const chats = sharedChats(await ChatsDB.getAll(), char.id);
        return (await Promise.all(chats.map(c => MessagesDB.getByChatId(c.id)))).flat();
    },
    push: async record => (await import('../apps/personal-wiki/index.js')).syncRecordToNotion(record),
    notify: ({ char, title, updated, notion, notionError }) => {
        const base = `📖 ${char.name || '角色'}在 Wiki ${updated ? '改寫' : '寫'}了「${title}」`;
        if (notion === 'failed') createToast(`${base}（同步 Notion 失敗：${notionError}）`, 'error');
        else createToast(base, 'success');
    }
});
