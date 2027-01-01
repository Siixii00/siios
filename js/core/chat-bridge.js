// 聊天橋接（微信、LINE、臉書、KakaoTalk、Telegram 的自架機器人）要用的資料整理。
// 只放判斷邏輯，不碰資料庫（單元測試才跑得動）；畫面和同步在 apps/settings/chat-bridge.js。

export const PLATFORM_NAMES = { wechat: '微信', line: 'LINE', messenger: '臉書', kakao: 'KakaoTalk', telegram: 'Telegram' };
const MAX_MEMORIES = 200;
const MAX_MEMORY_CHARS = 500;

const pick = (source, keys) => Object.fromEntries(keys.filter(k => source?.[k]).map(k => [k, source[k]]));
const tag = platform => `[${PLATFORM_NAMES[platform] || platform} 聊天]`;

const entry = (e, extra = {}) => ({
    name: e.name || '',
    content: e.content,
    priority: e.priority === 'front' || e.priority === 'back' ? e.priority : 'middle',
    ...extra,
});

// 傳進來的世界書要先用 filterByBooks 過濾過（書的開關與綁定角色）
export function buildBundle({ platform, character, user, globalSettings = [], globalForbidden = [], keywords = [], worldInfo = [], memories = [], dislikes = '' }) {
    const on = list => list.filter(e => e.content && e.enabled !== false);
    const entries = [
        ...on(globalSettings).map(e => entry(e, e.priority ? {} : { priority: 'front' })),
        ...on(globalForbidden).map(e => entry(e, { priority: 'front', forbidden: true })),
        ...on(keywords).map(e => entry(e, { keys: e.keywords || [] })),
        ...on(worldInfo).filter(e => !e.characterFilter?.length || e.characterFilter.includes(character.id)).map(e => entry(e, { keys: e.keywords || [] })),
    ];
    // 這個平台聊過的，橋接那邊本來就有，不重複帶
    const own = memories
        .filter(m => m.content && (m.character_id || m.characterId) === character.id && !m.content.startsWith(tag(platform)))
        .sort((a, b) => (b.importance ?? 0.5) - (a.importance ?? 0.5) || (b.timestamp || 0) - (a.timestamp || 0))
        .slice(0, MAX_MEMORIES)
        .map(m => ({ content: m.content.slice(0, MAX_MEMORY_CHARS), importance: m.importance ?? 0.5 }));
    return {
        character: { id: character.id, ...pick(character, ['name', 'personality', 'scenario']) },
        user: pick(user, ['name', 'personality', 'speech_style', 'taboos']),
        entries,
        memories: own,
        dislikes,
    };
}

export function toMemoryContent(item, { platform, userName, characterName }) {
    return `${tag(platform)} ${userName || '我'}：${item.user}\n${characterName}：${item.reply}`;
}
