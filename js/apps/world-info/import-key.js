import Router from '../../router.js';
import { createElement, createIOSNavBar, createToast } from '../../components.js';
import { CharactersDB, SettingsDB } from '../../db.js';
import { listBooks, createBook, updateBook, deleteBook, entriesOfBook, ENTRY_STORES } from '../../core/worldbook-store.js';
import { decryptPackage, assessPackageRisk, findStContent, contentReminders, contentFingerprint, formatKey, parseKey, findInstalledBook, findInstalledCardBook, findImportedCard, SiiosBookError, LIMITS, EXT, BOOK_CONSENT_LABEL, BOOK_RULE_SHORT, OFFSITE_NOTICE } from '../../core/siiosbook.js';
import { installPackage, installCards } from '../../core/siiosbook-install.js';
import { addLibrarySkins } from '../../core/chat-skin-store.js';
import { addLibraryStickers, showStickerTab } from '../chats/shop.js';
import { downloadFont, saveUserFont } from '../../core/user-font.js';
import { loadAppearance, saveAppearance } from '../../core/appearance-dom.js';
import { CONSENT_LABEL } from '../../core/card-source.js';
import { fetchPackage, fetchBlocklist } from '../../core/library-client.js';
import { DEFAULT_LIBRARY_URL, LIBRARY_URL_KEY, normalizeLibraryUrl } from '../../core/library-config.js';

// 用金鑰導入 SIIOS 資源包（世界書與角色卡）：從書庫取用（只要金鑰），或選 .siiosbook 檔案／貼上貼上碼再輸入金鑰。
// 解密、預覽、風險掃描、撤下名單比對都在這支手機上進行；書庫不知道你匯入了什麼。匯入前每一項都要你勾選同意。
const FIELD = 'width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;box-sizing:border-box;font-size:15px;background:#fff;';
const BTN = 'padding:10px 14px;border-radius:8px;background:#fff;border:1px solid #ddd;font-size:15px;';
const PRIMARY = 'width:100%;padding:12px;font-size:16px;border-radius:8px;border:none;background:#fee500;color:#3c1e1e;font-weight:600;margin-top:12px;';
const WARN = 'margin-top:8px;padding:10px 12px;border-radius:8px;background:#fff4e5;border:1px solid #f5a623;color:#7a4a00;font-size:13px;line-height:1.6;';
const DANGER = 'margin-top:8px;padding:10px 12px;border-radius:8px;background:#fdecec;border:1px solid #d33;color:#8a1111;font-size:13px;line-height:1.6;';
const INFO = 'margin-top:8px;padding:10px 12px;border-radius:8px;background:#eef3ff;border:1px solid #9db4ee;color:#1d3a8a;font-size:13px;line-height:1.6;';
const TARGET_LABEL = { global: '全域', keyword: '關鍵字', theater: '劇場' };
const SHOW_ENTRIES = 100;
const MAX_FILE = Math.ceil(LIMITS.bytes * 4 / 3) + 8192; // 超過就不用讀了
export const PENDING_KEY = 'siios_pending_key'; // 書的頁面按「檢查更新」時，把金鑰交給這個頁面

const libraryUrl = async () => normalizeLibraryUrl((await SettingsDB.get(LIBRARY_URL_KEY)) || DEFAULT_LIBRARY_URL);

async function renderImportKey() {
    const container = createElement('div', 'app-container bg-ios-bg');
    container.appendChild(createIOSNavBar({ title: '用金鑰導入', backPath: '/world-info' }));
    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-24');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.padding = '16px';
    container.appendChild(main);

    const box = (style, text, id) => { const b = createElement('div', '', { textContent: text }); b.style.cssText = style; if (id) b.id = id; return b; };
    main.appendChild(createElement('div', 'text-sm text-ios-muted', {
        textContent: `SIIOS 資源包（${EXT}）裡有世界書、角色卡，也可能有聊天裝扮、貼圖和字體網址，是加密的：作者給你一把「金鑰」（SC1 開頭）。有金鑰就能從書庫取用；如果作者給的是檔案或一長串貼上碼，也可以用檔案匯入。解密在你的手機上進行。`
    }));
    main.appendChild(box(WARN, '📌 ' + BOOK_RULE_SHORT + `匯入時每一項都要勾選「${BOOK_CONSENT_LABEL}」（角色卡是「${CONSENT_LABEL}」）。匯入的卡與書不放圖片，頭像請到 Char 設定自己設（只存在這支手機）。`));

    // ── 常見問題：酒館作品的原作者 ──
    const faq = createElement('details', '', { id: 'sbk-faq' }); faq.style.marginTop = '12px';
    faq.appendChild(createElement('summary', 'text-sm', { textContent: '常見問題：我是酒館世界書／角色卡的原作者，想放上來怎麼辦？' }));
    faq.appendChild(createElement('div', 'text-sm text-ios-muted', { textContent: '酒館的檔案和照貼的酒館角色卡不能自己上傳。你是原作者本人的話，到書庫的「我要上傳」頁最下面寫信給 SIIOS 作者，確認後由作者幫你匯入。' }));
    const faqUrl = await libraryUrl();
    if (faqUrl) faq.appendChild(createElement('a', 'text-sm', { textContent: '打開聯絡表單', href: `${faqUrl}/author.html#faq-st`, target: '_blank', rel: 'noopener' }));
    main.appendChild(faq);

    // ── 書庫網址（沒設定就先填；存在這支手機）──
    const libBox = createElement('div'); libBox.style.marginTop = '12px';
    const keyIn = createElement('input', 'ios-input', { type: 'text', id: 'sbk-key', placeholder: '金鑰：SC1-XXXXX-XXXXX-…' });
    keyIn.setAttribute('autocomplete', 'off'); keyIn.setAttribute('autocapitalize', 'characters'); keyIn.setAttribute('spellcheck', 'false');
    keyIn.style.cssText = FIELD + 'margin-top:10px;font-family:ui-monospace,Menlo,monospace;';
    const libBtn = createElement('button', 'ios-btn', { textContent: '從書庫取用（只需要金鑰）', id: 'sbk-library' });
    libBtn.style.cssText = PRIMARY;
    const status = createElement('div', '', { id: 'sbk-status' });

    async function drawLibrary() {
        libBox.replaceChildren();
        const url = await libraryUrl();
        const saved = createElement('input', 'ios-input', { type: 'url', id: 'sbk-lib-url', placeholder: '書庫網址，例如 https://siios-books.pages.dev', value: url });
        saved.style.cssText = FIELD;
        const save = createElement('button', 'ios-btn', { textContent: '儲存書庫網址', id: 'sbk-lib-save' });
        save.style.cssText = BTN + 'margin-top:6px;';
        save.onclick = async () => { const v = normalizeLibraryUrl(saved.value); if (saved.value.trim() && !v) { createToast('網址要 http:// 或 https:// 開頭', 'error'); return; } await SettingsDB.set(LIBRARY_URL_KEY, v); createToast(v ? '已儲存書庫網址' : '已清除，改用預設值'); drawLibrary(); };
        const d = createElement('details', '', { id: 'sbk-lib-details' });
        d.open = !url;
        d.appendChild(createElement('summary', 'text-sm', { textContent: url ? `書庫：${new URL(url).host}（可修改）` : '還沒設定書庫網址（要從書庫取用才需要）' }));
        d.append(saved, save);
        libBox.appendChild(d);
    }

    // ── 檔案或貼上碼 ──
    const fileInput = createElement('input', '', { type: 'file', id: 'sbk-file' });
    fileInput.style.display = 'none'; // 不設 accept：iOS／安卓的檔案選擇器看不懂自訂副檔名，會整個反灰
    const pick = createElement('button', 'ios-btn', { textContent: `選擇 ${EXT} 檔案` });
    pick.style.cssText = BTN + 'margin-top:8px;';
    pick.onclick = () => fileInput.click();
    const fileName = createElement('div', 'text-xs text-ios-muted');
    const paste = createElement('textarea', 'ios-input', { id: 'sbk-paste', placeholder: '或貼上「貼上碼」（一長串文字）' });
    paste.rows = 3; paste.style.cssText = FIELD + 'margin-top:8px;resize:vertical;';
    const openBtn = createElement('button', 'ios-btn', { textContent: '用檔案或貼上碼解開看看', id: 'sbk-open' });
    openBtn.style.cssText = BTN + 'width:100%;margin-top:8px;';
    const fileBox = createElement('details', '', { id: 'sbk-file-details' }); fileBox.style.marginTop = '12px';
    fileBox.appendChild(createElement('summary', 'text-sm', { textContent: '作者給的是檔案或貼上碼？' }));
    fileBox.append(fileInput, pick, fileName, paste, openBtn);

    main.append(libBox, keyIn, libBtn, fileBox, status);
    const out = createElement('div');
    main.appendChild(out);

    let fileText = '';
    const showError = (msg, details = []) => {
        status.style.cssText = DANGER; status.replaceChildren(createElement('b', '', { textContent: msg }));
        if (details.length) { const ul = createElement('ul', 'text-xs'); ul.style.cssText = 'margin:6px 0 0 18px;list-style:disc;'; details.forEach(t => ul.appendChild(createElement('li', '', { textContent: t }))); status.appendChild(ul); }
    };
    const clearStatus = () => { status.style.cssText = ''; status.replaceChildren(); };

    fileInput.onchange = async () => {
        const f = fileInput.files?.[0]; fileText = '';
        if (!f) { fileName.textContent = ''; return; }
        if (f.size > MAX_FILE) { fileName.textContent = ''; showError(`檔案太大（超過 ${LIMITS.bytes / 1024 / 1024} MB 的上限）`); fileInput.value = ''; return; }
        try { fileText = await f.text(); fileName.textContent = `已選：${f.name}`; clearStatus(); } catch (e) { showError('讀不出這個檔案：' + (e?.message || e)); }
        fileInput.value = '';
    };

    // ── 預覽與匯入 ──
    async function preview(result, { from, key, notes, staff }) {
        out.replaceChildren();
        const { package: pkg, warnings } = result;
        const risk = assessPackageRisk(pkg);
        const st = staff ? [] : findStContent(pkg); // 站方在後台匯入的不擋
        const blocked = risk.blocked || st.length > 0;
        const reminders = contentReminders(pkg), mustAck = reminders.filter(r => r.mustAck);
        const [books, chars] = await Promise.all([listBooks(), CharactersDB.getAll()]);
        const existingBook = findInstalledBook(books, pkg.id);
        const hasWb = pkg.worldbook.entries.length > 0;
        const skinCount = pkg.skins?.length || 0, stickerCount = pkg.stickers?.length || 0, fontCount = pkg.fonts?.length || 0;
        const sel = { wb: hasWb, wbConsent: false, skins: skinCount > 0, stickers: stickerCount > 0, font: null, offsite: false, acked: new Set(), cards: new Map() }; // cards: id → { import, consent, book }
        for (const c of pkg.cards) sel.cards.set(c.id, { import: false, consent: false, book: false, existing: findImportedCard(chars, pkg.id, c.id) });

        const head = createElement('div', 'ios-grouped-list'); head.style.cssText = 'margin-top:16px;padding:14px;';
        head.appendChild(createElement('div', 'text-base font-semibold', { textContent: pkg.name }));
        const counts = Object.entries(TARGET_LABEL).map(([k, l]) => [l, pkg.worldbook.entries.filter(e => e.target === k).length]).filter(x => x[1]).map(([l, n]) => `${l} ${n}`).join('、');
        const what = `${hasWb ? `世界書 ${pkg.worldbook.entries.length} 條（${counts}）` : ''}${hasWb && pkg.cards.length ? ' · ' : ''}${pkg.cards.length ? `角色卡 ${pkg.cards.length} 張` : ''}${skinCount ? `${hasWb || pkg.cards.length ? ' · ' : ''}聊天裝扮 ${skinCount} 套` : ''}`;
        head.appendChild(createElement('div', 'text-sm text-ios-muted', { textContent: what ? `${what} · 版本 ${pkg.revision}` : `版本 ${pkg.revision}` }));
        const extras = [stickerCount && `貼圖 ${stickerCount} 張`, fontCount && `字體 ${fontCount} 個`].filter(Boolean);
        if (extras.length) head.appendChild(createElement('div', 'text-sm text-ios-muted', { textContent: extras.join(' · ') }));
        head.appendChild(createElement('div', 'text-sm', { textContent: `作者：${pkg.author || '（沒有註明）'}` })).style.marginTop = '6px';
        if (pkg.license) head.appendChild(createElement('div', 'text-sm', { textContent: `授權：${pkg.license}` }));
        if (pkg.description) head.appendChild(createElement('div', 'text-sm', { textContent: pkg.description })).style.cssText = 'margin-top:6px;white-space:pre-wrap;word-break:break-word;';
        out.appendChild(head);
        [...warnings, ...notes].forEach(w => out.appendChild(box(WARN, '⚠ ' + w)));

        const riskBox = box(blocked ? DANGER : WARN, '');
        riskBox.appendChild(createElement('b', '', { textContent: blocked ? '⛔ 無法匯入這個包' : '⚠ 匯入前請先看過內容' }));
        if (st.length) riskBox.appendChild(createElement('div', '', { textContent: `不接受 SillyTavern 現有的角色卡，這個包不提供匯入。有相關字眼或標記的地方：${st.join('、')}` }));
        if (risk.blocked) {
            const f = risk.flags.find(x => x.id === 'minor-sexual');
            riskBox.appendChild(createElement('div', '', { textContent: '偵測到疑似涉及未成年角色的性內容，這類內容不提供匯入。' }));
            if (f?.excerpt) riskBox.appendChild(createElement('div', 'text-xs', { textContent: `觸發的那一句：「${f.excerpt}」` })).style.cssText = 'margin-top:6px;white-space:pre-wrap;word-break:break-word;';
            riskBox.appendChild(createElement('div', 'text-xs', { textContent: '這是自動判斷，可能誤判。如果內容沒有問題，請作者改掉那一句再重新給你。' })).style.marginTop = '6px';
        } else if (!blocked && !reminders.length) riskBox.appendChild(createElement('div', '', { textContent: '來源不明的世界書或角色卡可能夾帶要求 AI 無視規則的提示詞，或你不想要的內容。' }));
        if (risk.flags.length) { const ul = createElement('ul', 'text-xs'); ul.style.cssText = 'margin:6px 0 0 18px;list-style:disc;'; risk.flags.forEach(f => ul.appendChild(createElement('li', '', { textContent: f.label }))); riskBox.appendChild(ul); }
        else riskBox.appendChild(createElement('div', 'text-xs', { textContent: '沒有偵測到明顯的風險關鍵字，但自動偵測不可能抓到所有情況。' })).style.marginTop = '6px';
        reminders.forEach(r => riskBox.appendChild(createElement('div', 'text-xs', { textContent: `⚠ ${r.label}：${r.hits.join('、')}` })).style.marginTop = '6px');
        out.appendChild(riskBox);

        const importBtn = createElement('button', 'ios-btn', { id: 'sbk-import', textContent: '匯入' });
        importBtn.style.cssText = PRIMARY;
        const refresh = () => {
            const wbOk = !sel.wb || sel.wbConsent;
            let any = sel.wb || sel.skins || sel.stickers || !!sel.font, cardsOk = true;
            for (const s of sel.cards.values()) { const act = s.import || (s.book && s.existing); if (act) { any = true; if (!s.consent) cardsOk = false; } }
            const ok = !blocked && any && wbOk && cardsOk && (from === 'library' || sel.offsite) && mustAck.every(r => sel.acked.has(r.id));
            importBtn.disabled = !ok; importBtn.style.opacity = ok ? '1' : '0.5';
        };
        const check = (id, label, init, onChange, { disabled = false, bold = false } = {}) => {
            const l = createElement('label', 'text-sm'); l.style.cssText = `display:flex;gap:6px;align-items:flex-start;margin-top:8px;${bold ? 'font-weight:600;' : ''}`;
            const cb = createElement('input', '', { type: 'checkbox', id }); cb.checked = init; cb.disabled = disabled;
            cb.onchange = () => { onChange(cb.checked); refresh(); };
            l.append(cb, createElement('span', '', { textContent: label }));
            return l;
        };

        const det = createElement('details', '', { id: 'sbk-entries' }); det.style.marginTop = '10px';
        det.appendChild(createElement('summary', 'text-sm', { textContent: '查看內容（建議先看過）' }));
        const entryNode = e => { const d = createElement('details'); d.style.cssText = 'margin:6px 0 0 12px;'; d.appendChild(createElement('summary', 'text-sm', { textContent: `${e.name}（${TARGET_LABEL[e.target]}${e.keywords.length ? '：' + e.keywords.slice(0, 4).join('、') : ''}）` })); d.appendChild(createElement('div', 'text-xs', { textContent: e.content })).style.cssText = 'white-space:pre-wrap;word-break:break-word;color:#555;margin:4px 0 0 12px;'; return d; };
        pkg.worldbook.entries.slice(0, SHOW_ENTRIES).forEach(e => det.appendChild(entryNode(e)));
        if (pkg.worldbook.entries.length > SHOW_ENTRIES) det.appendChild(createElement('div', 'text-xs text-ios-muted', { textContent: `只列出前 ${SHOW_ENTRIES} 條；匯入時全部 ${pkg.worldbook.entries.length} 條都會匯入。` })).style.marginTop = '6px';
        out.appendChild(det);

        // 世界書
        if (hasWb) {
            const sec = createElement('div'); sec.style.marginTop = '14px';
            sec.appendChild(createElement('div', 'text-base font-semibold', { textContent: '世界書' }));
            if (pkg.cards.length) sec.appendChild(check('sbk-wb-include', `匯入世界書（${pkg.worldbook.entries.length} 條）`, true, v => { sel.wb = v; }));
            if (existingBook) {
                const oldRev = existingBook.package_source?.revision;
                const lines = [`你已經有這本書「${existingBook.name}」${oldRev ? `（版本 ${oldRev}）` : ''}，匯入會更新它：換成這個包的 ${pkg.worldbook.entries.length} 個條目；你自己加進這本書或改過的條目會被換掉。書名、啟用狀態與適用角色不變。`];
                if (oldRev && pkg.revision < oldRev) lines.push(`注意：這個包（版本 ${pkg.revision}）比你現在的（版本 ${oldRev}）舊。`);
                else if (oldRev && pkg.revision === oldRev) lines.push('版本和你現在的一樣，內容可能沒有變。');
                sec.appendChild(box(WARN + 'white-space:pre-wrap;', lines.join('\n'), 'sbk-update-note'));
            }
            if (!blocked) sec.appendChild(check('sbk-consent', BOOK_CONSENT_LABEL, false, v => { sel.wbConsent = v; }, { bold: true }));
            out.appendChild(sec);
        }
        // 角色卡（每張各自：匯入這張卡、同意、一併匯入附帶的世界書〔預設不勾〕）
        if (pkg.cards.length) {
            const sec = createElement('div'); sec.style.marginTop = '14px';
            sec.appendChild(createElement('div', 'text-base font-semibold', { textContent: '角色卡' }));
            for (const c of pkg.cards) {
                const s = sel.cards.get(c.id), cardBook = findInstalledCardBook(books, pkg.id, c.id);
                const cell = createElement('div', 'ios-grouped-list', { id: `sbk-card-box-${c.id}` }); cell.style.cssText = 'margin-top:8px;padding:12px;';
                cell.appendChild(createElement('div', 'text-base font-semibold', { textContent: c.name }));
                cell.appendChild(createElement('div', 'text-sm text-ios-muted', { textContent: (c.description || c.personality || c.scenario || c.first_message).slice(0, 70).replace(/\s+/g, ' ') }));
                const cd = createElement('details'); cd.style.marginTop = '6px'; cd.appendChild(createElement('summary', 'text-xs', { textContent: '查看這張卡' }));
                [['說明', c.description], ['個性', c.personality], ['情境', c.scenario], ['開場白', c.first_message], ['原作者', c.creator], ['作者備註', c.creator_notes]].filter(x => x[1]).forEach(([l, t]) => cd.appendChild(createElement('div', 'text-xs', { textContent: `${l}：${t}` })).style.cssText = 'white-space:pre-wrap;word-break:break-word;margin-top:4px;');
                if (c.book) { cd.appendChild(createElement('div', 'text-xs', { textContent: `附帶的世界書（${c.book.entries.length} 條）：` })).style.marginTop = '6px'; c.book.entries.slice(0, SHOW_ENTRIES).forEach(e => cd.appendChild(entryNode(e))); }
                cell.appendChild(cd);
                if (s.existing) cell.appendChild(box(INFO, '這張卡已經匯入過了（不會覆蓋你改過的角色）。', `sbk-card-${c.id}-exists`));
                else if (!blocked) cell.appendChild(check(`sbk-card-${c.id}`, '匯入這張卡', false, v => { s.import = v; }));
                if (c.book && !blocked) cell.appendChild(check(`sbk-card-${c.id}-book`, cardBook ? `更新附帶的世界書（${c.book.entries.length} 條）` : `一併匯入附帶的世界書（${c.book.entries.length} 條，預設不匯入）`, false, v => { s.book = v; }));
                if (!blocked) cell.appendChild(check(`sbk-card-${c.id}-consent`, CONSENT_LABEL, false, v => { s.consent = v; }, { bold: true }));
                sec.appendChild(cell);
            }
            out.appendChild(sec);
        }
        // 聊天裝扮（顏色與 CSS；加進「我的裝扮」，不會自動套用）
        if (skinCount) {
            const sec = createElement('div'); sec.style.marginTop = '14px';
            sec.appendChild(createElement('div', 'text-base font-semibold', { textContent: '聊天裝扮' }));
            pkg.skins.forEach(s => sec.appendChild(createElement('div', 'text-sm text-ios-muted', { textContent: s.name })));
            if (!blocked) sec.appendChild(check('sbk-skins', `加進「我的裝扮」（${skinCount} 套，不會自動套用）`, true, v => { sel.skins = v; }));
            out.appendChild(sec);
        }
        // 貼圖（加進「我的貼圖」）
        if (stickerCount) {
            const sec = createElement('div'); sec.style.marginTop = '14px';
            sec.appendChild(createElement('div', 'text-base font-semibold', { textContent: '貼圖' }));
            const grid = createElement('div', '', { id: 'sbk-sticker-grid' }); grid.style.cssText = 'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:8px;';
            for (const s of pkg.stickers) {
                const cell = createElement('div'); cell.style.cssText = 'text-align:center;min-width:0;';
                cell.setAttribute('data-no-i18n', ''); // 貼圖名稱是作者取的，不要翻譯
                const img = createElement('img', '', { src: s.src, alt: s.name }); img.style.cssText = 'width:100%;height:64px;object-fit:contain;';
                const name = createElement('div', 'text-xs text-ios-muted', { textContent: s.name }); name.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
                cell.append(img, name); grid.appendChild(cell);
            }
            sec.appendChild(grid);
            if (!blocked) sec.appendChild(check('sbk-stickers', `加進我的貼圖（${stickerCount} 張）`, true, v => { sel.stickers = v; }));
            out.appendChild(sec);
        }
        // 字體：只有下載網址。一次只能用一個，預設不下載
        if (fontCount) {
            const sec = createElement('div'); sec.style.marginTop = '14px';
            sec.appendChild(createElement('div', 'text-base font-semibold', { textContent: '字體' }));
            sec.appendChild(createElement('div', 'text-xs text-ios-muted', { textContent: '字型檔不在書庫裡。選一個的話，按「匯入」時你的手機會直接向那個網站下載，整個 App 換成這個字體（之後可以在「外觀」改回來）。' }));
            const radio = (id, label, font) => {
                const l = createElement('label', 'text-sm'); l.style.cssText = 'display:flex;gap:6px;align-items:flex-start;margin-top:8px;word-break:break-all;';
                const r = createElement('input', '', { type: 'radio', id, name: 'sbk-font' }); r.checked = !font; r.onchange = () => { sel.font = font; refresh(); };
                const text = createElement('span', '', { textContent: label });
                if (font) text.setAttribute('data-no-i18n', ''); // 字體名稱是作者取的
                l.append(r, text); return l;
            };
            if (!blocked) sec.appendChild(radio('sbk-font-none', '不下載字體', null));
            pkg.fonts.forEach((f, i) => { const label = `${f.name}（${new URL(f.url).host}）`; sec.appendChild(blocked ? createElement('div', 'text-sm text-ios-muted', { textContent: label }) : radio(`sbk-font-${i}`, label, f)); });
            out.appendChild(sec);
        }
        if (from !== 'library' && !blocked) { const o = check('sbk-offsite', OFFSITE_NOTICE, false, v => { sel.offsite = v; }, { bold: true }); o.style.cssText += 'padding:10px;border:1px solid #f5a623;border-radius:8px;background:#fff4e5;color:#7a4a00;'; out.appendChild(o); }

        if (!blocked) for (const r of mustAck) out.appendChild(check(`sbk-ack-${r.id}`, `我知道這個包${r.label}`, false, v => { if (v) sel.acked.add(r.id); else sel.acked.delete(r.id); }, { bold: true }));

        importBtn.disabled = true; importBtn.style.opacity = '0.5';
        refresh(); // 依預設勾選重算：只有聊天裝扮的包沒有必勾的同意，這裡就能按
        importBtn.onclick = async () => {
            refresh(); if (importBtn.disabled) { createToast('請先勾選要匯入的項目與同意', 'error'); return; }
            importBtn.disabled = true; importBtn.textContent = '匯入中…';
            try {
                const deps = { listBooks, createBook, updateBook, deleteBook, entriesOfBook, stores: ENTRY_STORES, listCharacters: () => CharactersDB.getAll(), createCharacter: d => CharactersDB.create(d) };
                const libraryKey = from === 'library' ? formatKey(parseKey(key)) : ''; // 存正規化的金鑰（使用者可能是小寫、帶空白貼的）
                const wbRes = sel.wb ? await installPackage(pkg, deps, { libraryKey }) : null;
                const selections = [...sel.cards].map(([cardId, s]) => ({ cardId, importCard: s.import, withBook: s.book })).filter(x => x.importCard || x.withBook);
                const cardRes = selections.length ? await installCards(pkg, selections, deps, { libraryKey }) : [];
                const skinRes = sel.skins ? await addLibrarySkins(pkg.skins, pkg.author) : null;
                const stickerRes = sel.stickers ? await addLibraryStickers(pkg.stickers) : null;
                const fontRes = sel.font ? await useFont(sel.font) : null;
                keyIn.value = ''; paste.value = ''; fileText = ''; fileName.textContent = '';
                done(wbRes, cardRes, skinRes, stickerRes, fontRes);
            } catch (e) { createToast('匯入失敗：' + (e?.message || e), 'error'); importBtn.disabled = false; importBtn.textContent = '匯入'; refresh(); }
        };
        out.appendChild(importBtn);
        if (blocked) importBtn.style.display = 'none';
    }

    // 下載、存起來、換上。失敗回傳原因，不影響其他已經匯入的東西
    async function useFont(font) {
        try {
            await saveUserFont(await downloadFont(font.name, font.url));
            await saveAppearance({ ...await loadAppearance(), font: 'user' });
            return { name: font.name };
        } catch (e) { return { name: font.name, url: font.url, error: e?.message || String(e) }; }
    }

    function done(wb, cards, skins, stickers, font) {
        out.replaceChildren();
        const boxEl = createElement('div', 'ios-grouped-list', { id: 'sbk-done' }); boxEl.style.cssText = 'margin-top:16px;padding:14px;';
        const onlyFontFailed = font?.error && !wb && !cards.length && !skins && !stickers;
        boxEl.appendChild(createElement('div', 'text-base font-semibold', { textContent: onlyFontFailed ? '字體沒有換成' : '匯入完成' }));
        if (wb) boxEl.appendChild(createElement('div', 'text-sm', { textContent: wb.mode === 'updated' ? `世界書「${wb.book.name}」已更新：新增 ${wb.created} 個條目，換掉原本的 ${wb.removed} 個。` : `已建立世界書「${wb.book.name}」，共 ${wb.created} 個條目。` }));
        for (const r of cards) {
            const parts = [r.error ? `失敗：${r.error}` : r.characterMode === 'created' ? '已建立角色' : r.characterMode === 'exists' ? '角色之前就匯入過，沒有動' : ''];
            if (r.book) parts.push(r.book.mode === 'updated' ? `附帶的世界書已更新（${r.book.created} 條）` : `附帶的世界書已匯入（${r.book.created} 條）`);
            if (r.bookError) parts.push(`附帶的世界書沒有匯入成功：${r.bookError}`);
            boxEl.appendChild(createElement('div', 'text-sm', { textContent: `「${r.name}」：${parts.filter(Boolean).join('；')}` })).style.marginTop = '4px';
        }
        if (skins) {
            boxEl.appendChild(createElement('div', 'text-sm', { textContent: skins.added ? `加了 ${skins.added} 套聊天裝扮` : '這些聊天裝扮之前就加過了' })).style.marginTop = '4px';
            const go = createElement('button', 'ios-btn', { textContent: '到聊天裝扮套用' }); go.style.cssText = BTN + 'margin-top:10px;width:100%;'; go.onclick = () => Router.navigate('/chats/studio'); boxEl.appendChild(go);
        }
        if (stickers) {
            boxEl.appendChild(createElement('div', 'text-sm', { textContent: stickers.added ? `加了 ${stickers.added} 張貼圖` : stickers.full ? '貼圖沒有加進去' : '這些貼圖之前就加過了' })).style.marginTop = '4px';
            if (stickers.full) boxEl.appendChild(createElement('div', 'text-sm', { textContent: `貼圖滿了，有 ${stickers.full} 張沒加。刪掉一些再匯入一次。` })).style.marginTop = '4px';
            const go = createElement('button', 'ios-btn', { textContent: '到貼圖商店看看' }); go.style.cssText = BTN + 'margin-top:10px;width:100%;'; go.onclick = () => { showStickerTab(); Router.navigate('/chats/shop'); }; boxEl.appendChild(go);
        }
        if (font) {
            const line = boxEl.appendChild(createElement('div', 'text-sm', { textContent: font.error ? `「${font.name}」：` : `字體換成「${font.name}」了`, id: 'sbk-font-result' }));
            line.style.marginTop = '4px';
            if (font.error) line.append(font.error); // 分開放，外語介面才翻得到這句
            if (font.error) boxEl.appendChild(createElement('a', 'text-sm', { textContent: '打開下載網址', href: font.url, target: '_blank', rel: 'noopener noreferrer' })).style.display = 'block';
        }
        if (wb || cards.length) boxEl.appendChild(createElement('div', 'text-xs text-ios-muted', { textContent: '匯入的書與卡標示了來源與作者，依規則不能匯出或分享。匯入的角色沒有頭像，可以到「設定 → Char 設定」自己設（只存在這支手機）。' })).style.marginTop = '6px';
        if (wb) { const go = createElement('button', 'ios-btn', { textContent: '打開這本書' }); go.style.cssText = BTN + 'margin-top:10px;width:100%;'; go.onclick = () => Router.navigate('/worldbook/' + wb.book.id); boxEl.appendChild(go); }
        if (cards.some(r => r.character)) { const go = createElement('button', 'ios-btn', { textContent: '到 Char 設定看看' }); go.style.cssText = BTN + 'margin-top:10px;width:100%;'; go.onclick = () => Router.navigate('/settings/char'); boxEl.appendChild(go); }
        out.appendChild(boxEl);
    }

    // 解開（檔案或貼上碼的文字，或從書庫取回的密文）→ 撤下名單比對 → 預覽
    async function process(input, key, from) {
        out.replaceChildren(); clearStatus();
        const notes = [];
        try {
            const result = await decryptPackage(input, key);
            const url = await libraryUrl();
            try {
                if (!url) throw new SiiosBookError('no-library', '');
                const blocklist = await fetchBlocklist(url);
                if (blocklist.has(await contentFingerprint(result.package))) throw new SiiosBookError('blocked', '這份內容已被原作者要求撤下，不能匯入');
            } catch (e) {
                if (e.code === 'blocked') throw e;
                if (from !== 'library') notes.push(e.code === 'no-library' ? '還沒有設定書庫網址，無法檢查這份內容有沒有被原作者要求撤下。' : '連不上書庫，無法檢查這份內容有沒有被原作者要求撤下。');
            }
            await preview(result, { from, key, notes, staff: from === 'library' && input.staff === true });
        } catch (e) { if (e instanceof SiiosBookError) showError(e.message, e.details); else showError('發生了意外：' + (e?.message || e)); }
    }
    async function fromLibrary(key) {
        out.replaceChildren(); clearStatus();
        libBtn.disabled = true; libBtn.textContent = '取用中…';
        try { await process(await fetchPackage(await libraryUrl(), key), key, 'library'); }
        catch (e) { showError(e instanceof SiiosBookError ? e.message : '發生了意外：' + (e?.message || e)); }
        libBtn.disabled = false; libBtn.textContent = '從書庫取用（只需要金鑰）';
    }
    libBtn.onclick = () => fromLibrary(keyIn.value);
    openBtn.onclick = async () => { openBtn.disabled = true; await process(fileText || paste.value, keyIn.value, 'file'); openBtn.disabled = false; };

    await drawLibrary();
    // 書的頁面按「檢查更新」會把金鑰放在這裡：自動帶入並向書庫取用
    let pending = null; try { pending = sessionStorage.getItem(PENDING_KEY); sessionStorage.removeItem(PENDING_KEY); } catch { /* 沒有就算了 */ }
    if (pending) { keyIn.value = pending; fromLibrary(pending); }
    return { element: container, cleanup: null };
}

export default {
    id: 'import-key',
    name: '用金鑰導入',
    icon: 'vpn_key',
    routes: [{ path: '/import-worldbook-key', render: renderImportKey }]
};
