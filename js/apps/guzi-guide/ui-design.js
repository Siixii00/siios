// 設計分頁：圖層編輯器（排版＋即時預覽），使用者和角色共用。
// 使用者自己設計 → 存進自己的圖鑑；角色設計的草稿（AI 產生）→ 可以微調，再決定讓她訂製（花她的零用錢）。
import { createElement, createToast } from '../../components.js';
import { askConfirm } from '../../core/dialogs.js';
import { KINDS, KIND_GROUPS, FINISHES, selectable } from './data.js';
import {
    emptyDesign, normalizeDesign, addLayer, updateLayer, removeLayer, moveLayer, duplicateLayer, hitLayer,
    aspectOf, placeNew, designCost, describeDesign, needsDescription, setKind, SHAPES, MAX_LAYERS, MAX_IMAGE_CHARS, MAX_DESC
} from './design.js';
import { isDiecut, marginOf, MARGIN_MM } from './diecut.js';
import { solidOf, partsOf, isDisc, backAspectOf } from './form3d.js';
import { drawBack } from './canvas-disc.js';
import { MAX_TRACKS, MAX_NAME, normalizeDisc, albumToDisc, parseTracks, tracksText } from './disc-core.js';
import { drawDesign, drawArtOnly, slotsOf } from './canvas-render.js';
import { loadCharMap, charStateOf, addMyDesign, loadMusic } from './store.js';
import { runDesigns, commission } from './design-run.js';
import { VERSIONS } from './char-design.js';
import { chipRow } from './ui-shop.js';
import { getVisionMode, describeImage } from '../../core/vision-describe.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SWATCHES = ['#fff8f0', '#fde8d8', '#f4d9a6', '#e8f1f8', '#e3f0ee', '#ece8f6', '#f6e3ea', '#2f2a26'];
const EMOJIS = ['🌙', '⭐', '🌸', '🍓', '🐰', '🐱', '🍵', '☁️', '🎀', '🔮', '🦋', '🍀', '💫', '🎧', '📖', '🧸'];
const TYPE_LABEL = { text: '文字', emoji: '貼圖', shape: '形狀', avatar: '頭像', image: '圖片' };
const SHAPE_LABEL = { circle: '圓', heart: '愛心', star: '星星', square: '方' };

// 草稿：切換分頁不會消失。by 是設計者（'me' 或角色 id）
const fresh = () => ({ design: emptyDesign('badge'), name: '', by: 'me', why: '', selected: null });
let draft = fresh();
let designing = false;
let versions = []; // 角色這次一次設計的幾個版本（就是 draft 同一種物件，改了會跟著留下）；挑到哪個，draft 就換成哪個
let thumbHook = null; // 版本小圖在頭像載入完後要重畫
const imageCache = new Map();
let redrawHook = null;

// 從圖鑑的設計作品「再編輯」：當成新草稿打開（存檔會是新的一筆）
export function openDraft(item) { draft = { design: normalizeDesign(item.design), name: item.name, by: 'me', why: '', selected: null }; }

export function imageGetter(characters) {
    return layer => {
        const src = layer.type === 'avatar' ? characters.find(c => c.id === layer.ref)?.avatar : layer.src;
        if (!src) return null;
        let img = imageCache.get(src);
        if (!img) {
            img = new Image();
            if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';
            img.onload = () => { redrawHook?.(); thumbHook?.(); };
            img.src = src;
            imageCache.set(src, img);
        }
        return img.complete && img.naturalWidth ? img : null;
    };
}

export function renderTo(design, width, getImage, artOnly = false) {
    const c = document.createElement('canvas');
    c.width = width; c.height = Math.round(width / aspectOf(design.kind));
    (artOnly ? drawArtOnly : drawDesign)(c.getContext('2d'), design, c.width, c.height, { getImage });
    return c;
}

// 設計裡的圖片（上傳的、頭像）要載入完才畫得出來，不然會缺一塊；最多等 ms 毫秒（圖片壞掉或頭像已經不在了就不再等）
export async function imagesReady(design, getImage, ms = 1500) {
    const layers = design.layers.filter(l => l.type === 'image' || l.type === 'avatar');
    for (let t = 0; t < ms && layers.some(l => !getImage(l)); t += 100) await new Promise(r => setTimeout(r, 100));
}

// 上傳的圖縮小成 data URL（越縮越小直到夠小），設計稿只收小圖
function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file), img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            for (const [max, q] of [[480, 0.82], [360, 0.72], [260, 0.62], [180, 0.55]]) {
                const k = Math.min(1, max / Math.max(img.width, img.height));
                const c = document.createElement('canvas');
                c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
                const x = c.getContext('2d');
                x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
                const d = c.toDataURL('image/jpeg', q);
                if (d.length <= MAX_IMAGE_CHARS) return resolve(d);
            }
            reject(new Error('這張圖太大了，換一張小一點的'));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('讀不到這張圖')); };
        img.src = url;
    });
}

const layerLabel = l => (l.type === 'text' || l.type === 'emoji' ? `${TYPE_LABEL[l.type]}・${l.text}` : l.type === 'shape' ? `形狀・${SHAPE_LABEL[l.shape]}` : TYPE_LABEL[l.type]);

export async function drawDesignTab(page, ctx) {
    const { characters } = ctx;
    const map = await loadCharMap();
    const designer = ctx.char();
    const by = draft.by !== 'me' ? characters.find(c => c.id === draft.by) : null;
    if (draft.by !== 'me' && !by) draft.by = 'me'; // 設計者（角色）已經不在了
    const getImage = imageGetter(characters);
    const music = await loadMusic().catch(() => ({ songs: [], albums: [] })); // CD、黑膠、卡帶選專輯用
    const vision = await getVisionMode().catch(() => 'none'); // 'aux'／'main' 看得到圖（可以請 AI 寫敘述）；'none' 看不到

    // ── 請角色設計 ──
    if (designer) {
        const card = createElement('div', 'gz-card');
        const labels = [`讓 ${designer.name} 設計一個`, `一次設計 ${VERSIONS} 個版本`];
        const ask = createElement('button', 'gz-btn gz-big', { textContent: labels[0] });
        const many = createElement('button', 'gz-btn gz-ghost gz-big', { textContent: labels[1] });
        ask.style.marginBottom = '0'; many.style.marginBottom = '0';
        const start = async (count, btn, label) => {
            if (designing) return;
            designing = true; ask.disabled = many.disabled = true; btn.textContent = `${designer.name} 構思中…`;
            try {
                const drafts = (await runDesigns(designer.id, '', count)).map(r => ({ design: r.design, name: r.name, by: designer.id, why: r.why, selected: null }));
                if (count > 1 && drafts.length < count) createToast(`只設計出 ${drafts.length} 個版本`);
                versions = drafts.length > 1 ? drafts : [];
                draft = drafts[0];
            } catch (e) { createToast(e?.message || '沒有成功', 'error'); designing = false; ask.disabled = many.disabled = false; btn.textContent = label; return; }
            designing = false;
            ctx.refresh();
        };
        ask.onclick = () => start(1, ask, labels[0]);
        many.onclick = () => start(VERSIONS, many, labels[1]);
        const row = createElement('div', 'gz-actions');
        row.append(ask, many);
        card.append(chipRow(ctx), createElement('div', 'gz-muted', { textContent: `${designer.name} 的零用錢 $${charStateOf(map, designer.id).balance}・設計是草稿，訂製才會花她的錢・一次設計多個版本會用掉約 ${VERSIONS} 倍的 token` }), row);
        page.appendChild(card);

        // 這次的幾個版本：點哪個，下面的編輯器就換成哪個
        versions = versions.filter(v => characters.some(c => c.id === v.by)); // 設計者已經不在了
        const thumbs = [];
        if (versions.length) {
            const strip = createElement('div', 'gz-card');
            strip.appendChild(createElement('div', 'gz-label', { textContent: '她這次設計的版本（點一個來看、來改）' }));
            const vrow = createElement('div', 'gz-versions');
            versions.forEach((v, i) => {
                const b = createElement('button', 'gz-ver' + (v === draft ? ' on' : ''));
                const cv = document.createElement('canvas');
                const paint = () => { const t = renderTo(v.design, 120, getImage); cv.width = t.width; cv.height = t.height; cv.getContext('2d').drawImage(t, 0, 0); };
                paint(); thumbs.push(paint);
                const cost = designCost(v.design), bal = charStateOf(map, v.by).balance;
                b.append(cv);
                b.insertAdjacentHTML('beforeend', `<span>${esc(v.name)}</span><small>${esc(KINDS[v.design.kind].name)}・$${cost}${cost > bal ? '（不夠）' : ''}</small>`);
                b.title = `版本 ${i + 1}`;
                b.onclick = () => { draft = v; ctx.refresh(); };
                vrow.appendChild(b);
            });
            strip.appendChild(vrow);
            page.appendChild(strip);
        }
        thumbHook = thumbs.length ? () => thumbs.forEach(f => f()) : null;
    }

    // ── 角色草稿的橫幅（改了工藝或種類，訂製費會跟著變）──
    let updateBanner = () => {};
    if (by) {
        const bal = charStateOf(map, by.id).balance;
        const banner = createElement('div', 'gz-card gz-banner');
        banner.innerHTML = `<strong>${esc(by.name)} 設計了「${esc(draft.name)}」</strong>${draft.why ? `<p class="gz-story">「${esc(draft.why)}」</p>` : ''}`;
        const costLine = createElement('div', 'gz-muted');
        banner.appendChild(costLine);
        const row = createElement('div', 'gz-actions');
        const order = createElement('button', 'gz-btn', { textContent: `讓 ${by.name} 訂製` });
        updateBanner = () => {
            const cost = designCost(draft.design);
            costLine.textContent = `訂製費 $${cost}（${by.name} 的零用錢 $${bal}）${cost > bal ? '・不夠，換便宜一點的工藝或種類吧' : ''}`;
            order.disabled = cost > bal;
        };
        updateBanner();
        order.onclick = async () => {
            order.disabled = true;
            try {
                await commission(by.id, { design: draft.design, name: draft.name, thumb: renderTo(draft.design, 160, getImage).toDataURL('image/png') });
            } catch (e) { createToast(e?.message || '沒有成功', 'error'); order.disabled = false; return; }
            createToast(`${by.name} 訂製了「${draft.name}」`);
            const id = by.id;
            versions = versions.filter(v => v !== draft);
            draft = fresh();
            ctx.go('album', id);
        };
        const drop = createElement('button', 'gz-btn gz-ghost', { textContent: '放棄草稿' });
        drop.onclick = () => { versions = versions.filter(v => v !== draft); draft = fresh(); ctx.refresh(); };
        row.append(order, drop);
        banner.appendChild(row);
        page.appendChild(banner);
    }

    // ── 編輯器 ──
    const ed = createElement('div', 'gz-editor');
    ed.innerHTML = `
      <div class="gz-label">商品</div><div class="gz-chips" data-groups></div>
      <div class="gz-chips" data-kinds></div>
      <div class="gz-label">預覽</div><div class="gz-chips" data-view></div>
      <div class="gz-stage"><canvas class="gz-canvas"></canvas></div>
      <div class="gz-stage3d" data-3d hidden></div>
      <div class="gz-label">工藝</div><div class="gz-chips" data-finishes></div>
      <div class="gz-label" data-bglabel>底色</div><div class="gz-swatches" data-swatches></div>
      <div data-margin hidden></div>
      <div data-parts hidden></div>
      <div data-disc hidden></div>
      <div class="gz-label">加圖層<small data-count></small></div><div class="gz-chips" data-add></div>
      <div class="gz-card gz-panel" data-panel></div>
      <div class="gz-layers" data-layers></div>
      <input class="gz-name" data-name type="text" maxlength="14" placeholder="作品名稱">
      <div class="gz-label">敘述（角色逛店時讀的是這句話，不是圖）</div>
      <div class="gz-desc"><input class="gz-name" data-desc type="text" maxlength="${MAX_DESC}" placeholder="這張圖畫的是什麼，例如：戴著貓耳的月亮，粉色背景"><button class="gz-btn gz-ghost" data-gen hidden>幫我產生</button></div>
      <div class="gz-note" data-descnote></div>
      <div class="gz-actions"><button class="gz-btn" data-save>存進我的圖鑑</button><button class="gz-btn gz-ghost" data-export>匯出圖片</button><button class="gz-btn gz-ghost" data-clear>清空</button></div>
      <input type="file" accept="image/*" data-file hidden>`;
    page.appendChild(ed);
    const $ = sel => ed.querySelector(sel);
    const canvas = $('canvas');

    // 畫布：依商品比例決定大小，並配合螢幕像素密度
    function redraw() {
        if (mode === 'back' && !isDisc(draft.design.kind)) { mode = 'flat'; renderView(); } // 換成沒有背面的商品
        const back = mode === 'back', aspect = back ? backAspectOf(draft.design.kind) : aspectOf(draft.design.kind);
        const stage = $('.gz-stage'), cs = getComputedStyle(stage);
        const avail = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); // 扣掉 padding，畫布才不會被容器擠扁
        const w = Math.min(avail > 0 ? avail : 300, 320, 340 * aspect), h = w / aspect, dpr = window.devicePixelRatio || 1;
        canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
        canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
        const c = canvas.getContext('2d');
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (back) drawBack(c, draft.design, w, h); else drawDesign(c, draft.design, w, h, { getImage, selectedId: draft.selected });
        viewer?.show(draft.design);
        updateNote();
    }
    redrawHook = redraw;

    // 敘述：AI 看不到圖，角色逛店讀的是這句話。有圖片或頭像又沒寫時提醒；API 看得到圖（或接了輔助看圖 API）就可以請 AI 看圖寫一句
    function updateNote() {
        $('[data-descnote]').textContent = !needsDescription(draft.design) ? ''
            : vision === 'none' ? '你的 AI 看不到圖片，角色不知道這張圖畫了什麼。請在上面寫一句敘述；或到「設定 → API 設定」接一個輔助看圖 API，就能請 AI 幫你寫。'
                : '這份設計有圖片或頭像，但還沒有敘述，角色只會知道「有一張圖」。可以自己寫，也可以按「幫我產生」請 AI 看圖寫一句。';
    }

    // 平面／3D：3D 是用同一張畫好的圖貼在立體的外形上（three-product.js）；要拖曳圖層請切回平面。載入或 WebGL 失敗就留在平面
    let viewer = null, mode = 'flat', switching = false;
    const stage2d = $('.gz-stage'), host3d = $('[data-3d]');
    async function setMode(m) {
        if (switching || m === mode) return;
        switching = true;
        try {
            if (m === '3d') {
                stage2d.hidden = true; host3d.hidden = false; // 先顯示出來，舞台才量得到寬度
                const { mountStudio } = await import('./ui-studio.js');
                viewer = await mountStudio(host3d, (design, artOnly) => renderTo(design, 512, getImage, artOnly), () => draft.name.trim() || 'guzi');
                viewer.show(draft.design);
                mode = '3d';
            } else {
                viewer?.dispose(); viewer = null; host3d.hidden = true; stage2d.hidden = false; mode = m; // 平面或背面（背面只有音樂周邊有）
                redraw();
            }
        } catch (e) {
            viewer = null; host3d.hidden = true; stage2d.hidden = false; mode = 'flat';
            createToast(e?.message || '3D 預覽沒有成功', 'error');
        }
        switching = false;
        renderView();
    }
    const renderView = () => { $('[data-view]').replaceChildren(); chips($('[data-view]'), [['flat', '平面'], ...(isDisc(draft.design.kind) ? [['back', '背面']] : []), ['3d', '3D']], mode, setMode); };

    const chips = (host, entries, current, onPick) => {
        host.replaceChildren();
        entries.forEach(([id, label]) => {
            const b = createElement('button', 'gz-chip' + (id === current ? ' on' : ''), { textContent: label });
            b.onclick = () => { onPick(id); };
            host.appendChild(b);
        });
    };
    const setDesign = patch => { draft.design = { ...draft.design, ...patch }; redraw(); renderStatic(); updateBanner(); };
    // 立體實物的部位：顏色拖動時只重畫（不重建面板，色盤才不會被關掉），款式換了才重建面板
    const setParts = (patch, rebuild) => { draft.design = { ...draft.design, parts: { ...partsOf(draft.design), ...patch } }; redraw(); if (rebuild) renderStatic(); };
    // 選音樂 App 的專輯：把曲目表複製進設計稿（之後專輯怎麼改，這件商品都不變）；封面還是空的就順便放一張
    async function pickAlbum(id) {
        const album = music.albums.find(a => a.id === id);
        if (!album) return;
        draft.design = { ...draft.design, disc: albumToDisc(album, music.songs) };
        if (album.songIds.length > MAX_TRACKS) createToast(`這張專輯有 ${album.songIds.length} 首，背面只放得下前 ${MAX_TRACKS} 首`);
        if (!draft.design.layers.length) await addCover(album);
        renderStatic(); redraw(); renderPanel();
    }
    // 專輯有封面網址就試著把圖抓下來放成圖片圖層；網址不讓別的網站讀取就退回文字封面（專輯名稱加 🎵）
    async function addCover(album) {
        if (album.cover) {
            try { add({ type: 'image', src: await fileToDataUrl(await (await fetch(album.cover)).blob()), scale: 4 }); return; }
            catch (_) { createToast('專輯封面的圖抓不下來（那個網址不讓別的網站讀取），先用文字封面；想用原圖請自己上傳圖片'); }
        }
        add({ type: 'emoji', text: '🎵', scale: 1.6 });
        add({ type: 'text', text: album.name.slice(0, 12), y: 0.78 });
    }

    let shownKind = null, kindGroup = null; // 商品按鈕分兩排：先選分組，再選商品；換了商品（含載入別的稿）就跟著換到那一組
    function renderStatic() {
        if (draft.design.kind !== shownKind) { shownKind = draft.design.kind; kindGroup = KINDS[shownKind].group; renderView(); }
        chips($('[data-groups]'), KIND_GROUPS.map(g => [g, g]), kindGroup, g => { kindGroup = g; renderStatic(); });
        chips($('[data-kinds]'), Object.entries(KINDS).filter(([id, k]) => k.group === kindGroup && selectable(id, draft.design.kind)).map(([id, k]) => [id, `${k.name} $${k.base}`]), draft.design.kind, id => { draft.design = setKind(draft.design, id); redraw(); renderStatic(); updateBanner(); });
        chips($('[data-finishes]'), Object.entries(FINISHES).map(([id, f]) => [id, f.mult === 1 ? f.name : `${f.name} ×${f.mult}`]), draft.design.finish, id => setDesign({ finish: id }));
        const sw = $('[data-swatches]');
        sw.replaceChildren();
        SWATCHES.forEach(c => {
            const b = createElement('button', 'gz-swatch sx-keep' + (c === draft.design.bg ? ' on' : ''), { 'aria-label': '底色 ' + c }); // sx-keep：深色模式下色塊不被濾鏡改色，才會和畫布上的顏色一致
            b.style.background = c; b.onclick = () => setDesign({ bg: c });
            sw.appendChild(b);
        });
        const pick = createElement('input', 'gz-colorpick sx-keep', { type: 'color', value: draft.design.bg, 'aria-label': '自訂底色' });
        pick.oninput = () => { draft.design = { ...draft.design, bg: pick.value }; redraw(); };
        sw.appendChild(pick);
        const die = isDiecut(draft.design.kind), mbox = $('[data-margin]'); // 照圖案切的商品：沒有底色，改成調留邊
        $('[data-bglabel]').hidden = sw.hidden = die;
        mbox.hidden = !die; mbox.replaceChildren();
        if (die) {
            const value = marginOf(draft.design), row = createElement('label', 'gz-slider'), out = createElement('output', '', { textContent: value + ' mm' });
            const input = createElement('input', '', { type: 'range', min: MARGIN_MM[0], max: MARGIN_MM[1], step: MARGIN_MM[2], value });
            input.oninput = () => { draft.design = { ...draft.design, margin: +input.value }; out.textContent = input.value + ' mm'; redraw(); };
            row.append(createElement('span', '', { textContent: '留邊' }), input, out);
            mbox.append(row, createElement('div', 'gz-label', { textContent: '用下面的「加圖層」→「圖片」上傳一張圖（白底或透明底會自動去背），會沿著圖案往外留邊切出形狀。分開的圖案會接在一起。' }));
        }
        const solid = solidOf(draft.design.kind), box = $('[data-parts]');
        $('[data-bglabel]').textContent = solid ? `${solid.main.label}（主色）` : '底色';
        box.hidden = !solid; box.replaceChildren();
        if (solid) {
            const parts = partsOf(draft.design);
            box.appendChild(createElement('div', 'gz-label', { textContent: '部位（立體商品）' }));
            solid.parts.forEach(s => {
                if (s.choices) { const name = box.appendChild(createElement('div', 'gz-muted', { textContent: s.label })); name.style.marginTop = '6px'; chips(box.appendChild(createElement('div', 'gz-chips')), s.choices, parts[s.key], id => setParts({ [s.key]: id }, true)); return; }
                const pick = createElement('input', 'gz-colorpick sx-keep', { type: 'color', value: parts[s.key], 'aria-label': s.label });
                pick.oninput = () => setParts({ [s.key]: pick.value });
                box.appendChild(createElement('label', 'gz-slider')).append(createElement('span', '', { textContent: s.label }), pick);
            });
            box.appendChild(createElement('div', 'gz-note', { textContent: isDisc(draft.design.kind)
                ? '封面（卡帶是標籤）用下面的「加圖層」畫：貼圖、文字、頭像、圖片都可以。背面的曲目表由程式排，不能放圖層。切到上面的「3D」看整個立體的外形。'
                : solid.cutout
                    ? '用下面的「加圖層」→「圖片」上傳一張 Q 版圖（白底、透明底都可以，會自動去背；背景不是單色就不去背），切到上面的「3D」，輪廓就會變成一個圓鼓鼓的娃娃。平面只是排版用的畫布，還可以再加文字、貼圖。'
                    : '臉（印刷範圍）用下面的「加圖層」畫：貼圖、文字、頭像、圖片都可以。平面是正面的樣子，切到上面的「3D」看整個立體的外形。' }));
        }
        const dbox = $('[data-disc]');
        dbox.hidden = !isDisc(draft.design.kind); dbox.replaceChildren();
        if (isDisc(draft.design.kind)) { // 音樂周邊：背面的專輯資料（選專輯會自動填，也可以自己填、自己改）
            const disc = draft.design.disc;
            dbox.appendChild(createElement('div', 'gz-label', { textContent: '專輯（背面會自動排成曲目表，切到上面的「背面」看）' }));
            const sel = createElement('select', 'gz-select');
            sel.innerHTML = `<option value="">${music.albums.length ? '選音樂 App 的專輯…' : '音樂 App 還沒有專輯（可以自己填）'}</option>` + music.albums.map(a => `<option value="${esc(a.id)}">${esc(a.name)}（${a.songIds.length} 首）</option>`).join('');
            sel.onchange = () => { if (sel.value) pickAlbum(sel.value); };
            const name = createElement('input', 'gz-name', { type: 'text', maxlength: MAX_NAME, placeholder: '專輯名稱', value: disc.name });
            const artist = createElement('input', 'gz-name', { type: 'text', maxlength: MAX_NAME, placeholder: '歌手', value: disc.artist });
            const tracks = createElement('textarea', 'gz-name', { rows: 6, placeholder: `曲目，一行一首（最多 ${MAX_TRACKS} 首）；曲名後面可以接長度，例如：晚安曲 3:25`, value: tracksText(disc.tracks) });
            const setDisc = patch => { draft.design = { ...draft.design, disc: normalizeDisc({ ...draft.design.disc, ...patch }) }; redraw(); };
            name.oninput = () => setDisc({ name: name.value });
            artist.oninput = () => setDisc({ artist: artist.value });
            tracks.oninput = () => setDisc({ tracks: parseTracks(tracks.value) });
            dbox.append(sel, name, artist, tracks);
        }
        $('[data-count]').textContent = `（${draft.design.layers.length}/${MAX_LAYERS}）`;
        $('[data-name]').value = draft.name;
        $('[data-desc]').value = draft.design.desc || '';
        updateNote();
        $('[data-save]').textContent = by ? '改存進我的圖鑑' : '存進我的圖鑑';
    }

    function select(id) { draft.selected = id; redraw(); renderPanel(); }
    const patch = p => { draft.design = updateLayer(draft.design, draft.selected, p); redraw(); };
    const sel = () => draft.design.layers.find(l => l.id === draft.selected);

    function renderPanel() {
        const panel = $('[data-panel]'), layers = $('[data-layers]'), l = sel();
        panel.replaceChildren(); layers.replaceChildren();
        $('[data-count]').textContent = `（${draft.design.layers.length}/${MAX_LAYERS}）`;
        [...draft.design.layers].reverse().forEach(x => {
            const b = createElement('button', 'gz-layer' + (x.id === draft.selected ? ' on' : ''), { textContent: layerLabel(x) });
            b.onclick = () => select(x.id);
            layers.appendChild(b);
        });
        if (!l) { panel.appendChild(createElement('div', 'gz-muted', { textContent: '點畫布上的圖層，或用上面的按鈕新增，就能調整它。拖曳可以移動位置。' })); return; }
        const body = createElement('div', 'gz-props');
        if (l.type === 'text' || l.type === 'emoji') {
            const t = createElement('input', 'gz-name', { type: 'text', value: l.text, maxlength: l.type === 'text' ? 12 : 4, placeholder: l.type === 'text' ? '文字' : 'emoji' });
            t.oninput = () => patch({ text: t.value });
            body.appendChild(t);
        }
        if (l.type === 'emoji') {
            const row = createElement('div', 'gz-emojis');
            EMOJIS.forEach(e => { const b = createElement('button', 'gz-emoji', { textContent: e }); b.onclick = () => { patch({ text: e }); renderPanel(); }; row.appendChild(b); });
            body.appendChild(row);
        }
        if (l.type === 'shape') chips(body.appendChild(createElement('div', 'gz-chips')), SHAPES.map(s => [s, SHAPE_LABEL[s]]), l.shape, s => { patch({ shape: s }); renderPanel(); });
        if (l.type === 'avatar') {
            const s = createElement('select', 'gz-select');
            s.innerHTML = characters.map(c => `<option value="${esc(c.id)}"${c.id === l.ref ? ' selected' : ''}>${esc(c.name)}${c.avatar ? '' : '（沒有頭像）'}</option>`).join('');
            s.onchange = () => patch({ ref: s.value });
            body.appendChild(s);
        }
        if (l.type === 'text' || l.type === 'shape') {
            const c = createElement('input', 'gz-colorpick sx-keep', { type: 'color', value: l.color, 'aria-label': '顏色' });
            c.oninput = () => patch({ color: c.value });
            body.appendChild(createElement('label', 'gz-slider')).append(createElement('span', '', { textContent: '顏色' }), c);
        }
        [['大小', 'scale', 0.2, 4, 0.05, v => v.toFixed(2) + '×'], ['旋轉', 'rot', -180, 180, 1, v => v + '°'], ['透明度', 'opacity', 0.1, 1, 0.05, v => Math.round(v * 100) + '%']].forEach(([label, key, min, max, step, fmt]) => {
            const row = createElement('label', 'gz-slider');
            const input = createElement('input', '', { type: 'range', min, max, step, value: l[key] });
            const out = createElement('output', '', { textContent: fmt(l[key]) });
            input.oninput = () => { patch({ [key]: +input.value }); out.textContent = fmt(+input.value); };
            row.append(createElement('span', '', { textContent: label }), input, out);
            body.appendChild(row);
        });
        const acts = createElement('div', 'gz-actions');
        [['上移', () => { draft.design = moveLayer(draft.design, l.id, 'up'); }], ['下移', () => { draft.design = moveLayer(draft.design, l.id, 'down'); }],
            ['複製', () => { try { const r = duplicateLayer(draft.design, l.id); draft.design = r.design; draft.selected = r.layer.id; } catch (e) { createToast(e.message, 'error'); } }],
            ['刪除', () => { draft.design = removeLayer(draft.design, l.id); draft.selected = null; }]].forEach(([label, fn]) => {
            const b = createElement('button', 'gz-btn gz-ghost', { textContent: label });
            b.onclick = () => { fn(); redraw(); renderPanel(); };
            acts.appendChild(b);
        });
        panel.append(body, acts);
    }

    function add(partial) {
        try { const r = addLayer(draft.design, placeNew(slotsOf(draft.design.kind), partial, draft.design.layers)); draft.design = r.design; select(r.layer.id); }
        catch (e) { createToast(e.message, 'error'); }
    }
    const addRow = $('[data-add]');
    [['文字', () => add({ type: 'text', text: '文字', y: 0.78 })], ['貼圖', () => add({ type: 'emoji', text: '⭐', scale: 1.6 })],
        ['形狀', () => add({ type: 'shape', shape: 'circle', color: '#f4d9a6', scale: 2, opacity: 0.7 })],
        ['頭像', () => add({ type: 'avatar', ref: designer?.id || characters[0]?.id || '', scale: 2 })],
        ['圖片', () => $('[data-file]').click()]].forEach(([label, fn]) => {
        const b = createElement('button', 'gz-chip', { textContent: '＋ ' + label });
        b.onclick = fn;
        addRow.appendChild(b);
    });
    $('[data-file]').onchange = async e => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        try { add({ type: 'image', src: await fileToDataUrl(file), scale: solidOf(draft.design.kind)?.cutout || isDiecut(draft.design.kind) ? 4 : 2 }); } catch (err) { createToast(err.message, 'error'); } // 棉花娃娃：放大到幾乎填滿版面（placeNew 會夾到版面放得下的大小）
    };

    // 拖曳移動：點到哪個圖層就選它，拖就移動；沒點到圖層就取消選取
    let drag = null;
    const norm = e => { const r = canvas.getBoundingClientRect(); return { nx: (e.clientX - r.left) / r.width, ny: (e.clientY - r.top) / r.height }; };
    canvas.addEventListener('pointerdown', e => {
        if (mode === 'back') return; // 背面是程式排的曲目表，不能放圖層
        const { nx, ny } = norm(e), id = hitLayer(draft.design, nx, ny);
        if (id !== draft.selected) select(id);
        if (id) { const l = sel(); drag = { dx: l.x - nx, dy: l.y - ny }; canvas.setPointerCapture(e.pointerId); }
    });
    canvas.addEventListener('pointermove', e => {
        if (!drag) return;
        const { nx, ny } = norm(e);
        patch({ x: Math.min(1, Math.max(0, nx + drag.dx)), y: Math.min(1, Math.max(0, ny + drag.dy)) });
    });
    const end = () => { drag = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);

    // 名稱、敘述、儲存、匯出、清空
    $('[data-name]').oninput = e => { draft.name = e.target.value; };
    $('[data-desc]').oninput = e => {
        const { desc, ...rest } = draft.design, v = e.target.value.trim();
        draft.design = v ? { ...rest, desc: v } : rest;
        updateNote();
    };
    const gen = $('[data-gen]');
    gen.hidden = vision === 'none';
    gen.onclick = async () => {
        gen.disabled = true; gen.textContent = 'AI 看圖中…';
        try {
            const text = await describeImage(renderTo(draft.design, 384, getImage).toDataURL('image/png')); // 轉成 JPEG 的話透明的地方會變黑，所以用 PNG
            draft.design = { ...draft.design, desc: text };
            $('[data-desc]').value = text; updateNote();
        } catch (e) { createToast(e?.name === 'SecurityError' ? '這份設計含有外部圖片，沒辦法交給 AI 看，請自己寫敘述' : (e?.message || '沒有成功'), 'error'); }
        gen.disabled = false; gen.textContent = '幫我產生';
    };
    $('[data-save]').onclick = async () => {
        const name = draft.name.trim() || '我的設計', summary = describeDesign(draft.design); // 草稿等一下會重設，描述要先算好
        await addMyDesign({ name, design: draft.design, thumb: renderTo(draft.design, 160, getImage).toDataURL('image/png') });
        import('../../core/activity-memory.js').then(m => m.rememberActivity({ sourceApp: 'guzi-guide', content: `用戶在谷子圖鑑設計了谷子「${name}」（${summary}）`, importance: 0.4 })).catch(() => {});
        createToast(`已存進圖鑑：${name}（到「我的店」可以上架）`);
        draft = fresh();
        ctx.go('album', 'me');
    };
    $('[data-export]').onclick = () => {
        try {
            renderTo(draft.design, 1024, getImage).toBlob(blob => {
                if (!blob) { createToast('匯出失敗', 'error'); return; }
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob); a.download = (draft.name.trim() || 'guzi') + '.png';
                document.body.appendChild(a); a.click(); a.remove();
                setTimeout(() => URL.revokeObjectURL(a.href), 4000);
            }, 'image/png');
        } catch (_) { createToast('這份設計含有外部圖片，沒辦法匯出', 'error'); }
    };
    $('[data-clear]').onclick = async () => { if (await askConfirm('清空這份設計？')) { draft = fresh(); ctx.refresh(); } };

    renderView();
    renderStatic();
    renderPanel();
    requestAnimationFrame(redraw);
}
