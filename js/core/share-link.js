// 分享連結：手機優先開系統的分享面板，沒有（或失敗）就複製到剪貼簿。
// 回傳 'shared'（已交給系統分享）｜'copied'｜'cancelled'（使用者關掉分享面板）｜'failed'
export async function shareLink({ title = '', url = '' } = {}, nav = globalThis.navigator) {
    if (!url) return 'failed';
    if (nav?.share) {
        try { await nav.share({ title, url }); return 'shared'; }
        catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
    }
    try { await nav.clipboard.writeText(url); return 'copied'; } catch { return 'failed'; }
}

// 要給使用者看的提示；分享面板自己會有回饋，所以回空字串＝不用再跳提示
export function shareMessage(result) {
    return result === 'copied' ? '已複製連結' : result === 'failed' ? '無法分享，請稍後再試' : '';
}

// 只有直接指到影片檔的網址才下載得了（YouTube、Bilibili 是嵌入的播放器，網頁拿不到影片檔）
export function isDirectVideoFile(url) {
    return /\.(mp4|webm|mov|m4v|ogv)(?:[?#]|$)/i.test(String(url || ''));
}
