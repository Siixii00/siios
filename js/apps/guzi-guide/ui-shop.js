// 谷子店與抽賞的畫面（圖鑑裡的「谷子店」「抽賞」分頁），以及角色卡片、逛店紀錄卡這些共用元件。
import { createElement, createToast } from '../../components.js';
import { KINDS, FINISHES, RARITIES, shelfOf, stockLeft } from './data.js';
import { boxPrizes, lastOnePrize, remainingTickets } from './kuji.js';
import { askConfirm } from '../../core/dialogs.js';
import { getBalance, formatMoney } from '../../core/wallet.js';
import { loadItems, loadShop, loadCharMap, charStateOf, buyForUser, kujiForUser } from './store.js';
import { userBuyText, userKujiText } from './shop-core.js';
import { runVisit } from './visit.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = at => new Date(at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
let visiting = false;
let spending = false; // 使用者自己買、抽的時候，避免連點重複扣款
let lastDraw = null;  // 使用者剛抽到的（只在下一次畫面更新時顯示一次）

export const rarityChip = r => `<span class="gz-rar gz-rar-${esc(r)}">${esc(RARITIES[r]?.name || '常見')}</span>`;

function avatarHtml(c) {
    return c.avatar ? `<img class="gz-avatar" src="${esc(c.avatar)}" alt="">` : `<span class="gz-avatar gz-avatar-text">${esc((c.name || '?').slice(0, 1))}</span>`;
}

// 選角色（圖鑑分頁多一個「我」）
export function chipRow(ctx, { includeMe = false } = {}) {
    const row = createElement('div', 'gz-chips');
    const current = includeMe ? ctx.who : ctx.char()?.id; // 沒選角色時（「我」）谷子店分頁預設是第一個角色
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

// 抽到的獎品一排（prizes：[{ tier, name, rarity }]；lastOne：Last One 賞的名稱或 null）
const prizeChips = (prizes, lastOne) => `<div class="gz-drew">${prizes.map(p => `<span class="gz-prize gz-rar-${esc(p.rarity)}"><i>${esc(p.tier)}</i>${esc(p.name)}</span>`).join('')}
          ${lastOne ? `<span class="gz-prize gz-rar-hidden"><i>LAST</i>${esc(lastOne)}</span>` : ''}</div>`;

// 一次逛店的紀錄
export function visitCard(v, name) {
    const card = createElement('div', 'gz-card gz-visit');
    const parts = [];
    if (v.bought?.length) parts.push(`<div class="gz-line">🛍 買了 ${v.bought.map(b => `<b>${esc(b.name)}</b> $${b.price}${rarityChip(b.rarity)}${b.why ? `<small>「${esc(b.why)}」</small>` : ''}`).join('<br>')}</div>`);
    if (v.drew) {
        parts.push(`<div class="gz-line">🎟 抽了 ${v.drew.tickets} 張（$${v.drew.spent}）${v.drew.why ? `<small>「${esc(v.drew.why)}」</small>` : ''}
          ${prizeChips(v.drew.prizes, v.drew.lastOne)}</div>`);
    }
    if (!v.bought?.length && !v.drew) parts.push(`<div class="gz-line gz-muted">這次什麼都沒買${v.skip ? '：' + esc(v.skip) : ''}</div>`);
    else if (v.skip) parts.push(`<div class="gz-line gz-muted">沒買：${esc(v.skip)}</div>`);
    (v.failed || []).forEach(f => parts.push(`<div class="gz-line gz-muted">想買「${esc(f.name)}」但${esc(f.reason)}</div>`));
    card.innerHTML = `<div class="gz-visit-head"><strong>${esc(name)} 的逛店紀錄</strong><small>${when(v.at)}${v.mood ? '・' + esc(v.mood) : ''}</small></div>
      ${v.story ? `<p class="gz-story">${esc(v.story)}</p>` : ''}${parts.join('')}`;
    return card;
}

function visitButton(ctx, char, focus, label) {
    const b = createElement('button', 'gz-btn gz-big', { textContent: label });
    b.onclick = async () => {
        if (visiting) return;
        visiting = true; b.disabled = true; b.textContent = `${char.name} 正在逛…`;
        try { await runVisit(char.id, focus); }
        catch (e) { createToast(e?.message || '沒有成功', 'error'); b.disabled = false; b.textContent = label; visiting = false; return; }
        visiting = false;
        ctx.refresh();
    };
    return b;
}

// 使用者自己買、抽的事留給角色知道（共用記憶；失敗不影響買賣）
const remember = content => import('../../core/activity-memory.js').then(m => m.rememberActivity({ sourceApp: 'guzi-guide', content, importance: 0.4 })).catch(() => {});

// 使用者自己買貨架上的東西（用錢包），買到的放進「我」的圖鑑
async function buyItem(ctx, p) {
    if (spending) return;
    spending = true;
    try {
        if (!await askConfirm(`購買「${p.name}」？\n價格 ${formatMoney(p.price)}，錢包餘額 ${formatMoney(await getBalance())}\n買到的會放進「我」的圖鑑`)) return;
        const r = await buyForUser(p.id);
        if (r.ok) remember(userBuyText(r.item, r.price));
        createToast(r.ok ? `已購買「${p.name}」` : r.reason, r.ok ? undefined : 'error');
        ctx.refresh();
    } finally { spending = false; }
}

// 使用者自己抽幾張（用錢包），獎品放進「我」的圖鑑
async function drawTickets(ctx, n, ticket) {
    if (spending) return;
    spending = true;
    try {
        if (!await askConfirm(`抽 ${n} 張？共 ${formatMoney(n * ticket)}，錢包餘額 ${formatMoney(await getBalance())}\n抽到的會放進「我」的圖鑑`)) return;
        const r = await kujiForUser(n);
        if (r.ok) { lastDraw = r; remember(userKujiText(r.results, r.spent)); }
        createToast(r.ok ? `抽了 ${r.results.length} 張` : r.reason, r.ok ? undefined : 'error');
        ctx.refresh();
    } finally { spending = false; }
}

const noChars = page => { page.appendChild(createElement('div', 'empty-items', { textContent: '請先建立角色，她才能逛谷子店' })); };

export async function drawShop(page, ctx) {
    const char = ctx.char();
    if (!char) return noChars(page);
    const [items, shop, map] = [await loadItems(), await loadShop(), await loadCharMap()];
    const state = charStateOf(map, char.id);
    page.append(chipRow(ctx), charCard(char, state, items), visitButton(ctx, char, 'any', `讓 ${char.name} 去逛逛`));
    const last = (state.visits || []).slice(-1)[0];
    if (last) page.appendChild(visitCard(last, char.name));

    const head = createElement('div', 'gz-section');
    head.innerHTML = `<h2>本週貨架</h2><small>${esc(shop.week)}・每週換一批</small>`;
    const grid = createElement('div', 'gz-grid');
    shelfOf(shop.week).forEach(p => {
        const left = stockLeft(p, shop.sold);
        const has = items.some(i => i.owner === char.id && i.ref === p.id);
        const tile = createElement('div', 'gz-tile' + (left === 0 ? ' soldout' : ''));
        tile.innerHTML = `
          <div class="gz-art fin-${esc(p.finish)}" style="background:linear-gradient(135deg,${esc(p.colors[0])},${esc(p.colors[1])})"><span>${esc(p.icon)}</span></div>
          <div class="gz-tile-name">${esc(p.name)}</div>
          <div class="gz-tags">${rarityChip(p.rarity)}<span class="gz-tag">${esc(FINISHES[p.finish].name)}${esc(KINDS[p.kind].name)}</span></div>
          <div class="gz-tile-foot"><b>$${p.price}</b><small>${left === null ? '' : left === 0 ? '已賣完' : `限定剩 ${left}`}${has ? (left === null ? '' : '・') + '已收藏' : ''}</small></div>`;
        const buy = createElement('button', 'gz-btn', { textContent: left === 0 ? '已賣完' : '我要買' });
        buy.disabled = left === 0;
        buy.onclick = () => buyItem(ctx, p);
        tile.appendChild(buy);
        grid.appendChild(tile);
    });
    page.append(head, grid, createElement('p', 'gz-hint', { textContent: '隱藏款不在貨架上，只有抽賞才抽得到。' }));
}

export async function drawKuji(page, ctx) {
    const char = ctx.char();
    if (!char) return noChars(page);
    const [items, shop, map] = [await loadItems(), await loadShop(), await loadCharMap()];
    const state = charStateOf(map, char.id);
    const box = shop.box, left = remainingTickets(box), prizes = boxPrizes(box), last = lastOnePrize(box);
    page.append(chipRow(ctx));

    const board = createElement('div', 'gz-card gz-board');
    board.innerHTML = `
      <div class="gz-board-head"><strong>${esc(prizes[0].series)}</strong><small>第 ${box.no} 組・一張 $${box.ticket}</small></div>
      <div class="gz-bar"><i style="width:${(left / box.total) * 100}%"></i></div>
      <div class="gz-muted">剩 ${left} / ${box.total} 張・每張必中</div>
      <div class="gz-rows">${prizes.map(p => `
        <div class="gz-row${p.left === 0 ? ' gone' : ''}"><i class="gz-tier gz-rar-${esc(p.rarity)}">${esc(p.tier)}</i>
          <span class="gz-row-name">${esc(p.name)}<small>${esc(RARITIES[p.rarity].name)}・$${p.price}</small></span>
          <span class="gz-row-left">${p.left}/${p.count}<small>${(p.odds * 100).toFixed(1)}%</small></span></div>`).join('')}
        <div class="gz-row${box.lastOne ? '' : ' gone'}"><i class="gz-tier gz-rar-hidden">★</i>
          <span class="gz-row-name">Last One・${esc(last.name.split('・').slice(1).join('・'))}<small>${box.lastOne ? '抽到最後一張的人才拿得到' : '已被抽走'}</small></span>
          <span class="gz-row-left">${box.lastOne ? '1/1' : '0/1'}</span></div>
      </div>`;
    if (lastDraw) { // 使用者剛抽到的（只顯示一次）
        const got = createElement('div', 'gz-card');
        got.innerHTML = `<strong>你抽到了</strong><small class="gz-muted">（花 ${formatMoney(lastDraw.spent)}）</small>${prizeChips(lastDraw.results.map(r => r.prize), lastDraw.results.find(r => r.lastOne)?.lastOne?.name || null)}`;
        page.appendChild(got);
        lastDraw = null;
    }
    const mine = createElement('div', 'gz-card');
    mine.innerHTML = `<div class="gz-board-head"><strong>我也來抽</strong><small>錢包 ${formatMoney(await getBalance())}</small></div>`;
    const mineRow = createElement('div', 'gz-actions');
    [1, 5].forEach(n => {
        const b = createElement('button', 'gz-btn', { textContent: `抽 ${n} 張（$${n * box.ticket}）` });
        b.onclick = () => drawTickets(ctx, n, box.ticket);
        mineRow.appendChild(b);
    });
    mine.appendChild(mineRow);
    page.append(charCard(char, state, items), board, visitButton(ctx, char, 'kuji', `陪 ${char.name} 抽抽看`), mine);
    const lastDrew = (state.visits || []).slice().reverse().find(v => v.drew);
    if (lastDrew) page.appendChild(visitCard(lastDrew, char.name));
    page.appendChild(createElement('p', 'gz-hint', { textContent: '機率＝該賞剩餘張數 ÷ 剩餘總張數：小獎被抽走後，大獎的機率會越來越高。' }));
}
