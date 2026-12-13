// 把解開並驗證過的資源包寫進世界書：新的一本，或更新已經裝過的那一本（用包的 id 找）。
// 不直接碰資料庫：呼叫端把世界書的讀寫函式傳進來（deps），這樣可以用假資料庫測「更新到一半失敗」這類情況。
//
// 為什麼不用 worldbookInstaller.importEntries：它遇到同名條目會跳過（同名可能來自別本書或一般條目），
// 但資源包要的是「這本書的每一條都建出來」。
import { bookSourceKey, buildBookSource, findInstalledBook } from './siiosbook.js';

// deps：{ listBooks, createBook, updateBook, deleteBook, entriesOfBook, stores }；stores 是 worldbook-store 的 ENTRY_STORES（global／forbidden／theater／keyword）
// 更新的順序是「先建新的、再刪舊的」：建新的失敗就把剛建的收掉、舊的原封不動；刪舊的失敗會留下新舊並存，再匯入一次會全部換乾淨
export async function installPackage(pkg, deps, { now = Date.now() } = {}) {
    const existing = findInstalledBook(await deps.listBooks(), pkg.id);
    const isUpdate = !!existing;
    const book = existing || await deps.createBook({ name: pkg.name, source: bookSourceKey(pkg.id) });
    const old = isUpdate ? await deps.entriesOfBook(book.id) : [];
    const made = [];
    try {
        for (const e of pkg.worldbook.entries) {
            const data = { name: e.name, content: e.content, priority: e.priority, enabled: e.enabled, book_id: book.id };
            if (e.target === 'keyword') data.keywords = e.keywords;
            const row = await deps.stores[e.target].create(data);
            made.push({ type: e.target, id: row.id });
        }
    } catch (err) {
        for (const m of made) await deps.stores[m.type].delete(m.id).catch(() => {});
        if (!isUpdate) await deps.deleteBook(book.id, { withEntries: true }).catch(() => {});
        throw err;
    }
    for (const { type, entry } of old) await deps.stores[type].delete(entry.id);
    // 更新時書名、啟用狀態、綁定的角色都不動（使用者可能改過）；只換來源紀錄（版本、作者、匯入時間）
    await deps.updateBook(book.id, { package_source: buildBookSource(pkg, { now }) });
    return { mode: isUpdate ? 'updated' : 'created', book, created: made.length, removed: old.length };
}
