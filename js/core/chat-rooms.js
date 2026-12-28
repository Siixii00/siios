// 同一個角色的多間聊天室。開出來的房間（is_room）從世界書挑了一本當世界觀（world_book_id）就自成一個世界：
// 那本書只有選它的房間會讀、角色原本的場景讓位、記憶不和別間互通，自動功能（主動找你、寫 Wiki 等）也不碰它。
// 沒挑書的房間和原本的聊天室是同一個世界。原本就有的聊天室沒有這些欄位，行為不變。

const WORLD_NOTE = '（這間聊天室有自己的世界觀，寫在世界設定裡。和角色設定裡的場景、職業或經歷衝突時，以那份世界觀為準。）';

export function isWorldRoom(chat) {
    return !!(chat && chat.is_room && !chat.is_group && chat.world_book_id);
}

export function roomTitle(chat) {
    const name = chat?.character_name || 'AI';
    return chat?.is_room && chat.room_name ? `${name}｜${chat.room_name}` : name;
}

// 給組提示詞的地方用：世界觀房回傳換過場景的角色（日常行程屬於原本的世界，一起關掉），其他情況原封不動
export function inRoom(character, chat) {
    if (!character || !isWorldRoom(chat) || character.id !== chat.character_id) return character;
    return { ...character, scenario: WORLD_NOTE, work: { ...(character.work || {}), enabled: false } };
}

// 調整過的世界書清單，交給 worldbooks.js 的 filterEntries 用：
// 這間挑的書不看它綁定哪些角色；這個角色別間挑走的書這裡不帶（chat 空＝群聊以外的各 App，一樣不帶）
export function roomBooks(books, chats, { chat = null, characterId = null } = {}) {
    const chosen = isWorldRoom(chat) ? chat.world_book_id : null;
    const taken = new Set(chats.filter(c => isWorldRoom(c) && c.character_id === characterId).map(c => c.world_book_id));
    return books.map(b => {
        if (b.id === chosen) return { ...b, character_ids: [] };
        return taken.has(b.id) ? { ...b, enabled: false } : b;
    });
}

// 「開新的聊天室」要存的資料
export function roomData(character, { name = '', bookId = '' } = {}, chats = []) {
    const count = chats.filter(c => !c.is_group && c.character_id === character.id).length;
    return {
        character_id: character.id,
        character_name: character.name,
        character_avatar: character.avatar || '',
        character_personality: character.personality || '',
        character_scenario: character.scenario || '',
        character_first_message: character.first_message || '',
        character_description: character.description || '',
        bound_user_id: character.bound_user_id || null,
        is_room: true,
        room_name: name.trim() || `聊天室 ${count + 1}`,
        world_book_id: bookId || ''
    };
}

// 這個角色「原本那個世界」的單人聊天室：主動找你、角色寫 Wiki 只看這些
export function sharedChats(chats, characterId) {
    return chats.filter(c => !c.is_group && c.character_id === characterId && !isWorldRoom(c));
}

// 這個聊天室（chatId 空白＝各 App）可以讀哪些記憶；接在記憶檢索的 filters 上
export function memoryScope(chats, chatId) {
    const worlds = chats.filter(isWorldRoom).map(c => c.id);
    if (chatId && worlds.includes(chatId)) return { only_chat_id: chatId };
    return worlds.length ? { exclude_chat_ids: worlds } : {};
}
