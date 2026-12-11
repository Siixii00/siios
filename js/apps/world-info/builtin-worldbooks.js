import Router from '../../router.js';
import { createElement, createIcon, createIOSNavBar, createToast } from '../../components.js';
import worldbookInstaller from '../../core/worldbook-installer.js';
import { askConfirm } from '../../core/dialogs.js';
import { listBooks, createBook, entriesOfBook, deleteBook } from '../../core/worldbook-store.js';

async function renderBuiltinWorldbooks() {
    const container = createElement('div', 'app-container bg-ios-bg');
    
    const header = createIOSNavBar({
        title: '內建世界書',
        backPath: '/world-info'
    });
    container.appendChild(header);
    
    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-24');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.paddingTop = '16px';
    
    const listContainer = createElement('div', 'px-4');
    
    const loadingState = createElement('div', 'text-center py-12 text-ios-muted');
    loadingState.textContent = '載入中...';
    listContainer.appendChild(loadingState);
    main.appendChild(listContainer);
    container.appendChild(main);
    
    try {
        const worldbooks = await worldbookInstaller.scanWorldbooks();
        listContainer.innerHTML = '';
        
        if (worldbooks.length === 0) {
            const emptyState = createElement('div', 'text-center py-12 text-ios-muted');
            emptyState.textContent = '沒有找到可用的世界書';
            listContainer.appendChild(emptyState);
        } else {
            const group = createElement('div', 'ios-grouped-list');
            
            for (const wb of worldbooks) {
                const cell = createElement('div', 'ios-list-cell ios-list-cell-full');
                
                const content = createElement('div', 'flex-1 min-h-[44px] flex flex-col justify-center');
                content.appendChild(createElement('span', 'text-base font-semibold', { textContent: wb.id }));
                content.appendChild(createElement('span', 'text-sm text-ios-muted', { textContent: '點擊匯入，會建成一本書' }));
                
                cell.appendChild(content);
                cell.appendChild(createIcon('chevron_right', 'text-ios-muted'));
                
                cell.addEventListener('click', async () => {
                    cell.style.pointerEvents = 'none';

                    // 每個內建世界書一本書；重裝時用 source 找回同一本。這次沒放進任何條目的新書不留
                    const source = 'builtin:' + wb.id;
                    let book = null, isNew = false;
                    try {
                        book = (await listBooks()).find(b => b.source === source);
                        if (!book) { book = await createBook({ name: wb.id, source }); isNew = true; }
                        const bookId = book.id;
                        const inBook = n => n > 0 ? `\n已放進書「${book.name}」` : '';
                        const result = await worldbookInstaller.importWorldbookWithPrompt(wb.id, undefined, { bookId });

                        if (result.needPrompt) {
                            const confirmed = await askConfirm(`發現 ${result.duplicates.length} 個同名條目已存在，要覆蓋這些條目嗎？`, { title: '同名條目', confirmLabel: '覆蓋', cancelLabel: '跳過重複' });

                            if (confirmed) {
                                const importResult = await worldbookInstaller.importWorldbook(wb.id, 'overwrite', { bookId });
                                createToast(`匯入完成\n覆蓋: ${importResult.imported} 個條目\n跳過: ${importResult.skipped} 個條目${inBook(importResult.imported)}`);
                            } else {
                                const importResult = await worldbookInstaller.importWorldbook(wb.id, 'skip', { bookId });
                                createToast(`匯入完成\n新增: ${importResult.imported} 個條目\n跳過: ${importResult.skipped} 個重複條目${inBook(importResult.imported)}`);
                            }
                        } else {
                            createToast(`匯入完成\n新增: ${result.imported} 個條目${inBook(result.imported)}`);
                        }
                    } catch (err) {
                        createToast('匯入失敗: ' + err.message);
                    }
                    try {
                        if (isNew && !(await entriesOfBook(book.id)).length) await deleteBook(book.id);
                    } catch (err) { /* 清不掉空書也沒關係，使用者可以在「我的世界書」刪 */ }

                    cell.style.pointerEvents = '';
                });
                
                group.appendChild(cell);
            }
            
            listContainer.appendChild(group);
        }
    } catch (err) {
        listContainer.innerHTML = '';
        const errorState = createElement('div', 'text-center py-12 text-ios-danger');
        errorState.textContent = '載入失敗: ' + err.message;
        listContainer.appendChild(errorState);
    }
    
    return { element: container, cleanup: null };
}

export default {
    id: 'builtin-worldbooks',
    name: 'Builtin Worldbooks',
    icon: 'auto_stories',
    routes: [
        { path: '/builtin-worldbooks', render: renderBuiltinWorldbooks }
    ]
};