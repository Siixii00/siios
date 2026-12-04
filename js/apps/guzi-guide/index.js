import Router from '../../router.js';
import { createElement, createToast } from '../../components.js';
import { CharactersDB } from '../../db.js';
import {askForm, askConfirm } from '../../core/dialogs.js';
import { CATEGORIES } from './data.js';
import { loadItems, addItem, removeItem, loadCharMap, charStateOf, loadShop } from './store.js';
import { serialText, isLucky } from './shop-orders.js';
import { marketOf } from './shop-fans.js';
import { chipRow, charCard, drawShop, rarityChip } from './ui-shop.js';
import { drawDesignTab, openDraft } from './ui-design.js';
import { settleShop } from './visit.js';

const TABS = [['album', '圖鑑'], ['shop', '我的店'], ['design', '設計']];

let tab = 'album';
let filter = 'all';
let who = 'me'; // 圖鑑看誰的收藏（'me' 是自己，其他是角色 id）；我的店分頁也用它選角色

// 圖鑑：自己或某個角色的收藏
async function drawAlbum(page, ctx) {
  const all = await loadItems();
  const mine = who === 'me';
  const items = all.filter(i => (mine ? !i.owner : i.owner === who));
  if (ctx.characters.length) page.appendChild(chipRow(ctx, { includeMe: true }));
  const char = mine ? null : ctx.char();
  const state = char ? charStateOf(await loadCharMap(), char.id) : null;
  if (char) page.appendChild(charCard(char, state, all));
  const fans = (await loadShop()).fans.on; // 同擔模式：角色收藏裡被炒高的顯示二手行情

  const body = createElement('div');
  body.innerHTML = `
      <div class="stats-grid"></div>
      <div class="total-count"><span>總計</span><span class="total">${items.length} 件</span></div>
      <div class="item-list"></div>
      ${mine ? '<button class="add-btn"><i class="fas fa-plus"></i> 新增收藏</button>' : ''}`;
  page.appendChild(body);

  // 分類統計同時是篩選器：點一下只看該分類，再點一次取消
  const stats = body.querySelector('.stats-grid');
  CATEGORIES.forEach(c => {
    const card = createElement('button', 'stat-card' + (filter === c ? ' active' : ''));
    card.append(createElement('span', 'stat-label', { textContent: c }), createElement('span', 'stat-value', { textContent: String(items.filter(i => i.category === c).length) }));
    card.onclick = () => { filter = filter === c ? 'all' : c; Router.handleRoute(); };
    stats.appendChild(card);
  });

  const list = body.querySelector('.item-list');
  const shown = items.filter(i => filter === 'all' || i.category === filter).slice().reverse();
  if (shown.length === 0) {
    list.appendChild(createElement('div', 'empty-items', { textContent: items.length ? '這個分類還沒有收藏' : (mine ? '尚無收藏' : '還沒有收藏，讓她去谷子店逛逛吧') }));
  }
  shown.forEach(item => {
    const row = createElement('div', 'item-row');
    const isFav = !mine && item.id === state.favoriteId;
    if (item.thumb) row.append(Object.assign(document.createElement('img'), { className: 'gz-thumb', alt: '', src: item.thumb }));
    const nameEl = createElement('span', 'item-name', { textContent: (isFav ? '★ ' : '') + item.name });
    const extra = [item.serial ? serialText(item.serial) + (isLucky(item.serial) ? '✨' : '') : '', fans && marketOf(item) ? `二手行情 $${marketOf(item).price}` : ''].filter(Boolean);
    if (extra.length) nameEl.appendChild(createElement('small', 'gz-serial', { textContent: extra.join('・') }));
    row.append(nameEl, createElement('span', 'item-cat', { textContent: item.category }));
    if (item.rarity) row.insertAdjacentHTML('beforeend', rarityChip(item.rarity));
    if (item.design) {
      const edit = createElement('button', 'item-del', { textContent: '再編輯', 'aria-label': '再編輯：' + item.name });
      edit.style.color = 'var(--guzi-accent)';
      edit.onclick = () => { openDraft(item); ctx.go('design'); };
      row.appendChild(edit);
    }
    if (mine) {
      const del = createElement('button', 'item-del', { textContent: '刪除', 'aria-label': '刪除：' + item.name });
      del.onclick = async () => {
        if (!await askConfirm('刪除「' + item.name + '」？')) return;
        await removeItem(item.id);
        createToast('已刪除');
        Router.handleRoute();
      };
      row.appendChild(del);
    }
    list.appendChild(row);
  });

  if (!mine) return;
  body.querySelector('.add-btn').onclick = async () => {
    const form = await askForm({
      title: '新增收藏',
      fields: [
        { key: 'name', label: '名稱', required: true, placeholder: '例如：限定徽章' },
        { key: 'category', label: '分類', type: 'select', options: CATEGORIES.map(c => ({ value: c, label: c })), value: filter !== 'all' ? filter : '其他' }
      ],
      submitLabel: '新增'
    });
    if (!form) return;
    await addItem({ name: form.name, category: form.category, id: Date.now(), addedAt: new Date().toISOString() });
    import('../../core/activity-memory.js').then(m => m.rememberActivity({ sourceApp: 'guzi-guide', content: `用戶在谷子圖鑑新增了收藏「${form.name}」（${form.category}）`, importance: 0.4 })).catch(() => {});
    createToast('已新增「' + form.name + '」');
    Router.handleRoute();
  };
}

async function renderGuziGuide() {
  const characters = await CharactersDB.getAll();
  const settled = await settleShop().catch(() => null); // 到貨日到了的預購到貨（圖鑑與我的店都要看到最新的）
  if (settled?.arrivals.length) createToast(`有 ${settled.arrivals.length} 份預購到貨了`);
  if (who !== 'me' && !characters.some(c => c.id === who)) who = 'me';
  const container = createElement('div', 'app-container guzi-app');
  container.innerHTML = `
    <header class="ios-header">
      <button class="ios-back-btn"><i class="fas fa-chevron-left"></i> 返回</button>
      <h1 class="menu-title">谷子圖鑑</h1>
    </header>
    <div class="gz-tabs">${TABS.map(([id, label]) => `<button data-tab="${id}" class="${id === tab ? 'active' : ''}">${label}</button>`).join('')}</div>
    <div class="page"></div>`;
  container.querySelector('.ios-back-btn').onclick = () => Router.back();
  container.querySelectorAll('.gz-tabs button').forEach(b => { b.onclick = () => { tab = b.dataset.tab; Router.handleRoute(); }; });

  const ctx = {
    characters,
    get who() { return who; },
    setWho: id => { who = id; },
    refresh: () => Router.handleRoute(),
    go: (t, id) => { tab = t; if (id) who = id; Router.handleRoute(); },
    char: () => characters.find(c => c.id === who) || characters[0] || null
  };
  const page = container.querySelector('.page');
  await ({ album: drawAlbum, shop: drawShop, design: drawDesignTab }[tab] || drawAlbum)(page, ctx);
  return { element: container, cleanup: null };
}

export default {
  id: 'guzi-guide',
  name: '谷子圖鑑',
  icon: 'bookmark',
  routes: [{ path: '/guzi-guide', render: renderGuziGuide }],
  navItem: { label: '谷子圖鑑', icon: 'bookmark', path: '/guzi-guide', showInNav: true, order: 132 },
  stylesPath: 'js/apps/guzi-guide/style.css'
};
