// 聊天裝扮的存取與套用（瀏覽器部分）。樣式的規則與 CSS 檢查在 chat-skin.js。
import { SettingsDB } from '../db.js';
import { normalizeSkin, skinCss, skinTone, encodeShare } from './chat-skin.js';
import { ensureUserFont } from './user-font.js';

const LIST = 'chat_skins';
const ACTIVE = 'chat_skin_active'; // 全部聊天室用哪一套；各聊天室另有 chat.skin_id（'none' = 不套）
export const MAX_SKINS = 30;

export async function listSkins() {
    const saved = await SettingsDB.get(LIST);
    return (Array.isArray(saved) ? saved : []).map(normalizeSkin).filter(s => s.id);
}

export const getActiveSkinId = async () => (await SettingsDB.get(ACTIVE)) || null;
export const setActiveSkin = id => SettingsDB.set(ACTIVE, id || null);

// 有 id 就蓋掉原本那套，沒有就新增；回傳存好的樣子
export async function saveSkin(raw) {
    const skins = await listSkins();
    const skin = normalizeSkin(raw);
    if (!skin.id) skin.id = 'sk' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    const i = skins.findIndex(s => s.id === skin.id);
    if (i >= 0) skins[i] = skin;
    else {
        if (skins.length >= MAX_SKINS) throw new Error(`最多存 ${MAX_SKINS} 套，請先刪除不用的`);
        skins.push(skin);
    }
    await SettingsDB.set(LIST, skins);
    return skin;
}

// 從書庫取得的裝扮加進「我的裝扮」；一模一樣的已經有了就略過
export async function addLibrarySkins(skins, author) {
    const have = new Set((await listSkins()).map(encodeShare));
    let added = 0, skipped = 0;
    for (const s of skins) {
        const skin = normalizeSkin({ ...s, id: '', source: 'library', author });
        const code = encodeShare(skin);
        if (have.has(code)) { skipped++; continue; }
        await saveSkin(skin);
        have.add(code); added++;
    }
    return { added, skipped };
}

export async function deleteSkin(id) {
    await SettingsDB.set(LIST, (await listSkins()).filter(s => s.id !== id));
    if (await getActiveSkinId() === id) await setActiveSkin(null);
}

export async function skinForChat(chat) {
    if (chat?.skin_id === 'none') return null;
    const skins = await listSkins();
    const active = await getActiveSkinId();
    return skins.find(s => s.id === chat?.skin_id) || skins.find(s => s.id === active) || null;
}

// 聊天室畫面套上裝扮；樣式放在聊天室裡面，換頁就跟著消失
export async function dressChatRoom(room, chat) {
    const skin = await skinForChat(chat);
    if (!skin) return;
    room.classList.add('sx-chat-room', 'sx-keep'); // sx-keep：深色模式的濾鏡不要反相自己配好的顏色和背景圖
    const tone = skinTone(skin);
    if (tone) room.dataset.chatTone = tone;
    if (skin.myFont) await ensureUserFont();
    const style = document.createElement('style');
    style.textContent = skinCss(skin, '.sx-chat-room');
    room.appendChild(style);
}
