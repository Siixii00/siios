// 世界書的「書」的讀寫。書很少、很小，存在設定庫（備份與還原自動跟著走，不用升級資料庫）；
// 條目在原本的四個清單裡，各自用 book_id 指向書。判斷邏輯在 worldbooks.js。
import { SettingsDB, GlobalSettingsDB, GlobalForbiddenDB, TheaterSettingsDB, KeywordSettingsDB, ChatsDB } from '../db.js';
import { filterEntries } from './worldbooks.js';
import { roomBooks } from './chat-rooms.js';

const KEY = 'worldbooks';

export const ENTRY_STORES = { global: GlobalSettingsDB, forbidden: GlobalForbiddenDB, theater: TheaterSettingsDB, keyword: KeywordSettingsDB };
export const TYPE_LABEL = { global: '全域', forbidden: '禁詞', theater: '劇場', keyword: '關鍵字' };

export async function listBooks() {
    const books = await SettingsDB.get(KEY);
    return Array.isArray(books) ? books : [];
}

export async function getBook(id) {
    return (await listBooks()).find(b => b.id === id) || null;
}

// source：這本書從哪裡裝來的（例如 'builtin:opus'），重裝內建世界書時用它找回同一本；自己建的書沒有
export async function createBook({ name, character_ids = [], enabled = true, source } = {}) {
    const book = {
        id: 'wb_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        name: (name || '').trim() || '未命名的書',
        enabled,
        character_ids,
        created_at: Date.now()
    };
    if (source) book.source = source;
    await SettingsDB.set(KEY, [...await listBooks(), book]);
    return book;
}

export async function updateBook(id, patch) {
    const books = await listBooks();
    const book = books.find(b => b.id === id);
    if (!book) throw new Error('找不到這本書');
    Object.assign(book, patch);
    await SettingsDB.set(KEY, books);
    return book;
}

// 每個條目變成 { type, entry }，type 是 global／forbidden／theater／keyword
async function allEntries() {
    const out = [];
    for (const [type, db] of Object.entries(ENTRY_STORES)) for (const entry of await db.getAll()) out.push({ type, entry });
    return out;
}

// 每本書各有幾個條目：Map(書的 id → 數量)
export async function bookCounts() {
    const counts = new Map();
    for (const { entry } of await allEntries()) if (entry.book_id) counts.set(entry.book_id, (counts.get(entry.book_id) || 0) + 1);
    return counts;
}

// 清單畫面標出條目屬於哪本書：回傳 entry => '書：書名（已停用）'，不屬於書就是 ''
export async function bookTagger() {
    const byId = new Map((await listBooks()).map(b => [b.id, b]));
    return entry => {
        const book = entry.book_id && byId.get(entry.book_id);
        return book ? '書：' + book.name + (book.enabled === false ? '（已停用）' : '') : '';
    };
}

export async function entriesOfBook(bookId) {
    return (await allEntries()).filter(x => x.entry.book_id === bookId);
}

// 不屬於任何書的條目（book_id 空，或指到已經刪掉的書）
export async function looseEntries() {
    const ids = new Set((await listBooks()).map(b => b.id));
    return (await allEntries()).filter(x => !x.entry.book_id || !ids.has(x.entry.book_id));
}

// items：[{ type, id }]；bookId 空＝移出書
export async function moveEntries(items, bookId) {
    for (const { type, id } of items) await ENTRY_STORES[type].update(id, { book_id: bookId || null });
}

// withEntries=true 連條目一起刪；否則條目留下來，變成不屬於任何書。
// disableEntries=true 時留下來的條目順便停用：刪的是只給特定角色用、或已停用的書時要用，不然條目一離開書就變成所有角色都用得到
export async function deleteBook(id, { withEntries = false, disableEntries = false } = {}) {
    for (const { type, entry } of await entriesOfBook(id)) {
        if (withEntries) await ENTRY_STORES[type].delete(entry.id);
        else await ENTRY_STORES[type].update(entry.id, disableEntries ? { book_id: null, enabled: false } : { book_id: null });
    }
    await SettingsDB.set(KEY, (await listBooks()).filter(b => b.id !== id));
}

// 這個角色現在該帶入的條目
export async function filterByBooks(entries, characterId) {
    // 聊天室挑走當世界觀的書，各 App（原本那個世界）不帶
    return filterEntries(entries, roomBooks(await listBooks(), await ChatsDB.getAll(), { characterId }), characterId);
}
