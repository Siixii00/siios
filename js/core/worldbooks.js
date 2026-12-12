// 世界書的「書」：把條目歸成一本，整本可以開關，也可以只給特定角色用。
// 這個檔案只放判斷邏輯（不碰資料庫，單元測試才跑得動）；讀寫在 worldbook-store.js。
// 條目用 book_id 指向書。沒有 book_id（舊資料、內建世界書）或書已經不存在＝不屬於任何書，照舊一律帶入。

// 這本書現在用得到嗎？character_ids 空＝所有角色。
// characterId 空（沒指定角色的 App 呼叫、Discord 同步）時，只有不限角色的書算數，免得綁給別人的書漏給所有人。
// 群聊每位成員回覆時都帶自己的角色編號（api.js 的 groupStream），所以綁給某角色的書只在那位成員說話時有效。
export function bookApplies(book, characterId) {
    if (!book || book.enabled === false) return false;
    const ids = book.character_ids || [];
    return ids.length === 0 || (!!characterId && ids.includes(characterId));
}

// 留下這個角色現在該帶入的條目
export function filterEntries(entries, books, characterId) {
    if (!books?.length) return entries;
    const byId = new Map(books.map(b => [b.id, b]));
    return entries.filter(e => {
        const book = e.book_id && byId.get(e.book_id);
        return !book || bookApplies(book, characterId);
    });
}

// 畫面上顯示這本書給誰用
export function scopeLabel(book, characters = []) {
    const ids = book.character_ids || [];
    if (!ids.length) return '所有角色';
    const names = ids.map(id => characters.find(c => c.id === id)).filter(Boolean).map(c => c.name || '未命名');
    return names.length ? '僅 ' + names.join('、') : '綁定的角色已不存在，這本書現在不會被用到';
}

// 這本書只給特定角色用、或已經停用：條目一旦離開書就變成所有角色都用得到、一直有效，所以刪書時保留條目要先停用
export const isRestricted = book => !!book && (book.enabled === false || (book.character_ids || []).length > 0);

// 還原備份時把備份裡的書併進本機的書：兩邊的書都留下，同一個 id 以備份為準（其他資料的還原也是只合併、不刪除）
export function mergeBooks(local, incoming) {
    const byId = new Map();
    for (const b of [...(Array.isArray(local) ? local : []), ...(Array.isArray(incoming) ? incoming : [])]) if (b?.id) byId.set(b.id, b);
    return [...byId.values()];
}
