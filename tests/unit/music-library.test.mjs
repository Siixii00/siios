import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveParams, defaultTitle, composeSong } from '../../js/core/music-compose.js';
import { normalizeSongs, addSong, renameSong, removeSong, MAX_NAME, SONGS_KEY } from '../../js/core/music-library.js';

test('addSong：存名稱＋完整參數（不是聲音）；沒取名就用預設曲名；名稱會整理空白與長度', () => {
    const { songs, song, added } = addSong([], { name: '  下雨   的咖啡店  ', params: { seed: 7, mode: 'minor' } }, 1000);
    assert.equal(added, true);
    assert.equal(songs.length, 1);
    assert.equal(song.name, '下雨 的咖啡店');
    assert.deepEqual(song.params, resolveParams({ seed: 7, mode: 'minor' }));
    assert.equal(song.createdAt, 1000);
    assert.deepEqual(Object.keys(song).sort(), ['createdAt', 'id', 'name', 'params'], '只存這四樣，不存 WAV 位元組');
    assert.ok(JSON.stringify(song).length < 400, '存下來的資料很小');
    assert.equal(addSong([], { name: '', params: { seed: 7 } }).song.name, defaultTitle({ seed: 7 }));
    assert.equal(addSong([], { name: 'x'.repeat(100), params: { seed: 1 } }).song.name.length, MAX_NAME);
    assert.equal(SONGS_KEY, 'music_songs');
});

test('同一毫秒連存兩首代號也不重複；同樣的參數不重複存', () => {
    let list = [];
    for (const seed of [1, 2, 3]) list = addSong(list, { name: String(seed), params: { seed } }, 5000).songs;
    assert.equal(new Set(list.map(s => s.id)).size, 3);
    const again = addSong(list, { name: '換個名字', params: { seed: 2 } }, 6000);
    assert.equal(again.added, false);
    assert.equal(again.songs, list);
    assert.equal(again.song.name, '2');
    // 參數只是寫法不同（沒給的欄位由種子決定）也算同一首
    assert.equal(addSong(list, { name: 'x', params: resolveParams({ seed: 2 }) }, 7000).added, false);
    assert.equal(addSong(list, { name: 'x', params: { seed: 2, mode: resolveParams({ seed: 2 }).mode === 'minor' ? 'major' : 'minor' } }, 7000).added, true);
});

test('存下來的參數重新作曲，得到跟存之前完全一樣的曲子', () => {
    const before = composeSong({ seed: 99, mode: 'dorian', timbre: 'bell' });
    const { song } = addSong([], { name: 'a', params: before.params });
    const restored = JSON.parse(JSON.stringify(song));
    assert.deepEqual(composeSong(restored.params), before);
});

test('renameSong、removeSong：只動指定的那首；改成空白名稱保留原名', () => {
    let list = addSong(addSong([], { name: 'A', params: { seed: 1 } }, 1).songs, { name: 'B', params: { seed: 2 } }, 2).songs;
    const [a, b] = list;
    list = renameSong(list, a.id, '  新名字 ');
    assert.deepEqual(list.map(s => s.name), ['新名字', 'B']);
    assert.equal(renameSong(list, a.id, '   ')[0].name, '新名字');
    assert.deepEqual(removeSong(list, a.id).map(s => s.id), [b.id]);
    assert.equal(removeSong(list, 'nope').length, 2);
});

test('normalizeSongs：壞資料不會讓畫面壞掉；缺的參數補齊、重複代號與沒有參數的丟掉', () => {
    assert.deepEqual(normalizeSongs(null), []);
    assert.deepEqual(normalizeSongs('x'), []);
    const out = normalizeSongs([
        null, 5, { id: 1 }, { id: 'a' }, { id: 'b', params: 'x' },
        { id: 'c', name: '好曲', params: { seed: 3 }, createdAt: 12 },
        { id: 'c', name: '重複', params: { seed: 4 } },
        { id: 'd', params: { seed: 5, mode: 'bogus', bpm: 9999 }, createdAt: 'x' }
    ]);
    assert.deepEqual(out.map(s => s.id), ['c', 'd']);
    assert.equal(out[0].name, '好曲');
    assert.equal(out[1].name, defaultTitle({ seed: 5 }));
    assert.equal(out[1].params.bpm, 180);
    assert.equal(out[1].createdAt, 0);
    assert.deepEqual(normalizeSongs(out), out, '整理過的資料再整理一次不會變');
});
