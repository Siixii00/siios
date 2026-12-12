import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookApplies, filterEntries, scopeLabel, isRestricted, mergeBooks } from '../../js/core/worldbooks.js';

const book = (over = {}) => ({ id: 'b1', name: '星辰學院', enabled: true, character_ids: [], ...over });

test('bookApplies：沒綁角色＝所有角色；停用或不存在的書都不算', () => {
    assert.equal(bookApplies(book(), 'c1'), true);
    assert.equal(bookApplies(book(), null), true); // 不限角色的書，沒指定角色（群聊）也照用
    assert.equal(bookApplies(book({ enabled: false }), 'c1'), false);
    assert.equal(bookApplies(null, 'c1'), false);
    assert.equal(bookApplies(book({ enabled: undefined }), 'c1'), true); // 舊資料沒有 enabled 欄位時當作啟用
});

test('bookApplies：綁了角色，只有那些角色用得到；沒指定角色時一律不用', () => {
    const b = book({ character_ids: ['c1', 'c2'] });
    assert.equal(bookApplies(b, 'c1'), true);
    assert.equal(bookApplies(b, 'c2'), true);
    assert.equal(bookApplies(b, 'c3'), false);
    assert.equal(bookApplies(b, null), false);
    assert.equal(bookApplies(b, undefined), false);
});

test('filterEntries：不屬於任何書的條目永遠留下，包含指到已刪除的書的', () => {
    const entries = [{ id: 'a' }, { id: 'b', book_id: null }, { id: 'c', book_id: 'gone' }];
    assert.deepEqual(filterEntries(entries, [book()], 'c1').map(e => e.id), ['a', 'b', 'c']);
});

test('filterEntries：整本停用、綁給別的角色的書，條目整批不帶入', () => {
    const books = [book({ id: 'on' }), book({ id: 'off', enabled: false }), book({ id: 'mine', character_ids: ['c1'] }), book({ id: 'theirs', character_ids: ['c2'] })];
    const entries = ['on', 'off', 'mine', 'theirs'].map(id => ({ id: 'e-' + id, book_id: id })).concat({ id: 'loose' });
    assert.deepEqual(filterEntries(entries, books, 'c1').map(e => e.id), ['e-on', 'e-mine', 'loose']);
    assert.deepEqual(filterEntries(entries, books, 'c2').map(e => e.id), ['e-on', 'e-theirs', 'loose']);
    assert.deepEqual(filterEntries(entries, books, null).map(e => e.id), ['e-on', 'loose']); // 沒指定角色：只剩不限角色的書
});

test('filterEntries：沒有任何書時原樣回傳（沒用到書的人不受影響）', () => {
    const entries = [{ id: 'a', book_id: 'x' }];
    assert.equal(filterEntries(entries, [], 'c1'), entries);
    assert.equal(filterEntries(entries, undefined, 'c1'), entries);
});

test('isRestricted：綁了角色或已停用的書才算受限；不限角色且啟用的不算', () => {
    assert.equal(isRestricted(book()), false);
    assert.equal(isRestricted(book({ enabled: undefined })), false); // 舊資料沒有 enabled 欄位時當作啟用
    assert.equal(isRestricted(book({ character_ids: ['c1'] })), true);
    assert.equal(isRestricted(book({ enabled: false })), true);
    assert.equal(isRestricted(book({ character_ids: undefined })), false);
    assert.equal(isRestricted(null), false);
});

test('mergeBooks：兩邊的書都留下，同一個 id 以備份為準，本機的順序在前', () => {
    const local = [book({ id: 'a', name: '本機的 A' }), book({ id: 'b', name: '只在本機' })];
    const incoming = [book({ id: 'c', name: '只在備份' }), book({ id: 'a', name: '備份的 A', character_ids: ['c1'] })];
    const merged = mergeBooks(local, incoming);
    assert.deepEqual(merged.map(b => b.id), ['a', 'b', 'c']);
    assert.equal(merged[0].name, '備份的 A');
    assert.deepEqual(merged[0].character_ids, ['c1']);
    assert.equal(merged[1].name, '只在本機');
});

test('mergeBooks：本機沒有書、備份沒有書、資料不是陣列、混進壞資料都不會出錯', () => {
    assert.deepEqual(mergeBooks(undefined, [book({ id: 'a' })]).map(b => b.id), ['a']);
    assert.deepEqual(mergeBooks([book({ id: 'a' })], undefined).map(b => b.id), ['a']);
    assert.deepEqual(mergeBooks(null, 'oops'), []);
    assert.deepEqual(mergeBooks([null, { name: '沒有 id' }, book({ id: 'a' })], [undefined]).map(b => b.id), ['a']);
});

test('scopeLabel：所有角色／指名／綁定的角色都被刪掉', () => {
    const chars = [{ id: 'c1', name: '小明' }, { id: 'c2', name: '' }];
    assert.equal(scopeLabel(book(), chars), '所有角色');
    assert.equal(scopeLabel(book({ character_ids: ['c1', 'c2'] }), chars), '僅 小明、未命名');
    assert.equal(scopeLabel(book({ character_ids: ['c1', 'gone'] }), chars), '僅 小明');
    assert.match(scopeLabel(book({ character_ids: ['gone'] }), chars), /不存在/);
});
