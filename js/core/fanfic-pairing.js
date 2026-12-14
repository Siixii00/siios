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
