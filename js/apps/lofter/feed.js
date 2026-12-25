// LOFTER 清單的小邏輯（不碰畫面、好測試）：搜尋、追蹤／收藏切換、愛心、排序、封面底色。

const COVER_TONES = 5;

export function filterPosts(posts, query) {
    const q = String(query || '').trim().toLowerCase();
    const list = Array.isArray(posts) ? posts : [];
    if (!q) return list;
    return list.filter(p => [p.title, p.author, p.fullContent || p.text, ...(p.tags || [])]
        .some(v => String(v || '').toLowerCase().includes(q)));
}

export const hasPost = (list, post) => (Array.isArray(list) ? list : []).some(p => p.id === post.id);

export function togglePost(list, post) {
    const items = Array.isArray(list) ? list : [];
    return hasPost(items, post) ? items.filter(p => p.id !== post.id) : [post, ...items];
}

export function likeState(post) {
    const liked = !post.liked;
    return { liked, likes: Math.max(0, (Number(post.likes) || 0) + (liked ? 1 : -1)) };
}

export const sortLatest = posts => [...(Array.isArray(posts) ? posts : [])].sort((a, b) => (b.generatedAt || 0) - (a.generatedAt || 0));

export function coverTone(post) {
    let n = 0;
    for (const ch of String(post.id || post.title || '')) n = (n * 31 + ch.codePointAt(0)) % 9973;
    return n % COVER_TONES;
}

// 舊文章沒有存 characterId：從「A × B」的 CP 標籤抓第一個名字
export function pairCharacterName(post) {
    const pair = (post.tags || []).find(t => t.includes(' × '));
    return pair ? pair.split(' × ')[0].trim() : '';
}
