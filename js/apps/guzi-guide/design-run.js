// 角色設計與訂製谷子（需要瀏覽器與 AI）：設計只產生草稿（不花錢）；使用者看過預覽、決定讓她訂製，才從她的零用錢扣。
import { CharactersDB } from '../../db.js';
import APIClient from '../../api.js';
import { buildAppContext } from '../../core/app-context-builder.js';
import { saveInteractionMemory } from '../../core/memory-saver.js';
import { loadCharMap, charStateOf, commissionFor } from './store.js';
import { NoApiError } from './visit.js';
import { buildDesignMessages, parseDesignReplies, designMemoryText } from './char-design.js';

// 讓角色設計草稿（count 個版本，一次呼叫）。回傳 [{ name, why, design }, ...]，至少一個，不夠 count 個也照給
export async function runDesigns(charId, theme = '', count = 1) {
    const settings = await APIClient.getSettings();
    if (!settings.api_url || !settings.api_key) throw new NoApiError();
    const char = await CharactersDB.getById(charId);
    if (!char) throw new Error('找不到角色');
    const state = charStateOf(await loadCharMap(), charId);
    const ctx = await buildAppContext({ characterId: charId, userMessage: '設計一件谷子' });
    const messages = buildDesignMessages({ systemPrompt: ctx.systemPrompt, charName: char.name, userName: ctx.user?.name || '用戶', state, hasAvatar: !!char.avatar, theme, count });
    for (let attempt = 0; attempt < 2; attempt++) {
        const text = await APIClient.complete(messages, { temperature: 0.95, maxTokens: 900 * count });
        const parsed = parseDesignReplies(text, { hasAvatar: !!char.avatar, avatarRef: char.id, max: count });
        if (parsed.length) return parsed;
    }
    throw new Error('這次沒有設計好，再試一次看看');
}

// 訂製：從她的零用錢扣，成功後放進她的收藏並留下記憶；錢不夠會丟錯
export async function commission(charId, work) {
    const r = await commissionFor(charId, work);
    if (!r.ok) throw new Error(r.reason);
    const char = await CharactersDB.getById(charId).catch(() => null);
    saveInteractionMemory({
        characterId: charId, sourceApp: 'guzi-guide', sourceType: 'interaction', sourceSubtype: 'design',
        content: designMemoryText(char?.name || '角色', r.item.name, work.design, r.price), importance: 0.5
    }).catch(() => {});
    return r;
}
