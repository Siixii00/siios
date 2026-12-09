import Router from '../../router.js';
import { createElement, createToast } from '../../components.js';
import { CharactersDB } from '../../db.js';
import {askForm, askConfirm } from '../../core/dialogs.js';
import { CATEGORIES } from './data.js';
import { loadItems, addItem, removeItem, loadCharMap, charStateOf, loadShop, loadOrders } from './store.js';
import { filterItems, sortItems, pageOf, PAGE_SIZE, seriesList, rarityCounts, seriesOf } from './album-core.js';
import { drawControls, drawStats, drawPickBar, openDetail } from './ui-album.js';
import { serialText, isLucky } from './shop-orders.js';
import { marketOf } from './shop-fans.js';
import { chipRow, charCard, drawShop, rarityChip } from './ui-shop.js';
import { drawDesignTab, openDraft } from './ui-design.js';
import { settleShop } from './visit.js';

const TABS = [['album', '圖鑑'], ['shop', '我的店'], ['design', '設計']];

let tab = 'album';
let filter = 'all';
let who = 'me'; // 圖鑑看誰的收藏（'me' 是自己，其他是角色 id）；我的店分頁也用它選角色
const view = { query: '', sort: 'new', rarity: 'all', series: 'all' }; // 圖鑑的搜尋、排序、稀有度與系列篩選（換頁回來還在）
const pick = { on: false, ids: new Set() }; // 自己的圖鑑批次設系列：on 是選取模式，ids 是選到的收藏（換篩選、重畫都還在）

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
  const orders = await loadOrders();

  const body = createElement('div');
  body.innerHTML = `
      <div class="stats-grid"></div>
      <div class="total-count"><span>總計</span><span class="total">${items.length} 件</span></div>
      <div class="gz-tools"></div>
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

  // 搜尋、排序、稀有度與系列的篩選，加上收藏統計；點一件收藏看詳情（可以切 3D）
  if (!rarityCounts(items).some(r => r.id === view.rarity)) view.rarity = 'all';
  if (!seriesList(items, all).some(s => s.name === view.series)) view.series = 'all';
  const tools = body.querySelector('.gz-tools');
  const list = body.querySelector('.item-list');
  const nameOf = id => ctx.characters.find(c => c.id === id)?.name || '角色';
  let shown = []; // 目前篩選、排序後的清單；一次只畫 PAGE_SIZE 件，其餘按「再顯示」才畫
  let redrawBar = () => {}; // 選取列（自己的圖鑑才有）：已選幾件要跟著更新
  const drawRows = from => {
    list.querySelector('.gz-more')?.remove();
    const { items: part, rest } = pageOf(shown, from);
    part.forEach(item => {
      const picking = mine && pick.on; // 選取模式：點一列是選或不選（不開詳情），也不顯示再編輯、刪除
      const row = createElement('div', 'item-row gz-clickable');
      if (picking) {
        const box = createElement('input', 'gz-check', { type: 'checkbox', tabIndex: -1, 'aria-label': '選取：' + item.name });
        const sync = () => { box.checked = pick.ids.has(item.id); row.classList.toggle('gz-picked', box.checked); };
        sync();
        row.append(box);
        row.onclick = () => { if (pick.ids.has(item.id)) pick.ids.delete(item.id); else pick.ids.add(item.id); sync(); redrawBar(); };
      } else row.onclick = () => openDetail(ctx, item, { all, orders, fans, nameOf });
      const isFav = !mine && item.id === state.favoriteId;
      if (item.thumb) row.append(Object.assign(document.createElement('img'), { className: 'gz-thumb', alt: '', src: item.thumb }));
      const nameEl = createElement('span', 'item-name', { textContent: (isFav ? '★ ' : '') + item.name });
      const series = seriesOf(item, all);
      const extra = [series ? `系列：${series}` : '', item.serial ? serialText(item.serial) + (isLucky(item.serial) ? '✨' : '') : '', fans && marketOf(item) ? `二手行情 $${marketOf(item).price}` : ''].filter(Boolean);
      if (extra.length) nameEl.appendChild(createElement('small', 'gz-serial', { textContent: extra.join('・') }));
      row.append(nameEl, createElement('span', 'item-cat', { textContent: item.category }));
      if (item.rarity) row.insertAdjacentHTML('beforeend', rarityChip(item.rarity));
      if (item.design && !picking) {
        const edit = createElement('button', 'item-del', { textContent: '再編輯', 'aria-label': '再編輯：' + item.name });
        edit.style.color = 'var(--guzi-accent)';
        edit.onclick = e => { e.stopPropagation(); openDraft(item); ctx.go('design'); };
        row.appendChild(edit);
      }
      if (mine && !picking) {
        const del = createElement('button', 'item-del', { textContent: '刪除', 'aria-label': '刪除：' + item.name });
        del.onclick = async e => {
          e.stopPropagation();
          if (!await askConfirm('刪除「' + item.name + '」？')) return;
          await removeItem(item.id);
          createToast('已刪除');
          Router.handleRoute();
        };
        row.appendChild(del);
      }
      list.appendChild(row);
    });
    if (rest) {
      const more = createElement('button', 'gz-btn gz-ghost gz-more', { textContent: `再顯示 ${Math.min(rest, PAGE_SIZE)} 件（還有 ${rest} 件）` });
      more.onclick = () => drawRows(from + PAGE_SIZE);
      list.appendChild(more);
    }
  };
  const renderList = () => {
    list.replaceChildren();
    shown = sortItems(filterItems(items, { category: filter, rarity: view.rarity, series: view.series, query: view.query }, all), view.sort);
    if (shown.length === 0) {
      list.appendChild(createElement('div', 'empty-items', { textContent: !items.length ? (mine ? '尚無收藏' : '還沒有收藏，讓她去谷子店逛逛吧') : '沒有符合的收藏' }));
    }
    drawRows(0);
    redrawBar();
  };
  drawStats(tools, { mine, items, all });
  if (items.length) drawControls(tools, view, { items, all, onList: renderList, onRefresh: () => Router.handleRoute() });
  if (mine && items.length) { // 選取列放在清單上面（跟清單同一層，捲動時才黏得住）
    const bar = drawPickBar(pick, { all, getShown: () => shown, onList: renderList, onDone: () => Router.handleRoute() });
    list.before(bar.el);
    redrawBar = bar.redraw;
  }
  renderList();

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

  const timers = []; // 頁面開著時的計時（離開頁面或重畫時由 cleanup 全部取消）
  const ctx = {
    characters,
    get who() { return who; },
    setWho: id => { who = id; },
    refresh: () => Router.handleRoute(),
    later: (fn, ms) => { timers.push(setTimeout(fn, ms)); },
    go: (t, id) => { tab = t; if (id) who = id; Router.handleRoute(); },
    char: () => characters.find(c => c.id === who) || characters[0] || null
  };
  const page = container.querySelector('.page');
  await ({ album: drawAlbum, shop: drawShop, design: drawDesignTab }[tab] || drawAlbum)(page, ctx);
  return { element: container, cleanup: () => timers.forEach(clearTimeout) };
}

export default {
  id: 'guzi-guide',
  name: '谷子圖鑑',
  icon: 'bookmark',
  routes: [{ path: '/guzi-guide', render: renderGuziGuide }],
  navItem: { label: '谷子圖鑑', icon: 'bookmark', path: '/guzi-guide', showInNav: true, order: 132 },
  stylesPath: 'js/apps/guzi-guide/style.css'
};
