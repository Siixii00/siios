// AO3、LOFTER 共用的「自訂 NPC」：新增、移除、（AO3）點選配對。資料存在設定庫的 fanfic_npcs，純規則在 fanfic-pairing.js。
import { createElement, createToast } from '../components.js';
import { SettingsDB } from '../db.js';
import { askForm, askConfirm } from './dialogs.js';
import { addNpc, removeNpc } from './fanfic-pairing.js';

const KEY = 'fanfic_npcs';

export async function loadNpcs() {
    const saved = await SettingsDB.get(KEY);
    return Array.isArray(saved) ? saved : [];
}

// 兩個 App 的樣式表各自載入，所以共用的小樣式由這裡塞一次（顏色沿用文字色，淺色深色底都看得到）
function ensureStyle() {
    if (document.getElementById('fnpc-style')) return;
    const s = document.createElement('style');
    s.id = 'fnpc-style';
    s.textContent = `
.fnpc { display: flex; flex-direction: column; gap: 8px; }
.fnpc-add { align-self: flex-start; padding: 8px 14px; border: 1px dashed currentColor; border-radius: 999px; background: transparent; color: inherit; font-size: 13px; cursor: pointer; }
.fnpc-empty { font-size: 13px; opacity: .7; }
.fnpc-item { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border: 1px solid rgba(128,128,128,.35); border-radius: 10px; }
.fnpc-item.selected { border-color: currentColor; box-shadow: 0 0 0 1px currentColor inset; font-weight: 600; }
.fnpc-main { flex: 1; min-width: 0; cursor: default; }
.fnpc-item.pickable .fnpc-main { cursor: pointer; }
.fnpc-main small { display: block; font-size: 12px; font-weight: 400; opacity: .7; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fnpc-del { flex: none; width: 28px; height: 28px; border: none; border-radius: 50%; background: transparent; color: inherit; opacity: .6; cursor: pointer; font-size: 14px; }`;
    document.head.appendChild(s);
}

// 在 container 裡畫出「＋新增 NPC」和已有的 NPC。
// picked：被選到的 id 陣列（要能點選時才傳，連同 onPick(id)）；onChange(list)：新增或移除之後
export async function renderNpcManager(container, { picked = null, onPick = null, onChange = () => {} } = {}) {
    ensureStyle();
    const list = await loadNpcs();
    container.replaceChildren();
    container.classList.add('fnpc');

    const add = createElement('button', 'fnpc-add', { textContent: '＋ 新增自訂 NPC', type: 'button' });
    add.onclick = async () => {
        const v = await askForm({
            title: '新增自訂 NPC',
            hint: '自己捏的虛構角色，只用來寫同人文，不會跟你聊天。',
            fields: [
                { key: 'name', label: '名字', placeholder: '例如：沈硯', required: true },
                { key: 'desc', label: '簡介（外貌、個性、身分，簡單寫就好）', type: 'textarea', placeholder: '例如：冷靜的法醫，嘴硬心軟' }
            ],
            submitLabel: '新增'
        });
        if (!v) return;
        const r = addNpc(await loadNpcs(), v);
        if (r.error) { createToast(r.error); return; }
        await SettingsDB.set(KEY, r.list);
        createToast('已新增「' + r.npc.name + '」');
        await renderNpcManager(container, { picked, onPick, onChange });
        onChange(r.list);
    };
    container.appendChild(add);

    if (!list.length) container.appendChild(createElement('div', 'fnpc-empty', { textContent: '還沒有 NPC，先新增兩位吧。' }));
    for (const n of list) {
        const row = createElement('div', 'fnpc-item' + (onPick ? ' pickable' : '') + (picked?.includes(n.id) ? ' selected' : ''));
        row.dataset.id = n.id;
        const main = createElement('div', 'fnpc-main');
        main.appendChild(createElement('span', '', { textContent: n.name }));
        if (n.desc) main.appendChild(createElement('small', '', { textContent: n.desc }));
        if (onPick) main.onclick = () => onPick(n.id);
        const del = createElement('button', 'fnpc-del', { textContent: '✕', type: 'button', title: '移除這位 NPC' });
        del.onclick = async () => {
            if (!await askConfirm('移除 NPC「' + n.name + '」？已經關注的 CP 不受影響。', { title: '移除 NPC' })) return;
            const next = removeNpc(await loadNpcs(), n.id);
            await SettingsDB.set(KEY, next);
            await renderNpcManager(container, { picked, onPick, onChange });
            onChange(next);
        };
        row.append(main, del);
        container.appendChild(row);
    }
}
