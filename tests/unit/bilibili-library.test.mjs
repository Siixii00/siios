import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LIBRARY, HISTORY_LIMIT, makeEntry, hasEntry, toggleEntry, removeEntry, pushHistory, parsePastedVideo } from '../../js/apps/bilibili/library.js';

const e = (bvid, at = 1) => makeEntry({ bvid, title: 't' + bvid }, at);

test('makeEntry：沒有網址就用 BV 號組出影片頁，沒有標題就用 BV 號', () => {
    assert.deepEqual(makeEntry({ bvid: 'BV1xx411c7mD' }, 5), { bvid: 'BV1xx411c7mD', title: 'BV1xx411c7mD', url: 'https://www.bilibili.com/video/BV1xx411c7mD', at: 5 });
    assert.equal(makeEntry({ bvid: 'BV1', title: '標題', url: 'https://x.test/v' }, 5).url, 'https://x.test/v');
});

test('toggleEntry：不在清單就加到最前面、在清單就拿掉，不改動原本的陣列', () => {
    const base = [e('BVa')];
    const added = toggleEntry(base, e('BVb'));
    assert.equal(added.on, true);
    assert.deepEqual(added.list.map(x => x.bvid), ['BVb', 'BVa']);
    assert.equal(base.length, 1);
    const removed = toggleEntry(added.list, e('BVb'));
    assert.equal(removed.on, false);
    assert.deepEqual(removed.list.map(x => x.bvid), ['BVa']);
});

test('hasEntry／removeEntry', () => {
    const list = [e('BVa'), e('BVb')];
    assert.equal(hasEntry(list, 'BVb'), true);
    assert.equal(hasEntry(list, 'BVz'), false);
    assert.deepEqual(removeEntry(list, 'BVa').map(x => x.bvid), ['BVb']);
    assert.equal(removeEntry(list, 'BVz').length, 2);
});

test('pushHistory：同一部只留最新一筆、新的在最前面，最多 100 筆', () => {
    let list = [e('BVa', 1), e('BVb', 2)];
    list = pushHistory(list, e('BVa', 3));
    assert.deepEqual(list.map(x => [x.bvid, x.at]), [['BVa', 3], ['BVb', 2]]);
    let many = [];
    for (let i = 0; i < HISTORY_LIMIT + 20; i++) many = pushHistory(many, e('BV' + i, i));
    assert.equal(many.length, HISTORY_LIMIT);
    assert.equal(many[0].bvid, 'BV' + (HISTORY_LIMIT + 19));
});

test('parsePastedVideo：B 站連結、手機版連結、單純的 BV 號都認得；別的網站、亂打的不認得', () => {
    const want = { bvid: 'BV1xx411c7mD', url: 'https://www.bilibili.com/video/BV1xx411c7mD' };
    assert.deepEqual(parsePastedVideo('https://www.bilibili.com/video/BV1xx411c7mD'), want);
    assert.deepEqual(parsePastedVideo('https://www.bilibili.com/video/BV1xx411c7mD/?spm_id_from=333.1007'), want);
    assert.deepEqual(parsePastedVideo('  BV1xx411c7mD '), want);
    assert.equal(parsePastedVideo('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), null);
    assert.equal(parsePastedVideo('隨便打的字'), null);
    assert.equal(parsePastedVideo(''), null);
});

test('四個清單各自有存放用的鍵，而且不重複', () => {
    const keys = Object.values(LIBRARY).map(x => x.key);
    assert.equal(new Set(keys).size, 4);
    for (const x of Object.values(LIBRARY)) assert.ok(x.title && x.empty);
});
