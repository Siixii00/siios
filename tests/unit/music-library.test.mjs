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

// ───────── 專輯 ─────────
import {
    ALBUMS_KEY, normalizeCover, coverBackground, normalizeAlbums, createAlbum, updateAlbum, removeAlbum, addToAlbum, removeFromAlbum,
    moveInAlbum, deleteSong, albumTracks, albumSeconds
} from '../../js/core/music-library.js';
import { songSeconds, coverGradient } from '../../js/core/music-compose.js';

const threeSongs = () => [1, 2, 3].reduce((list, seed) => addSong(list, { name: `曲${seed}`, params: { seed, length: seed === 3 ? 'short' : 'normal' } }, seed).songs, []);

test('createAlbum：名稱／演出者整理、封面只收 http(s) 網址、代號不重複、一開始沒有曲子', () => {
    let { albums, album } = createAlbum([], { name: '  第一張  ', artist: ' 我 ', cover: ' https://example.com/a.png ' }, 100);
    assert.deepEqual(album, { id: album.id, name: '第一張', artist: '我', cover: 'https://example.com/a.png', songIds: [], createdAt: 100 });
    assert.equal(ALBUMS_KEY, 'music_albums');
    const second = createAlbum(albums, { name: '', artist: '', cover: 'javascript:alert(1)' }, 100);
    assert.equal(second.album.name, '未命名專輯');
    assert.equal(second.album.cover, '', '不是 http(s) 網址的封面不收');
    assert.notEqual(second.album.id, album.id);
    for (const bad of ['data:image/png;base64,AAA', 'ftp://x/y.png', 'https://a b.png', '', null, 'https://' + 'x'.repeat(1001)]) assert.equal(normalizeCover(bad), '', String(bad).slice(0, 30));
});

test('coverBackground：有封面網址就用圖片（網址被安全包起來），沒有就用代號自動產生的漸層', () => {
    assert.equal(coverBackground('', 'a1'), coverGradient('a1'));
    assert.equal(coverBackground('nope', 'a1'), coverGradient('a1'));
    assert.equal(coverBackground('https://example.com/a.png', 'a1'), 'url("https://example.com/a.png") center/cover');
    const tricky = coverBackground('https://example.com/a"),url(javascript:1).png', 'a1');
    assert.equal(tricky, 'url("https://example.com/a\\"),url(javascript:1).png") center/cover', '引號被跳脫，跳不出 url()');
});

test('專輯曲目：加入（不重複）、移出、前後移動、依序取出曲子與總長度', () => {
    const songs = threeSongs();
    let { albums, album } = createAlbum([], { name: 'A' }, 1);
    const [s1, s2, s3] = songs;
    for (const s of [s1, s2, s3, s2]) albums = addToAlbum(albums, album.id, s.id);
    assert.deepEqual(albums[0].songIds, [s1.id, s2.id, s3.id], '同一首不會加兩次');
    albums = moveInAlbum(albums, album.id, s3.id, -1);
    assert.deepEqual(albums[0].songIds, [s1.id, s3.id, s2.id]);
    albums = moveInAlbum(albums, album.id, s1.id, -1); // 已經是第一首：不動
    albums = moveInAlbum(albums, album.id, s2.id, +1); // 已經是最後一首：不動
    assert.deepEqual(albums[0].songIds, [s1.id, s3.id, s2.id]);
    assert.deepEqual(albumTracks(albums[0], songs).map(s => s.name), ['曲1', '曲3', '曲2']);
    assert.ok(Math.abs(albumSeconds(albums[0], songs) - (songSeconds(s1.params) + songSeconds(s3.params) + songSeconds(s2.params))) < 1e-9);
    albums = removeFromAlbum(albums, album.id, s3.id);
    assert.deepEqual(albums[0].songIds, [s1.id, s2.id]);
    assert.deepEqual(addToAlbum(albums, 'nope', s3.id), albums, '指到不存在的專輯就什麼都不做');
});

test('updateAlbum、removeAlbum：只動指定的專輯；曲目不受改名影響', () => {
    const songs = threeSongs();
    let albums = createAlbum([], { name: 'A', artist: 'x' }, 1).albums;
    albums = createAlbum(albums, { name: 'B' }, 2).albums;
    albums = addToAlbum(albums, albums[0].id, songs[0].id);
    albums = updateAlbum(albums, albums[0].id, { name: '新名', artist: '', cover: 'https://example.com/c.jpg' });
    assert.deepEqual([albums[0].name, albums[0].artist, albums[0].cover, albums[0].songIds.length, albums[1].name], ['新名', '', 'https://example.com/c.jpg', 1, 'B']);
    assert.equal(updateAlbum(albums, albums[0].id, { name: '  ', artist: '', cover: '' })[0].name, '新名', '空白名稱保留原名');
    assert.deepEqual(removeAlbum(albums, albums[0].id).map(a => a.name), ['B']);
});

test('刪掉曲子：所有專輯的曲目表一起拿掉它，其他曲子與順序不變', () => {
    const songs = threeSongs();
    let albums = createAlbum([], { name: 'A' }, 1).albums;
    albums = createAlbum(albums, { name: 'B' }, 2).albums;
    for (const s of songs) albums = addToAlbum(albums, albums[0].id, s.id);
    albums = addToAlbum(albums, albums[1].id, songs[1].id);
    const r = deleteSong(songs, albums, songs[1].id);
    assert.deepEqual(r.songs.map(s => s.name), ['曲1', '曲3']);
    assert.deepEqual(r.albums[0].songIds, [songs[0].id, songs[2].id]);
    assert.deepEqual(r.albums[1].songIds, []);
});

test('normalizeAlbums：壞資料不會讓畫面壞掉；指到已不存在曲子的曲目拿掉；整理過再整理不變', () => {
    const songs = threeSongs();
    assert.deepEqual(normalizeAlbums(undefined, songs), []);
    const out = normalizeAlbums([
        null, { id: 5 }, { id: 'a', name: '好專輯', artist: '我', cover: 'https://example.com/x.png', songIds: [songs[0].id, 'gone', songs[0].id, songs[2].id], createdAt: 9 },
        { id: 'a', name: '重複' }, { id: 'b', songIds: 'x', cover: 'bad' }
    ], songs);
    assert.deepEqual(out.map(a => a.id), ['a', 'b']);
    assert.deepEqual(out[0].songIds, [songs[0].id, songs[2].id]);
    assert.deepEqual([out[1].name, out[1].cover, out[1].songIds, out[1].createdAt], ['未命名專輯', '', [], 0]);
    assert.deepEqual(normalizeAlbums(out, songs), out);
});

// ───── 封面敘述（AI 看圖寫的一句話，陪聽時角色只讀這句）─────
test('封面敘述：選填、60 字內；沒有封面網址就不留；沒寫的專輯不多出欄位', () => {
    const songs = threeSongs();
    const { albums } = createAlbum([], { name: 'A', cover: 'https://example.com/c.png', coverDesc: '  夜晚的海邊\n 一盞燈 ' }, 1);
    assert.equal(albums[0].coverDesc, '夜晚的海邊 一盞燈');
    assert.equal(createAlbum([], { name: 'B', cover: 'https://example.com/c.png', coverDesc: '字'.repeat(90) }, 1).album.coverDesc.length, 60);
    assert.equal('coverDesc' in createAlbum([], { name: 'C', cover: 'https://example.com/c.png' }, 1).album, false);
    assert.equal('coverDesc' in createAlbum([], { name: 'D', coverDesc: '沒有封面網址就不留' }, 1).album, false);
    assert.deepEqual(normalizeAlbums([{ id: 'x', cover: 'https://example.com/c.png', coverDesc: '雨天' }, { id: 'y', coverDesc: '沒封面' }], songs).map(a => a.coverDesc), ['雨天', undefined]);
    assert.deepEqual(normalizeAlbums(normalizeAlbums(albums, songs), songs), normalizeAlbums(albums, songs));
});

test('封面敘述：編輯專輯時沒給就保留；換了封面網址沒給新敘述就清掉；清空封面也清掉', () => {
    const a0 = createAlbum([], { name: 'A', cover: 'https://example.com/c.png', coverDesc: '雨天' }, 1).albums;
    assert.equal(updateAlbum(a0, a0[0].id, { name: 'A2', artist: '', cover: 'https://example.com/c.png' })[0].coverDesc, '雨天');
    assert.equal(updateAlbum(a0, a0[0].id, { name: 'A', artist: '', cover: 'https://example.com/other.png' })[0].coverDesc, undefined);
    assert.equal(updateAlbum(a0, a0[0].id, { name: 'A', artist: '', cover: 'https://example.com/other.png', coverDesc: '新的' })[0].coverDesc, '新的');
    assert.equal(updateAlbum(a0, a0[0].id, { name: 'A', artist: '', cover: 'https://example.com/other.png', coverDesc: '雨天' })[0].coverDesc, undefined, '換了封面、敘述還是舊的那句（編輯表單原樣送回）→ 清掉');
    assert.equal(updateAlbum(a0, a0[0].id, { name: 'A', artist: '', cover: 'https://example.com/c.png', coverDesc: '改過的' })[0].coverDesc, '改過的', '封面沒換、只改敘述 → 用新的');
    assert.equal(updateAlbum(a0, a0[0].id, { name: 'A', artist: '', cover: '' })[0].coverDesc, undefined);
    assert.equal(updateAlbum(a0, a0[0].id, { name: 'A', artist: '', cover: 'https://example.com/c.png', coverDesc: '' })[0].coverDesc, undefined);
});
