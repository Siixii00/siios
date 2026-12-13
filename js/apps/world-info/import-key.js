import Router from '../../router.js';
import { createElement, createIOSNavBar, createToast } from '../../components.js';
import { listBooks, createBook, updateBook, deleteBook, entriesOfBook, ENTRY_STORES } from '../../core/worldbook-store.js';
import { decryptPackage, assessPackageRisk, findInstalledBook, SiiosBookError, LIMITS, EXT, BOOK_CONSENT_LABEL, BOOK_RULE_SHORT } from '../../core/siiosbook.js';
import { installPackage } from '../../core/siiosbook-install.js';

// 用金鑰導入：選 .siiosbook 檔案或貼上「貼上碼」，輸入作者給的金鑰，在這支手機上解開、預覽、檢查風險，勾同意之後匯入成一本書。
// 全部在本機進行，不會送到任何地方。同一本書（包的 id 相同）再匯入就是更新那一本。
const FIELD = 'width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;box-sizing:border-box;font-size:15px;background:#fff;';
const BTN = 'padding:10px 14px;border-radius:8px;background:#fff;border:1px solid #ddd;font-size:15px;';
const PRIMARY = 'width:100%;padding:12px;font-size:16px;border-radius:8px;border:none;background:#fee500;color:#3c1e1e;font-weight:600;margin-top:12px;';
const WARN = 'margin-top:8px;padding:10px 12px;border-radius:8px;background:#fff4e5;border:1px solid #f5a623;color:#7a4a00;font-size:13px;line-height:1.6;';
const DANGER = 'margin-top:8px;padding:10px 12px;border-radius:8px;background:#fdecec;border:1px solid #d33;color:#8a1111;font-size:13px;line-height:1.6;';
const TARGET_LABEL = { global: '全域', keyword: '關鍵字', theater: '劇場' };
const SHOW_ENTRIES = 100;
const MAX_FILE = Math.ceil(LIMITS.bytes * 4 / 3) + 8192; // 超過就不用讀了

async function renderImportKey() {
    const container = createElement('div', 'app-container bg-ios-bg');
    container.appendChild(createIOSNavBar({ title: '用金鑰導入', backPath: '/world-info' }));
    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-24');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.padding = '16px';
    container.appendChild(main);

    main.appendChild(createElement('div', 'text-sm text-ios-muted', {
        textContent: `SIIOS 資源包（${EXT}）是加密的：作者會給你「包」（一個檔案，或一長串貼上碼）和「金鑰」（SB1 開頭），兩樣都有才打得開。解密在你的手機上進行，不會送到任何地方。`
    }));
    const rule = createElement('div', '', { textContent: '📌 ' + BOOK_RULE_SHORT + `匯入時要勾選「${BOOK_CONSENT_LABEL}」。` });
    rule.style.cssText = WARN;
    main.appendChild(rule);

    const fileInput = createElement('input', '', { type: 'file', id: 'sbk-file' });
    fileInput.style.display = 'none'; // 不設 accept：iOS／安卓的檔案選擇器看不懂自訂副檔名，會整個反灰
    const pick = createElement('button', 'ios-btn', { textContent: `選擇 ${EXT} 檔案` });
    pick.style.cssText = BTN + 'margin-top:12px;';
    pick.onclick = () => fileInput.click();
    const fileName = createElement('div', 'text-xs text-ios-muted', { textContent: '' });
    const paste = createElement('textarea', 'ios-input', { id: 'sbk-paste', placeholder: '或貼上「貼上碼」（一長串文字）' });
    paste.rows = 4;
    paste.style.cssText = FIELD + 'margin-top:10px;resize:vertical;';
    const keyIn = createElement('input', 'ios-input', { type: 'text', id: 'sbk-key', placeholder: '金鑰：SB1-XXXXX-XXXXX-…' });
    keyIn.setAttribute('autocomplete', 'off'); keyIn.setAttribute('autocapitalize', 'characters'); keyIn.setAttribute('spellcheck', 'false');
    keyIn.style.cssText = FIELD + 'margin-top:10px;font-family:ui-monospace,Menlo,monospace;';
    const openBtn = createElement('button', 'ios-btn', { textContent: '解開看看', id: 'sbk-open' });
    openBtn.style.cssText = PRIMARY;
    const status = createElement('div', '', { id: 'sbk-status' });
    main.append(fileInput, pick, fileName, paste, keyIn, openBtn, status);
    const out = createElement('div');
    main.appendChild(out);

    let fileText = ''; // 選了檔案就用檔案的內容，否則用貼上的
    const showError = (msg, details = []) => {
        status.style.cssText = DANGER;
        status.replaceChildren(createElement('b', '', { textContent: msg }));
        if (details.length) {
            const ul = createElement('ul', 'text-xs');
            ul.style.cssText = 'margin:6px 0 0 18px;list-style:disc;';
            details.forEach(d => ul.appendChild(createElement('li', '', { textContent: d })));
            status.appendChild(ul);
        }
    };
    const clearStatus = () => { status.style.cssText = ''; status.replaceChildren(); };

    fileInput.onchange = async () => {
        const f = fileInput.files?.[0];
        fileText = '';
        if (!f) { fileName.textContent = ''; return; }
        if (f.size > MAX_FILE) { fileName.textContent = ''; showError(`檔案太大（超過 ${LIMITS.bytes / 1024 / 1024} MB 的上限）`); fileInput.value = ''; return; }
        try { fileText = await f.text(); fileName.textContent = `已選：${f.name}`; clearStatus(); }
        catch (e) { showError('讀不出這個檔案：' + (e?.message || e)); }
        fileInput.value = '';
    };

    function preview(result, existing) {
        out.replaceChildren();
        const { package: pkg, warnings } = result;
        const risk = assessPackageRisk(pkg);
        const blocked = risk.blocked;
        let consent = false;

        const head = createElement('div', 'ios-grouped-list');
        head.style.cssText = 'margin-top:16px;padding:14px;';
        head.appendChild(createElement('div', 'text-base font-semibold', { textContent: pkg.name }));
        const counts = Object.entries(TARGET_LABEL).map(([k, l]) => [l, pkg.worldbook.entries.filter(e => e.target === k).length]).filter(x => x[1]).map(([l, n]) => `${l} ${n}`).join('、');
        head.appendChild(createElement('div', 'text-sm text-ios-muted', { textContent: `${pkg.worldbook.entries.length} 個條目（${counts || '沒有'}） · 版本 ${pkg.revision}` }));
        head.appendChild(createElement('div', 'text-sm', { textContent: `作者：${pkg.author || '（沒有註明）'}` })).style.marginTop = '6px';
        if (pkg.license) head.appendChild(createElement('div', 'text-sm', { textContent: `授權：${pkg.license}` }));
        if (pkg.description) head.appendChild(createElement('div', 'text-sm', { textContent: pkg.description })).style.cssText = 'margin-top:6px;white-space:pre-wrap;word-break:break-word;';
        out.appendChild(head);

        warnings.forEach(w => { const b = createElement('div', '', { textContent: '⚠ ' + w }); b.style.cssText = WARN; out.appendChild(b); });

        const riskBox = createElement('div');
        riskBox.style.cssText = blocked ? DANGER : WARN;
        riskBox.appendChild(createElement('b', '', { textContent: blocked ? '⛔ 無法匯入這本書' : '⚠ 匯入前請先看過內容' }));
        if (blocked) {
            const f = risk.flags.find(x => x.id === 'minor-sexual');
            riskBox.appendChild(createElement('div', '', { textContent: '偵測到疑似涉及未成年角色的性內容，這類內容不提供匯入。' }));
            if (f?.excerpt) riskBox.appendChild(createElement('div', 'text-xs', { textContent: `觸發的那一句：「${f.excerpt}」` })).style.cssText = 'margin-top:6px;white-space:pre-wrap;word-break:break-word;';
            riskBox.appendChild(createElement('div', 'text-xs', { textContent: '這是自動判斷，可能誤判。如果內容沒有問題，請作者改掉那一句再重新給你。' })).style.marginTop = '6px';
        } else {
            riskBox.appendChild(createElement('div', '', { textContent: '來源不明的世界書可能夾帶要求 AI 無視規則的提示詞，或你不想要的內容。' }));
        }
        if (risk.flags.length) {
            const ul = createElement('ul', 'text-xs');
            ul.style.cssText = 'margin:6px 0 0 18px;list-style:disc;';
            risk.flags.forEach(f => ul.appendChild(createElement('li', '', { textContent: f.label })));
            riskBox.appendChild(ul);
        } else {
            riskBox.appendChild(createElement('div', 'text-xs', { textContent: '沒有偵測到明顯的風險關鍵字，但自動偵測不可能抓到所有情況。' })).style.marginTop = '6px';
        }
        out.appendChild(riskBox);

        const det = createElement('details', '', { id: 'sbk-entries' });
        det.style.marginTop = '10px';
        det.appendChild(createElement('summary', 'text-sm', { textContent: `查看條目內容（建議先看過）` }));
        pkg.worldbook.entries.slice(0, SHOW_ENTRIES).forEach(e => {
            const d = createElement('details');
            d.style.cssText = 'margin:6px 0 0 12px;';
            d.appendChild(createElement('summary', 'text-sm', { textContent: `${e.name}（${TARGET_LABEL[e.target]}${e.keywords.length ? '：' + e.keywords.slice(0, 4).join('、') : ''}）` }));
            d.appendChild(createElement('div', 'text-xs', { textContent: e.content })).style.cssText = 'white-space:pre-wrap;word-break:break-word;color:#555;margin:4px 0 0 12px;';
            det.appendChild(d);
        });
        if (pkg.worldbook.entries.length > SHOW_ENTRIES) det.appendChild(createElement('div', 'text-xs text-ios-muted', { textContent: `只列出前 ${SHOW_ENTRIES} 條；匯入時全部 ${pkg.worldbook.entries.length} 條都會匯入。` })).style.marginTop = '6px';
        out.appendChild(det);

        if (existing) {
            const oldRev = existing.package_source?.revision;
            const lines = [`你已經有這本書「${existing.name}」${oldRev ? `（版本 ${oldRev}）` : ''}，匯入會更新它：換成這個包的 ${pkg.worldbook.entries.length} 個條目；你自己加進這本書或改過的條目會被換掉。書名、啟用狀態與適用角色不變。`];
            if (oldRev && pkg.revision < oldRev) lines.push(`注意：這個包（版本 ${pkg.revision}）比你現在的（版本 ${oldRev}）舊。`);
            else if (oldRev && pkg.revision === oldRev) lines.push('版本和你現在的一樣，內容可能沒有變。');
            const u = createElement('div', '', { id: 'sbk-update-note', textContent: lines.join('\n') });
            u.style.cssText = WARN + 'white-space:pre-wrap;';
            out.appendChild(u);
        }

        const importBtn = createElement('button', 'ios-btn', { id: 'sbk-import', textContent: existing ? '更新這本書' : '匯入成一本新書' });
        importBtn.style.cssText = PRIMARY;
        if (!blocked) {
            const cl = createElement('label', 'text-sm');
            cl.style.cssText = 'display:flex;gap:6px;align-items:center;margin-top:12px;font-weight:600;';
            const cb = createElement('input', '', { type: 'checkbox', id: 'sbk-consent' });
            cb.onchange = () => { consent = cb.checked; importBtn.disabled = !consent; importBtn.style.opacity = consent ? '1' : '0.5'; };
            cl.append(cb, createElement('span', '', { textContent: BOOK_CONSENT_LABEL }));
            out.appendChild(cl);
        }
        importBtn.disabled = true; importBtn.style.opacity = '0.5';
        importBtn.onclick = async () => {
            if (blocked || !consent) { createToast(`請先勾選「${BOOK_CONSENT_LABEL}」`, 'error'); return; }
            importBtn.disabled = true; importBtn.textContent = '匯入中…';
            try {
                const r = await installPackage(pkg, { listBooks, createBook, updateBook, deleteBook, entriesOfBook, stores: ENTRY_STORES });
                keyIn.value = ''; paste.value = ''; fileText = ''; fileName.textContent = '';
                done(r, pkg);
            } catch (e) {
                createToast('匯入失敗：' + (e?.message || e), 'error');
                importBtn.disabled = false; importBtn.textContent = existing ? '更新這本書' : '匯入成一本新書';
            }
        };
        out.appendChild(importBtn);
        if (blocked) importBtn.style.display = 'none';
    }

    function done(r, pkg) {
        out.replaceChildren();
        const box = createElement('div', 'ios-grouped-list', { id: 'sbk-done' });
        box.style.cssText = 'margin-top:16px;padding:14px;';
        box.appendChild(createElement('div', 'text-base font-semibold', { textContent: r.mode === 'updated' ? '更新完成' : '匯入完成' }));
        box.appendChild(createElement('div', 'text-sm', { textContent: r.mode === 'updated' ? `「${r.book.name}」已更新：新增 ${r.created} 個條目，換掉原本的 ${r.removed} 個。` : `已建立「${r.book.name}」，共 ${r.created} 個條目。` }));
        box.appendChild(createElement('div', 'text-xs text-ios-muted', { textContent: '這本書標示了來源與作者（在「我的世界書」看得到），依規則不能匯出或分享。' })).style.marginTop = '6px';
        const go = createElement('button', 'ios-btn', { textContent: '打開這本書' });
        go.style.cssText = BTN + 'margin-top:10px;width:100%;';
        go.onclick = () => Router.navigate('/worldbook/' + r.book.id);
        box.appendChild(go);
        out.appendChild(box);
    }

    openBtn.onclick = async () => {
        out.replaceChildren(); clearStatus();
        const text = fileText || paste.value;
        openBtn.disabled = true; openBtn.textContent = '解開中…';
        try {
            const result = await decryptPackage(text, keyIn.value);
            const existing = findInstalledBook(await listBooks(), result.package.id);
            preview(result, existing);
        } catch (e) {
            if (e instanceof SiiosBookError) showError(e.message, e.details);
            else showError('發生了意外：' + (e?.message || e));
        }
        openBtn.disabled = false; openBtn.textContent = '解開看看';
    };

    return { element: container, cleanup: null };
}

export default {
    id: 'import-key',
    name: '用金鑰導入',
    icon: 'vpn_key',
    routes: [{ path: '/import-worldbook-key', render: renderImportKey }]
};
