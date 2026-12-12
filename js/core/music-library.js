// 作曲室存的曲子與專輯：純函式，資料進、新資料出，不碰資料庫與畫面。
// 存的是「名稱＋種子＋參數」，不是聲音：WAV 太大不放資料庫，要聽或下載時再用 music-render.js 渲染。
import { resolveParams, defaultTitle, songSeconds, coverGradient } from './music-compose.js';

export const SONGS_KEY = 'music_songs'; // SettingsDB 的鍵：[{ id, name, params, createdAt }]
export const ALBUMS_KEY = 'music_albums'; // SettingsDB 的鍵：[{ id, name, artist, cover, songIds, createdAt }]；cover 是圖片網址，空字串＝自動封面
export const MAX_NAME = 30;

const cleanName = (name, fallback) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) || fallback;

// 代號：時間＋流水號，同一毫秒存兩首也不會重複
function newId(prefix, taken, now) {
    const base = prefix + now.toString(36);
    let id = base, n = 1;
    while (taken.has(id)) id = `${base}-${++n}`;
    return id;
}

// 從資料庫讀出來的資料可能壞掉或缺欄位：整理成乾淨的清單（壞的丟掉、參數補齊）
export function normalizeSongs(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set(), out = [];
    for (const s of list) {
        if (!s || typeof s.id !== 'string' || seen.has(s.id) || !s.params || typeof s.params !== 'object') continue;
        seen.add(s.id);
        const params = resolveParams(s.params);
        out.push({ id: s.id, name: cleanName(s.name, defaultTitle(params)), params, createdAt: Number.isFinite(s.createdAt) ? s.createdAt : 0 });
    }
    return out;
}

// 存一首。同樣的參數已經存過就不重複存（added: false，回傳原本那首）
export function addSong(songs, { name, params }, now = Date.now()) {
    const p = resolveParams(params), key = JSON.stringify(p);
    const dup = songs.find(s => JSON.stringify(s.params) === key);
    if (dup) return { songs, song: dup, added: false };
    const song = { id: newId('s', new Set(songs.map(s => s.id)), now), name: cleanName(name, defaultTitle(p)), params: p, createdAt: now };
    return { songs: [...songs, song], song, added: true };
}

export const renameSong = (songs, id, name) => songs.map(s => s.id === id ? { ...s, name: cleanName(name, s.name) } : s);
export const removeSong = (songs, id) => songs.filter(s => s.id !== id);

// ───────── 專輯：把存好的曲子排成曲目表 ─────────
// 封面只收 http(s) 圖片網址（不是網址就當沒有，由代號自動產生一張漸層）
export const normalizeCover = cover => { const u = String(cover ?? '').trim(); return /^https?:\/\/\S+$/i.test(u) && u.length <= 1000 ? u : ''; };
// 封面敘述（AI 看圖寫的一句話，陪聽時角色只讀這句）：60 字內；沒有封面網址或沒寫就不留這個欄位
const withCoverDesc = (cover, desc) => { const d = String(desc ?? '').replace(/\s+/g, ' ').trim().slice(0, 60); return normalizeCover(cover) && d ? { coverDesc: d } : {}; };
// 給 CSS background 用：網址要用 JSON.stringify 包成安全的字串
export const coverBackground = (cover, key) => normalizeCover(cover) ? `url(${JSON.stringify(normalizeCover(cover))}) center/cover` : coverGradient(key);

// songs 是目前存在的曲子：專輯裡指到已不存在的曲子就拿掉
export function normalizeAlbums(list, songs) {
    if (!Array.isArray(list)) return [];
    const have = new Set(songs.map(s => s.id)), seen = new Set(), out = [];
    for (const a of list) {
        if (!a || typeof a.id !== 'string' || seen.has(a.id)) continue;
        seen.add(a.id);
        out.push({
            id: a.id, name: cleanName(a.name, '未命名專輯'), artist: cleanName(a.artist, ''), cover: normalizeCover(a.cover), ...withCoverDesc(a.cover, a.coverDesc),
            songIds: [...new Set(Array.isArray(a.songIds) ? a.songIds : [])].filter(id => have.has(id)),
            createdAt: Number.isFinite(a.createdAt) ? a.createdAt : 0
        });
    }
    return out;
}

export function createAlbum(albums, { name, artist, cover, coverDesc }, now = Date.now()) {
    const album = { id: newId('a', new Set(albums.map(a => a.id)), now), name: cleanName(name, '未命名專輯'), artist: cleanName(artist, ''), cover: normalizeCover(cover), ...withCoverDesc(cover, coverDesc), songIds: [], createdAt: now };
    return { albums: [...albums, album], album };
}
const edit = (albums, id, fn) => albums.map(a => a.id === id ? fn(a) : a);
// coverDesc 沒給就保留；封面網址換了，敘述沒給、或還是舊的那句（編輯表單會把舊敘述原樣送回來）就清掉（舊敘述講的是別張圖）
export const updateAlbum = (albums, id, { name, artist, cover, coverDesc }) => edit(albums, id, a => {
    const { coverDesc: old, ...rest } = a, next = normalizeCover(cover), same = next === a.cover;
    const desc = coverDesc !== undefined ? coverDesc : same ? old : '';
    return { ...rest, name: cleanName(name, a.name), artist: cleanName(artist, ''), cover: next, ...withCoverDesc(next, !same && desc === old ? '' : desc) };
});
export const removeAlbum = (albums, id) => albums.filter(a => a.id !== id);
export const addToAlbum = (albums, id, songId) => edit(albums, id, a => a.songIds.includes(songId) ? a : { ...a, songIds: [...a.songIds, songId] });
export const removeFromAlbum = (albums, id, songId) => edit(albums, id, a => ({ ...a, songIds: a.songIds.filter(s => s !== songId) }));
// delta：-1 往前、+1 往後
export const moveInAlbum = (albums, id, songId, delta) => edit(albums, id, a => {
    const i = a.songIds.indexOf(songId), j = i + delta;
    if (i < 0 || j < 0 || j >= a.songIds.length) return a;
    const ids = [...a.songIds];
    [ids[i], ids[j]] = [ids[j], ids[i]];
    return { ...a, songIds: ids };
});
// 刪曲子時，所有專輯的曲目表也要拿掉它
export const deleteSong = (songs, albums, id) => ({ songs: removeSong(songs, id), albums: albums.map(a => ({ ...a, songIds: a.songIds.filter(s => s !== id) })) });

// 專輯的曲目（依順序的曲子物件）與總長度（秒）。谷子的 CD／黑膠／卡帶背面的曲目表也從這裡取
export function albumTracks(album, songs) {
    const by = new Map(songs.map(s => [s.id, s]));
    return album.songIds.map(id => by.get(id)).filter(Boolean);
}
export const albumSeconds = (album, songs) => albumTracks(album, songs).reduce((n, s) => n + songSeconds(s.params), 0);
