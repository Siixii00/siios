// 同人文只生成「角色 × 我」（不寫角色 × 角色）。AO3 與 LOFTER 共用。
export const SELF = '我';

// LOFTER 存的 CP 清單裡，只有「角色 × 我」能用；以前存的角色 × 角色留在資料裡但不再顯示、不再生成
export const selfPairs = list => (Array.isArray(list) ? list : []).filter(cp => cp?.bottom === SELF && cp.top);

// 「我」＝角色綁定的使用者面具，沒綁就用第一個面具（跟 App 其他地方一樣）
export const selfUserId = (char, users) => char?.bound_user_id || users?.[0]?.id || null;

export function selfPairRule(charName, userName) {
    const me = userName ? `「我」（使用者本人，名字是 ${userName}）` : '「我」（使用者本人）';
    return `配對限定：這篇同人文只寫「${charName}」和${me}之間的感情與互動。不可以把其他角色和「${charName}」配成一對，也不可以寫任何角色與角色之間的戀愛或曖昧。`;
}

// ───── 自訂 NPC × NPC：單純嗑 CP，不接任何角色、不聊天 ─────
// NPC 清單（id、名字、簡介）存在設定庫的 fanfic_npcs，AO3 和 LOFTER 共用。
export const NPC_MAX = 30;
export const NPC_NAME_MAX = 20;
export const NPC_DESC_MAX = 200;

// 新增一位 NPC：成功回傳 { list, npc }，不行回傳 { error }。名字不能空白、不能叫「我」、不能重複（大小寫不分）
export function addNpc(list, { name, desc } = {}) {
    const cur = (Array.isArray(list) ? list : []).filter(n => n?.id && n.name);
    const n = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, NPC_NAME_MAX);
    if (!n) return { error: '請填寫名字' };
    if (n === SELF) return { error: '「我」是留給使用者本人的，請換個名字' };
    if (cur.some(x => x.name.toLowerCase() === n.toLowerCase())) return { error: `已經有「${n}」了` };
    if (cur.length >= NPC_MAX) return { error: `最多 ${NPC_MAX} 位 NPC，請先移除不用的` };
    const npc = { id: 'npc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: n, desc: String(desc ?? '').trim().slice(0, NPC_DESC_MAX) };
    return { list: [...cur, npc], npc };
}

export const removeNpc = (list, id) => (Array.isArray(list) ? list : []).filter(n => n?.id !== id);

// 選兩位來配對：點已選的就取消；點第三位時換掉最早選的
export function toggleNpcPick(picked, id) {
    const cur = Array.isArray(picked) ? picked : [];
    return cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id].slice(-2);
}

// 把選到的 id 對回 NPC（已被刪掉的就算沒選）；剛好兩位才是一對
export function npcPairOf(list, picked) {
    const found = (Array.isArray(picked) ? picked : []).map(id => (Array.isArray(list) ? list : []).find(n => n?.id === id)).filter(Boolean);
    return found.length === 2 ? found : null;
}

// LOFTER 的關注清單：NPC × NPC 的項目把名字與簡介直接存進去（之後刪掉 NPC 也不影響已關注的 CP）。
// top／bottom 放名字，讓顯示與勾選沿用「A × B」的寫法
export const makeNpcCp = (a, b) => ({ top: a.name, bottom: b.name, npc: true, a: { name: a.name, desc: a.desc || '' }, b: { name: b.name, desc: b.desc || '' } });
export const npcPairs = list => (Array.isArray(list) ? list : []).filter(cp => cp?.npc === true && cp.top && cp.bottom && cp.a?.name && cp.b?.name);

export const usablePairs = list => (Array.isArray(list) ? list : []).filter(cp => selfPairs([cp]).length || npcPairs([cp]).length);

export function npcPairRule(a, b) {
    const who = n => (n.desc ? `「${n.name}」（${n.desc}）` : `「${n.name}」`);
    return `配對限定：這篇同人文只寫 ${who(a)} 和 ${who(b)} 這兩位自訂角色之間的感情與互動，是單純的 CP 同人。故事裡沒有「我」或使用者這個人物，也不要把其他角色和他們配成一對。`;
}

// 角色詳細設定（沒寫簡介的就不列）
export const npcInfo = (...npcs) => npcs.filter(n => n.desc).map(n => `【${n.name}】\n${n.desc}`).join('\n');
