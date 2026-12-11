import { createElement } from '../../components.js';

// 勾選角色的清單。characters：全部角色；selected：已選的角色 id（空＝所有角色）。
// 每次勾選都呼叫 onChange(新的 id 陣列)；已被刪掉的角色 id 不會留在結果裡。
export function createCharacterPicker(characters, selected, onChange) {
    const wrap = createElement('div', 'ios-grouped-list');
    if (!characters.length) {
        wrap.appendChild(createElement('div', 'text-sm text-ios-muted', { textContent: '還沒有任何角色，所以這本書會給所有角色用。', style: 'padding:12px;' }));
        return wrap;
    }
    const chosen = new Set(selected);
    for (const c of characters) {
        const cell = createElement('label', 'ios-list-cell ios-list-cell-full');
        cell.style.cssText = 'display:flex;gap:10px;align-items:center;padding:10px 12px;';
        const cb = createElement('input', '', { type: 'checkbox' });
        cb.checked = chosen.has(c.id);
        cb.addEventListener('change', () => {
            if (cb.checked) chosen.add(c.id); else chosen.delete(c.id);
            onChange(characters.filter(x => chosen.has(x.id)).map(x => x.id));
        });
        cell.append(cb, createElement('span', 'text-base flex-1', { textContent: c.name || '未命名' }));
        wrap.appendChild(cell);
    }
    return wrap;
}
