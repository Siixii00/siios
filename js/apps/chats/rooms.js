// 同一個角色的多間聊天室的畫面：開新房、改房名與世界觀、從通訊錄挑房間。資料規則在 core/chat-rooms.js
import Router from '../../router.js';
import { createElement, createKakaoChatCell, createKakaoBottomSheet, createToast } from '../../components.js';
import { ChatsDB } from '../../db.js';
import { localText } from '../../core/i18n.js';
import { listBooks } from '../../core/worldbook-store.js';
import { roomData } from '../../core/chat-rooms.js';

// 給 chat＝改這間；沒給＝替 character 開一間新的
export async function openRoomForm({ character, chat = null, onSaved }) {
    const books = await listBooks();
    const form = createElement('div', 'p-4 flex flex-col gap-3');

    const name = createElement('input', 'kakao-chat-textarea w-full room-name', { type: 'text', placeholder: '房名（可以不填）', maxLength: '30', value: chat?.room_name || '' });
    name.style.cssText = 'flex:none;border-radius:12px;height:44px;padding:0 12px;';

    // 書名是使用者取的，整個下拉選單不自動翻譯；固定的字自己翻
    const world = createElement('select', 'kakao-chat-textarea w-full room-world');
    world.setAttribute('data-no-i18n', '');
    world.style.cssText = 'flex:none;border-radius:12px;height:44px;padding:0 12px;';
    const option = (value, text) => world.appendChild(createElement('option', '', { value, textContent: text }));
    option('', localText('不選（和原本同一個世界）'));
    books.forEach(b => option(b.id, b.enabled === false ? b.name + localText('（這本書停用中）') : b.name));
    // 原本選的書被刪掉了也留著這個選項，免得只是改房名就把世界觀清掉（記憶會併回原本的世界）
    const current = chat?.world_book_id || '';
    if (current && !books.some(b => b.id === current)) option(current, localText('（原本選的書已刪除）'));
    world.value = current;

    const label = createElement('div', 'text-sm font-bold', { textContent: '世界觀（從世界書選）' });
    const hint = createElement('div', 'text-sm text-gray-500', { textContent: '選了世界書，這間就自成一個世界：記憶不和其他聊天室互通，那本書也改成只有選它的聊天室會讀。' });
    form.append(name, label, world, hint);
    if (!books.length) form.appendChild(createElement('button', 'text-sm underline room-new-book', { textContent: '還沒有世界書，到「世界書」新增一本', onClick: () => { sheet.close(); Router.navigate('/world-info'); } }));

    const save = createElement('button', 'kakao-send-btn w-full room-save', { textContent: chat ? '儲存' : '建立聊天室' });
    save.style.cssText = 'height:44px;border-radius:12px;';
    save.onclick = async () => {
        save.disabled = true;
        if (chat) {
            await ChatsDB.update(chat.id, { room_name: name.value.trim() || chat.room_name, world_book_id: world.value });
            sheet.close();
            createToast('已儲存');
            onSaved?.();
            return;
        }
        const data = roomData(character, { name: name.value, bookId: world.value }, await ChatsDB.getAll());
        if (!name.value.trim()) data.room_name = localText(data.room_name);
        const room = await ChatsDB.create(data);
        sheet.close();
        createToast('已開新的聊天室');
        Router.navigate('/chat/' + room.id);
    };

    form.appendChild(save);
    const sheet = createKakaoBottomSheet([], { title: chat ? '這間的名稱與世界觀' : '開新的聊天室', customContent: form });
    sheet.open();
}

// 通訊錄點到有好幾間聊天室的角色：挑一間，或再開一間
export function openRoomPicker(character, rooms) {
    const list = createElement('div', 'flex flex-col');
    [...rooms].sort((a, b) => (b.last_updated || 0) - (a.last_updated || 0)).forEach(chat => {
        list.appendChild(createKakaoChatCell(chat, () => { sheet.close(); Router.navigate('/chat/' + chat.id); }));
    });
    const add = createElement('button', 'kakao-send-btn room-add', { textContent: '開新的聊天室', onClick: () => { sheet.close(); openRoomForm({ character }); } });
    add.style.cssText = 'height:44px;border-radius:12px;margin:12px 16px;';
    list.appendChild(add);
    const sheet = createKakaoBottomSheet([], { title: '選聊天室', customContent: list });
    sheet.open();
}
