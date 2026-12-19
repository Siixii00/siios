// 祈願畫面：街機廳「抽卡模擬」的全螢幕介面。星空背景、橫式／直式、流星動畫、結果卡片。
// 機率、保底、扣款都在 index.js；這裡只負責畫面，透過 api 讀資料、下指令。
// 橫式有兩種來源：手機真的轉成橫的（畫面本身變寬），或手機鎖定直向時按「旋轉」把整個畫面轉 90°，轉手機就能用橫式。

import { rateInfo, upOf, UP_RATE } from './gacha-rates.js';

const RARITY_COLOR = { 3: '#59a9ff', 4: '#b57cff', 5: '#ffc94d' };
const THEME = { genshin: ['#f6d58a', '#46b3a8'], starrail: ['#c9b0ff', '#4b8bff'], zzz: ['#ffb066', '#ff4f6a'] };
const ROT_NEXT = { none: 'cw', cw: 'ccw', ccw: 'none' };
const ROT_LABEL = { none: '直式', cw: '橫式 ↻', ccw: '橫式 ↺' };

export const bestRarity = list => list.reduce((m, p) => Math.max(m, p.rarity), 3);

// 旋轉：回傳旋轉後畫面的寬、高與 transform（以左上角為原點；cw 順時針、ccw 逆時針；cw、ch 是外框的寬高）
export function rotateBox(mode, cw, ch) {
  if (mode === 'cw') return { w: ch, h: cw, transform: `translateX(${cw}px) rotate(90deg)` };
  if (mode === 'ccw') return { w: ch, h: cw, transform: `translateY(${ch}px) rotate(-90deg)` };
  return { w: cw, h: ch, transform: 'none' };
}

let lastRot = 'none'; // 這次使用期間記住上次選的旋轉方式

// host：放畫面的容器（要是 position: relative 且 overflow: hidden）
// api：{ configs, getState(), pull(count) → 結果陣列或 null, refill('daily'|'exchange'), switchGame(key), setUp(name), money(n), EXCHANGE, DAILY_GEMS, todayStr(), onClose() }
export function openWish(host, api) {
  const el = document.createElement('div');
  el.className = 'wish';
  host.append(el);
  let rot = lastRot, view = 'main', pulls = [], timer = 0, nativeLand = false;

  const cfg = () => api.configs[api.getState().currentGame];

  function layout() {
    const cw = host.clientWidth, ch = host.clientHeight;
    nativeLand = cw > ch;
    if (nativeLand) rot = 'none'; // 手機本來就是橫的，不需要再旋轉
    const { w, h, transform } = rotateBox(rot, cw, ch);
    Object.assign(el.style, { width: w + 'px', height: h + 'px', transform });
    el.classList.toggle('land', w > h);
    el.style.setProperty('--ang', Math.atan2(h, w) * 180 / Math.PI + 'deg'); // 流星從左上角飛向正中央
    el.style.setProperty('--d', Math.hypot(w, h) / 2 + 60 + 'px');
  }

  function mainHtml() {
    const s = api.getState(), c = cfg(), [t1, t2] = THEME[s.currentGame] || THEME.genshin;
    el.style.setProperty('--t1', t1); el.style.setProperty('--t2', t2);
    const std = c.pool.rarity5, up = upOf(c, s.upChar?.[s.currentGame]);
    const checked = s.lastCheckin === api.todayStr();
    return `
      <header class="wish-top">
        <nav class="wish-tabs">${Object.entries(api.configs).map(([k, g]) => `<button class="wish-tab ${k === s.currentGame ? 'on' : ''}" data-game="${k}">${g.name}</button>`).join('')}</nav>
        <div class="wish-tools">
          <span class="wish-cur">💎 <b>${s.currency}</b> ${c.currency}</span>
          ${nativeLand ? '' : `<button class="wish-icon" data-act="rotate" aria-label="旋轉畫面">${ROT_LABEL[rot]}</button>`}
          <button class="wish-icon" data-act="close" aria-label="關閉">✕</button>
        </div>
      </header>
      <section class="wish-body">
        <div class="wish-hero">
          <div class="wish-emblem"><i>✦</i></div>
          <p class="wish-kicker">${c.name}・限定祈願</p>
          <h2 class="wish-name">${up}</h2>
          <p class="wish-sub">限定 5★ ・ UP</p>
          <label class="wish-up">UP 角色 <select data-up>${c.pool.limited5.map(n => `<option${n === up ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
          <p class="wish-sub">歪了會從常駐 5★ 隨機出一位</p>
          <div class="wish-pool">${std.map(n => `<span>${n}</span>`).join('')}</div>
        </div>
        <aside class="wish-side">
          <div class="wish-pity">
            <div class="wish-pity-row"><span>5★ 保底進度</span><b>${s.pity5} / ${c.pity}</b></div>
            <div class="wish-bar"><i style="width:${Math.min(100, s.pity5 / c.pity * 100)}%"></i></div>
            <small>${s.guarantee ? '大保底：下一個 5★ 一定是 UP' : `小保底：下一個 5★ 有 ${UP_RATE * 100}% 是 UP`}<br>${rateInfo(c).line}<br>${rateInfo(c).pityLine}</small>
          </div>
          <div class="wish-mini">
            <button data-act="daily" ${checked ? 'disabled' : ''}>${checked ? '今天已簽到' : '每日簽到 +' + api.DAILY_GEMS}</button>
            <button data-act="exchange">錢包兌換 ${api.money(api.EXCHANGE.cost)} → ${api.EXCHANGE.gems}</button>
            <button data-act="rates">機率說明</button>
            <button data-act="history">紀錄</button>
          </div>
        </aside>
      </section>
      <footer class="wish-buy">
        <button class="wish-btn one" data-count="1"><b>抽 1 次</b><small>${c.pullCost} ${c.currency}</small></button>
        <button class="wish-btn ten" data-count="10"><b>抽 10 次</b><small>${c.pullCost * 10} ${c.currency}</small></button>
      </footer>`;
  }

  function animHtml() {
    const hi = bestRarity(pulls);
    return `<div class="wish-anim r${hi}" style="--mc:${RARITY_COLOR[hi]}">
      <div class="meteor-wrap"><div class="meteor"></div></div>
      <div class="burst"></div><div class="flash"></div>
      <button class="wish-skip" data-act="skip">跳過 ›</button>
    </div>`;
  }

  function resultHtml() {
    const c = cfg(), cost = c.pullCost * pulls.length, again = api.getState().currency >= cost;
    return `
      <div class="wish-res ${pulls.length === 1 ? 'one' : ''}">${pulls.map((p, i) => `
        <div class="wish-card r${p.rarity}" style="--i:${i};--mc:${RARITY_COLOR[p.rarity]}">
          <span class="wc-stars">${'★'.repeat(p.rarity)}</span>
          <div class="wc-art"><i>${[...p.name][0]}</i></div>
          <span class="wc-type">${p.rarity === 3 ? '裝備' : p.tag === 'UP' ? '限定 UP' : p.tag === '歪' ? '常駐（歪了）' : '角色'}</span>
          <b class="wc-name">${p.name}</b>
        </div>`).join('')}</div>
      <footer class="wish-buy">
        <button class="wish-btn ok" data-act="ok"><b>確認</b></button>
        ${again ? `<button class="wish-btn ten" data-count="${pulls.length}"><b>再抽 ${pulls.length} 次</b><small>${cost} ${c.currency}</small></button>` : ''}
      </footer>`;
  }

  function historyHtml() {
    const rows = api.getState().history.slice(-40).reverse();
    return `<header class="wish-top"><b class="wish-title">祈願紀錄</b><div class="wish-tools"><button class="wish-icon" data-act="back" aria-label="返回">✕</button></div></header>
      <div class="wish-hist">${rows.map(h => `<div class="wh r${h.rarity}"><span>${h.rarity}★</span><b>${h.name}</b>${h.tag ? `<small>${h.tag === 'UP' ? 'UP' : '歪'}</small>` : ''}</div>`).join('') || '<p class="wish-empty">還沒有紀錄</p>'}</div>`;
  }

  function ratesHtml() {
    const c = cfg(), r = rateInfo(c);
    return `<header class="wish-top"><b class="wish-title">機率說明・${c.name}</b><div class="wish-tools"><button class="wish-icon" data-act="back" aria-label="返回">✕</button></div></header>
      <div class="wish-rates">
        ${r.rows.map((x, i) => `<div class="wr r${x.star}"><span>${x.star}★</span><b>${x.pct}</b><em>${x.kind} ${x.names.length} 種：${x.names.join('、')}</em></div>` + (i === 0 ? `<div class="wr r5"><span>5★</span><b>UP</b><em>限定 ${r.limited.length} 種（可選一位當 UP）：${r.limited.join('、')}</em></div>` : '')).join('')}
        <ul>${r.rules.map(t => `<li>${t}</li>`).join('')}</ul>
      </div>`;
  }

  function render() {
    layout();
    el.dataset.view = view;
    const body = view === 'anim' ? animHtml() : view === 'result' ? `<div class="wish-ui">${resultHtml()}</div>` : view === 'hist' ? `<div class="wish-ui">${historyHtml()}</div>` : view === 'rates' ? `<div class="wish-ui">${ratesHtml()}</div>` : `<div class="wish-ui">${mainHtml()}</div>`;
    el.innerHTML = `<div class="wish-sky"></div>${body}`;
  }

  async function doPull(count) {
    const res = await api.pull(count);
    if (!res) return;
    pulls = res; view = 'anim'; render();
    const hi = bestRarity(res);
    timer = setTimeout(() => { view = 'result'; render(); }, hi === 5 ? 3200 : hi === 4 ? 2600 : 2300);
  }

  el.addEventListener('change', async e => {
    if (e.target.dataset.up !== undefined) { await api.setUp(e.target.value); render(); }
  });

  el.addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.count) return doPull(+t.dataset.count);
    if (t.dataset.game) { await api.switchGame(t.dataset.game); return render(); }
    switch (t.dataset.act) {
      case 'rotate': rot = lastRot = ROT_NEXT[rot]; return render();
      case 'close': return close();
      case 'skip': clearTimeout(timer); view = 'result'; return render();
      case 'ok': view = 'main'; return render();
      case 'history': view = 'hist'; return render();
      case 'rates': view = 'rates'; return render();
      case 'back': view = 'main'; return render();
      case 'daily': case 'exchange': await api.refill(t.dataset.act); return render();
    }
  });

  const onResize = () => { layout(); if (view === 'main') render(); };
  window.addEventListener('resize', onResize);
  function close(notify = true) { // notify=false：整個街機廳被離開時用，不必重畫入口
    clearTimeout(timer);
    window.removeEventListener('resize', onResize);
    el.remove();
    if (notify) api.onClose?.();
  }

  render();
  return close;
}
