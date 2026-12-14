import { test } from 'node:test';
import assert from 'node:assert/strict';
import { d1Store } from '../../books-site/worker/d1-store.js';
import { fakeD1 } from './_fake-d1.mjs';

const fresh = () => { const db = fakeD1(); return { db, store: d1Store(db) }; };
const rows = (db, key) => db.sql.prepare('SELECT part, value FROM objects WHERE key = ? ORDER BY part').all(key);
const NEW_ONLY = { onlyIf: { etagDoesNotMatch: '*' } };
const match = etag => ({ onlyIf: { etagMatches: etag } });

test('寫入、讀出、覆蓋、刪除；沒有的鍵回 null', async () => {
    const { store } = fresh();
    assert.equal(await store.get('a'), null);
    await store.put('a', '一');
    const first = await store.get('a');
    assert.equal(await first.text(), '一'); assert.equal(first.body, '一');
    await store.put('a', '二');
    const second = await store.get('a');
    assert.equal(second.body, '二'); assert.notEqual(second.etag, first.etag, '每次寫入都換 etag');
    await store.delete('a');
    assert.equal(await store.get('a'), null);
    await store.put('empty', '');
    assert.equal((await store.get('empty')).body, '');
});

test('大的值切段存、讀回來一字不差；每段都在 D1 每列 2 MB 以內（含中文與切在表情符號中間的情況）', async () => {
    const { db, store } = fresh();
    // 第一段的邊界剛好落在一個表情符號（兩個 UTF-16 單位）中間
    const text = '中'.repeat(499_999) + '😀' + 'A'.repeat(7_000_000) + '尾';
    await store.put('big', text);
    assert.equal((await store.get('big')).body, text);
    const parts = rows(db, 'big');
    assert.equal(parts.length, 16);
    assert.ok(parts.every(p => Buffer.byteLength(p.value) <= 2_000_000));
    await store.put('big', '小');
    assert.equal(rows(db, 'big').length, 1, '改小之後不能留下舊的段落');
    await store.put('big', text);
    await store.delete('big');
    assert.equal(rows(db, 'big').length, 0);
});

test('只在不存在時建立：已經有了就回 null，原值不動、也不會混進新值的後半段', async () => {
    const { db, store } = fresh();
    assert.ok(await store.put('k', '原本', NEW_ONLY));
    assert.equal(await store.put('k', 'x'.repeat(1_200_000), NEW_ONLY), null);
    assert.equal((await store.get('k')).body, '原本');
    assert.equal(rows(db, 'k').length, 1);
});

test('比較再寫入：etag 對才寫；舊 etag、或鍵已經被刪掉，都回 null 而且什麼都沒寫', async () => {
    const { db, store } = fresh();
    await store.put('k', 'v1');
    const { etag } = await store.get('k');
    assert.ok(await store.put('k', 'v2', match(etag)));
    assert.equal(await store.put('k', 'y'.repeat(1_200_000), match(etag)), null, '用舊的 etag');
    assert.equal((await store.get('k')).body, 'v2');
    assert.equal(rows(db, 'k').length, 1);
    const current = (await store.get('k')).etag;
    await store.delete('k');
    assert.equal(await store.put('k', 'z'.repeat(1_200_000), match(current)), null, '已經刪掉的不能被寫回來');
    assert.equal(rows(db, 'k').length, 0);
});

test('兩邊拿同一個 etag 同時寫：只有一邊成功', async () => {
    const { store } = fresh();
    await store.put('k', '0');
    const { etag } = await store.get('k');
    const results = await Promise.all([store.put('k', 'a', match(etag)), store.put('k', 'b', match(etag))]);
    assert.equal(results.filter(Boolean).length, 1);
});

test('寫到一半失敗（例如當天額度用完）：原本的值完整保留，不會剩半套', async () => {
    const { db, store } = fresh();
    const old = 'o'.repeat(1_200_000);
    await store.put('k', old);
    db.failAt = 4;
    await assert.rejects(store.put('k', 'n'.repeat(2_000_000)), /daily limit/);
    assert.equal((await store.get('k')).body, old);
});

test('list：只列指定開頭、一個值只算一次、翻頁途中刪掉看過的也不會漏', async () => {
    const { store } = fresh();
    for (const k of ['held/a', 'held/b', 'held/c', 'held/d', 'held/e', 'rl/1/x', 'heldx']) await store.put(k, '1');
    await store.put('held/c', 'c'.repeat(1_200_000));
    // 不刪資料翻三頁：每一頁接著上一頁
    const pages = [await store.list({ prefix: 'held/', limit: 2 })];
    while (pages.at(-1).truncated && pages.length < 5) pages.push(await store.list({ prefix: 'held/', cursor: pages.at(-1).cursor, limit: 2 }));
    assert.deepEqual(pages.map(p => p.objects.map(o => o.key)), [['held/a', 'held/b'], ['held/c', 'held/d'], ['held/e']]);
    const seen = [];
    let cursor;
    do {
        const page = await store.list({ prefix: 'held/', cursor, limit: 2 });
        for (const o of page.objects) { seen.push(o.key); await store.delete(o.key); }
        cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    assert.deepEqual(seen, ['held/a', 'held/b', 'held/c', 'held/d', 'held/e']);
    assert.deepEqual((await store.list({ prefix: 'rl/' })).objects.map(o => o.key), ['rl/1/x']);
    assert.deepEqual((await store.list({ prefix: 'none/' })).objects, []);
});
