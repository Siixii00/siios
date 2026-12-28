// 把 AO3／LOFTER 的同人文分享給角色：以「卡片」訊息送進那位角色的聊天室。
// 卡片顯示標題與開頭；全文放在 meta.text，角色回應時看得到（api.js 的 describeMessageForAI 會把 meta.text 一起交給 AI）。
// 送出後不會自動叫 AI 回覆（回覆要花 token）：帶使用者進聊天室，按「生成」角色才會回應。
import Router from '../router.js';
import { createToast } from '../components.js';
import { CharactersDB, ChatsDB, MessagesDB } from '../db.js';
import { askForm } from './dialogs.js';

export const SHARE_TEXT_MAX = 3000; // 全文附在之後每一次回覆的對話紀錄裡，太長會吃掉很多 token
const OPENING_MAX = 60;

// 純函式：組出卡片訊息 { type, content, meta }；沒有內文回傳 null
export function buildFanficShare({ title, author = '', source = '', text = '' }) {
    const body = String(text || '').trim();
    if (!body) return null;
    const name = `《${String(title || '').trim() || '未命名作品'}》`;
    const flat = body.replace(/\s+/g, ' ');
    const opening = flat.length > OPENING_MAX ? flat.slice(0, OPENING_MAX) + '…' : flat;
    const from = ['同人文', source, author && '作者：' + author].filter(Boolean).join('・');
    const shown = body.length > SHARE_TEXT_MAX ? body.slice(0, SHARE_TEXT_MAX) + '…（後面太長，沒有附上）' : body;
    return { type: 'card', content: name, meta: { title: name, desc: `${from}\n${opening}`, url: '', text: shown } };
}

// 找這位角色的聊天室，沒有就照聊天室「通訊錄」的做法建一間
async function chatForCharacter(char) {
    const existing = (await ChatsDB.getAll()).find(c => c.character_id === char.id && !c.is_room);
    if (existing) return existing;
    return ChatsDB.create({
        character_id: char.id,
        character_name: char.name,
        character_avatar: char.avatar || '',
        character_personality: char.personality || '',
        character_scenario: char.scenario || '',
        character_first_message: char.first_message || '',
        character_description: char.description || '',
        bound_user_id: char.bound_user_id || null
    });
}

export async function shareFanficToCharacter(article) {
    const msg = buildFanficShare(article);
    if (!msg) { createToast('這篇還沒有內容可以分享'); return; }
    await shareCardToCharacter(msg);
}

// 選一位角色，把卡片訊息送進聊天室（Instagram 貼文分享也用這個）
export async function shareCardToCharacter(msg) {
    const chars = await CharactersDB.getAll();
    if (!chars.length) { createToast('還沒有角色，先到聊天室新增一位'); return; }
    const picked = await askForm({
        title: '分享給哪位角色？',
        fields: [{ key: 'id', label: '角色', type: 'select', options: chars.map(c => ({ value: c.id, label: c.name || '角色' })) }],
        submitLabel: '分享'
    });
    const char = picked && chars.find(c => c.id === picked.id);
    if (!char) return;
    const chat = await chatForCharacter(char);
    await MessagesDB.create(chat.id, 'user', msg.content, null, { type: msg.type, meta: msg.meta });
    createToast(`已傳給 ${char.name || '角色'}，進聊天室按「生成」就會回應`);
    Router.navigate('/chat/' + chat.id);
}
