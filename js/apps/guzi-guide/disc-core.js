// 音樂周邊（CD、黑膠、卡帶）上印的專輯資料：名稱、歌手、曲目表。純函式，不碰瀏覽器與資料庫。
// 設計稿裡存的是「選專輯當時的樣子」（複製一份），不是對音樂 App 專輯的連結：專輯之後改名、刪掉，商品還是原樣；
// 角色設計的、上架的、圖鑑裡的商品也都不用再去讀音樂的資料。
import { albumTracks } from '../../core/music-library.js';
import { songSeconds } from '../../core/music-compose.js';

export const MAX_TRACKS = 12; // 背面放得下的曲目數
export const MAX_NAME = 20;

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export const emptyDisc = () => ({ name: '', artist: '', tracks: [] });

// 一首曲子可以是字串（只有曲名）或 { name, sec }；長度只收 1 秒到 100 分鐘，不合理的當作不知道（0）
function track(raw) {
    const name = clip(typeof raw === 'string' ? raw : raw?.name, MAX_NAME);
    if (!name) return null;
    const sec = typeof raw === 'object' ? Math.round(Number(raw?.sec)) : 0;
    return { name, sec: sec > 0 && sec < 6000 ? sec : 0 };
}

// 把來路不明的資料（AI 回覆、舊資料、表單）整理成 { name, artist, tracks: [{ name, sec }] }：欄位限縮、空曲名丟掉、最多 MAX_TRACKS 首
export const normalizeDisc = raw => ({
    name: clip(raw?.name, MAX_NAME), artist: clip(raw?.artist, MAX_NAME),
    tracks: (Array.isArray(raw?.tracks) ? raw.tracks : []).map(track).filter(Boolean).slice(0, MAX_TRACKS)
});

export const secText = sec => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

// 曲目表 ⇄ 一行一首的文字（曲名後面空一格接 m:ss 就是長度，例如「晚安曲 3:25」）
export const tracksText = tracks => tracks.map(t => (t.sec ? `${t.name} ${secText(t.sec)}` : t.name)).join('\n');
export function parseTracks(text) {
    return String(text ?? '').split('\n').map(line => {
        const m = /^(.*\S)\s+(\d{1,2}):([0-5]\d)$/.exec(line.trim());
        return track(m ? { name: m[1], sec: +m[2] * 60 + +m[3] } : line);
    }).filter(Boolean).slice(0, MAX_TRACKS);
}

// 從音樂 App 的專輯複製一份曲目表（album、songs 是 normalizeAlbums／normalizeSongs 整理過的）；超過 MAX_TRACKS 首只取前面的
export const albumToDisc = (album, songs) => normalizeDisc({
    name: album.name, artist: album.artist, tracks: albumTracks(album, songs).map(s => ({ name: s.name, sec: songSeconds(s.params) }))
});

export const totalSeconds = tracks => tracks.reduce((n, t) => n + t.sec, 0);

// 給記憶或 AI 看的一句話；什麼都沒填回傳空字串
export function discText(d) {
    if (!d.name && !d.artist && !d.tracks.length) return '';
    const head = `專輯${d.name ? `「${d.name}」` : ''}${d.artist ? `（${d.artist}）` : ''}`;
    return d.tracks.length ? `${head}共 ${d.tracks.length} 首：${d.tracks.map(t => t.name).join('、')}` : `${head}（還沒填曲目）`;
}
