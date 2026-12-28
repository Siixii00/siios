// 把解開並驗證過的資源包寫進 App：世界書（新的一本，或更新已經裝過的那一本，用包的 id 找）、角色卡、卡附帶的世界書。
// 不直接碰資料庫：呼叫端把讀寫函式傳進來（deps），這樣可以用假資料庫測「更新到一半失敗」這類情況。
//
// 為什麼不用 worldbookInstaller.importEntries：它遇到同名條目會跳過（同名可能來自別本書或一般條目），
// 但資源包要的是「這本書的每一條都建出來」。
import { bookSourceKey, cardBookSourceKey, buildBookSource, findInstalledBook, findInstalledCardBook, findImportedCard } from './siiosbook.js';
import { buildCardSource } from './card-source.js';

// 一本書：新建，或更新已經存在的那一本。deps：{ createBook, updateBook, deleteBook, entriesOfBook, stores }；stores 是 worldbook-store 的 ENTRY_STORES（global／forbidden／theater／keyword）
// 更新的順序是「先建新的、再刪舊的」：建新的失敗就把剛建的收掉、舊的原封不動；刪舊的失敗會留下新舊並存並丟錯，再匯入一次會全部換乾淨
async function writeBook(deps, { existing, name, source, characterIds = [], entries, provenance }) {
    const isUpdate = !!existing;
    const book = existing || await deps.createBook({ name, source, character_ids: characterIds });
    const old = isUpdate ? await deps.entriesOfBook(book.id) : [];
    const made = [];
    try {
        for (const e of entries) {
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
    // 更新時書名、啟用狀態、適用角色都不動（使用者可能改過）；只換來源紀錄（版本、作者、匯入時間）
    await deps.updateBook(book.id, { package_source: provenance });
    return { mode: isUpdate ? 'updated' : 'created', book, created: made.length, removed: old.length };
}

// 包裡整個世界書（不含角色卡附帶的書）。回傳 { mode: 'created'|'updated', book, created, removed }
export async function installPackage(pkg, deps, { now = Date.now(), libraryKey = '' } = {}) {
    return writeBook(deps, {
        existing: findInstalledBook(await deps.listBooks(), pkg.id), name: pkg.name, source: bookSourceKey(pkg.id),
        entries: pkg.worldbook.entries, provenance: buildBookSource(pkg, { now, libraryKey })
    });
}

// 書庫的貼圖加進自己的貼圖清單：同一張圖（src 相同）不重複加、超過上限的不加。回傳 { list, added, full }
export function mergeStickers(mine, incoming, max, { now = Date.now() } = {}) {
    const seen = new Set(mine.map(s => s.src));
    const fresh = [];
    let full = 0;
    for (const s of incoming) {
        if (seen.has(s.src)) continue;
        seen.add(s.src);
        if (mine.length + fresh.length >= max) { full++; continue; }
        fresh.push({ id: 'cs_' + now.toString(36) + Math.random().toString(36).slice(2, 6), name: s.name, src: s.src });
    }
    return { list: [...fresh, ...mine], added: fresh.length, full };
}

// 角色卡：selections 是 [{ cardId, importCard, withBook }]。
//   importCard：匯入這張卡（已經匯入過的卡不會被覆蓋——使用者可能改過——只是回報「已匯入過」）
//   withBook：一併匯入（或補匯入、更新）這張卡附帶的世界書，建成只給這個角色用的一本書
// deps 另外要有：listCharacters、createCharacter。每張卡各自處理，一張失敗不影響別張；書失敗時角色照樣建好、回報 bookError
export async function installCards(pkg, selections, deps, { now = Date.now(), libraryKey = '' } = {}) {
    const results = [];
    for (const sel of selections) {
        const card = pkg.cards.find(c => c.id === sel.cardId);
        if (!card) continue;
        const res = { cardId: card.id, name: card.name };
        try {
            let character = findImportedCard(await deps.listCharacters(), pkg.id, card.id);
            res.characterMode = character ? 'exists' : null;
            if (!character && sel.importCard) {
                character = await deps.createCharacter({
                    name: card.name, avatar: '', description: card.description, personality: card.personality, scenario: card.scenario, first_message: card.first_message,
                    tags: card.tags, imported_from: 'siios-package', card_source: buildCardSource(card, { now, pkg, cardId: card.id })
                });
                res.characterMode = 'created';
            }
            res.character = character || null;
            if (sel.withBook && card.book?.entries.length) {
                if (!character) throw new Error('要先匯入這張卡，才能匯入它附帶的世界書');
                try {
                    res.book = await writeBook(deps, {
                        existing: findInstalledCardBook(await deps.listBooks(), pkg.id, card.id), name: `${card.name}的世界書`, source: cardBookSourceKey(pkg.id, card.id),
                        characterIds: [character.id], entries: card.book.entries, provenance: buildBookSource(pkg, { now, libraryKey, cardId: card.id })
                    });
                } catch (e) { res.bookError = e?.message || String(e); }
            }
        } catch (e) { res.error = e?.message || String(e); }
        results.push(res);
    }
    return results;
}
