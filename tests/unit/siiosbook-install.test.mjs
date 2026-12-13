import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORMAT, newPackageId, validatePackage, bookSourceKey, isImportedBook } from '../../js/core/siiosbook.js';
import { installPackage } from '../../js/core/siiosbook-install.js';

// 假的世界書資料庫：行為和 worldbook-store 一樣（四個條目清單＋設定庫裡的書）。failOn 可以讓某一次寫入或刪除失敗
function fakeDb({ books = [], rows = {} } = {}) {
    let n = 0;
    const state = { books: books.map(b => ({ ...b })), failCreateAt: Infinity, failDeleteAt: Infinity, creates: 0, deletes: 0 };
    const mk = type => ({
        rows: new Map((rows[type] || []).map(r => [r.id, { ...r }])),
        async create(data) { if (++state.creates >= state.failCreateAt) throw new Error('寫入失敗（假的）'); const row = { id: `${type}_${++n}`, ...data }; this.rows.set(row.id, row); return row; },
        async delete(id) { if (++state.deletes >= state.failDeleteAt) throw new Error('刪除失敗（假的）'); this.rows.delete(id); }
    });
    const stores = { global: mk('global'), forbidden: mk('forbidden'), theater: mk('theater'), keyword: mk('keyword') };
    state.chars = [];
    const deps = {
        stores,
        listBooks: async () => state.books,
        listCharacters: async () => state.chars,
        createCharacter: async data => { const c = { id: 'char_' + ++n, ...data }; state.chars.push(c); return c; },
        createBook: async ({ name, source, character_ids = [] }) => { const b = { id: 'wb_' + ++n, name, enabled: true, character_ids, source }; state.books.push(b); return b; },
        updateBook: async (id, patch) => Object.assign(state.books.find(b => b.id === id), patch),
        deleteBook: async (id, { withEntries } = {}) => { if (withEntries) for (const [t, s] of Object.entries(stores)) for (const [rid, r] of s.rows) if (r.book_id === id) s.rows.delete(rid); state.books = state.books.filter(b => b.id !== id); },
        entriesOfBook: async id => Object.entries(stores).flatMap(([type, s]) => [...s.rows.values()].filter(r => r.book_id === id).map(entry => ({ type, entry })))
    };
    const inBook = id => Object.entries(stores).flatMap(([type, s]) => [...s.rows.values()].filter(r => r.book_id === id).map(r => `${type}:${r.name}`)).sort();
    return { state, deps, stores, inBook };
}
const pkg = (id, entries, over = {}) => validatePackage({ format: FORMAT, version: 1, id, revision: 1, name: '星辰學院', author: '阿月', license: 'CC BY', worldbook: { entries }, ...over }).package;
const E = (name, target = 'global', extra = {}) => ({ name, content: name + '的內容', target, ...(target === 'keyword' ? { keywords: [name + '詞'] } : {}), ...extra });
const ID = 'pkg_abcdefgh1234';

test('新匯入：建一本書（來源記在 source 與 package_source），條目各進各的清單、都帶 book_id，只有關鍵字條目有關鍵字', async () => {
    const { state, deps, stores } = fakeDb();
    const r = await installPackage(pkg(ID, [E('校規'), E('圖書館', 'keyword'), E('舞會', 'theater', { priority: 'back', enabled: false })]), deps, { now: 123 });
    assert.equal(r.mode, 'created'); assert.equal(r.created, 3); assert.equal(r.removed, 0);
    assert.equal(state.books.length, 1);
    const book = state.books[0];
    assert.equal(book.name, '星辰學院'); assert.equal(book.source, bookSourceKey(ID)); assert.equal(book.enabled, true); assert.deepEqual(book.character_ids, []);
    assert.deepEqual(book.package_source, { kind: 'siiosbook', package_id: ID, revision: 1, author: '阿月', license: 'CC BY', imported_at: 123, consent: 'self-or-authorized' });
    assert.equal(isImportedBook(book), true);
    const [g] = [...stores.global.rows.values()], [k] = [...stores.keyword.rows.values()], [t] = [...stores.theater.rows.values()];
    assert.deepEqual([g.book_id, k.book_id, t.book_id], [book.id, book.id, book.id]);
    assert.equal('keywords' in g, false); assert.deepEqual(k.keywords, ['圖書館詞']);
    assert.deepEqual([t.priority, t.enabled], ['back', false]);
});

test('同名條目不會被跳過：別本書或一般條目裡剛好有同名的，這本書的每一條照樣建出來', async () => {
    const { deps, inBook, stores } = fakeDb({ rows: { global: [{ id: 'g_other', name: '校規', content: '別本書的校規', book_id: 'wb_other' }, { id: 'g_loose', name: '圖書館', content: '一般條目', book_id: null }] } });
    const r = await installPackage(pkg(ID, [E('校規'), E('圖書館')]), deps);
    assert.equal(r.created, 2);
    assert.deepEqual(inBook(r.book.id), ['global:圖書館', 'global:校規']);
    assert.equal(stores.global.rows.get('g_other').content, '別本書的校規', '別人的條目不動');
    assert.ok(stores.global.rows.has('g_loose'));
});

test('更新：同一個包 id 再匯入就更新那一本——書的 id、書名、啟用、適用角色不變；舊條目（含使用者自己加進來的、禁詞）換掉；別本書不動', async () => {
    const { state, deps, inBook, stores } = fakeDb({
        books: [{ id: 'wb_mine', name: '我改過的書名', enabled: false, character_ids: ['c1'], source: bookSourceKey(ID), package_source: { kind: 'siiosbook', package_id: ID, revision: 1 } }, { id: 'wb_other', name: '別本', enabled: true, character_ids: [], source: 'builtin:x' }],
        rows: { global: [{ id: 'g1', name: '舊條目', content: 'x', book_id: 'wb_mine' }, { id: 'g2', name: '別本的', content: 'y', book_id: 'wb_other' }], forbidden: [{ id: 'f1', name: '禁詞', content: 'z', book_id: 'wb_mine' }], keyword: [{ id: 'k1', name: '使用者自己加的', content: 'w', keywords: ['a'], book_id: 'wb_mine' }] }
    });
    const r = await installPackage(pkg(ID, [E('新校規'), E('新圖書館', 'keyword')], { revision: 2, name: '作者改了書名' }), deps, { now: 999 });
    assert.equal(r.mode, 'updated'); assert.equal(r.created, 2); assert.equal(r.removed, 3);
    assert.equal(state.books.length, 2);
    const book = state.books.find(b => b.id === 'wb_mine');
    assert.deepEqual([book.name, book.enabled, book.character_ids], ['我改過的書名', false, ['c1']]);
    assert.equal(book.package_source.revision, 2); assert.equal(book.package_source.imported_at, 999);
    assert.deepEqual(inBook('wb_mine'), ['global:新校規', 'keyword:新圖書館']);
    assert.ok(stores.global.rows.has('g2'), '別本書的條目不能被動到');
    assert.equal(state.books.find(b => b.id === 'wb_other').package_source, undefined);
});

test('新匯入失敗：寫到一半出錯，剛建的條目與那本書都收掉，不留空書', async () => {
    const { state, deps, inBook, stores } = fakeDb();
    state.failCreateAt = 3; // 第 3 條寫不進去
    await assert.rejects(installPackage(pkg(ID, [E('A'), E('B'), E('C'), E('D')]), deps), /寫入失敗/);
    assert.equal(state.books.length, 0);
    assert.equal([...stores.global.rows.values()].length, 0);
});

test('更新失敗（建新條目時出錯）：新建的收掉、舊的原封不動、書的來源紀錄也不變', async () => {
    const { state, deps, inBook } = fakeDb({
        books: [{ id: 'wb_mine', name: '書', enabled: true, character_ids: [], source: bookSourceKey(ID), package_source: { kind: 'siiosbook', package_id: ID, revision: 1 } }],
        rows: { global: [{ id: 'g1', name: '舊A', content: 'x', book_id: 'wb_mine' }, { id: 'g2', name: '舊B', content: 'y', book_id: 'wb_mine' }] }
    });
    state.failCreateAt = 2;
    await assert.rejects(installPackage(pkg(ID, [E('新A'), E('新B'), E('新C')], { revision: 2 }), deps), /寫入失敗/);
    assert.deepEqual(inBook('wb_mine'), ['global:舊A', 'global:舊B']);
    assert.equal(state.books[0].package_source.revision, 1);
});

test('更新失敗（刪舊條目時出錯）：會留下新舊並存並丟出錯誤；再匯入一次就會換乾淨', async () => {
    const { state, deps, inBook } = fakeDb({
        books: [{ id: 'wb_mine', name: '書', enabled: true, character_ids: [], source: bookSourceKey(ID), package_source: { kind: 'siiosbook', package_id: ID, revision: 1 } }],
        rows: { global: [{ id: 'g1', name: '舊A', content: 'x', book_id: 'wb_mine' }, { id: 'g2', name: '舊B', content: 'y', book_id: 'wb_mine' }] }
    });
    state.failDeleteAt = 2; // 第二次刪除失敗
    const p = pkg(ID, [E('新A'), E('新B')], { revision: 2 });
    await assert.rejects(installPackage(p, deps), /刪除失敗/);
    assert.ok(inBook('wb_mine').length > 2, '新舊並存');
    state.failDeleteAt = Infinity;
    const r = await installPackage(p, deps);
    assert.equal(r.mode, 'updated');
    assert.deepEqual(inBook('wb_mine'), ['global:新A', 'global:新B']);
    assert.equal(state.books[0].package_source.revision, 2);
});

test('不同的包是不同的書：id 不同就各建一本；沒有來源（自己建的書）不會被當成已安裝', async () => {
    const { state, deps } = fakeDb({ books: [{ id: 'wb_own', name: '星辰學院', enabled: true, character_ids: [] }] });
    await installPackage(pkg(ID, [E('A')]), deps);
    await installPackage(pkg('pkg_zzzzzzzz9999', [E('B')]), deps);
    assert.equal(state.books.length, 3, '同名的自己的書不會被覆蓋，兩個包各一本');
    assert.equal(state.books.find(b => b.id === 'wb_own').package_source, undefined);
    await installPackage(pkg(ID, [E('A2')]), deps);
    assert.equal(state.books.length, 3, '同一個包再匯入不會多一本');
});

// ───── 角色卡與卡附帶的世界書 ─────
import { installCards } from '../../js/core/siiosbook-install.js';
import { isImportedCard, canExportCharacter } from '../../js/core/card-source.js';
const cardPkg = (over = {}, cards) => pkg(ID, [], { cards: cards || [
    { id: 'c1', name: '小遙', description: '咖啡店店員', personality: '開朗', first_message: '歡迎光臨', tags: ['日常'], creator: '阿月', book: { entries: [E('咖啡店', 'keyword'), E('營業時間')] } },
    { id: 'c2', name: '小明', scenario: '學校' }
], ...over });
const sel = (cardId, importCard = true, withBook = false) => ({ cardId, importCard, withBook });

test('匯入卡：建出角色（沒有頭像、有 card_source 記包與卡、因此鎖定）；附帶的世界書預設不匯入；沒勾的卡不建', async () => {
    const { state, deps } = fakeDb();
    const r = await installCards(cardPkg(), [sel('c1')], deps, { now: 77 });
    assert.equal(r.length, 1); assert.equal(r[0].characterMode, 'created'); assert.equal(r[0].book, undefined);
    assert.equal(state.chars.length, 1);
    const c = state.chars[0];
    assert.deepEqual([c.name, c.avatar, c.description, c.personality, c.first_message, c.tags, c.imported_from], ['小遙', '', '咖啡店店員', '開朗', '歡迎光臨', ['日常'], 'siios-package']);
    assert.deepEqual(c.card_source, { kind: 'siios-package', package_id: ID, card_id: 'c1', creator: '阿月', version: '1', file: '', imported_at: 77, consent: 'self-or-authorized' });
    assert.equal(isImportedCard(c), true); assert.equal(canExportCharacter(c), false);
    assert.equal(state.books.length, 0, '附帶的世界書沒勾就不匯入');
    assert.equal((await installCards(cardPkg(), [sel('c2', false)], deps)).length, 1);
    assert.equal(state.chars.length, 1, '沒勾匯入的卡不建');
});

test('卡的原作者：卡自己沒寫就用包的作者', async () => {
    const { state, deps } = fakeDb();
    await installCards(cardPkg(), [sel('c2')], deps);
    assert.equal(state.chars[0].card_source.creator, '阿月');
});

test('勾了一併匯入附帶的世界書：建成「<卡名>的世界書」、只綁這個角色、來源記包與卡、條目都建出來', async () => {
    const { state, deps, inBook } = fakeDb();
    const [r] = await installCards(cardPkg(), [sel('c1', true, true)], deps, { now: 5, libraryKey: 'SB1-KEY' });
    assert.equal(r.book.mode, 'created'); assert.equal(r.book.created, 2);
    const b = state.books[0];
    assert.equal(b.name, '小遙的世界書'); assert.deepEqual(b.character_ids, [state.chars[0].id]); assert.equal(b.source, `siiosbook:${ID}:c1`);
    assert.equal(b.package_source.card_id, 'c1'); assert.equal(b.package_source.library_key, 'SB1-KEY'); assert.equal(isImportedBook(b), true);
    assert.deepEqual(inBook(b.id), ['global:營業時間', 'keyword:咖啡店']);
});

test('之後可再用同金鑰補匯入：卡已經匯入過就不再建（也不覆蓋使用者改過的角色），只補上附帶的世界書；沒有這張卡的書也不能單獨匯入', async () => {
    const { state, deps } = fakeDb();
    await installCards(cardPkg(), [sel('c1')], deps);
    state.chars[0].personality = '使用者自己改過的個性';
    const [r] = await installCards(cardPkg(), [sel('c1', true, true)], deps);
    assert.equal(r.characterMode, 'exists'); assert.equal(state.chars.length, 1, '不會重複建角色');
    assert.equal(state.chars[0].personality, '使用者自己改過的個性', '不覆蓋');
    assert.equal(r.book.mode, 'created'); assert.deepEqual(state.books[0].character_ids, [state.chars[0].id]);
    const [again] = await installCards(cardPkg({ revision: 2 }), [sel('c1', false, true)], deps);
    assert.equal(again.book.mode, 'updated'); assert.equal(state.books.length, 1, '再補一次是更新那一本，不是多一本');
    const fresh = fakeDb();
    const [lone] = await installCards(cardPkg(), [sel('c1', false, true)], fresh.deps);
    assert.match(lone.error, /要先匯入這張卡/); assert.equal(fresh.state.books.length, 0);
});

test('卡附帶的書寫到一半失敗：角色照樣建好、回報 bookError、不留空書；別張卡不受影響', async () => {
    const { state, deps } = fakeDb();
    state.failCreateAt = 2;
    const r = await installCards(cardPkg(), [sel('c1', true, true), sel('c2')], deps);
    assert.equal(r[0].characterMode, 'created'); assert.match(r[0].bookError, /寫入失敗/); assert.equal(state.books.length, 0);
    assert.equal(r[1].characterMode, 'created'); assert.equal(state.chars.length, 2);
});

test('卡的書與整個世界書互不干擾：同一個包可以同時有世界書與兩張卡的書，各自更新各自的', async () => {
    const { state, deps, inBook } = fakeDb();
    const p = pkg(ID, [E('總則')], { cards: [{ id: 'c1', name: 'A', description: 'd', book: { entries: [E('A的書')] } }, { id: 'c2', name: 'B', description: 'd', book: { entries: [E('B的書')] } }] });
    await installPackage(p, deps);
    await installCards(p, [sel('c1', true, true), sel('c2', true, true)], deps);
    assert.equal(state.books.length, 3);
    const p2 = pkg(ID, [E('新總則')], { revision: 2, cards: [{ id: 'c1', name: 'A', description: 'd', book: { entries: [E('A的新書')] } }, { id: 'c2', name: 'B', description: 'd', book: { entries: [E('B的書')] } }] });
    await installPackage(p2, deps);
    await installCards(p2, [sel('c1', false, true)], deps);
    assert.equal(state.books.length, 3);
    const names = id => inBook(state.books.find(b => b.source === id).id);
    assert.deepEqual(names(`siiosbook:${ID}`), ['global:新總則']);
    assert.deepEqual(names(`siiosbook:${ID}:c1`), ['global:A的新書']);
    assert.deepEqual(names(`siiosbook:${ID}:c2`), ['global:B的書'], 'c2 沒選就沒動');
});
