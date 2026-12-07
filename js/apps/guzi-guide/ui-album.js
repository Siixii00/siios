// 圖鑑的搜尋與整理、收藏統計、物品詳情頁（有設計稿的可以切 3D）。規則在 album-core.js。
import { createElement, createToast, createKakaoBottomSheet } from '../../components.js';
import { askForm } from '../../core/dialogs.js';
import { SORTS, seriesOf, seriesList, rarityCounts, statsOfMine, statsOfChar, detailRows } from './album-core.js';
import { seriesFor } from './store.js';
import { openDraft, renderTo, imageGetter, imagesReady } from './ui-design.js';
import { isDisc, backAspectOf } from './form3d.js';
import { drawBack } from './canvas-disc.js';
import { rarityChip } from './ui-shop.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let statsOpen = false; // 統計有沒有展開（換頁、重畫都記住）

const chipsRow = (entries, current, pick) => {
    const row = createElement('div', 'gz-chips');
    entries.forEach(([id, label]) => {
        const b = createElement('button', 'gz-chip' + (id === current ? ' on' : ''), { textContent: label });
        b.onclick = () => pick(id);
        row.appendChild(b);
    });
    return row;
};

// 搜尋框與整理用的按鈕。搜尋只重畫清單（才不會丟掉輸入的焦點），排序與篩選重畫整頁。view：{ query, sort, rarity, series }
export function drawControls(host, view, { items, all, onList, onRefresh }) {
    const card = createElement('div', 'gz-card gz-ctl');
    const search = createElement('input', 'gz-name', { type: 'search', placeholder: '搜尋名稱、系列、敘述', value: view.query });
    search.oninput = () => { view.query = search.value; onList(); };
    card.appendChild(search);
    const label = text => createElement('div', 'gz-label', { textContent: text });
    const pick = key => id => { view[key] = id; onRefresh(); };
    card.append(label('排序'), chipsRow(SORTS, view.sort, pick('sort')));
    const rarities = rarityCounts(items);
    if (rarities.length > 1) card.append(label('稀有度'), chipsRow([['all', '全部'], ...rarities.map(r => [r.id, `${r.name} ${r.count}`])], view.rarity, pick('rarity')));
    const series = seriesList(items, all);
    if (series.length) card.append(label('系列'), chipsRow([['all', '全部'], ...series.map(s => [s.name, `${s.name} ${s.count}`])], view.series, pick('series')));
    host.appendChild(card);
}

// 收藏統計：你的圖鑑看自己設計了幾件、上架幾件、被角色收藏幾份；角色的看稀有度、總市價、編號、系列進度
export function drawStats(host, { mine, items, all }) {
    if (!items.length) return;
    const card = createElement('details', 'gz-card gz-stats');
    card.open = statsOpen;
    card.ontoggle = () => { statsOpen = card.open; };
    const lines = [];
    let head;
    if (mine) {
        const s = statsOfMine(items, all);
        head = `${s.count} 件・自己設計 ${s.designs}・上架中 ${s.listed}・被角色收藏 ${s.collected} 份`;
        lines.push(s.series.length ? `系列：${s.series.map(x => `${esc(x.name)} ${x.count} 件`).join('・')}` : '還沒有系列：點一件收藏看詳情，可以替它設定系列');
    } else {
        const s = statsOfChar(items, all);
        head = `${s.count} 件・總市價 $${s.worth}`;
        lines.push(`稀有度：${s.rarity.map(r => `${esc(r.name)} ${r.count}`).join('・')}`);
        if (s.numbered) lines.push(`有編號的 ${s.numbered} 件${s.lucky ? `（幸運號 ${s.lucky} 件 ✨）` : ''}`);
        lines.push(s.series.length ? `系列進度：${s.series.map(x => `${esc(x.name)} ${x.have}/${x.total}${x.have === x.total ? ' ✓' : ''}`).join('・')}` : '還沒有收集到任何系列');
    }
    card.innerHTML = `<summary><strong>📊 收藏統計</strong><small>${head}</small></summary>${lines.map(l => `<div class="gz-line">${l}</div>`).join('')}`;
    host.appendChild(card);
}

// 替你自己的收藏設定系列（同樣的名稱歸在一起；角色買了你的設計，她的收藏也跟著這個系列）。回傳有沒有改成功
async function editSeries(item, all) {
    const names = seriesList(all.filter(i => !i.owner), all).map(s => s.name);
    const form = await askForm({
        title: `「${item.name}」的系列`, submitLabel: '儲存',
        hint: `${names.length ? `現有的系列：${names.join('、')}。` : ''}同一個系列的設計寫同樣的名稱就會歸在一起；空白就是不屬於任何系列。角色買了你的設計，她的收藏也跟著這個系列。`,
        fields: [{ key: 'series', label: '系列名稱', value: seriesOf(item, all), placeholder: '例如：春日茶會' }]
    });
    if (!form) return false;
    const r = await seriesFor(item.id, form.series);
    if (r.ok) createToast(r.series ? `「${item.name}」歸在「${r.series}」` : `「${item.name}」不屬於任何系列`); else createToast(r.reason, 'error');
    return r.ok;
}

// 音樂周邊的背面（專輯的曲目表）
const backCanvas = (design, width) => {
    const c = document.createElement('canvas');
    c.width = width; c.height = Math.round(width / backAspectOf(design.kind));
    drawBack(c.getContext('2d'), design, c.width, c.height);
    return c;
};

// 詳情頁：大圖（有設計稿的可以切 3D）、稀有度、各種資料（種類、市價、編號、二手行情、系列、來源、買家…）
export async function openDetail(ctx, item, { all, orders, fans, nameOf }) {
    const content = createElement('div', 'guzi-app gz-detail'); // 加上 guzi-app 才拿得到顏色變數（面板是掛在整個 App 底下，不在圖鑑頁裡面）
    const art = createElement('div', 'gz-detail-art');
    const flat = createElement('div', 'gz-detail-flat'), host3d = createElement('div', 'gz-stage3d');
    host3d.hidden = true;
    if (item.thumb) flat.appendChild(Object.assign(document.createElement('img'), { src: item.thumb, alt: '' }));
    else flat.textContent = '🧸';
    art.append(flat, host3d);
    content.appendChild(art);

    const head = createElement('div', 'gz-detail-head');
    head.innerHTML = `<strong>${esc(item.name)}</strong>${item.rarity ? rarityChip(item.rarity) : ''}`;
    const rows = createElement('div', 'gz-rows');
    detailRows(item, { all, nameOf, fans, orders }).forEach(([k, v]) => rows.insertAdjacentHTML('beforeend', `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`));
    const actions = createElement('div', 'gz-actions');
    content.append(head, rows, actions);

    const sheet = createKakaoBottomSheet([], { title: '收藏詳情', customContent: content });
    const act = (text, fn, cls = 'gz-btn gz-ghost') => { const b = createElement('button', cls, { textContent: text }); b.onclick = fn; actions.appendChild(b); };
    if (!item.owner) act('設定系列', async () => { if (await editSeries(item, all)) { sheet.close(); ctx.refresh(); } });
    if (item.design) act('再編輯', () => { openDraft(item); sheet.close(); ctx.go('design'); });
    sheet.open();
    if (!item.design) return;

    // 平面：設計稿重畫成大圖（圖片載入完才畫）；3D：同一張圖貼在立體的外形上，拖曳旋轉。載入或 WebGL 失敗就留在平面
    const getImage = imageGetter(ctx.characters);
    const view = createElement('div', 'gz-chips');
    art.before(view);
    let viewer = null, mode = 'flat', busy = false;
    const showFlat = () => flat.replaceChildren(mode === 'back' ? backCanvas(item.design, 360) : renderTo(item.design, 360, getImage));
    const draw = () => {
        view.replaceChildren(...[['flat', '平面'], ...(isDisc(item.design.kind) ? [['back', '背面']] : []), ['3d', '3D']].map(([id, label]) => {
            const b = createElement('button', 'gz-chip' + (id === mode ? ' on' : ''), { textContent: label });
            b.onclick = () => setMode(id);
            return b;
        }));
    };
    async function setMode(m) {
        if (busy || m === mode) return;
        busy = true;
        try {
            if (m === '3d') {
                flat.hidden = true; host3d.hidden = false; // 先顯示出來，舞台才量得到寬度
                await imagesReady(item.design, getImage);
                const { mountProduct } = await import('./three-product.js');
                viewer = await mountProduct(host3d, (design, artOnly) => renderTo(design, 512, getImage, artOnly));
                viewer.show(item.design);
                mode = '3d';
            } else { viewer?.dispose(); viewer = null; host3d.hidden = true; flat.hidden = false; mode = m; showFlat(); } // 平面或背面
        } catch (e) {
            viewer = null; host3d.hidden = true; flat.hidden = false; mode = 'flat'; showFlat();
            createToast(e?.message || '3D 預覽沒有成功', 'error');
        }
        busy = false;
        draw();
    }
    draw();
    await imagesReady(item.design, getImage);
    if (mode === 'flat' && flat.isConnected) flat.replaceChildren(renderTo(item.design, 360, getImage));
}
