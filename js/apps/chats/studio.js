// 聊天裝扮：做氣泡、背景、標題列，從圖片取色、寫自己的 CSS，存起來套用或用分享碼給別人。
// 規則與 CSS 檢查在 core/chat-skin.js，套用到聊天室在 core/chat-skin-store.js。
import Router from '../../router.js';
import { createElement, createToast, createKakaoBottomSheet } from '../../components.js';
import { ChatsDB, SettingsDB } from '../../db.js';
import { askConfirm } from '../../core/dialogs.js';
import { normalizeSkin, checkSkinCss, skinCss, encodeShare, decodeShare, SKIN_COLORS } from '../../core/chat-skin.js';
import { listSkins, saveSkin, deleteSkin, getActiveSkinId, setActiveSkin, skinForChat, addLibrarySkins } from '../../core/chat-skin-store.js';
import { decryptPackage, assessPackageRisk, contentFingerprint } from '../../core/siiosbook.js';
import { fetchPackage, fetchBlocklist } from '../../core/library-client.js';
import { DEFAULT_LIBRARY_URL, LIBRARY_URL_KEY, normalizeLibraryUrl } from '../../core/library-config.js';
import { paletteFromPixels, skinColors, VARIANTS } from '../../core/image-palette.js';
import { loadImage, pixelsOf, imageTone, pickImageFile } from '../../core/image-tools.js';
import { fileToDataUrl } from '../../core/appearance-media.js';
import { userFontName, ensureUserFont } from '../../core/user-font.js';
import { localText } from '../../core/i18n.js';
import { openTileMaker } from '../appearance/tile-maker.js';
import { THEMES } from './chat-settings.js';

const COLOR_LABELS = { chatBg: '聊天室底色', leftBg: '對方氣泡', leftText: '對方的字', rightBg: '我的氣泡', rightText: '我的字', headerBg: '上下兩條', headerText: '標題的字', inputBg: '打字框', inputText: '打字的字' };
const CLASS_HELP = [['.kakao-chat-bg', '整個聊天室'], ['.kakao-header', '上面那條'], ['.kakao-bubble-left', '對方氣泡'], ['.kakao-bubble-right', '我的氣泡'], ['.kakao-bubble-text', '氣泡裡的字'], ['.kakao-message-row', '一整則訊息'], ['.kakao-message-avatar', '頭像'], ['.kakao-message-name', '名字'], ['.kakao-date-divider', '日期'], ['.kakao-chat-input-area', '下面那條'], ['.kakao-chat-textarea', '打字框'], ['.kakao-send-btn', '傳送鈕']];
const SNIPPETS = [
    ['漸層氣泡', '.kakao-bubble-right {\n  background: linear-gradient(135deg, #ffd1e3, #c9b6ff) !important;\n}\n.kakao-bubble-right::after {\n  display: none;\n}'],
    ['手帳虛線框', '.kakao-bubble-left, .kakao-bubble-right {\n  border: 2px dashed #c08497;\n  box-shadow: none;\n}'],
    ['毛玻璃', '.kakao-bubble-left {\n  background: rgba(255, 255, 255, 0.55) !important;\n  backdrop-filter: blur(8px);\n  -webkit-backdrop-filter: blur(8px);\n}'],
    ['貼紙裝飾', '.kakao-bubble-left::before {\n  content: "🎀";\n  position: absolute;\n  top: -12px;\n  left: -6px;\n}'],
    ['訊息彈出來', '@keyframes sx-pop {\n  from { transform: scale(0.8); opacity: 0; }\n  to { transform: scale(1); opacity: 1; }\n}\n.kakao-message-row {\n  animation: sx-pop 0.25s ease-out;\n}'],
    ['圓圓打字框', '.kakao-chat-textarea {\n  border-radius: 24px;\n  border: 2px solid #f3c6d3;\n}']
];
const AVATAR = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="%23d9d5cf"/><circle cx="20" cy="16" r="7" fill="%23fff"/><path d="M6 40c2-11 26-11 28 0z" fill="%23fff"/></svg>';

const PAGE_CSS = `
.sx-studio main { padding: 0 16px 48px; }
.sx-studio .st-stage { position: sticky; top: 0; z-index: 5; background: #fff; margin: 0 -16px; padding: 8px 16px; }
.sx-studio .st-dots { margin-top: 8px; }
.sx-studio .sx-skin-preview { border-radius: 16px; overflow: hidden; border: 1px solid #e5e7eb; transform: translateZ(0); isolation: isolate; }
.sx-studio .sx-skin-preview .kakao-header { position: relative !important; height: 44px; padding: 0 8px; }
.sx-studio .sx-skin-preview .kakao-header h1 { font-size: 16px; line-height: 44px; }
.sx-studio .sx-skin-preview .st-msgs { padding: 14px 10px 8px; display: flex; flex-direction: column; gap: 8px; }
.sx-studio .sx-skin-preview .kakao-chat-input-area { position: relative; height: auto; padding: 6px 8px; }
.sx-studio .sx-skin-preview .kakao-chat-textarea { height: 34px; min-height: 34px; padding-top: 7px; }
.sx-studio h2 { font-size: 13px; color: #8e8e93; margin: 20px 0 8px; }
.sx-studio .st-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.sx-studio .st-btn { padding: 9px 14px; border-radius: 10px; background: #f3f4f6; color: #374151; font-size: 13px; border: 0; }
.sx-studio .st-btn.on { background: #1c1c1e; color: #fff; }
.sx-studio .st-colors { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.sx-studio .st-color { display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 12px; color: #4b5563; }
.sx-studio .st-color input { width: 100%; height: 34px; border: 2px solid #1c1c1e; border-radius: 8px; padding: 2px; background: #fff; }
.sx-studio .st-color.unset input { border: 2px dashed #cbd5e1; opacity: .7; }
.sx-studio .st-dot { width: 26px; height: 26px; border-radius: 50%; border: 1px solid rgba(0,0,0,.15); }
.sx-studio textarea.st-css { width: 100%; min-height: 150px; font: 12px/1.5 ui-monospace, Consolas, monospace; border: 1px solid #d1d5db; border-radius: 10px; padding: 10px; }
.sx-studio input.st-name { width: 100%; border: 1px solid #d1d5db; border-radius: 10px; padding: 10px; font-size: 14px; }
.sx-studio .st-hint { font-size: 12px; color: #9ca3af; line-height: 1.6; margin-top: 6px; }
.sx-studio .st-err { font-size: 12px; color: #dc2626; margin-top: 6px; }
.sx-studio .st-card { border: 1px solid #e5e7eb; border-radius: 12px; padding: 10px; margin-bottom: 8px; }`;

const el = (tag, className, attrs) => createElement(tag, className, attrs);
const libraryUrl = async () => normalizeLibraryUrl((await SettingsDB.get(LIBRARY_URL_KEY)) || DEFAULT_LIBRARY_URL);
const button = (text, onClick, className = 'st-btn') => el('button', className, { textContent: text, onClick, type: 'button' });

async function themeVars() {
    const id = await SettingsDB.get('appearance_theme');
    const custom = id === 'custom' ? await SettingsDB.get('chat_custom_theme') : null;
    return { ...THEMES[0].vars, ...(custom || THEMES.find(t => t.id === id)?.vars) };
}

async function renderStudio(params) {
    const chatId = params?.id || null;
    const chat = chatId ? await ChatsDB.getById(chatId) : null;
    const theme = await themeVars();
    const activeId = await getActiveSkinId();
    const current = chat ? await skinForChat(chat) : (await listSkins()).find(s => s.id === activeId);
    let draft = normalizeSkin(current || {});
    let palette = [], variant = 0;
    const fontName = await userFontName();
    if (fontName) await ensureUserFont();

    const container = el('div', 'app-container sx-studio');
    container.appendChild(el('style', '', { textContent: PAGE_CSS }));

    const header = el('header', 'sticky top-0 z-50 bg-white');
    header.style.paddingTop = 'var(--sx-top)';
    const bar = el('div', 'flex items-center h-14 px-3 gap-2');
    bar.appendChild(button('‹ 返回', () => Router.back(), 'text-sm'));
    bar.appendChild(el('h1', 'text-lg font-bold', { textContent: '聊天裝扮' }));
    header.appendChild(bar);
    container.appendChild(header);

    const main = el('main', 'flex-1 overflow-y-auto hide-scrollbar');
    container.appendChild(main);

    // ───── 預覽 ─────
    const stage = el('div', 'st-stage');
    const preview = el('div', 'sx-skin-preview kakao-chat-bg');
    const baseStyle = el('style');
    baseStyle.textContent = `.sx-skin-preview { --kakao-chat-bg: ${theme.chatBg}; --kakao-bubble-left-bg: ${theme.bubbleLeftBg}; --kakao-bubble-left-text: ${theme.bubbleLeftText}; --kakao-bubble-right-bg: ${theme.bubbleRightBg}; --kakao-bubble-right-text: ${theme.bubbleRightText}; --kakao-input-bg: ${theme.inputBg}; --kakao-input-text: ${theme.inputText}; }`;
    const skinStyle = el('style');
    const fakeHeader = el('header', 'kakao-header');
    fakeHeader.appendChild(el('button', '', { textContent: '‹ 返回', type: 'button', style: 'color:#141413;background:transparent;border:0;font-size:15px' }));
    const sampleName = chat?.character_name || localText('角色'); // 聊天室的名字與氣泡不會被自動翻譯，示範字要自己翻
    fakeHeader.appendChild(el('h1', '', { textContent: sampleName }));
    fakeHeader.appendChild(el('button', '', { textContent: '≡', type: 'button', style: 'color:#141413;background:transparent;border:0;font-size:18px' }));
    const msgs = el('div', 'st-msgs');
    const bubble = (role, text) => {
        const row = el('div', `kakao-message-row ${role}`);
        const content = el('div', 'kakao-message-content');
        if (role === 'ai') {
            row.appendChild(el('img', 'kakao-message-avatar', { src: chat?.character_avatar || AVATAR, alt: '' }));
            content.appendChild(el('span', 'kakao-message-name has-name', { textContent: sampleName }));
        }
        const b = el('div', role === 'ai' ? 'kakao-bubble-left' : 'kakao-bubble-right');
        b.appendChild(el('span', 'kakao-bubble-text', { textContent: text }));
        content.appendChild(b);
        row.appendChild(content);
        return row;
    };
    msgs.append(bubble('ai', localText('今天過得怎麼樣？')), bubble('user', localText('還不錯，剛換了新氣泡！')));
    const inputArea = el('div', 'kakao-chat-input-area');
    const wrapper = el('div', 'kakao-chat-input-wrapper');
    wrapper.appendChild(el('textarea', 'kakao-chat-textarea', { rows: 1, placeholder: '輸入訊息', readonly: 'readonly' }));
    wrapper.appendChild(el('button', 'kakao-send-btn', { textContent: '傳送', type: 'button' }));
    inputArea.appendChild(wrapper);
    preview.append(baseStyle, skinStyle, fakeHeader, msgs, inputArea);
    stage.appendChild(preview);
    main.appendChild(stage);

    const paint = () => {
        skinStyle.textContent = skinCss(draft, '.sx-skin-preview');
        const own = draft.bgImage || SKIN_COLORS.some(k => draft[k]);
        preview.classList.toggle('sx-keep', !!own);
    };

    const section = title => {
        main.appendChild(el('h2', '', { textContent: title }));
        const box = el('div');
        main.appendChild(box);
        return box;
    };
    const hint = (box, text) => box.appendChild(el('p', 'st-hint', { textContent: text }));

    // ───── 從圖片取色 ─────
    const colorFrom = section('從圖片取色');
    const colorRow = el('div', 'st-row');
    const dots = el('div', 'st-row st-dots');
    const applyPalette = () => { draft = { ...draft, ...skinColors(palette, variant) }; refresh(); };
    let paletteImage = '';
    const useAsBg = button('把這張圖當背景', async () => {
        const img = await loadImage(paletteImage);
        draft = { ...draft, bgImage: paletteImage, bgTile: false, bgTone: imageTone(img) };
        refresh();
    });
    const another = button('換一種配法', () => { variant = (variant + 1) % VARIANTS; applyPalette(); });
    colorRow.appendChild(button('選一張圖', async () => {
        const file = await pickImageFile();
        if (!file) return;
        try {
            paletteImage = await fileToDataUrl(file);
            palette = paletteFromPixels(pixelsOf(await loadImage(paletteImage)));
            variant = 0;
            dots.replaceChildren(...palette.map(c => el('span', 'st-dot sx-keep', { style: `background:${c}` })));
            another.hidden = useAsBg.hidden = false;
            applyPalette();
        } catch (e) { createToast(e.message || '讀取圖片失敗', 'error'); }
    }));
    another.hidden = useAsBg.hidden = true;
    colorRow.append(another, useAsBg);
    colorFrom.append(colorRow, dots);
    hint(colorFrom, '選一張喜歡的圖，自動配出看得清楚的氣泡顏色（柔和、鮮明、夜晚三種）。只在你的裝置上處理，不花 token。');

    // ───── 顏色 ─────
    const colorsBox = section('顏色（虛線框＝跟著聊天主題）');
    const grid = el('div', 'st-colors');
    const fallback = { chatBg: theme.chatBg, leftBg: theme.bubbleLeftBg, leftText: theme.bubbleLeftText, rightBg: theme.bubbleRightBg, rightText: theme.bubbleRightText, headerBg: '#f9f9f9', headerText: '#141413', inputBg: theme.inputBg, inputText: theme.inputText };
    const colorInputs = SKIN_COLORS.map(key => {
        const label = el('label', 'st-color');
        const input = el('input', 'sx-keep', { type: 'color' });
        input.oninput = () => { draft[key] = input.value; refresh(); };
        label.append(input, el('span', '', { textContent: COLOR_LABELS[key] }));
        grid.appendChild(label);
        return { key, input, label };
    });
    colorsBox.appendChild(grid);
    const clearRow = el('div', 'st-row', { style: 'margin-top:8px' });
    clearRow.appendChild(button('顏色全部跟聊天主題', () => { for (const k of SKIN_COLORS) draft[k] = ''; refresh(); }));
    colorsBox.appendChild(clearRow);

    // ───── 氣泡外型 ─────
    const shape = section('氣泡外型');
    const segments = [];
    const segment = (box, title, key, options) => {
        const row = el('div', 'st-row', { style: 'margin-bottom:8px' });
        row.appendChild(el('span', 'text-sm', { textContent: title, style: 'width:3.5em' }));
        const buttons = options.map(([value, text]) => {
            const b = button(text, () => { draft[key] = value; refresh(); });
            row.appendChild(b);
            return [value, b];
        });
        segments.push({ key, buttons });
        box.appendChild(row);
    };
    const range = (box, title, max, read, write) => {
        const row = el('label', 'st-row', { style: 'margin-bottom:8px' });
        row.appendChild(el('span', 'text-sm', { textContent: title, style: 'width:3.5em' }));
        const input = el('input', 'flex-1', { type: 'range', min: 0, max, step: 1 });
        input.oninput = () => { write(Number(input.value)); refresh(); };
        row.appendChild(input);
        box.appendChild(row);
        return () => { input.value = read(); };
    };
    const syncRadius = range(shape, '圓角', 28, () => draft.radius ?? 14, v => { draft.radius = v; });
    segment(shape, '尾巴', 'tail', [['', '預設'], ['tri', '尖角'], ['corner', '小直角'], ['none', '沒有']]);
    const syncBorder = range(shape, '框線', 4, () => draft.borderWidth, v => { draft.borderWidth = v; });
    const borderRow = el('label', 'st-row', { style: 'margin-bottom:8px' });
    borderRow.appendChild(el('span', 'text-sm', { textContent: '框色', style: 'width:3.5em' }));
    const borderColor = el('input', 'sx-keep', { type: 'color' });
    borderColor.oninput = () => { draft.borderColor = borderColor.value; if (!draft.borderWidth) draft.borderWidth = 2; refresh(); };
    borderRow.appendChild(borderColor);
    shape.appendChild(borderRow);
    segment(shape, '陰影', 'shadow', [['', '預設'], ['none', '沒有'], ['soft', '柔和'], ['pop', '貼紙感']]);
    segment(shape, '頭像', 'avatar', [['', '預設'], ['circle', '圓'], ['rounded', '圓角'], ['square', '方'], ['hide', '不顯示']]);

    // ───── 背景 ─────
    const bg = section('聊天室背景');
    const bgRow = el('div', 'st-row');
    bgRow.appendChild(button('上傳背景圖', async () => {
        const file = await pickImageFile();
        if (!file) return;
        try {
            const url = await fileToDataUrl(file);
            draft = { ...draft, bgImage: url, bgTile: false, bgTone: imageTone(await loadImage(url)) };
            refresh();
        } catch (e) { createToast(e.message || '讀取圖片失敗', 'error'); }
    }));
    bgRow.appendChild(button('Q 版拼貼背景', () => openTileMaker({
        title: 'Q 版拼貼背景',
        doneLabel: '放到聊天背景',
        onDone: (url, tone) => { draft = { ...draft, bgImage: url, bgTile: false, bgTone: tone }; refresh(); }
    })));
    const tileButton = button('重複鋪滿', () => { draft.bgTile = !draft.bgTile; refresh(); });
    const removeBg = button('移除背景圖', () => { draft = { ...draft, bgImage: '', bgTile: false, bgTone: '' }; refresh(); });
    bgRow.append(tileButton, removeBg);
    bg.appendChild(bgRow);

    // ───── 字體 ─────
    const fontBox = section('字體');
    let fontButton = null;
    if (fontName) {
        fontButton = button('聊天室用我上傳的字體', () => { draft.myFont = !draft.myFont; refresh(); });
        fontBox.appendChild(fontButton);
    } else {
        fontBox.appendChild(button('到外觀設定上傳字體', () => Router.navigate('/appearance')));
    }

    // ───── CSS ─────
    const cssBox = section('自己寫 CSS（只會作用在聊天室）');
    const area = el('textarea', 'st-css', { placeholder: '.kakao-bubble-left {\n  ...\n}', spellcheck: 'false' });
    const error = el('div', 'st-err');
    let timer = null;
    area.oninput = () => { draft.css = area.value; clearTimeout(timer); timer = setTimeout(refresh, 300); };
    const snippetRow = el('div', 'st-row', { style: 'margin-bottom:8px' });
    for (const [name, code] of SNIPPETS) {
        snippetRow.appendChild(button('＋' + name, () => { draft.css = (draft.css.trim() ? draft.css.trim() + '\n\n' : '') + code; area.value = draft.css; refresh(); }));
    }
    cssBox.append(snippetRow, area, error);
    const help = el('p', 'st-hint');
    for (const [name, text] of CLASS_HELP) {
        help.appendChild(el('code', '', { textContent: name }));
        help.appendChild(el('span', '', { textContent: text }));
        help.appendChild(document.createTextNode('　'));
    }
    cssBox.appendChild(help);
    hint(cssBox, '自己用可以放 data: 圖片（分享給別人時不能帶圖）；不能放網址和 @import。想改整個 App 的樣子，請到「外觀」的自訂 CSS。');

    // ───── 儲存 ─────
    const saveBox = section('存起來');
    const nameInput = el('input', 'st-name', { type: 'text', maxlength: 30, placeholder: '幫這套取個名字，例如：草莓牛奶' });
    nameInput.oninput = () => { draft.name = nameInput.value; };
    saveBox.appendChild(nameInput);
    const saveRow = el('div', 'st-row', { style: 'margin-top:8px' });
    const save = async (apply, asNew = false) => {
        const checked = checkSkinCss(draft.css, { untrusted: draft.source !== 'own' });
        if (!checked.ok) return createToast('CSS 有問題：' + checked.error, 'error');
        try {
            draft = await saveSkin({ ...draft, id: asNew ? '' : draft.id, name: draft.name.trim() || '我的裝扮' });
            await apply(draft.id);
            refresh();
        } catch (e) { createToast(e.message || '儲存失敗', 'error'); }
    };
    const useEverywhere = async id => {
        await setActiveSkin(id);
        if (chat) await ChatsDB.update(chatId, { skin_id: null });
        if (chat) chat.skin_id = null;
        createToast('已套用到全部聊天室');
    };
    const useHere = async id => {
        await ChatsDB.update(chatId, { skin_id: id });
        chat.skin_id = id;
        createToast('已套用到這個聊天室');
    };
    saveRow.appendChild(button('儲存並套用到全部聊天室', () => save(useEverywhere), 'st-btn on'));
    if (chat) saveRow.appendChild(button('只套用到這個聊天室', () => save(useHere), 'st-btn on'));
    const saveNew = button('另存一套新的', () => save(async () => createToast('已另存，按「套用」才會生效'), true));
    saveRow.appendChild(saveNew);
    saveBox.appendChild(saveRow);

    // ───── 我的裝扮 ─────
    const mine = section('我的裝扮');
    const list = el('div');
    mine.appendChild(list);
    const listRow = el('div', 'st-row');
    listRow.appendChild(button('貼上分享碼', openImport));
    listRow.appendChild(button('用金鑰取得（書庫）', openLibrary));
    listRow.appendChild(button('全部聊天室停用裝扮', async () => { await setActiveSkin(null); createToast('已停用'); renderList(); }));
    if (chat) listRow.appendChild(button('這個聊天室不套用', async () => { await ChatsDB.update(chatId, { skin_id: 'none' }); chat.skin_id = 'none'; createToast('這個聊天室用原本的樣子'); renderList(); }));
    mine.appendChild(listRow);

    async function renderList() {
        const skins = await listSkins();
        const active = await getActiveSkinId();
        list.replaceChildren();
        if (!skins.length) hint(list, '還沒有存過。調好上面的設定，按儲存。');
        for (const skin of skins) {
            const card = el('div', 'st-card');
            const title = el('div', 'st-row');
            const skinName = el('strong', 'text-sm', { textContent: skin.name });
            skinName.setAttribute('data-no-i18n', ''); // 使用者取的名字不翻譯
            title.appendChild(skinName);
            if (skin.id === active) title.appendChild(el('span', 'st-hint', { textContent: '全部聊天室使用中' }));
            if (chat && chat.skin_id === skin.id) title.appendChild(el('span', 'st-hint', { textContent: '這個聊天室使用中' }));
            card.appendChild(title);
            if (skin.author) hint(card, `作者：${skin.author}`);
            const row = el('div', 'st-row', { style: 'margin-top:6px' });
            row.appendChild(button('套用', async () => { await useEverywhere(skin.id); renderList(); }));
            if (chat) row.appendChild(button('只套這裡', async () => { await useHere(skin.id); renderList(); }));
            row.appendChild(button('編輯', () => { draft = normalizeSkin(skin); refresh(); main.scrollTop = 0; }));
            if (skin.source !== 'library') row.appendChild(button('分享', () => openShare(skin))); // 書庫拿到的不能再分享（和匯入的書一樣）
            row.appendChild(button('刪除', async () => {
                if (!await askConfirm(`刪除「${skin.name}」？`)) return;
                await deleteSkin(skin.id);
                if (draft.id === skin.id) draft.id = '';
                refresh();
            }));
            card.appendChild(row);
            list.appendChild(card);
        }
    }

    async function openShare(skin) {
        if (/data:/i.test(skin.css)) return createToast('CSS 裡有圖片（data:），別人匯入不了；把圖片拿掉再分享', 'error');
        const code = encodeShare(skin);
        const url = await libraryUrl();
        const content = el('div', 'p-4 flex flex-col gap-3');
        content.appendChild(el('p', 'text-xs text-gray-500', { textContent: '把這串分享碼傳給朋友，對方在「聊天裝扮」按「貼上分享碼」就能用。背景圖片不會跟著分享。' }));
        const box = el('textarea', 'w-full', { readonly: 'readonly', rows: 2, style: 'font-size:11px;border:1px solid #d1d5db;border-radius:8px;padding:8px' });
        box.value = code;
        content.appendChild(el('p', 'text-xs', { textContent: '提醒：禁止把別人做的、或小手機／其他 App 的氣泡搬過來，也禁止使用未經授權的版權圖片，請尊重別人製作的辛勞。有抄襲嫌疑或因此產生的任何後果由上傳者自行負責，開發者概不負責。上傳書庫要填筆名署名。', style: 'background:#fff4e5;color:#7a4a00;border-radius:8px;padding:8px 10px' }));
        content.appendChild(el('button', 'w-full py-3 rounded-xl text-sm font-bold', {
            textContent: '複製分享碼', type: 'button', style: 'background:#1c1c1e;color:#fff',
            onClick: async () => {
                try { await navigator.clipboard.writeText(code); createToast('已複製'); }
                catch { box.select(); createToast('請長按選取後複製'); }
            }
        }));
        if (url) {
            // 上傳要過人機驗證，所以在書庫網頁做；分享碼放在 # 後面，瀏覽器不會把它送給伺服器
            const up = el('a', 'w-full py-3 rounded-xl text-sm font-bold', { textContent: '上傳到書庫，用金鑰分享', href: `${url}/author.html#skin=${code}`, style: 'display:block;text-align:center;border:1px solid #1c1c1e;color:#1c1c1e' });
            up.setAttribute('target', '_blank');
            up.setAttribute('rel', 'noopener');
            content.appendChild(up);
        }
        content.appendChild(box); // 分享碼放最下面：面板只有半個畫面高，按鈕要先看得到
        const sheet = createKakaoBottomSheet([], { title: '分享裝扮', customContent: content });
        content.closest('.kakao-bottom-sheet').style.maxHeight = '85%'; // 預設只有半個畫面高，提醒和按鈕會被擠到看不到
        sheet.open();
    }

    function openLibrary() {
        const content = el('div', 'p-4 flex flex-col gap-3');
        content.appendChild(el('p', 'text-xs text-gray-500', { textContent: '貼上別人給你的書庫金鑰（SC1 開頭）。內容在你的裝置上解開；書庫裡拿到的裝扮不能再分享。' }));
        const key = el('input', 'w-full', { type: 'text', placeholder: 'SC1-XXXXX-XXXXX-…', style: 'font-size:13px;border:1px solid #d1d5db;border-radius:8px;padding:10px' });
        key.setAttribute('autocapitalize', 'characters');
        key.setAttribute('autocomplete', 'off');
        const message = el('div', 'text-xs', { style: 'color:#dc2626' });
        content.append(key, message);
        const get = el('button', 'w-full py-3 rounded-xl text-sm font-bold', {
            textContent: '取得', type: 'button', style: 'background:#1c1c1e;color:#fff',
            onClick: async () => {
                message.textContent = '';
                get.disabled = true;
                try {
                    const url = await libraryUrl();
                    const { package: pkg } = await decryptPackage(await fetchPackage(url, key.value), key.value);
                    if ((await fetchBlocklist(url).catch(() => new Set())).has(await contentFingerprint(pkg))) throw new Error('這份內容已被原作者要求撤下，不能匯入');
                    if (assessPackageRisk(pkg).blocked) throw new Error('這個包含有不提供匯入的內容');
                    if (!pkg.skins?.length) throw new Error('這把金鑰裡沒有聊天裝扮（世界書和角色卡請到 World Info 的「用金鑰導入」）');
                    const { added, skipped } = await addLibrarySkins(pkg.skins, pkg.author);
                    sheet.close();
                    refresh();
                    createToast(added ? `加了 ${added} 套裝扮，按「套用」才會生效` : skipped ? '這些裝扮之前就加過了' : '沒有加到任何裝扮');
                } catch (e) { message.textContent = e.message || '取得失敗'; }
                get.disabled = false;
            }
        });
        content.appendChild(get);
        const sheet = createKakaoBottomSheet([], { title: '用金鑰取得', customContent: content });
        sheet.open();
    }

    function openImport() {
        const content = el('div', 'p-4 flex flex-col gap-3');
        const box = el('textarea', 'w-full', { rows: 5, placeholder: 'SIIOSKIN1:…', style: 'font-size:11px;border:1px solid #d1d5db;border-radius:8px;padding:8px' });
        const message = el('div', 'text-xs', { style: 'color:#dc2626' });
        content.append(box, message);
        content.appendChild(el('button', 'w-full py-3 rounded-xl text-sm font-bold', {
            textContent: '匯入', type: 'button', style: 'background:#1c1c1e;color:#fff',
            onClick: async () => {
                const result = decodeShare(box.value);
                if (!result.ok) { message.textContent = result.error; return; }
                try {
                    const saved = await saveSkin({ ...result.skin, name: result.skin.name || '分享來的裝扮' });
                    sheet.close();
                    draft = saved;
                    refresh();
                    main.scrollTop = 0;
                    createToast('已加進「我的裝扮」，按「套用」才會生效');
                } catch (e) { message.textContent = e.message || '匯入失敗'; }
            }
        }));
        const sheet = createKakaoBottomSheet([], { title: '貼上分享碼', customContent: content });
        sheet.open();
    }

    function refresh() {
        paint();
        for (const { key, input, label } of colorInputs) {
            input.value = (draft[key] || fallback[key]).toLowerCase();
            label.classList.toggle('unset', !draft[key]);
        }
        for (const { key, buttons } of segments) for (const [value, b] of buttons) b.classList.toggle('on', draft[key] === value);
        syncRadius();
        syncBorder();
        borderColor.value = (draft.borderColor || '#666666').toLowerCase();
        tileButton.hidden = removeBg.hidden = !draft.bgImage;
        tileButton.classList.toggle('on', draft.bgTile);
        fontButton?.classList.toggle('on', draft.myFont);
        if (area.value !== draft.css) area.value = draft.css;
        const checked = checkSkinCss(draft.css, { untrusted: draft.source !== 'own' });
        error.textContent = checked.ok ? '' : checked.error;
        if (nameInput.value !== draft.name) nameInput.value = draft.name;
        saveNew.hidden = !draft.id;
        renderList();
    }

    refresh();
    return { element: container, cleanup: () => clearTimeout(timer) };
}

export default {
    id: 'chats-studio',
    routes: [
        { path: '/chats/studio', render: renderStudio },
        { path: '/chats/studio/:id', render: renderStudio }
    ]
};
