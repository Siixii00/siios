// 直播清單的篩選：分類按鈕和搜尋框共用。直播只分得出「聊天」和「遊戲」，其他分類沒有直播
export function matchStreams(streams, { category = '全部', word = '' } = {}) {
    const q = word.trim().toLowerCase();
    return streams.filter((s) => {
        const kind = s.game === 'Just Chatting' ? '聊天' : '遊戲';
        if (category !== '全部' && category !== kind) return false;
        return !q || `${s.title} ${s.streamer} ${s.game}`.toLowerCase().includes(q);
    });
}
