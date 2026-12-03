// 我的店（圖鑑裡的「我的店」分頁）：你把自己設計的谷子上架、標價，角色來逛、決定買不買；
// 以及角色卡片、逛店紀錄卡這些共用元件。你與角色之間不涉及金錢：她買了只是把一份放進她的收藏。
import { createElement, createToast } from '../../components.js';
import { KINDS, FINISHES, RARITIES } from './data.js';
import { askForm } from '../../core/dialogs.js';
import { priceRange, listingsOf, isListed } from './shop-core.js';
import { loadItems, loadCharMap, charStateOf, listFor, describeItem } from './store.js';
import { needsDescription } from './design.js';
import { getVisionMode, describeImage } from '../../core/vision-describe.js';
import { runVisit } from './visit.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = at => new Date(at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
let visiting = false;

export const rarityChip = r => `<span class="gz-rar gz-rar-${esc(r)}">${esc(RARITIES[r]?.name || '常見')}</span>`;

function avatarHtml(c) {
    return c.avatar ? `<img class="gz-avatar" src="${esc(c.avatar)}" alt="">` : `<span class="gz-avatar gz-avatar-text">${esc((c.name || '?').slice(0, 1))}</span>`;
}

// 選角色（圖鑑分頁多一個「我」）
export function chipRow(ctx, { includeMe = false } = {}) {
    const row = createElement('div', 'gz-chips');
    const current = includeMe ? ctx.who : ctx.char()?.id; // 沒選角色時（「我」）我的店分頁預設是第一個角色
    const add = (id, label) => {
        const b = createElement('button', 'gz-chip' + (current === id ? ' on' : ''), { textContent: label });
        b.onclick = () => { ctx.setWho(id); ctx.refresh(); };
        row.appendChild(b);
    };
    if (includeMe) add('me', '我');
    ctx.characters.forEach(c => add(c.id, c.name));
    return row;
}

// 角色卡：零用錢、花錢個性、最愛的收藏
export function charCard(char, state, items) {
    const fav = items.find(i => i.id === state.favoriteId && i.owner === char.id);
    const card = createElement('div', 'gz-card gz-char');
    card.innerHTML = `
      <div class="gz-char-head">${avatarHtml(char)}
        <div class="gz-char-info"><strong>${esc(char.name)}</strong>
          <small>零用錢 <b>$${state.balance}</b>・每週 +$${state.weekly || 150}${state.profile ? '・' + esc(state.profile) : ''}</small></div></div>
      ${fav ? `<div class="gz-fav"><span class="gz-star">★</span><div><strong>${esc(fav.name)}</strong>${rarityChip(fav.rarity)}${state.favoriteWhy ? `<small>${esc(state.favoriteWhy)}</small>` : ''}</div></div>`
        : '<div class="gz-muted">還沒有最愛的收藏</div>'}`;
    return card;
}

// 一次逛店的紀錄
export function visitCard(v, name) {
    const card = createElement('div', 'gz-card gz-visit');
    const parts = [];
    if (v.bought?.length) parts.push(`<div class="gz-line">🛍 買了 ${v.bought.map(b => `<b>${esc(b.name)}</b>（標價 $${b.price}）${b.why ? `<small>「${esc(b.why)}」</small>` : ''}`).join('<br>')}</div>`);
    if (!v.bought?.length) parts.push(`<div class="gz-line gz-muted">這次什麼都沒買${v.skip ? '：' + esc(v.skip) : ''}</div>`);
    else if (v.skip) parts.push(`<div class="gz-line gz-muted">沒買：${esc(v.skip)}</div>`);
    (v.failed || []).forEach(f => parts.push(`<div class="gz-line gz-muted">想買「${esc(f.name)}」但${esc(f.reason)}</div>`));
    card.innerHTML = `<div class="gz-visit-head"><strong>${esc(name)} 的逛店紀錄</strong><small>${when(v.at)}${v.mood ? '・' + esc(v.mood) : ''}</small></div>
      ${v.story ? `<p class="gz-story">${esc(v.story)}</p>` : ''}${parts.join('')}`;
    return card;
}

function visitButton(ctx, char, label) {
    const b = createElement('button', 'gz-btn gz-big', { textContent: label });
    b.onclick = async () => {
        if (visiting) return;
        visiting = true; b.disabled = true; b.textContent = `${char.name} 正在逛…`;
        try { await runVisit(char.id); }
        catch (e) { createToast(e?.message || '沒有成功', 'error'); b.disabled = false; b.textContent = label; visiting = false; return; }
        visiting = false;
        ctx.refresh();
    };
    return b;
}

// 上架或改價：標價有範圍（工藝成本的 1～3 倍）
async function setPrice(ctx, item) {
    const [lo, hi] = priceRange(item.design), verb = item.listPrice ? '改價' : '上架';
    let value = item.listPrice || Math.round((lo + hi) / 2), hint, r;
    do { // 填錯（超出範圍）就帶著剛才填的數字再開一次，並說明原因，不用重頭來
        const form = await askForm({
            title: `「${item.name}」的標價`,
            fields: [{ key: 'price', label: `標價（$${lo}～$${hi}）`, type: 'number', value, required: true }],
            hint, submitLabel: verb
        });
        if (!form) return;
        value = form.price;
        r = await listFor(item.id, value);
        hint = r.reason;
    } while (!r.ok);
    createToast(`已${verb}「${item.name}」$${r.price}`);
    if (needsDescription(item.design)) createToast('這件有圖片但沒有敘述，角色看不到內容；按「敘述」補一句吧');
    ctx.refresh();
}

// 敘述：角色逛店讀的是這句文字，不是圖。可以自己寫；API 看得到圖（或接了輔助看圖 API）時，也可以請 AI 看縮圖寫一句
async function editDescription(ctx, item) {
    const mode = await getVisionMode().catch(() => 'none');
    const fields = [{ key: 'desc', label: '這張圖畫的是什麼', value: item.design.desc || '', placeholder: '例如：戴著貓耳的月亮，粉色背景' }];
    if (mode !== 'none') fields.push({ key: 'how', label: '怎麼寫', type: 'select', options: [{ value: 'mine', label: '用我寫的這句' }, { value: 'ai', label: '請 AI 看圖幫我寫（會呼叫一次看圖 API）' }] });
    const form = await askForm({
        title: `「${item.name}」的敘述`, fields, submitLabel: '儲存',
        hint: mode === 'none'
            ? '你的 AI 看不到圖片，角色不知道這張圖畫了什麼，請寫一句敘述（角色逛店時讀的是這句話）。也可以到「設定 → API 設定」接一個輔助看圖 API，就能請 AI 幫你寫。'
            : '角色逛店時讀的是這句話，不是圖。可以自己寫，也可以請 AI 看圖幫你寫一句。'
    });
    if (!form) return;
    let text = form.desc;
    if (form.how === 'ai') {
        if (!item.thumb) { createToast('這件沒有縮圖，沒辦法請 AI 看', 'error'); return; }
        try { createToast('AI 看圖中…'); text = await describeImage(item.thumb); } catch (e) { createToast(e?.message || '沒有成功', 'error'); return; }
    }
    const r = await describeItem(item.id, text);
    if (r.ok) createToast(r.desc ? `已儲存敘述：${r.desc}` : '已清除敘述'); else createToast(r.reason, 'error');
    ctx.refresh();
}

const warn = item => (needsDescription(item.design) ? '<small class="gz-warn">沒有敘述</small>' : '');
function descButton(ctx, item) {
    const b = createElement('button', 'gz-btn gz-ghost', { textContent: '敘述' });
    b.onclick = () => editDescription(ctx, item);
    return b;
}

async function takeDown(ctx, item) {
    await listFor(item.id, null);
    createToast(`已下架「${item.name}」`);
    ctx.refresh();
}

const section = (title, note) => {
    const head = createElement('div', 'gz-section');
    head.innerHTML = `<h2>${esc(title)}</h2><small>${esc(note)}</small>`;
    return head;
};

// 一件設計：縮圖、名稱、種類與工藝；foot 是底下那行字
function designTile(item, foot) {
    const tile = createElement('div', 'gz-tile');
    const art = createElement('div', 'gz-art gz-art-thumb');
    if (item.thumb) art.append(Object.assign(document.createElement('img'), { src: item.thumb, alt: '' }));
    tile.append(art);
    tile.insertAdjacentHTML('beforeend', `<div class="gz-tile-name">${esc(item.name)}</div>
      <div class="gz-tags"><span class="gz-tag">${esc(FINISHES[item.finish]?.name || '')}${esc(KINDS[item.kind]?.name || '')}</span></div>
      <div class="gz-tile-foot">${foot}</div>`);
    return tile;
}

const noChars = page => { page.appendChild(createElement('div', 'empty-items', { textContent: '請先建立角色，她才能來逛你的小店' })); };

export async function drawShop(page, ctx) {
    const char = ctx.char();
    if (!char) return noChars(page);
    const [items, map] = [await loadItems(), await loadCharMap()];
    const state = charStateOf(map, char.id);
    const open = listingsOf(items), idle = items.filter(i => !i.owner && i.design && !isListed(i));
    const nameOf = id => ctx.characters.find(c => c.id === id)?.name || '角色';

    page.append(chipRow(ctx), charCard(char, state, items), visitButton(ctx, char, `讓 ${char.name} 來逛逛我的店`));
    const last = (state.visits || []).slice(-1)[0];
    if (last) page.appendChild(visitCard(last, char.name));

    page.appendChild(section('架上的設計', open.length ? `${open.length} 件・她買了不用付錢，標價只是參考` : '還沒有上架'));
    const shelf = createElement('div', 'gz-grid');
    open.forEach(item => {
        const buyers = items.filter(i => i.owner && String(i.fromId) === String(item.id)).map(i => nameOf(i.owner));
        const tile = designTile(item, `<b>$${item.listPrice}</b><small>${buyers.length ? esc(buyers.join('、')) + ' 買了' : '還沒人買'}</small>${warn(item)}`);
        const row = createElement('div', 'gz-actions');
        const edit = createElement('button', 'gz-btn gz-ghost', { textContent: '改價' });
        edit.onclick = () => setPrice(ctx, item);
        const off = createElement('button', 'gz-btn gz-ghost', { textContent: '下架' });
        off.onclick = () => takeDown(ctx, item);
        row.append(edit, descButton(ctx, item), off);
        tile.appendChild(row);
        shelf.appendChild(tile);
    });
    page.appendChild(shelf);

    page.appendChild(section('還沒上架的設計', idle.length ? `${idle.length} 件` : ''));
    const stock = createElement('div', 'gz-grid');
    idle.forEach(item => {
        const [lo, hi] = priceRange(item.design);
        const tile = designTile(item, `<small>可標 $${lo}～$${hi}</small>${warn(item)}`);
        const up = createElement('button', 'gz-btn', { textContent: '上架' });
        up.onclick = () => setPrice(ctx, item);
        const row = createElement('div', 'gz-actions');
        row.append(up, descButton(ctx, item));
        tile.appendChild(row);
        stock.appendChild(tile);
    });
    page.appendChild(stock);
    if (!open.length && !idle.length) page.appendChild(createElement('p', 'gz-hint', { textContent: '到「設計」做一個谷子、存進圖鑑，就能在這裡上架。' }));
}
