import { minorSafetyPrompt } from './age-gate.js';
import { characterSheet, worldTriggerText } from './character-sheet.js';
import { modelPrompt } from './model-identity.js';
import { CharactersDB, UsersDB, SettingsDB, GlobalSettingsDB, GlobalForbiddenDB, KeywordSettingsDB, ChatsDB } from '../db.js';
import { listBooks } from './worldbook-store.js';
import { filterEntries } from './worldbooks.js';
import { buildMemoryFilters } from './memory-prefs.js';
import { inRoom, isWorldRoom, roomBooks } from './chat-rooms.js';
import { getDislikePrompt } from './dislikes.js';
import { describeRecentShopping } from './gift-ideas.js';
import { fundPromptFor } from './fund.js';
import { incomePromptFor } from './char-income.js';

async function buildAppContext(options = {}) {
    const {
        characterId = null,
        userId = null,
        userMessage = '',
        chatId = null,
        keywordText = '', // 額外拿來比對世界書關鍵字的文字（例如場景、最近的對話），不當作記憶的查詢句
        skipIncome = false // 月入分配自己的提示詞已經說了月入，不要再帶舊的分配
    } = options;

    const context = {
        character: null,
        user: null,
        worldInfo: [],
        forbidden: [],
        memories: [],
        systemPrompt: ''
    };

    const room = chatId ? await ChatsDB.getById(chatId).catch(() => null) : null;
    if (characterId) {
        context.character = inRoom(await CharactersDB.getById(characterId), room);
    }

    if (userId) {
        context.user = await UsersDB.getById(userId);
    } else if (context.character?.bound_user_id) {
        context.user = await UsersDB.getById(context.character.bound_user_id);
    }

    // 世界書的「書」：整本停用，或綁給別的角色時，這個角色用不到它的條目
    const books = roomBooks(await listBooks(), await ChatsDB.getAll(), { chat: room, characterId });
    const inBooks = entries => filterEntries(entries, books, characterId);

    const globalSettings = inBooks(await GlobalSettingsDB.getAll());
    for (const entry of globalSettings) {
        if (entry.enabled) {
            context.worldInfo.push({
                id: entry.id,
                name: entry.name,
                content: entry.content,
                priority: entry.priority || 'front'
            });
        }
    }

    const globalForbidden = inBooks(await GlobalForbiddenDB.getAll());
    for (const entry of globalForbidden) {
        if (entry.enabled) {
            context.forbidden.push({
                id: entry.id,
                name: entry.name,
                content: entry.content
            });
        }
    }

    // 世界書的「關鍵字」條目：訊息、額外文字、角色名或場景裡出現關鍵字才會帶入
    const triggerText = worldTriggerText({ character: context.character, userMessage, keywordText });
    if (triggerText) {
        try {
            for (const entry of inBooks(await KeywordSettingsDB.matchKeywords(triggerText))) {
                if (entry.content) context.worldInfo.push({ id: entry.id, name: entry.name, content: entry.content, priority: entry.priority || 'middle' });
            }
        } catch { /* 世界書讀取失敗不影響其他內容 */ }
    }

    // Retrieve memories if memory system is enabled
    const settings = await SettingsDB.getAll();
    if (settings.memory_enabled && window.App?.memorySystem) {
        try {
            // Build memory filters based on chat settings
            // 以使用者的「記憶設定」為底，呼叫端（例如劇場）可以覆蓋個別項目
            const memoryFilters = await buildMemoryFilters({ characterId, chatId, options });

            const memories = await window.App.memorySystem.retrieveMemories(
                userMessage || '', 
                chatId, 
                5,
                memoryFilters
            );
            context.memories = memories || [];
        } catch {
            context.memories = [];
        }
    }

    context.systemPrompt = buildSystemPrompt(context);
    // 最近在購物 App 的事（收下、真的買了、不需要的禮物）
    if (characterId && !isWorldRoom(room)) {
        const shopText = describeRecentShopping(await SettingsDB.get('shop_records'), characterId);
        if (shopText) context.systemPrompt += '\n\n' + shopText;
        const fundText = fundPromptFor(await SettingsDB.get('shared_funds'), context.character);
        if (fundText) context.systemPrompt += '\n\n' + fundText;
        const incomeText = skipIncome ? '' : incomePromptFor(await SettingsDB.get('char_income_plans'), context.character);
        if (incomeText) context.systemPrompt += '\n\n' + incomeText;
    }
    // 用戶討厭的事：不靠檢索，每次都帶，放在最後
    const dislikeText = await getDislikePrompt();
    if (dislikeText) context.systemPrompt += '\n\n' + dislikeText;
    const minorPrompt = minorSafetyPrompt();
    if (minorPrompt) context.systemPrompt += '\n\n' + minorPrompt;
    context.systemPrompt += '\n\n' + modelPrompt(settings.model);

    return context;
}

function buildSystemPrompt(context) {
    let prompt = '';

    if (context.character) {
        prompt += `# 角色設定
`;
        prompt += `名稱: ${context.character.name || '未知'}
`;
        const sheet = characterSheet(context.character);
        if (sheet) prompt += sheet + '\n';
        if (context.character.personality) {
            prompt += `性格: ${context.character.personality}
`;
        }
        if (context.character.scenario) {
            prompt += `場景: ${context.character.scenario}
`;
        }
        if (context.character.speech_style) {
            prompt += `說話風格: ${context.character.speech_style}
`;
        }
    }

    if (context.user) {
        prompt += `
# 使用者設定
`;
        prompt += `名稱: ${context.user.name || '使用者'}
`;
        if (context.user.personality) {
            prompt += `性格: ${context.user.personality}
`;
        }
        if (context.user.speech_style) {
            prompt += `說話風格: ${context.user.speech_style}
`;
        }
        if (context.user.work_schedule) {
            prompt += `上班時間 / 作息: ${context.user.work_schedule}
`;
        }
        if (context.user.taboos && context.user.taboos.length > 0) {
            prompt += `禁忌（避開即可，不要提到它們，也不要說明你避開了什麼）: ${context.user.taboos.join(', ')}
`;
        }
    }

    if (context.worldInfo.length > 0) {
        prompt += `
# 世界設定
`;
        const sorted = [...context.worldInfo].sort((a, b) => {
            const order = { front: 0, middle: 1, back: 2 };
            return (order[a.priority] || 1) - (order[b.priority] || 1);
        });
        for (const entry of sorted) {
            prompt += `[${entry.name}]
${entry.content}

`;
        }
    }

    if (context.memories && context.memories.length > 0) {
        prompt += `
# 相關記憶
`;
        prompt += `以下是與當前對話相關的過往記憶：
`;
        for (const memory of context.memories) {
            const sanitized = (memory.displayContent || memory.content || '').replace(/[\r\n]/g, ' ').replace(/\[.*?\]/g, '');
            prompt += `- ${sanitized}
`;
        }
    }

    if (context.forbidden.length > 0) {
        prompt += `
# 禁止事項
`;
        prompt += `以下內容絕對不可出現在生成內容中：
`;
        for (const entry of context.forbidden) {
            prompt += `- ${entry.content}
`;
        }
    }

    return prompt;
}

export { buildAppContext, buildSystemPrompt };
