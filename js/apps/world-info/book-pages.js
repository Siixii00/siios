import Router from '../../router.js';
import { createElement, createIcon, createIOSNavBar, createIOSToggle, createToast } from '../../components.js';
import { CharactersDB } from '../../db.js';
import { askForm, askConfirm } from '../../core/dialogs.js';
import { scopeLabel, isRestricted } from '../../core/worldbooks.js';
import { listBooks, getBook, createBook, updateBook, deleteBook, entriesOfBook, looseEntries, moveEntries, bookCounts, TYPE_LABEL } from '../../core/worldbook-store.js';
import { createCharacterPicker } from './character-picker.js';
import { isImportedBook, BOOK_LOCK_NOTE } from '../../core/siiosbook.js';
import { PENDING_KEY } from './import-key.js';

const EDIT_ROUTE = { global: '/global-settings/edit/', forbidden: '/global-forbidden/edit/', theater: '/theater-settings/edit/', keyword: '/keyword-settings/edit/' };
const BTN_STYLE = 'margin:16px 16px 0;width:calc(100% - 32px);padding:12px;border-radius:10px;background:#fff;border:1px solid #ddd;font-size:16px;';

function page(title, backPath, rightActions = []) {
    const container = createElement('div', 'app-container bg-ios-bg');
    container.appendChild(createIOSNavBar({ title, backPath, rightActions }));
    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-24');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.paddingTop = '16px';
    container.appendChild(main);
    return { container, main };
}
const heading = text => createElement('div', 'text-sm text-ios-muted', { textContent: text, style: 'padding:16px 16px 6px;' });
const note = text => createElement('div', 'text-sm text-ios-muted', { textContent: text, style: 'padding:0 16px 10px;line-height:1.5;' });
const result = (container) => ({ element: container, cleanup: null });

// 一個條目的說明行：類型、關鍵字、是否停用
function entryLine(type, entry) {
    const kw = type === 'keyword' && entry.keywords?.length ? ` · 關鍵字：${entry.keywords.slice(0, 4).join('、')}${entry.keywords.length > 4 ? '…' : ''}` : '';
    return `${TYPE_LABEL[type]}${kw}${entry.enabled === false ? ' · 停用' : ''}`;
}

// ───── 書的清單 ─────
async function renderBooks() {
    const { container, main } = page('我的世界書', '/world-info', [{ icon: 'add', onClick: addBook }]);
    const [books, characters, loose, counts] = await Promise.all([listBooks(), CharactersDB.getAll(), looseEntries(), bookCounts()]);

    main.appendChild(note('把條目歸成一本書，就能整本開關，也能只給特定角色用。沒有歸進書的條目照舊：所有角色都會用、一直有效。'));
    if (!books.length) {
        main.appendChild(createElement('div', 'text-center text-ios-muted', { textContent: '還沒有書。按右上角的＋新增一本，或到「匯入世界書」把檔案變成一本書。', style: 'padding:24px 32px;line-height:1.6;' }));
    } else {
        const group = createElement('div', 'ios-grouped-list mx-4');
        for (const book of books) {
            const cell = createElement('div', 'ios-list-cell ios-list-cell-full', { onClick: () => Router.navigate('/worldbook/' + book.id) });
            const body = createElement('div', 'flex-1 min-h-[44px] flex flex-col justify-center');
            body.style.minWidth = '0';
            const sub = createElement('span', 'text-xs text-ios-muted');
            const refresh = () => { sub.textContent = `${counts.get(book.id) || 0} 個條目 · ${scopeLabel(book, characters)}${book.enabled === false ? ' · 已停用' : ''}${isImportedBook(book) ? ' · 🔒 匯入的書' : ''}`; };
            refresh();
            body.append(createElement('span', 'text-base font-semibold', { textContent: book.name }), sub);
            const toggle = createIOSToggle(book.enabled !== false, async on => { book.enabled = on; await updateBook(book.id, { enabled: on }); refresh(); });
            toggle.addEventListener('click', e => e.stopPropagation()); // 開關不要同時點進這本書
            cell.append(body, toggle, createIcon('chevron_right', 'text-ios-muted'));
            group.appendChild(cell);
        }
        main.appendChild(group);
    }
    const foot = note(`不屬於任何書的條目：${loose.length} 個。打開一本書，按「加入現有條目」可以把它們收進去。`);
    foot.style.paddingTop = '12px';
    main.appendChild(foot);
    return result(container);
}

async function addBook() {
    const r = await askForm({ title: '新增世界書', fields: [{ key: 'name', label: '書名', placeholder: '例如：星辰學院', required: true }], submitLabel: '建立' });
    if (!r) return;
    const book = await createBook({ name: r.name });
    Router.navigate('/worldbook/' + book.id);
}

// ───── 一本書 ─────
async function renderBook({ id }) {
    const book = await getBook(id);
    if (!book) { Router.navigate('/worldbooks'); return result(createElement('div')); }
    const { container, main } = page('世界書', '/worldbooks');
    const [characters, items] = await Promise.all([CharactersDB.getAll(), entriesOfBook(id)]);

    const basic = createElement('div', 'ios-grouped-list mx-4');
    const nameCell = createElement('div', 'ios-list-cell ios-list-cell-full');
    nameCell.appendChild(createElement('span', 'flex-1', { textContent: '書名' }));
    const nameInput = createElement('input', 'text-right bg-transparent outline-none text-ios-muted', { type: 'text', value: book.name, placeholder: '輸入書名' });
    nameInput.addEventListener('change', async () => {
        const name = nameInput.value.trim();
        if (!name) { nameInput.value = book.name; return; }
        book.name = name;
        await updateBook(id, { name });
    });
    nameCell.appendChild(nameInput);
    const enabledCell = createElement('div', 'ios-list-cell ios-list-cell-full');
    enabledCell.appendChild(createElement('span', 'flex-1', { textContent: '啟用這本書' }));
    enabledCell.appendChild(createIOSToggle(book.enabled !== false, on => updateBook(id, { enabled: on })));
    basic.append(nameCell, enabledCell);
    main.appendChild(basic);

    // 匯入的書（別人的資源包）：顯示來源與作者，並說明不能匯出或分享
    if (isImportedBook(book)) {
        const s = book.package_source;
        const box = createElement('div', 'mx-4 text-xs', { id: 'book-source-box' });
        box.style.cssText = 'margin-top:12px;padding:10px 12px;border-radius:8px;background:#eef3ff;border:1px solid #9db4ee;color:#1d3a8a;line-height:1.6;';
        box.appendChild(createElement('b', '', { textContent: '🔒 這是匯入的世界書' }));
        const d = new Date(s.imported_at);
        [['來源', 'SIIOS 資源包'], ['作者', s.author || '（沒有註明）'], s.license ? ['授權', s.license] : null, ['版本', String(s.revision)], Number.isFinite(d.getTime()) ? ['匯入時間', `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`] : null]
            .filter(Boolean).forEach(([l, v]) => box.appendChild(createElement('div', '', { textContent: `${l}：${v}` })));
        box.appendChild(createElement('div', '', { textContent: BOOK_LOCK_NOTE })).style.marginTop = '4px';
        // 從書庫取得的書：手動檢查有沒有新版（把金鑰交給「用金鑰導入」頁，它會向書庫取用並比對版本；不會在背景自動檢查）
        if (s.library_key) {
            const upd = createElement('button', 'ios-btn', { textContent: '檢查更新', id: 'book-check-update' });
            upd.style.cssText = 'margin-top:8px;padding:6px 10px;border-radius:8px;background:#fff;border:1px solid #9db4ee;font-size:13px;';
            upd.onclick = () => { try { sessionStorage.setItem(PENDING_KEY, s.library_key); } catch { /* 沒有就請使用者自己貼金鑰 */ } Router.navigate('/import-worldbook-key'); };
            box.appendChild(upd);
        }
        main.appendChild(box);
    }

    main.appendChild(heading('適用角色'));
    const scope = note('');
    const showScope = ids => { scope.textContent = ids.length ? '只有勾選的角色（聊天與各個 App）會用到這本書。' : '沒有勾選＝所有角色都會用到這本書。'; };
    showScope(book.character_ids || []);
    main.appendChild(scope);
    const picker = createCharacterPicker(characters, book.character_ids || [], async ids => { await updateBook(id, { character_ids: ids }); showScope(ids); });
    picker.classList.add('mx-4');
    main.appendChild(picker);

    main.appendChild(heading(`條目（${items.length}）`));
    if (!items.length) {
        main.appendChild(note('這本書還沒有條目。可以到「匯入世界書」或「AI 撰寫世界書」寫進這本書，或把現有的條目收進來。'));
    } else {
        const list = createElement('div', 'ios-grouped-list mx-4');
        for (const { type, entry } of items) {
            const cell = createElement('div', 'ios-list-cell ios-list-cell-full', { onClick: () => Router.navigate(EDIT_ROUTE[type] + entry.id) });
            const body = createElement('div', 'flex-1 min-h-[44px] flex flex-col justify-center');
            body.style.minWidth = '0';
            body.append(createElement('span', 'text-base font-semibold', { textContent: entry.name }), createElement('span', 'text-xs text-ios-muted', { textContent: entryLine(type, entry) }));
            cell.append(body, createIcon('chevron_right', 'text-ios-muted'));
            list.appendChild(cell);
        }
        main.appendChild(list);
    }

    const addBtn = createElement('button', 'ios-btn', { textContent: '加入現有條目' });
    addBtn.style.cssText = BTN_STYLE;
    addBtn.addEventListener('click', () => Router.navigate('/worldbook/' + id + '/add'));
    const delBtn = createElement('button', 'ios-btn', { textContent: '刪除這本書' });
    delBtn.style.cssText = BTN_STYLE + 'color:#d33;';
    delBtn.addEventListener('click', () => removeBook(book, items.length));
    main.append(addBtn, delBtn);
    return result(container);
}

async function removeBook(book, count) {
    let withEntries = false;
    const restricted = isRestricted(book); // 只給特定角色用或已停用的書：保留的條目先停用，免得突然變成所有角色都用得到
    if (count) {
        const r = await askForm({
            title: `刪除「${book.name}」`,
            hint: restricted
                ? `這本書裡有 ${count} 個條目。這本書${book.enabled === false ? '已停用' : '只給特定角色用'}，保留下來的條目會先全部停用，免得突然變成所有角色都用得到；要用再到條目編輯頁打開。`
                : `這本書裡有 ${count} 個條目。保留的條目會變成不屬於任何書，所有角色都會用到。`,
            fields: [{ key: 'mode', label: '書裡的條目', type: 'select', options: [{ value: 'keep', label: restricted ? '保留條目（先全部停用）' : '保留條目（變成一般條目）' }, { value: 'delete', label: '連條目一起刪除（不能復原）' }] }],
            submitLabel: '刪除'
        });
        if (!r) return;
        withEntries = r.mode === 'delete';
    } else if (!await askConfirm(`刪除「${book.name}」？`, { title: '刪除世界書', confirmLabel: '刪除' })) return;
    await deleteBook(book.id, { withEntries, disableEntries: restricted });
    createToast('已刪除', 'success');
    Router.navigate('/worldbooks');
}

// ───── 把現有條目收進一本書 ─────
async function renderAddToBook({ id }) {
    const book = await getBook(id);
    if (!book) { Router.navigate('/worldbooks'); return result(createElement('div')); }
    const { container, main } = page('加入現有條目', '/worldbook/' + id);
    const loose = await looseEntries();
    main.appendChild(note(`選要收進「${book.name}」的條目。這裡只列出還不屬於任何書的條目。`));
    if (!loose.length) {
        main.appendChild(createElement('div', 'text-center text-ios-muted', { textContent: '所有條目都已經在書裡了。', style: 'padding:24px;' }));
        return result(container);
    }

    const picked = new Set();
    const addBtn = createElement('button', 'px-4 py-2 rounded-lg bg-kakao-yellow text-kakao-brown font-medium');
    addBtn.style.cssText = 'margin:16px;width:calc(100% - 32px);padding:12px;font-size:16px;';
    const update = () => { addBtn.textContent = `加入選取的 ${picked.size} 個條目`; addBtn.disabled = picked.size === 0; };
    for (const type of Object.keys(TYPE_LABEL)) {
        const rows = loose.filter(x => x.type === type);
        if (!rows.length) continue;
        main.appendChild(heading(`${TYPE_LABEL[type]}（${rows.length}）`));
        const list = createElement('div', 'ios-grouped-list mx-4');
        for (const { entry } of rows) {
            const cell = createElement('label', 'ios-list-cell ios-list-cell-full');
            cell.style.cssText = 'display:flex;gap:10px;align-items:center;padding:10px 12px;';
            const cb = createElement('input', '', { type: 'checkbox' });
            cb.addEventListener('change', () => { const key = type + ':' + entry.id; if (cb.checked) picked.add(key); else picked.delete(key); update(); });
            const body = createElement('div', 'flex-1');
            body.style.minWidth = '0';
            body.append(createElement('div', 'text-base font-semibold', { textContent: entry.name }), createElement('div', 'text-xs text-ios-muted', { textContent: entryLine(type, entry) }));
            cell.append(cb, body);
            list.appendChild(cell);
        }
        main.appendChild(list);
    }
    update();
    addBtn.addEventListener('click', async () => {
        addBtn.disabled = true;
        try {
            await moveEntries([...picked].map(k => { const [type, ...rest] = k.split(':'); return { type, id: rest.join(':') }; }), id);
            createToast(`已加入 ${picked.size} 個條目`, 'success');
            Router.navigate('/worldbook/' + id);
        } catch (e) {
            createToast('加入失敗：' + e.message);
            addBtn.disabled = false;
        }
    });
    main.appendChild(addBtn);
    return result(container);
}

export default {
    id: 'worldbooks',
    name: 'Worldbooks',
    icon: 'menu_book',
    routes: [
        { path: '/worldbooks', render: renderBooks },
        { path: '/worldbook/:id', render: renderBook },
        { path: '/worldbook/:id/add', render: renderAddToBook }
    ]
};
