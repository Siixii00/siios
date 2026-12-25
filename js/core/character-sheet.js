// 角色設定裡「性格、場景、說話風格」以外的欄位：角色介紹、暱稱、性別、職業、MBTI。
// 聊天室（api.js）和各 App（app-context-builder.js）都用這一份，使用者填了什麼，AI 就讀得到。
const GENDERS = { male: '男', female: '女' };

export function characterSheet(character) {
    if (!character) return '';
    const text = v => String(v || '').trim();
    const lines = [];
    const nicknames = Array.isArray(character.nicknames) ? character.nicknames.map(text).filter(Boolean) : [];
    if (nicknames.length) lines.push('暱稱: ' + nicknames.join('、'));
    if (GENDERS[character.gender]) lines.push('性別: ' + GENDERS[character.gender]);
    if (text(character.occupation)) lines.push('職業／處境: ' + text(character.occupation));
    if (text(character.mbti)) lines.push('MBTI: ' + text(character.mbti));
    const intro = text(character.description);
    if (intro && intro !== text(character.personality)) lines.push('角色介紹: ' + intro);
    return lines.join('\n');
}

// 世界書「關鍵字」條目要比對的文字：使用者訊息、App 給的內容，再加上角色名與場景
// （很多 App 沒有使用者訊息，只比對訊息的話那些條目永遠用不到）
export function worldTriggerText({ character, userMessage = '', keywordText = '' } = {}) {
    return [userMessage, keywordText, character?.name, character?.scenario].map(v => String(v || '').trim()).filter(Boolean).join('\n');
}
