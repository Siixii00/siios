// 作者頁：在瀏覽器裡編輯資源包（世界書、角色卡、卡附帶的世界書）→ 加密 → 上傳書庫 → 管理（更新、刪除、看主張、異議）
// 草稿、金鑰與管理碼只存在這個瀏覽器的 localStorage（貼圖的圖檔放 IndexedDB）。世界書與角色卡的圖片自動拿掉。內容在這裡加密，書庫只收到密文。
import { $, h, box, cfg, api, apiError, navBar, turnstile, askConfirm, copyText, fmtDate, FOOTER, present } from './common.js';
import { faq } from './faq.js';
import { policy } from './policy.js';
import { generateKey, generateManageToken, manageHash, manageSecret, lookupId, newPackageId, validatePackage, encryptPackage, envelopeToText, contentFingerprint, assessPackageRisk, findStContent, contentReminders, SiiosBookError, FORMAT, LIMITS, EXT } from '../js/core/siiosbook.js';
import { decodeShare, shareFields } from '../js/core/chat-skin.js';
import { findReservedCards } from './reserved.js';

// admin.html 是同一個編輯器的後台模式：要先用寄到管理者信箱的登入碼登入，才能匯入檔案
const ADMIN = document.body.dataset.admin === '1';
const admin = ADMIN ? await import('./admin.js') : null;
const LS_KEY = ADMIN ? 'siios_books_admin_drafts_v1' : 'siios_books_drafts_v1';
const DECLARATION = ADMIN ? '我確認：這是我自己的創作，或是原作者本人請我代為匯入的。' : '我確認：這是我自己的創作，或已取得原作者同意轉載；角色卡不是 SillyTavern 現有的角色卡；聊天裝扮是我自己做的，不是搬別人或小手機／其他 App 的；貼圖和字體我有權分享，而且沒有未滿 18 歲角色或真人的性相關圖片。';
const TARGET = { global: '全域', keyword: '關鍵字', theater: '劇場' }, PRIORITY = { front: '前置', middle: '中置', back: '後置' };
const app = $('#app');
let store = { drafts: [], current: null };
try { const v = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); if (v && Array.isArray(v.drafts)) store = v; } catch { /* 沒有草稿 */ }
let persistFailed = false;
// 貼圖的圖檔不進 localStorage：它只有約 5 MB，塞滿了連金鑰、管理碼都存不下
const persist = () => { try { localStorage.setItem(LS_KEY, JSON.stringify(store, (k, v) => (k === 'stickers' ? undefined : v))); } catch { persistFailed = true; } };
async function stickerDb(mode, action) {
    const db = await new Promise((res, rej) => { const r = indexedDB.open(LS_KEY, 1); r.onupgradeneeded = () => r.result.createObjectStore('stickers'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    try {
        return await new Promise((res, rej) => { const tx = db.transaction('stickers', mode), req = action(tx.objectStore('stickers')); tx.oncomplete = () => res(req.result); tx.onerror = tx.onabort = () => rej(tx.error); });
    } finally { db.close(); }
}
const saveStickers = d => stickerDb('readwrite', s => s.put(d.stickers, d.id)).then(() => true, () => false);
for (const d of store.drafts) { try { d.stickers = await stickerDb('readonly', s => s.get(d.id)) || []; } catch { d.stickers = []; } }
const newDraft = () => ({ id: newPackageId(), revision: 1, name: '未命名的書', author: '', license: '', description: '', entries: [], cards: [], stickers: [], fonts: [], nextCard: 1, publish: null, created_at: Date.now() });
if (!store.drafts.length) { store.drafts.push(newDraft()); store.current = store.drafts[0].id; persist(); }
const cur = () => store.drafts.find(d => d.id === store.current) || store.drafts[0];
const newEntry = () => ({ name: '新條目', content: '', keywords: [], target: 'global', priority: 'front', enabled: true });

const toPackage = (d, revision = d.revision) => ({
    format: FORMAT, version: 1, id: d.id, revision, name: d.name, author: d.author, license: d.license, description: d.description, created_at: d.created_at, updated_at: Date.now(),
    worldbook: { entries: d.entries }, cards: d.cards.map(c => ({ ...c, book: c.book || undefined })), ...(d.skins?.length ? { skins: d.skins } : {}),
    ...(d.stickers?.length ? { stickers: d.stickers } : {}), ...(d.fonts?.length ? { fonts: d.fonts } : {})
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

// 聊天裝扮：在 App 的「聊天裝扮」按「分享」拿到分享碼（SIIOSKIN1:…），貼在這裡
function addSkin(d, code) {
    const r = decodeShare(code);
    if (!r.ok) return r.error;
    const skin = shareFields(r.skin);
    skin.name = skin.name || '聊天裝扮';
    (d.skins ||= []).push(skin);
    persist();
    return '';
}
function skinsEditor(d) {
    const wrap = h('div', { id: 'skins' });
    const draw = (error = '') => {
        const code = h('textarea', { id: 'skin-code', placeholder: '貼上分享碼（SIIOSKIN1:…）' });
        wrap.replaceChildren(...present(
            h('p', { class: 'muted', text: '聊天氣泡、顏色與 CSS。在 App「聊天裝扮 → 我的裝扮 → 分享」複製分享碼貼在這裡。背景圖片不會放進來。' }),
            box('warn', h('span', { text: '提醒：禁止把別人做的、或小手機／其他 App 的氣泡搬過來，也禁止使用未經授權的版權圖片，請尊重別人製作的辛勞。有抄襲嫌疑或因此產生的任何後果由上傳者自行負責，開發者概不負責。' })),
            ...(d.skins || []).map((s, i) => h('div', { class: 'card' }, h('strong', { text: s.name }),
                h('div', { class: 'row' }, h('button', { class: 'danger', text: '拿掉這套', onclick: () => { d.skins.splice(i, 1); persist(); draw(); } })))),
            code, error ? box('bad', error) : null,
            h('div', { class: 'row' }, h('button', { id: 'add-skin', text: '＋ 加入這套', onclick: () => draw(addSkin(d, code.value)) }))));
    };
    draw();
    return wrap;
}

// ───── 貼圖與字體 ─────
const readDataURL = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
// 貼圖縮到 320px（保留透明）；1 MB 以內的 GIF 保留原檔才會動。不支援輸出 WebP 的瀏覽器改用 PNG
async function stickerSrc(f) {
    if (f.type === 'image/gif' && f.size <= 1024 * 1024) return readDataURL(f);
    const bmp = await createImageBitmap(f);
    const scale = Math.min(1, 320 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * scale)); c.height = Math.max(1, Math.round(bmp.height * scale));
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const webp = c.toDataURL('image/webp', 0.9);
    return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/png');
}
function stickersEditor(d) {
    const wrap = h('div', { id: 'stickers' });
    const draw = (error = '') => {
        d.stickers ||= [];
        const fileIn = h('input', { type: 'file', id: 'sticker-files', accept: 'image/png,image/jpeg,image/webp,image/gif', multiple: true });
        const save = async problem => { draw(await saveStickers(d) ? problem : '這個瀏覽器存不下貼圖（可能是無痕模式），關掉頁面要重新選。'); };
        fileIn.addEventListener('change', async () => {
            let problem = '';
            for (const f of fileIn.files) {
                if (d.stickers.length >= LIMITS.stickers) { problem = `貼圖最多 ${LIMITS.stickers} 張`; break; }
                try { d.stickers.push({ name: f.name.replace(/\.[^.]+$/, '').slice(0, LIMITS.stickerName), src: await stickerSrc(f) }); }
                catch { problem = `${f.name}：讀不出這張圖`; }
            }
            await save(problem);
        });
        wrap.replaceChildren(...present(
            h('p', { class: 'muted', text: '選自己的圖片，在你的瀏覽器裡縮小後一起加密。讀者可以加進自己的貼圖；名稱是角色看到的名字。' }),
            box('warn', h('span', { text: '只能放你有權分享的圖（自己畫的，或作者同意的）。不可以放未滿 18 歲角色的性相關圖片，也不可以放真人的性相關圖片。書庫只存加密後的內容、看不到圖；被回報或主張會撤下，責任由上傳者自負。' })),
            h('div', { class: 'thumbs' }, ...d.stickers.map((s, i) => {
                const name = h('input', { type: 'text', value: s.name, maxlength: String(LIMITS.stickerName), 'aria-label': '貼圖名稱' });
                name.addEventListener('change', () => { s.name = name.value; save(''); });
                return h('figure', {}, h('img', { src: s.src, alt: s.name }), name, h('button', { class: 'danger', text: '拿掉', onclick: () => { d.stickers.splice(i, 1); save(''); } }));
            })),
            h('label', { for: 'sticker-files', text: '加入貼圖（可一次選多張）' }), fileIn, error ? box('bad', error) : null));
    };
    draw();
    return wrap;
}
function fontsEditor(d) {
    const wrap = h('div', { id: 'fonts' });
    const draw = () => {
        d.fonts ||= [];
        wrap.replaceChildren(
            h('p', { class: 'muted', text: '只放下載網址（https:// 開頭、直接指到 TTF／OTF／WOFF 字型檔），書庫不存字型檔。請放你有權分享的字體。讀者下載時是他的瀏覽器直接向那個網站要檔案：GitHub raw、jsDelivr 這類可以，雲端硬碟的分享頁通常不行。' }),
            ...d.fonts.map((f, i) => h('div', { class: 'card' }, textField('名稱', f, 'name', { id: `font${i}-name` }), textField('下載網址', f, 'url', { id: `font${i}-url`, placeholder: 'https://…' }),
                h('div', { class: 'row' }, h('button', { class: 'danger', text: '刪除這個字體', onclick: () => { d.fonts.splice(i, 1); persist(); draw(); } })))),
            h('div', { class: 'row' }, h('button', { id: 'add-font', text: '＋ 新增字體網址', onclick: () => { d.fonts.push({ name: '', url: '' }); persist(); draw(); } })));
    };
    draw();
    return wrap;
}

// ───── 檢查（驗證、圖片、風險）─────
async function check(d, revision) {
    const result = h('div', { id: 'check-result' });
    try {
        const { package: pkg, warnings, imageRemoved } = validatePackage(toPackage(d, revision));
        const st = findStContent(pkg);
        if (st.length && !ADMIN) {
            result.append(box('bad', `⛔ 書庫不接受 SillyTavern 現有的角色卡。這些地方寫著 SillyTavern、酒館角色卡之類的字眼，或角色卡帶有它特有的標記（{{char}}、{{user}}、<START>）：${st.join('、')}。你是原作者本人的話，看本頁最下面的常見問題。`));
            return { ok: false, result };
        }
        const reserved = findReservedCards(pkg);
        if (reserved.length && !ADMIN) {
            result.append(box('bad', `⛔ 書庫不開放上傳「艾爾海森」（原神）的角色卡和貼圖。這些地方出現了他的名字：${reserved.join('、')}。要在背景提到他，請寫在世界書裡。`));
            return { ok: false, result };
        }
        const risk = assessPackageRisk(pkg), reminders = contentReminders(pkg);
        const fp = await contentFingerprint(pkg);
        const bytes = new TextEncoder().encode(JSON.stringify(pkg)).length;
        result.append(...present(box('ok', `✔ 可以上傳：${pkg.worldbook.entries.length} 條世界書、${pkg.cards.length} 張角色卡${pkg.skins ? `、${pkg.skins.length} 套聊天裝扮` : ''}${pkg.stickers ? `、${pkg.stickers.length} 張貼圖` : ''}${pkg.fonts ? `、${pkg.fonts.length} 個字體網址` : ''}，約 ${(bytes / 1024).toFixed(0)} KB（上限 ${LIMITS.bytes / 1024 / 1024} MB）`),
            ...warnings.map(w => box('warn', '⚠ ' + w)),
            st.length ? box('warn', `後台匯入：有酒館的字眼或標記（${st.join('、')}），照樣可以上傳。`) : null,
            reserved.length ? box('warn', `後台匯入：有不開放上傳的角色（${reserved.join('、')}），照樣可以上傳。`) : null,
            risk.blocked ? box('bad', '⛔ 偵測到疑似涉及未成年角色的性內容：SIIOS App 不提供匯入這類內容，請改掉再上傳。') : null,
            pkg.author ? null : box('warn', '⚠ 還沒署名：上傳前要在「作者」欄填筆名'),
            ...reminders.map(r => box('warn', `⚠ ${r.label}：${r.hits.join('、')}（上傳前會再問你一次，讀者匯入時也會看到）`)),
            ...risk.flags.filter(f => !f.severe).map(f => box('warn', '⚠ ' + f.label + '（讀者匯入時會看到這個提醒）'))));
        return { ok: !risk.blocked, pkg, fp, result, imageRemoved, reminders };
    } catch (e) {
        if (!(e instanceof SiiosBookError)) throw e;
        result.append(box('bad', h('strong', { text: e.message }), h('ul', {}, ...e.details.map(t => h('li', { text: t })))));
        return { ok: false, result };
    }
}

// ───── 主畫面 ─────
let ts;
function render() {
    if (ADMIN && !admin.session()) return admin.loginView(app, render);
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
            stickerDb('readwrite', s => s.delete(d.id)).catch(() => {});
            store.drafts = store.drafts.filter(x => x.id !== d.id); if (!store.drafts.length) store.drafts.push(newDraft()); store.current = store.drafts[0].id; persist(); render();
        } }));

    const checkBox = h('div', { id: 'check-area' });
    const checkBtn = h('button', { id: 'check', text: '檢查內容', onclick: async () => { const r = await check(d, d.publish ? d.publish.revision + 1 : d.revision); checkBox.replaceChildren(r.result); } });

    const importing = ADMIN ? admin.importPanel(d, () => { persist(); $('#cards').replaceWith(cardsEditor(d)); $('#wb-entries').replaceWith(entriesEditor(d.entries, 'wb')); }) : null;
    app.replaceChildren(...present(navBar(ADMIN ? '' : 'author'), h('h1', { text: ADMIN ? '後台匯入' : '我要上傳（作者）' }),
        ADMIN ? h('div', { class: 'row' }, h('button', { id: 'admin-logout', text: '登出後台', onclick: async () => { await admin.logout(); render(); } })) : null,
        box('info', '在這裡編輯世界書與角色卡（也可以放聊天裝扮、貼圖和字體下載網址），在你的瀏覽器裡加密後上傳。書庫只存加密後的內容；讀者拿到金鑰才看得到。世界書和角色卡裡的圖片會自動拿掉。'),
        persistFailed ? box('warn', '這個瀏覽器存不下草稿（可能是無痕模式），關掉頁面草稿就沒了。') : null,
        draftBar,
        h('h2', { text: '基本資料' }),
        textField('書名', d, 'name', { id: 'f-name' }), h('div', { class: 'grid2' }, textField('作者（筆名，必填）', d, 'author', { id: 'f-author' }), textField('授權說明（選填）', d, 'license', { id: 'f-license', placeholder: '例如 CC BY 4.0' })),
        textField('簡介', d, 'description', { area: true, id: 'f-description' }),
        ADMIN ? importing : box('warn', '世界書和角色卡請自己打字或貼上，不收檔案。書庫不接受 SillyTavern 現有的角色卡。'),
        ADMIN ? null : policy(),
        h('h2', { text: '世界書' }), entriesEditor(d.entries, 'wb'),
        h('h2', { text: '角色卡' }), cardsEditor(d),
        h('h2', { text: '聊天裝扮' }), skinsEditor(d),
        h('h2', { text: '貼圖' }), stickersEditor(d),
        h('h2', { text: '字體' }), fontsEditor(d),
        h('h2', { text: '上傳' }), h('div', { class: 'row' }, checkBtn), checkBox, publishPanel(d, say, render), msg, ADMIN ? null : faq(), FOOTER()));
    if (d.publish) refreshStatus(d);
}
// App 的「上傳到書庫」會帶 #skin=分享碼 過來：放進一份空草稿（目前這份有內容就另開一份），然後把網址上的分享碼拿掉
function takeSkinFromLink() {
    if (ADMIN || !location.hash.startsWith('#skin=')) return;
    const code = decodeURIComponent(location.hash.slice(6));
    history.replaceState(null, '', location.pathname + location.search);
    const r = decodeShare(code);
    if (!r.ok) return;
    let d = cur();
    if (d.publish || d.entries.length || d.cards.length || d.skins?.length || d.stickers?.length || d.fonts?.length) { d = newDraft(); store.drafts.push(d); store.current = d.id; }
    d.name = r.skin.name || '聊天裝扮';
    addSkin(d, code);
}
// ───── 上傳與管理 ─────
function publishPanel(d, say, rerender) {
    const wrap = h('div', { id: 'publish-panel' });
    const declare = h('input', { type: 'checkbox', id: 'declare' });
    const btn = h('button', { id: 'upload', class: 'primary', text: d.publish ? `更新上傳（版本 ${d.publish.revision + 1}）` : '加密並上傳' });
    const tsHolder = h('div', { id: 'turnstile-upload' });
    if (!d.publish && !ADMIN) ts = turnstile(tsHolder); // 更新靠管理碼、後台靠登入，不需要人機驗證
    btn.addEventListener('click', async () => {
        if (!declare.checked) { say('bad', '請先勾選下面的聲明'); return; }
        btn.disabled = true;
        try {
            const first = !d.publish;
            const rev = first ? 1 : d.publish.revision + 1;
            const c = await check(d, rev);
            $('#check-area').replaceChildren(c.result);
            if (!c.ok) { btn.disabled = false; return; }
            if (!c.pkg.author) { say('bad', '上傳要署名：請在「作者」欄填你的筆名'); btn.disabled = false; return; }
            if (c.reminders.length && !(await askConfirm(`偵測到：${c.reminders.map(r => `${r.label}（${r.hits.join('、')}）`).join('；')}。\n確定上傳到書庫嗎？`, { ok: '確定上傳到書庫' }))) { btn.disabled = false; return; }
            let pub = d.publish;
            if (first) { const key = await generateKey(), token = generateManageToken(); pub = { key, token, id: await lookupId(key), revision: 0 }; }
            const text = envelopeToText(await encryptPackage(toPackage(d, rev), pub.key));
            const headers = { 'x-fingerprint': c.fp };
            if (first) headers['x-manage-hash'] = await manageHash(pub.token);
            else headers['x-manage-secret'] = manageSecret(pub.token);
            if (ADMIN) headers['x-admin-session'] = admin.session();
            else if (first) headers['x-turnstile-token'] = await ts.take();
            const r = await api('PUT', `/api/v1/packages/${pub.id}`, { headers, body: text });
            if (first && !ADMIN) ts.reset();
            if (ADMIN && r.status === 401) { admin.forget(); render(); return; }
            if (r.status !== 200 && r.status !== 201) { say('bad', apiError(r)); btn.disabled = false; return; }
            d.publish = { ...pub, revision: rev, published_at: Date.now() }; d.revision = rev; persist();
            rerender();
            $('#msg').replaceChildren(box('ok', h('strong', { id: 'upload-done', text: first ? '上傳完成！' : `已更新到版本 ${rev}。` })));
        } catch (e) { say('bad', e.message || String(e)); btn.disabled = false; }
    });
    if (!d.publish) {
        wrap.append(h('label', { class: 'inline' }, declare, DECLARATION), tsHolder,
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
        h('label', { class: 'inline' }, declare, DECLARATION),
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

takeSkinFromLink();
render();
