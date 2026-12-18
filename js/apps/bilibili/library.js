// Bilibili 的本機清單（讚、收藏、稍後再看、觀看紀錄）：都是純函式；
// 資料只存在這台裝置的設定庫，不會送到 Bilibili，也不會需要登入。
import { parseVideoUrl } from '../../core/co-watch-prompt.js';

export const LIBRARY = {
    likes: { key: 'bilibili_likes', title: '我的讚', empty: '還沒有按讚的影片' },
    favorites: { key: 'bilibili_favorites', title: '我的收藏', empty: '還沒有收藏的影片' },
    later: { key: 'bilibili_watch_later', title: '稍後再看', empty: '稍後再看是空的' },
    history: { key: 'bilibili_history', title: '歷史紀錄', empty: '還沒有看過的影片' }
};
export const HISTORY_LIMIT = 100;

export const makeEntry = ({ bvid, title, url }, now = Date.now()) => ({
    bvid,
    title: String(title || bvid),
    url: url || `https://www.bilibili.com/video/${bvid}`,
    at: now
});

export const hasEntry = (list, bvid) => list.some(e => e.bvid === bvid);

// 在清單裡就拿掉、不在就加到最前面
export function toggleEntry(list, entry) {
    if (hasEntry(list, entry.bvid)) return { list: list.filter(e => e.bvid !== entry.bvid), on: false };
    return { list: [entry, ...list], on: true };
}

export const removeEntry = (list, bvid) => list.filter(e => e.bvid !== bvid);

// 觀看紀錄：同一部只留最新一筆，最多 HISTORY_LIMIT 筆
export function pushHistory(list, entry, limit = HISTORY_LIMIT) {
    return [entry, ...list.filter(e => e.bvid !== entry.bvid)].slice(0, limit);
}

// 貼上的文字（B 站影片連結或 BV 號）→ { bvid, url }；認不得就回 null
export function parsePastedVideo(text) {
    const p = parseVideoUrl(text);
    return p?.platform === 'bilibili' ? { bvid: p.id, url: p.watchUrl } : null;
}
