// 顧客留言板：角色逛店後，不管有沒有買，可以留一則「星等＋一句話」；理性的角色可以在這裡說不買的理由、覺得風格不合也能直說。
// 你可以回覆（她下次逛店就知道）、釘選、刪除；每件設計有平均星等。純函式，存取在 store.js。
// 回覆、「她知道了」、刪除用的是 shop-keeper.js 的 replyNote／markHeard／heardBy／removeNote（結構一樣：id、charId、text、reply、heard）。
// 與角色之間不涉及金錢：星等只是心意與看法。
export const MAX_STARS = 5;
export const MAX_COMMENT = 40; // 一句話的字數
export const MAX_BOARD = 100; // 最多留幾則（太多時先丟最舊的、沒釘選的）

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export const starsText = n => '★'.repeat(n) + '☆'.repeat(MAX_STARS - n);

// 一則：{ id, charId, at, itemId（對整間店就是 null）, itemName, stars, text, pinned?, reply?, repliedAt?, heard? }
export const normalizeBoard = raw => (Array.isArray(raw) ? raw : [])
    .filter(c => c && c.id != null && c.charId != null && Number.isInteger(c.stars) && c.stars >= 1 && c.stars <= MAX_STARS && typeof c.text === 'string' && c.text.trim())
    .map(c => ({
        id: String(c.id), charId: c.charId, at: Number(c.at) || 0, itemId: c.itemId ?? null, itemName: clip(c.itemName, 14), stars: c.stars, text: clip(c.text, MAX_COMMENT),
        ...(c.pinned === true ? { pinned: true } : {}),
        ...(c.reply ? { reply: clip(c.reply, 80), repliedAt: Number(c.repliedAt) || 0, heard: c.heard === true } : {})
    }));

// 太多時先丟最舊的、沒釘選的；全都釘選了就不丟
function trim(list) {
    let out = list;
    while (out.length > MAX_BOARD) {
        const i = out.findIndex(c => !c.pinned);
        if (i < 0) break;
        out = out.filter((_, j) => j !== i);
    }
    return out;
}

// 角色留一則。entry：{ charId, itemId, itemName, stars, text }。成功回傳 { ok, comments }；星等或內容不對回傳 { ok: false, reason }
export function addComment(list, { charId, itemId = null, itemName = '', stars, text }, now = Date.now()) {
    const s = Math.round(Number(stars)), t = clip(text, MAX_COMMENT);
    if (!(s >= 1 && s <= MAX_STARS)) return { ok: false, reason: '星等要 1～5 顆' };
    if (!t) return { ok: false, reason: '沒有留言內容' };
    const comment = { id: `m${now.toString(36)}${Math.random().toString(36).slice(2, 5)}`, charId, at: now, itemId: itemId ?? null, itemName: clip(itemName, 14), stars: s, text: t };
    return { ok: true, comments: trim([...list, comment]) };
}

// 釘選／取消釘選（釘選的排在最上面、不會被丟掉）
export function togglePin(list, id) {
    const c = list.find(x => x.id === String(id));
    if (!c) return { ok: false, reason: '找不到這則留言' };
    const { pinned, ...rest } = c;
    return { ok: true, comments: list.map(x => (x === c ? (pinned ? rest : { ...rest, pinned: true }) : x)) };
}

// 一件設計的平均星等；還沒有留言回傳 null
export function ratingOf(list, itemId) {
    const mine = list.filter(c => c.itemId != null && String(c.itemId) === String(itemId));
    if (!mine.length) return null;
    return { avg: Math.round(mine.reduce((sum, c) => sum + c.stars, 0) / mine.length * 10) / 10, count: mine.length };
}

// 顯示順序：釘選的在前，其餘新的在前
export const orderBoard = list => [...list].reverse().sort((a, b) => !!b.pinned - !!a.pinned);

// 她最近留過的幾則（給提示詞，避免重複說同樣的話）
export const recentOf = (list, charId, n = 2) => list.filter(c => String(c.charId) === String(charId)).slice(-n);
