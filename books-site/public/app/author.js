// 作者頁：在瀏覽器裡編輯資源包（世界書、角色卡、卡附帶的世界書）→ 加密 → 上傳書庫 → 管理（更新、刪除、看主張、異議）
// 草稿、金鑰與管理碼只存在這個瀏覽器的 localStorage。圖片一律不放（自動拿掉）。內容在這裡加密，書庫只收到密文。
import { $, h, box, cfg, api, apiError, navBar, turnstile, askConfirm, copyText, fmtDate, FOOTER } from './common.js';
import { generateKey, generateManageToken, manageHash, manageSecret, lookupId, newPackageId, validatePackage, encryptPackage, envelopeToText, contentFingerprint, assessPackageRisk, SiiosBookError, FORMAT, LIMITS, EXT } from '../js/core/siiosbook.js';
import { importForEditor } from '../js/core/siiosbook-build.js';
import { decodeText } from '../js/core/worldbook-parser.js';

const LS_KEY = 'siios_books_drafts_v1';
const TARGET = { global: '全域', keyword: '關鍵字', theater: '劇場' }, PRIORITY = { front: '前置', middle: '中置', back: '後置' };
const app = $('#app');
let store = { drafts: [], current: null };
try { const v = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (v && Array.isArray(v.drafts)) store = v; } catch { /* 沒有草稿 */ }
let persistFailed = false;
const persist = () => { try { localStorage.setItem(LS_KEY, JSON.stringify(store)); } catch { persistFailed = true; } };
const newDraft = () => ({ id: newPackageId(), revision: 1, name: '未命名的書', author: '', license: '', description: '', entries: [], cards: [], nextCard: 1, publish: null, created_at: Date.now() });
if (!store.drafts.length) { store.drafts.push(newDraft()); store.current = store.drafts[0].id; persist(); }
const cur = () => store.drafts.find(d => d.id === store.current) || store.drafts[0];
const newEntry = () => ({ name: '新條目', content: '', keywords: [], target: 'global', priority: 'front', enabled: true });

const toPackage = (d, revision = d.revision) => ({
    format: FORMAT, version: 1, id: d.id, revision, name: d.name, author: d.author, license: d.license, description: d.description, created_at: d.created_at, updated_at: Date.now(),
    worldbook: { entries: d.entries }, cards: d.cards.map(c => ({ ...c, book: c.book || undefined }))
});
const siteRoot = () => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}`;

// ───── 小元件 ─────
const textField = (label, obj, key, { area = false, id, placeholder = '' } = {}) => {
    const input = h(area ? 'textarea' : 'input', { ...(area ? {} : { type: 'text' }), id, placeholder, value: obj[key] ?? '' });
    input.addEventListener('input', () => { obj[key] = input.value; persist(); });
    return h('div', {}, h('label', { for: id, text: label }), input);
};
const selectField = (label, obj, key, options, onChange) => {
    const sel = h('select', {}, ...Object.entries(options).map(([v, t]) => h('option', { value: v, text: t, ...(obj[key] === v ? { selected: true } : {}) })));
    sel.addEventListener('change', () => { obj[key] = sel.value; persist(); onChange?.(); });
    return h('div', {}, h('label', { text: label }), sel);
};

// 一份條目清單的編輯器（世界書，或某張卡附帶的書）
function entriesEditor(list, prefix) {
    const wrap = h('div', { id: `${prefix}-entries` });
    const draw = () => {
        wrap.replaceChildren(...list.map((e, i) => {
            const kw = h('input', { type: 'text', id: `${prefix}-e${i}-kw`, value: e.keywords.join('、'), placeholder: '關鍵字，用頓號或逗號分開（只有「關鍵字」類型會用到）' });
            kw.addEventListener('input', () => { e.keywords = kw.value.split(/[,，、;；\n]/).map(s => s.trim()).filter(Boolean); persist(); });
            const content = h('textarea', { id: `${prefix}-e${i}-content`, value: e.content, placeholder: '條目內容' });
            content.addEventListener('input', () => { e.content = content.value; persist(); });
            const enabled = h('input', { type: 'checkbox', checked: e.enabled !== false });
            enabled.addEventListener('change', () => { e.enabled = enabled.checked; persist(); });
            return h('details', { class: 'card entry', ...(e._open ? { open: true } : {}) },
                h('summary', { text: `${e.name || '（沒有名稱）'}（${TARGET[e.target]}）` }),
                textField('名稱', e, 'name', { id: `${prefix}-e${i}-name` }),
                h('div', { class: 'grid2' }, selectField('類型', e, 'target', TARGET, draw), selectField('優先順序', e, 'priority', PRIORITY)),
                h('label', { text: '關鍵字' }), kw, h('label', { text: '內容' }), content,
                h('label', { class: 'inline' }, enabled, '啟用'),
                h('div', { class: 'row' }, h('button', { class: 'danger', text: '刪除這一條', onclick: () => { list.splice(i, 1); persist(); draw(); } })));
        }), h('div', { class: 'row' }, h('button', { id: `${prefix}-add`, text: '＋ 新增條目', onclick: () => { list.push({ ...newEntry(), _open: true }); persist(); draw(); } })));
    };
    draw();
    return wrap;
}

function cardsEditor(d) {
    const wrap = h('div', { id: 'cards' });
    const draw = () => {
        wrap.replaceChildren(...d.cards.map((c, i) => {
            const tags = h('input', { type: 'text', value: (c.tags || []).join('、'), placeholder: '標籤，用頓號分開' });
            tags.addEventListener('input', () => { c.tags = tags.value.split(/[,，、;；\n]/).map(s => s.trim()).filter(Boolean); persist(); });
            const withBook = h('input', { type: 'checkbox', checked: !!c.book });
            const bookBox = h('div');
            const drawBook = () => bookBox.replaceChildren(...(c.book ? [h('p', { class: 'muted', text: '附帶的世界書：讀者匯入時可以選擇要不要一起匯入（預設不勾）。' }), entriesEditor(c.book.entries, `card${i}-book`)] : []));
            withBook.addEventListener('change', async () => {
                if (!withBook.checked && c.book?.entries.length && !(await askConfirm('取消「附帶世界書」會刪掉這張卡附帶的條目，確定嗎？', { danger: true, ok: '刪掉' }))) { withBook.checked = true; return; }
                c.book = withBook.checked ? { entries: [] } : null; persist(); drawBook();
            });
            drawBook();
            return h('details', { class: 'card', id: `card-${i}`, ...(c._open ? { open: true } : {}) },
                h('summary', { text: `${c.name || '（沒有名稱）'}` }),
                textField('名稱', c, 'name', { id: `card${i}-name` }), textField('說明', c, 'description', { area: true, id: `card${i}-description` }),
                textField('個性', c, 'personality', { area: true, id: `card${i}-personality` }), textField('情境', c, 'scenario', { area: true, id: `card${i}-scenario` }),
                textField('開場白', c, 'first_message', { area: true, id: `card${i}-first_message` }), h('label', { text: '標籤' }), tags,
                textField('原作者（選填，預設用整個包的作者）', c, 'creator', { id: `card${i}-creator` }),
                h('label', { class: 'inline' }, withBook, '附帶世界書'), bookBox,
                h('div', { class: 'row' }, h('button', { class: 'danger', text: '刪除這張卡', onclick: () => { d.cards.splice(i, 1); persist(); draw(); } })));
        }), h('div', { class: 'row' }, h('button', { id: 'add-card', text: '＋ 新增角色卡', onclick: () => { d.cards.push({ id: 'c' + d.nextCard++, name: '新角色', description: '', personality: '', scenario: '', first_message: '', tags: [], creator: '', creator_notes: '', book: null, _open: true }); persist(); draw(); } })));
    };
    draw();
    return wrap;
}

// ───── 檢查（驗證、圖片、風險）─────
async function check(d, revision) {
    const result = h('div', { id: 'check-result' });
    try {
        const { package: pkg, warnings, imageRemoved } = validatePackage(toPackage(d, revision));
        const risk = assessPackageRisk(pkg);
        const fp = await contentFingerprint(pkg);
        const bytes = new TextEncoder().encode(JSON.stringify(pkg)).length;
        result.append(box('ok', `✔ 可以上傳：${pkg.worldbook.entries.length} 條世界書、${pkg.cards.length} 張角色卡，約 ${(bytes / 1024).toFixed(0)} KB（上限 ${LIMITS.bytes / 1024 / 1024} MB）`),
            ...warnings.map(w => box('warn', '⚠ ' + w)),
            risk.blocked ? box('bad', '⛔ 偵測到疑似涉及未成年角色的性內容：SIIOS App 不提供匯入這類內容，請改掉再上傳。') : null,
            ...risk.flags.filter(f => !f.severe).map(f => box('warn', '⚠ ' + f.label + '（讀者匯入時會看到這個提醒）')));
        return { ok: !risk.blocked, pkg, fp, result, imageRemoved };
    } catch (e) {
        if (!(e instanceof SiiosBookError)) throw e;
        result.append(box('bad', h('strong', { text: e.message }), h('ul', {}, ...e.details.map(t => h('li', { text: t })))));
        return { ok: false, result };
    }
}

// ───── 主畫面 ─────
let ts;
function render() {
    const d = cur();
    const msg = h('div', { id: 'msg' });
    const say = (kind, text) => msg.replaceChildren(box(kind, h('span', { text })));

    // 草稿選單
    const pick = h('select', { id: 'draft-select' }, ...store.drafts.map(x => h('option', { value: x.id, text: `${x.name || '（沒有名稱）'}${x.publish ? '（已上傳）' : ''}`, ...(x.id === d.id ? { selected: true } : {}) })));
    pick.addEventListener('change', () => { store.current = pick.value; persist(); render(); });
    const draftBar = h('div', { class: 'row' }, pick,
        h('button', { id: 'new-draft', text: '＋ 新草稿', onclick: () => { const n = newDraft(); store.drafts.push(n); store.current = n.id; persist(); render(); } }),
        h('button', { id: 'del-draft', class: 'danger', text: '刪除這份草稿', onclick: async () => {
            const warn = d.publish ? '這份草稿已經上傳。刪掉草稿，這個瀏覽器裡的金鑰與管理碼也會一起刪掉，之後就無法更新或刪除雲端版（除非你另外存了）。確定嗎？' : '刪掉這份草稿？';
            if (!await askConfirm(warn, { danger: true, ok: '刪除' })) return;
            store.drafts = store.drafts.filter(x => x.id !== d.id); if (!store.drafts.length) store.drafts.push(newDraft()); store.current = store.drafts[0].id; persist(); render();
        } }));

    // 匯入檔案
    const fileIn = h('input', { type: 'file', id: 'import-file', multiple: true });
    const importMsg = h('div', { id: 'import-msg' });
    fileIn.addEventListener('change', async () => {
        importMsg.replaceChildren();
        let images = 0;
        for (const f of fileIn.files) {
            try {
                const bytes = new Uint8Array(await f.arrayBuffer());
                const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
                const r = importForEditor({ name: f.name, ...(isPng ? { bytes } : { text: decodeText(bytes).text }) }, () => 'c' + d.nextCard++);
                for (const c of r.cards) d.cards.push({ ...c, _open: false });
                for (const e of r.entries) { let n = e.name, k = 2; while (d.entries.some(x => x.target === e.target && x.name === n)) n = `${e.name} (${k++})`; d.entries.push({ ...e, name: n }); }
                images += r.imagesDropped;
                importMsg.append(box(r.cards.length || r.entries.length ? 'ok' : 'warn', `${f.name}：加入 ${r.cards.length} 張角色卡、${r.entries.length} 條世界書${r.notes.length ? '。' + r.notes.join('；') : ''}`));
            } catch (e) { importMsg.append(box('bad', `${f.name}：讀取失敗（${e.message}）`)); }
        }
        if (images) importMsg.append(box('warn', `已自動拿掉 ${images} 張圖片：資源包不放任何圖片（版權考量）。`));
        persist(); fileIn.value = '';
        $('#cards').replaceWith(cardsEditor(d)); $('#wb-entries').replaceWith(entriesEditor(d.entries, 'wb'));
    });

    const checkBox = h('div', { id: 'check-area' });
    const checkBtn = h('button', { id: 'check', text: '檢查內容', onclick: async () => { const r = await check(d, d.publish ? d.publish.revision + 1 : d.revision); checkBox.replaceChildren(r.result); } });

    app.replaceChildren(navBar('author'), h('h1', { text: '我要上傳（作者）' }),
        box('info', '在這裡編輯世界書與角色卡，在你的瀏覽器裡加密後上傳。書庫只存加密後的內容；讀者拿到金鑰才看得到。不放任何圖片：圖片會自動拿掉。'),
        persistFailed ? box('warn', '這個瀏覽器存不下草稿（可能是無痕模式），關掉頁面草稿就沒了。') : null,
        draftBar,
        h('h2', { text: '基本資料' }),
        textField('書名', d, 'name', { id: 'f-name' }), h('div', { class: 'grid2' }, textField('作者', d, 'author', { id: 'f-author' }), textField('授權說明（選填）', d, 'license', { id: 'f-license', placeholder: '例如 CC BY 4.0' })),
        textField('簡介', d, 'description', { area: true, id: 'f-description' }),
        h('h2', { text: '匯入現有的檔案' }), h('p', { class: 'muted', text: 'SillyTavern 角色卡（JSON／PNG，圖不會帶）、世界書（JSON、TXT、Markdown）。系統提示類的額外指令不會放進資源包。' }), fileIn, importMsg,
        h('h2', { text: '世界書' }), entriesEditor(d.entries, 'wb'),
        h('h2', { text: '角色卡' }), cardsEditor(d),
        h('h2', { text: '上傳' }), h('div', { class: 'row' }, checkBtn), checkBox, publishPanel(d, say, render), msg, FOOTER());
    if (d.publish) refreshStatus(d);
}
// ───── 上傳與管理 ─────
function publishPanel(d, say, rerender) {
    const wrap = h('div', { id: 'publish-panel' });
    const declare = h('input', { type: 'checkbox', id: 'declare' });
    const btn = h('button', { id: 'upload', class: 'primary', text: d.publish ? `更新上傳（版本 ${d.publish.revision + 1}）` : '加密並上傳' });
    const tsHolder = h('div', { id: 'turnstile-upload' });
    if (!d.publish) ts = turnstile(tsHolder); // 更新靠管理碼，不需要人機驗證
    btn.addEventListener('click', async () => {
        if (!declare.checked) { say('bad', '請先勾選下面的聲明'); return; }
        btn.disabled = true;
        try {
            const first = !d.publish;
            const rev = first ? 1 : d.publish.revision + 1;
            const c = await check(d, rev);
            $('#check-area').replaceChildren(c.result);
            if (!c.ok) { btn.disabled = false; return; }
            let pub = d.publish;
            if (first) { const key = await generateKey(), token = generateManageToken(); pub = { key, token, id: await lookupId(key), revision: 0 }; }
            const text = envelopeToText(await encryptPackage(toPackage(d, rev), pub.key));
            const headers = { 'x-fingerprint': c.fp };
            if (first) { headers['x-manage-hash'] = await manageHash(pub.token); headers['x-turnstile-token'] = await ts.take(); }
            else headers['x-manage-secret'] = manageSecret(pub.token);
            const r = await api('PUT', `/api/v1/packages/${pub.id}`, { headers, body: text });
            if (first) ts.reset();
            if (r.status !== 200 && r.status !== 201) { say('bad', apiError(r)); btn.disabled = false; return; }
            d.publish = { ...pub, revision: rev, published_at: Date.now() }; d.revision = rev; persist();
            rerender();
            $('#msg').replaceChildren(box('ok', h('strong', { id: 'upload-done', text: first ? '上傳完成！' : `已更新到版本 ${rev}。` })));
        } catch (e) { say('bad', e.message || String(e)); btn.disabled = false; }
    });
    if (!d.publish) {
        wrap.append(h('label', { class: 'inline' }, declare, '我確認：這是我自己的創作，或已取得原作者同意轉載。'), tsHolder,
            box('warn', '上傳後，金鑰與管理碼只會顯示一次、存在這個瀏覽器裡。管理碼遺失就無法更新或刪除雲端版，請另外抄下來。'), h('div', { class: 'row' }, btn));
        return wrap;
    }
    const p = d.publish, link = `${siteRoot()}#${p.key}`;
    const statusBox = h('div', { id: 'status-box' }, h('p', { class: 'muted', text: '查詢狀態中…' }));
    const token = h('span', { id: 'pub-token', class: 'mono', text: '••••••••••••（按「顯示」）' });
    wrap.append(
        box('ok', h('strong', { text: '已上傳到書庫（版本 ' + p.revision + '）' })),
        h('h3', { text: '給讀者的金鑰' }), h('p', { id: 'pub-key', class: 'mono', text: p.key }),
        h('div', { class: 'row' }, h('button', { id: 'copy-key', text: '複製金鑰', onclick: async e => { e.target.textContent = (await copyText(p.key)) ? '已複製' : '複製失敗'; } }),
            h('button', { id: 'copy-link', text: '複製分享連結', onclick: async e => { e.target.textContent = (await copyText(link)) ? '已複製' : '複製失敗'; } })),
        h('p', { class: 'muted', text: `分享連結：${link}（金鑰在 # 後面，瀏覽器不會把它送給伺服器）` }),
        h('h3', { text: '你的管理碼（用來更新與刪除）' }), token,
        h('div', { class: 'row' }, h('button', { id: 'show-token', text: '顯示', onclick: e => { const shown = token.dataset.shown === '1'; token.textContent = shown ? '••••••••••••（按「顯示」）' : p.token; token.dataset.shown = shown ? '0' : '1'; e.target.textContent = shown ? '顯示' : '隱藏'; } }),
            h('button', { id: 'download-secrets', text: '下載金鑰與管理碼備份', onclick: () => {
                const blob = new Blob([JSON.stringify({ name: d.name, key: p.key, manage_token: p.token, lookup_id: p.id }, null, 2)], { type: 'application/json' });
                const a = h('a', { href: URL.createObjectURL(blob), download: `siios-book-${d.id}-keys.json` }); document.body.append(a); a.click(); a.remove();
            } })),
        h('h3', { text: '狀態' }), statusBox,
        h('label', { class: 'inline' }, declare, '我確認：這是我自己的創作，或已取得原作者同意轉載。'),
        h('div', { class: 'row' }, btn, h('button', { id: 'delete-cloud', class: 'danger', text: '刪除雲端版', onclick: async () => {
            if (!await askConfirm('只會刪除雲端版，已經被下載的副本刪不掉。\n確定要刪除雲端版嗎？', { danger: true, ok: '刪除雲端版' })) return;
            try {
                const r = await api('DELETE', `/api/v1/packages/${p.id}`, { headers: { 'x-manage-secret': manageSecret(p.token) } });
                if (r.status !== 200 && r.status !== 404) { say('bad', apiError(r)); return; }
                d.publish = null; persist(); rerender();
                $('#msg').replaceChildren(box('ok', h('span', { id: 'delete-done', text: r.data?.removed ? '已刪除，並依原作者的主張永久撤下。' : '已刪除雲端版。已經被下載的副本刪不掉。' })));
            } catch (e) { say('bad', e.message); }
        } })));
    return wrap;
}

async function refreshStatus(d) {
    const box_ = $('#status-box'); if (!box_ || !d.publish) return;
    try {
        const r = await api('GET', `/api/v1/packages/${d.publish.id}/manage`, { headers: { 'x-manage-secret': manageSecret(d.publish.token) } });
        if (r.status === 404) { box_.replaceChildren(box('warn', '雲端找不到這個包（可能已經被刪除）。'), h('button', { id: 'forget', text: '清除這份草稿的上傳紀錄', onclick: () => { d.publish = null; persist(); render(); } })); return; }
        if (r.status !== 200) { box_.replaceChildren(box('bad', apiError(r))); return; }
        const s = r.data;
        const kids = [];
        if (s.status === 'active') kids.push(box('ok', h('span', { id: 'status-text', text: '上架中，讀者可以用金鑰取用。' })));
        if (s.status === 'held') {
            kids.push(box('warn', h('strong', { id: 'status-text', text: '有人以原作者的身分提出了主張，這個包暫停下載。' }), h('p', { text: `出處：${s.claim.source_url}` }), s.claim.note ? h('p', { text: `備註：${s.claim.note}` }) : null,
                h('p', { text: `${fmtDate(s.claim.removes_at)} 之前沒有異議，就會永久撤下，並記下內容指紋（原封不動再上傳會被擋）。` })));
            const note = h('textarea', { id: 'objection-note', placeholder: '你的說明（選填）：為什麼這是你的作品？' });
            kids.push(h('div', {}, h('label', { text: '我要異議' }), note, h('div', { class: 'row' }, h('button', { id: 'objection', class: 'primary', text: '提出異議（交給 SIIOS 作者處理）', onclick: async e => {
                e.target.disabled = true;
                try { const o = await api('POST', `/api/v1/packages/${d.publish.id}/objection`, { headers: { 'x-manage-secret': manageSecret(d.publish.token) }, json: { note: note.value } }); if (o.status !== 200) $('#msg').replaceChildren(box('bad', apiError(o))); }
                catch (err) { $('#msg').replaceChildren(box('bad', err.message)); }
                refreshStatus(d);
            } }))));
        }
        if (s.status === 'disputed') kids.push(box('warn', h('span', { id: 'status-text', text: '爭議處理中：這個包暫停下載，等 SIIOS 作者處理。' })));
        if (s.status === 'removed') kids.push(box('bad', h('span', { id: 'status-text', text: '這個包已經永久撤下（原作者提出主張，沒有異議）。同一份內容不能再上傳。' })));
        box_.replaceChildren(...kids);
    } catch (e) { box_.replaceChildren(box('bad', e.message)); }
}

render();
