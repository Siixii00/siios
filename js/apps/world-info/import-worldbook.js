import Router from '../../router.js';
import { createElement, createIOSNavBar, createToast } from '../../components.js';
import worldbookInstaller from '../../core/worldbook-installer.js';
import { parseWorldbookText, decodeText, EXAMPLE_TEXT } from '../../core/worldbook-parser.js';
import { createAiSection } from './ai-worldbook.js';

const TARGET_LABEL = { global: '全域', keyword: '關鍵字', theater: '劇場' };
const PRIORITY_LABEL = { front: '前置', middle: '中置', back: '後置' };
const FIELD_STYLE = 'width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;box-sizing:border-box;font-size:15px;background:#fff;';

// 匯入世界書與「請 AI 撰寫」共用同一套預覽與匯入：ai=true 時上半部換成 AI 撰寫的教學與表單
async function renderImportWorldbook({ ai = false } = {}) {
    const container = createElement('div', 'app-container bg-ios-bg');
    container.appendChild(createIOSNavBar({ title: ai ? 'AI 撰寫世界書' : '匯入世界書', backPath: '/world-info' }));

    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-24');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.padding = '16px';
    container.appendChild(main);

    let entries = []; // 已解析、可勾選的條目：{ ...entry, checked }

    main.appendChild(createElement('div', 'text-sm text-ios-muted', {
        textContent: ai
            ? '描述你的世界，請 AI 幫你寫成世界書條目。寫好的會先放在預覽，你檢查、取消不要的之後才會匯入。'
            : '支援 JSON（SIIOS 世界書、SillyTavern 等 Lorebook、條目陣列）、TXT／Markdown，或直接貼上文字。純文字會依「# 標題」分成多個條目；標題下方第一行寫「關鍵字：甲, 乙」會變成關鍵字觸發條目，沒有標題就整段當一個條目。'
    }));

    // ── 選檔 ──
    // 不設 accept：iOS／安卓的檔案選擇器不認得 .md，設了副檔名篩選反而會把 .md 檔反灰、點不了
    const fileInput = createElement('input', '', { type: 'file' });
    fileInput.multiple = true;
    fileInput.style.cssText = 'display:none';
    const pickBtn = createElement('button', 'ios-btn', { textContent: '選擇檔案（可多選）' });
    pickBtn.style.cssText = 'margin-top:12px;padding:10px 14px;border-radius:8px;background:#fff;border:1px solid #ddd;font-size:15px;';
    pickBtn.addEventListener('click', () => fileInput.click());
    if (!ai) main.append(fileInput, pickBtn);

    // ── 貼上 ──
    const nameInput = createElement('input', 'ios-input', { type: 'text', placeholder: '條目名稱（選填；貼上的文字沒有標題時使用）' });
    nameInput.style.cssText = FIELD_STYLE + 'margin-top:16px;';
    const pasteArea = createElement('textarea', 'ios-input', { placeholder: '或在這裡貼上、直接寫世界書內容（JSON 或純文字）' });
    pasteArea.rows = 8;
    pasteArea.style.cssText = FIELD_STYLE + 'margin-top:8px;resize:vertical;';
    const BTN_STYLE = 'margin-top:8px;padding:10px 14px;border-radius:8px;background:#fff;border:1px solid #ddd;font-size:15px;';
    const parseBtn = createElement('button', 'ios-btn', { textContent: '解析貼上的內容' });
    parseBtn.style.cssText = BTN_STYLE;
    const exampleBtn = createElement('button', 'ios-btn', { textContent: '插入範例格式' });
    exampleBtn.style.cssText = BTN_STYLE + 'margin-left:8px;';
    exampleBtn.addEventListener('click', () => { pasteArea.value = pasteArea.value.trim() ? pasteArea.value.trimEnd() + '\n\n' + EXAMPLE_TEXT : EXAMPLE_TEXT; pasteArea.focus(); });
    const formatHint = createElement('div', 'text-xs text-ios-muted', {
        textContent: '自己寫：每個條目用「# 標題」開頭；標題下一行寫「關鍵字：甲, 乙」，聊天出現關鍵字才會帶入；不寫關鍵字就是每次聊天都帶入。'
    });
    formatHint.style.marginTop = '6px';
    const otherLink = createElement('button', 'ios-btn', { textContent: ai ? '已經有檔案或文字？改到「匯入世界書」→' : '沒有現成的世界書？讓 AI 幫你寫 →' });
    otherLink.style.cssText = 'margin-top:16px;padding:6px 0;color:#b45309;font-size:14px;';
    otherLink.addEventListener('click', () => Router.navigate(ai ? '/import-worldbook' : '/ai-worldbook'));
    if (!ai) main.append(nameInput, pasteArea, formatHint, parseBtn, exampleBtn);

    // ── 預覽與匯入 ──
    const preview = createElement('div', '');
    preview.style.marginTop = '20px';
    if (ai) {
        main.appendChild(createAiSection({
            existingNames: () => entries.map(e => e.name),
            onResult: text => {
                const r = addParsed(text, 'AI 撰寫');
                const msgs = [...r.warnings];
                if (r.format === '純文字（單一條目）') msgs.push('AI 沒有照格式分成多個條目，整段被當成一個條目。可以取消勾選，改簡介後再按一次。');
                renderPreview(msgs);
                preview.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
                return r.entries.length;
            }
        }));
    }
    if (ai) main.append(preview, otherLink); else main.append(otherLink, preview); // 匯入頁：連結在輸入區下面；AI 頁：連結在整頁最底

    function addParsed(text, fileName) {
        const r = parseWorldbookText(text, { fileName });
        r.entries.forEach(e => entries.push({ ...e, checked: true, source: fileName || '貼上' }));
        return r;
    }

    function renderPreview(messages = []) {
        preview.innerHTML = '';
        messages.forEach(m => preview.appendChild(createElement('div', 'text-sm', { textContent: m, style: 'color:#b45309;margin-bottom:6px;' })));
        if (!entries.length) return;

        const head = createElement('div', 'text-base font-semibold', { textContent: `找到 ${entries.length} 個條目` });
        preview.appendChild(head);

        const placeSel = createElement('select', 'ios-input');
        [['auto', '放置位置：依內容自動判斷'], ['global', '全部放到：全域設定'], ['keyword', '全部放到：關鍵字設定'], ['theater', '全部放到：劇場設定']]
            .forEach(([v, l]) => placeSel.appendChild(createElement('option', '', { value: v, textContent: l })));
        placeSel.style.cssText = FIELD_STYLE + 'margin-top:8px;';
        const dupSel = createElement('select', 'ios-input');
        [['skip', '遇到同名條目：略過'], ['overwrite', '遇到同名條目：覆蓋']].forEach(([v, l]) => dupSel.appendChild(createElement('option', '', { value: v, textContent: l })));
        dupSel.style.cssText = FIELD_STYLE + 'margin-top:8px;';
        preview.append(placeSel, dupSel);

        const list = createElement('div', 'ios-grouped-list');
        list.style.marginTop = '12px';
        const refreshTags = [];
        entries.forEach(e => {
            const cell = createElement('label', 'ios-list-cell ios-list-cell-full');
            cell.style.cssText = 'display:flex;gap:10px;align-items:flex-start;padding:10px 12px;';
            const cb = createElement('input', '', { type: 'checkbox' });
            cb.checked = e.checked;
            cb.addEventListener('change', () => { e.checked = cb.checked; updateButton(); });
            const body = createElement('div', 'flex-1');
            body.style.minWidth = '0';
            body.appendChild(createElement('div', 'text-base font-semibold', { textContent: e.name }));
            const tag = createElement('div', 'text-xs text-ios-muted');
            refreshTags.push(() => {
                const t = placeSel.value === 'auto' ? e.target : placeSel.value;
                const kw = t === 'keyword' && e.keywords.length ? ` · 關鍵字：${e.keywords.slice(0, 6).join('、')}${e.keywords.length > 6 ? '…' : ''}` : '';
                tag.textContent = `${TARGET_LABEL[t]} · ${PRIORITY_LABEL[e.priority]}${kw} · ${e.content.length} 字${e.enabled ? '' : ' · 停用'} · 來源：${e.source}`;
            });
            body.appendChild(tag);
            // 內容預設只顯示一行，點一下展開全文（AI 寫的條目匯入前要能讀完）；preventDefault 避免點內容時勾選框跟著切換
            const short = e.content.slice(0, 60).replace(/\s+/g, ' ') + (e.content.length > 60 ? '…' : '');
            const text = createElement('div', 'text-sm text-ios-muted', { textContent: short, style: 'overflow:hidden;white-space:nowrap;text-overflow:ellipsis;' });
            text.addEventListener('click', ev => {
                ev.preventDefault();
                const open = text.dataset.open !== '1';
                text.dataset.open = open ? '1' : '';
                text.textContent = open ? e.content : short;
                text.style.whiteSpace = open ? 'pre-wrap' : 'nowrap';
                text.style.textOverflow = open ? 'clip' : 'ellipsis';
            });
            body.appendChild(text);
            cell.append(cb, body);
            list.appendChild(cell);
        });
        preview.appendChild(list);
        placeSel.addEventListener('change', () => refreshTags.forEach(f => f()));
        refreshTags.forEach(f => f());

        const importBtn = createElement('button', 'px-4 py-2 rounded-lg bg-kakao-yellow text-kakao-brown font-medium');
        importBtn.style.cssText = 'margin-top:16px;width:100%;padding:12px;font-size:16px;';
        const clearBtn = createElement('button', 'ios-btn', { textContent: '清除全部重來' });
        clearBtn.style.cssText = 'margin-top:8px;width:100%;padding:10px;color:#666;';
        function updateButton() {
            const n = entries.filter(e => e.checked).length;
            importBtn.textContent = `匯入選取的 ${n} 個條目`;
            importBtn.disabled = n === 0;
        }
        updateButton();
        clearBtn.addEventListener('click', () => { entries = []; renderPreview(); });
        importBtn.addEventListener('click', async () => {
            importBtn.disabled = true;
            try {
                const chosen = entries.filter(e => e.checked).map(e => (placeSel.value === 'auto' ? e : { ...e, target: placeSel.value }));
                const r = await worldbookInstaller.importEntries(chosen, dupSel.value);
                createToast(`匯入完成：新增 ${r.created}、覆蓋 ${r.overwritten}、略過 ${r.skipped}`);
                entries = [];
                pasteArea.value = '';
                renderPreview([`上次匯入：新增 ${r.created}、覆蓋 ${r.overwritten}、略過重複 ${r.skipped}。可以到「全局設定／關鍵字設定／劇場設定」查看。`]);
            } catch (err) {
                createToast('匯入失敗：' + err.message);
                importBtn.disabled = false;
            }
        });
        preview.append(importBtn, clearBtn);
    }

    fileInput.addEventListener('change', async () => {
        const messages = [];
        for (const file of Array.from(fileInput.files || [])) {
            try {
                const { text, encoding } = decodeText(await file.arrayBuffer());
                if (encoding === '二進位') { messages.push(`${file.name}：不是文字檔（要 .txt、.md 或 .json）`); continue; }
                if (encoding === 'Big5' || encoding === 'GBK') messages.push(`${file.name}：不是 UTF-8 檔案，已猜測是 ${encoding} 來讀；如果預覽有亂碼，請另存成 UTF-8，或直接把內容貼在下面`);
                const r = addParsed(text, file.name);
                r.warnings.forEach(w => messages.push(`${file.name}：${w}`));
            } catch (e) {
                messages.push(`${file.name}：讀取失敗（${e.message}）`);
            }
        }
        fileInput.value = '';
        renderPreview(messages);
    });

    parseBtn.addEventListener('click', () => {
        const r = addParsed(pasteArea.value, nameInput.value.trim());
        renderPreview(r.warnings);
    });

    return { element: container, cleanup: null };
}

export default {
    id: 'import-worldbook',
    name: 'Import Worldbook',
    icon: 'upload_file',
    routes: [
        { path: '/import-worldbook', render: renderImportWorldbook },
        { path: '/ai-worldbook', render: () => renderImportWorldbook({ ai: true }) }
    ]
};
