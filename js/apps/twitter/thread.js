// 推特對話串：從所有推文裡找出某則推文「往上」的串（它回覆的推文、那則回覆的推文…）與「往下」的直接回覆。
// 推文的 id 可能是字串或數字（舊資料用 timestamp），一律轉成字串比對。

export const tweetIdOf = tweet => String(tweet.id || tweet.timestamp);

export function buildThread(focusId, tweets, bookmarks = []) {
    // 書籤是另存的複本：放在前面，同一個 id 讓動態裡的版本蓋過去，才不會拿到過時的點讚數
    const byId = new Map();
    for (const t of [...bookmarks, ...tweets]) byId.set(tweetIdOf(t), t);

    const id = String(focusId);
    const focus = byId.get(id) || null;
    if (!focus) return { focus: null, ancestors: [], missingParent: null, replies: [] };

    const ancestors = [];
    const seen = new Set([id]);
    let missingParent = null;
    let top = focus;
    while (top.replyTo) {
        const parentId = String(top.replyTo.id);
        if (seen.has(parentId)) break; // 資料壞掉繞成一圈：停在這裡，不會無限往上
        const parent = byId.get(parentId);
        if (!parent) { missingParent = top.replyTo; break; } // 原推文已不在了（被刪或被換掉）
        seen.add(parentId);
        ancestors.unshift(parent);
        top = parent;
    }

    const replies = [...byId.values()]
        .filter(t => t.replyTo && String(t.replyTo.id) === id && tweetIdOf(t) !== id)
        .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

    return { focus, ancestors, missingParent, replies };
}
