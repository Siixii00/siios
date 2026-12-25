import Router from '../../router.js';
import { createElement, createToast } from '../../components.js';
import { SettingsDB } from '../../db.js';
import { getBalance, charge, formatMoney, WalletError } from '../../core/wallet.js';
import { loadOrders, addOrder, statusAt, newOrderId } from '../../core/orders.js';
import { askConfirm } from '../../core/dialogs.js';
import { RESTAURANTS } from './restaurants.js';
import { SERVICES, guessServices, serviceLink, sanitizeChoice } from './services.js';
import { localText } from '../../core/i18n.js';

const CART_KEY = 'delivery_cart';
const ORDERS_KEY = 'delivery_orders';
const MIN = 60 * 1000;
const MINE_KEY = 'delivery_services'; // 使用者自己挑的真實外送服務
const CRAVINGS = ['便當', '拉麵', '炸雞', '披薩', '漢堡', '壽司', '麻辣燙', '飲料', '甜點'];

let tab = 'restaurants';
let openRestaurantId = null;
let checkingOut = false;

const etaMinutes = r => parseInt(r.time.split('-').pop(), 10);
function stagesFor(minutes) {
  return [
    { afterMs: 0, label: '餐廳備餐中' },
    { afterMs: Math.round(minutes * 0.25) * MIN, label: '外送員配送中' },
    { afterMs: minutes * MIN, label: '已送達' }
  ];
}

// 購物車：{ restaurantId, items: [{ name, qty }] }。舊版是每按一次加一筆 {name, price}，載入時轉換
async function loadCart() {
  const saved = await SettingsDB.get(CART_KEY);
  if (saved && !Array.isArray(saved) && saved.restaurantId) {
    return { restaurantId: saved.restaurantId, items: (saved.items || []).filter(i => i.qty > 0) };
  }
  if (Array.isArray(saved) && saved.length) {
    const first = RESTAURANTS.find(r => r.menu.some(m => m.name === saved[0].name));
    if (first) {
      const counts = new Map();
      saved.forEach(i => { if (first.menu.some(m => m.name === i.name)) counts.set(i.name, (counts.get(i.name) || 0) + 1); });
      return { restaurantId: first.id, items: [...counts].map(([name, qty]) => ({ name, qty })) };
    }
  }
  return { restaurantId: null, items: [] };
}

const saveCart = cart => SettingsDB.set(CART_KEY, cart);
const itemPrice = (r, name) => r.menu.find(m => m.name === name)?.price || 0;
const cartTotal = (cart, r) => cart.items.reduce((s, i) => s + itemPrice(r, i.name) * i.qty, 0);
const cartCount = cart => cart.items.reduce((s, i) => s + i.qty, 0);

function fmtDate(ts) {
  const d = new Date(ts);
  return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

async function renderDelivery() {
  const container = createElement('div', 'app-container delivery-app');
  container.innerHTML = `
    <header class="ios-header">
      <button class="ios-back-btn"><i class="fas fa-chevron-left"></i> 返回</button>
      <h1 class="menu-title">外送</h1>
    </header>
    <div class="dl-tabs">
      <button data-tab="restaurants">餐廳</button>
      <button data-tab="orders">訂單</button>
      <button data-tab="real">真實外送</button>
    </div>
    <div class="page">
      <div class="dl-filter">
        <input type="search" class="dl-search" placeholder="搜尋餐廳或菜名" aria-label="搜尋餐廳或菜名">
        <div class="dl-cuisines"></div>
      </div>
      <div class="restaurant-list"></div>
    </div>
    <div class="menu-section"></div>
  `;
  container.querySelector('.ios-back-btn').onclick = () => Router.back();
  const list = container.querySelector('.restaurant-list');
  const menuSec = container.querySelector('.menu-section');

  async function drawOrders() {
    list.replaceChildren();
    const orders = await loadOrders(ORDERS_KEY);
    if (orders.length === 0) {
      list.appendChild(createElement('div', 'dl-empty', { textContent: '還沒有外送訂單' }));
      return;
    }
    orders.forEach(o => {
      const card = createElement('div', 'restaurant-card');
      const status = statusAt(o, stagesFor(o.eta));
      const remain = Math.max(0, Math.ceil((o.date + o.eta * MIN - Date.now()) / MIN));
      card.innerHTML = `<h3 class="restaurant-name">${o.restaurant}</h3>
        <div class="dl-items">${o.items.map(i => i.name + ' ×' + i.qty).join('、')}</div>
        <div class="restaurant-meta"><span>${fmtDate(o.date)}</span><span class="dl-status">${status}${status === '已送達' ? '' : '（約 ' + remain + ' 分鐘）'}</span><span>${formatMoney(o.total)}</span></div>`;
      list.appendChild(card);
    });
  }

  let cuisine = '', query = '';

  function drawCuisines() {
    const box = container.querySelector('.dl-cuisines');
    box.replaceChildren();
    ['', ...new Set(RESTAURANTS.map(r => r.cuisine))].forEach(c => {
      const b = createElement('button', 'dl-chip' + (c === cuisine ? ' on' : ''), { type: 'button', textContent: c || '全部' });
      b.onclick = () => { cuisine = c; drawCuisines(); drawRestaurants(); };
      box.appendChild(b);
    });
  }

  function drawRestaurants() {
    list.replaceChildren();
    const hit = RESTAURANTS.filter(r => (!cuisine || r.cuisine === cuisine) && (!query || [r.name, ...r.menu.map(m => m.name)].some(n => localText(n).includes(localText(query)))));
    if (!hit.length) list.appendChild(createElement('div', 'dl-empty', { textContent: '沒有符合的餐廳。可以到「真實外送」分頁找' }));
    hit.forEach(r => {
      const card = createElement('div', 'restaurant-card');
      card.innerHTML = `
        <h3 class="restaurant-name">${r.name}</h3>
        <span class="restaurant-cuisine">${r.cuisine}</span>
        <div class="restaurant-meta">
          <span class="rating"><i class="fas fa-star"></i> ${r.rating}</span>
          <span class="time"><i class="fas fa-clock"></i> ${r.time} 分</span>
        </div>`;
      card.onclick = () => openMenu(r.id);
      list.appendChild(card);
    });
  }

  async function openMenu(rid) {
    openRestaurantId = rid;
    const r = RESTAURANTS.find(x => x.id === rid);
    let cart = await loadCart();
    const mine = () => (cart.restaurantId === rid ? cart : { restaurantId: rid, items: [] });
    const balance = await getBalance();
    menuSec.classList.add('active');
    menuSec.innerHTML = `
      <div class="menu-header"><button class="back-btn" aria-label="返回餐廳列表"><i class="fas fa-arrow-left"></i></button><h2>${r.name}</h2></div>
      <div class="menu-list"></div>
      <div class="cart-summary"><div><div class="cart-total"></div><div class="dl-balance">餘額 ${formatMoney(balance)}</div></div><button class="dl-pay add-btn" style="width:auto;border-radius:20px;padding:0 20px">結帳</button></div>`;
    const menuList = menuSec.querySelector('.menu-list');
    const totalEl = menuSec.querySelector('.cart-total');
    const payBtn = menuSec.querySelector('.dl-pay');
    menuSec.querySelector('.back-btn').onclick = () => { menuSec.classList.remove('active'); menuSec.innerHTML = ''; openRestaurantId = null; };

    const refresh = () => {
      const c = mine();
      menuList.querySelectorAll('.menu-item').forEach(row => {
        const q = c.items.find(i => i.name === row.dataset.name)?.qty || 0;
        row.querySelector('.dl-qty').textContent = q;
        row.querySelector('.dl-minus').style.visibility = q ? 'visible' : 'hidden';
      });
      totalEl.textContent = cartCount(c) + ' 項　' + formatMoney(cartTotal(c, r));
      payBtn.disabled = cartCount(c) === 0;
    };
    const change = async (name, delta) => {
      if (cart.restaurantId && cart.restaurantId !== rid && cartCount(cart) > 0) {
        const other = RESTAURANTS.find(x => x.id === cart.restaurantId);
        if (!await askConfirm('購物車內有「' + other.name + '」的餐點，一次只能訂一家餐廳。要清空並改訂「' + r.name + '」嗎？')) return;
        cart = { restaurantId: rid, items: [] };
      }
      if (cart.restaurantId !== rid) cart = { restaurantId: rid, items: [] };
      const it = cart.items.find(i => i.name === name);
      if (it) it.qty += delta; else if (delta > 0) cart.items.push({ name, qty: 1 });
      cart.items = cart.items.filter(i => i.qty > 0);
      await saveCart(cart);
      refresh();
    };
    r.menu.forEach(m => {
      const row = createElement('div', 'menu-item');
      row.dataset.name = m.name;
      row.innerHTML = `<span class="item-name">${m.name}</span><span class="item-price">${formatMoney(m.price)}</span>
        <button class="dl-minus add-btn" aria-label="減少" style="background:#ccc">−</button><span class="dl-qty" style="min-width:24px;text-align:center">0</span><button class="dl-plus add-btn" aria-label="增加">+</button>`;
      row.querySelector('.dl-minus').onclick = () => change(m.name, -1);
      row.querySelector('.dl-plus').onclick = () => change(m.name, 1);
      menuList.appendChild(row);
    });
    refresh();

    payBtn.onclick = async () => {
      if (checkingOut) return;
      checkingOut = true;
      try {
        const c = mine();
        if (cartCount(c) === 0) return;
        const total = cartTotal(c, r);
        await charge(total, '外送 ' + r.name, { category: 'delivery' });
        await addOrder(ORDERS_KEY, {
          id: newOrderId(), date: Date.now(), restaurant: r.name, total, eta: etaMinutes(r),
          items: c.items.map(i => ({ name: i.name, qty: i.qty, price: itemPrice(r, i.name) }))
        });
        cart = { restaurantId: null, items: [] };
        await saveCart(cart);
        createToast('已下單，扣款 ' + formatMoney(total));
        menuSec.classList.remove('active');
        menuSec.innerHTML = '';
        openRestaurantId = null;
        tab = 'orders';
        draw();
      } catch (e) {
        createToast(e instanceof WalletError ? e.message : '下單失敗', 'error');
      } finally {
        checkingOut = false;
      }
    };
  }

  // 真實外送：開外送公司自己的官網／App。想吃的關鍵字帶得進搜尋的就帶，帶不進的先複製到剪貼簿
  let wish = '', editing = false;
  async function drawReal() {
    let mine = sanitizeChoice(await SettingsDB.get(MINE_KEY));
    const guessed = guessServices(Intl.DateTimeFormat().resolvedOptions().timeZone);
    const rank = id => { const i = guessed.findIndex(g => g.id === id); return i < 0 ? guessed.length : i; }; // 加了別家時，原本的順序不跳
    const shown = () => (mine ? [...mine].sort((x, y) => rank(x) - rank(y)).map(id => guessed.find(g => g.id === id) || SERVICES.find(x => x.id === id)) : guessed);
    list.replaceChildren();
    const box = createElement('div', 'dl-real');
    box.appendChild(createElement('p', 'dl-note', { textContent: '下面會打開外送公司自己的網站或 App，點餐和付款都在他們那邊；SIIOS 不經手，也看不到你的訂單。' }));
    const input = createElement('input', 'dl-search dl-wish', { type: 'search', placeholder: '想吃什麼（選填）', value: wish, 'aria-label': '想吃什麼' });
    const chips = createElement('div', 'dl-cuisines');
    CRAVINGS.forEach(c => {
      const b = createElement('button', 'dl-chip', { type: 'button', textContent: c });
      b.onclick = () => { wish = c; input.value = c; links(); };
      chips.appendChild(b);
    });
    const services = createElement('div', 'dl-services');
    function links() {
      services.replaceChildren();
      shown().forEach(svc => {
        const a = createElement('a', 'dl-service', { href: serviceLink(svc, wish), target: '_blank', rel: 'noopener noreferrer' });
        a.dataset.id = svc.id;
        a.append(createElement('span', 'dl-service-name', { textContent: svc.name }),
          createElement('span', 'dl-service-hint', { textContent: wish ? (svc.search ? '搜尋「' + wish + '」' : '開啟並複製「' + wish + '」') : '開啟' }));
        a.onclick = () => {
          if (!wish) return;
          if (!svc.search) navigator.clipboard?.writeText(wish).then(() => createToast('已複製「' + wish + '」，到搜尋欄貼上')).catch(() => {});
          import('../../core/activity-memory.js').then(m => m.rememberActivity({ sourceApp: 'delivery', content: '用戶想叫外送：' + wish, importance: 0.25 })).catch(() => {});
        };
        services.appendChild(a);
      });
    }
    input.oninput = () => { wish = input.value.trim(); links(); };
    links();

    const own = createElement('details', 'dl-mine', { open: editing });
    own.appendChild(createElement('summary', '', { textContent: '我用哪些外送服務' }));
    own.ontoggle = () => { editing = own.open; };
    const current = new Set(shown().map(x => x.id));
    SERVICES.forEach(svc => {
      const row = createElement('label', 'dl-mine-row');
      const check = createElement('input', '', { type: 'checkbox', value: svc.id, checked: current.has(svc.id) });
      check.onchange = async () => {
        const picked = [...own.querySelectorAll('input:checked')].map(i => i.value);
        mine = sanitizeChoice(picked);
        await SettingsDB.set(MINE_KEY, picked);
        links();
      };
      row.append(check, createElement('span', '', { textContent: svc.name }));
      own.appendChild(row);
    });
    box.append(input, chips, services, own, createElement('p', 'dl-note', { textContent: '一開始依手機的時區挑常見的幾家；各地服務常有變動，以官方為準。' }));
    if (tab === 'real') list.replaceChildren(box);
  }

  function draw() {
    container.querySelectorAll('.dl-tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
    container.querySelector('.dl-filter').hidden = tab !== 'restaurants';
    if (tab === 'orders') drawOrders(); else if (tab === 'real') drawReal(); else drawRestaurants();
  }
  container.querySelector('.dl-filter .dl-search').oninput = e => { query = e.target.value.trim(); drawRestaurants(); };
  drawCuisines();
  container.querySelectorAll('.dl-tabs button').forEach(b => { b.onclick = () => { tab = b.dataset.tab; draw(); }; });
  draw();
  return { element: container, cleanup: null };
}

export default {
  id: 'delivery',
  name: '外送',
  icon: 'restaurant',
  routes: [{ path: '/delivery', render: renderDelivery }],
  navItem: { label: '外送', icon: 'restaurant', path: '/delivery', showInNav: true, order: 120 },
  stylesPath: 'js/apps/delivery/style.css'
};
