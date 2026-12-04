// 作曲室存的曲子（之後還有專輯）：純函式，資料進、新資料出，不碰資料庫與畫面。
// 存的是「名稱＋種子＋參數」，不是聲音：WAV 太大不放資料庫，要聽或下載時再用 music-render.js 渲染。
import { resolveParams, defaultTitle } from './music-compose.js';

export const SONGS_KEY = 'music_songs'; // SettingsDB 的鍵：[{ id, name, params, createdAt }]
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
