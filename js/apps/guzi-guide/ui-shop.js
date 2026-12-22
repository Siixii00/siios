// 我的店（圖鑑裡的「我的店」分頁）：你把自己設計的谷子上架、標價，角色來逛、決定買不買；
// 以及角色卡片、逛店紀錄卡這些共用元件。你與角色之間不涉及金錢：她買了只是把一份放進她的收藏。
import { createElement, createToast } from '../../components.js';
import { KINDS, FINISHES, RARITIES } from './data.js';
import { askForm } from '../../core/dialogs.js';
import { priceRange, listingsOf, isListed, bonusHost, MAX_BONUS } from './shop-core.js';
import { loadItems, loadCharMap, charStateOf, listFor, describeItem, loadShop, updateShop, loadNotes, replyCounterNote, deleteCounterNote, loadBoard, replyComment, pinComment, deleteComment, loadOrders, supplyFor, loadBoxes, saveBoxFor, deleteBox, loadPacks, savePackFor, deletePack, bonusFor } from './store.js';
import { MAX_BOX_ITEMS, marketOf } from './shop-fans.js';
import { MAX_PACK_ITEMS } from './shop-packs.js';
import { isPreorder, supplyOf, pendingOrders, PREORDER_DAYS, MAX_PREORDER_DAYS, DAY } from './shop-orders.js';
import { starsText, ratingOf, orderBoard } from './shop-board.js';
import { isOpen, nextOpen, statusText, setHours, setKeeper, setFans, linesOf, pendingNotes, WEEKDAYS, PERSONAS, MAX_LINES, MAX_LINE, MAX_REPLY } from './shop-keeper.js';
import { needsDescription } from './design.js';
import { getVisionMode, describeImage } from '../../core/vision-describe.js';
import { runVisit } from './visit.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = at => new Date(at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const md = at => new Date(at).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' });
let visiting = false;
let cfgOpen = false; // 店面設定有沒有展開（點了設定會重畫整頁，要記住）
let boardAll = false; // 留言板有沒有展開全部（預設只看最新幾則）
const BOARD_SHOWN = 5;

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
    if (v.keeper) parts.push(`<div class="gz-line">🧑‍💼 ${esc(v.keeper.name)}：「${esc(v.keeper.line)}」</div>`);
    if (v.bought?.length) parts.push(`<div class="gz-line">🛍 ${v.bought.map(b => `${b.until ? '預購了' : '買了'} <b>${esc(b.name)}</b>（標價 $${b.price}${b.until ? `・預計 ${md(b.until)} 到貨` : ''}）${b.drew ? ` → 抽到《${esc(b.drew.name)}》${b.drew.hidden ? '✨隱藏款！' : ''}` : ''}${b.got ? ` → 一次收到 ${b.got.map(n => `《${esc(n)}》`).join('')}` : ''}${b.bonus ? ` ＋附贈特典 ${b.bonus.map(n => `《${esc(n)}》`).join('')}` : ''}${b.why ? `<small>「${esc(b.why)}」</small>` : ''}`).join('<br>🛍 ')}</div>`);
    if (!v.bought?.length) parts.push(`<div class="gz-line gz-muted">這次什麼都沒買${v.skip ? '：' + esc(v.skip) : ''}</div>`);
    else if (v.skip) parts.push(`<div class="gz-line gz-muted">沒買：${esc(v.skip)}</div>`);
    (v.failed || []).forEach(f => parts.push(`<div class="gz-line gz-muted">想買「${esc(f.name)}」但${esc(f.reason)}</div>`));
    (v.heard || []).forEach(h => parts.push(`<div class="gz-line gz-muted">💬 你回她的「${esc(h.text)}」：${esc(h.reply)}（她收到了）</div>`));
    if (v.comment) parts.push(`<div class="gz-line">💬 在留言板留了 <span class="gz-stars">${starsText(v.comment.stars)}</span> ${v.comment.name ? `《${esc(v.comment.name)}》` : '（整間店）'}「${esc(v.comment.text)}」</div>`);
    if (v.note) parts.push(`<div class="gz-line">📝 她在櫃檯留了話：「${esc(v.note)}」<small>到下面的「櫃檯留言」回覆她</small></div>`);
    card.innerHTML = `<div class="gz-visit-head"><strong>${esc(name)} 的逛店紀錄</strong><small>${when(v.at)}${v.mood ? '・' + esc(v.mood) : ''}</small></div>
      ${v.story ? `<p class="gz-story">${esc(v.story)}</p>` : ''}${parts.join('')}`;
    return card;
}

function visitButton(ctx, char, label, closed = '') {
    const b = createElement('button', 'gz-btn gz-big', { textContent: closed || label });
    if (closed) { b.disabled = true; return b; } // 店休中：按不了（到了開店時間，drawShop 的計時會換成能按的按鈕）
    b.onclick = async () => {
        if (visiting) return;
        visiting = true; b.disabled = true; b.textContent = `${char.name} 正在逛…`;
        try { await runVisit(char.id); }
        catch (e) {
            createToast(e?.message || '沒有成功', 'error'); b.disabled = false; b.textContent = label; visiting = false;
            if (e?.code === 'closed') ctx.refresh(); // 頁面開著的時候過了關店時間：重畫成店休的樣子
            return;
        }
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

// 供貨：現貨（角色買了馬上收到），或預購（等到到貨日才收到，是現實的日子）；預購可以限量
async function editSupply(ctx, item) {
    const pre = isPreorder(item) ? item.preorder : null;
    const preset = !pre ? 'stock' : PREORDER_DAYS.includes(pre.days) ? String(pre.days) : 'custom';
    const options = [{ value: 'stock', label: '現貨（角色買了馬上收到）' }, ...PREORDER_DAYS.map(d => ({ value: String(d), label: `預購・${d === 14 ? '2 週' : d === 30 ? '1 個月' : '3 個月'}後到貨` })), { value: 'custom', label: '預購・自訂天數' }];
    const form = await askForm({
        title: `「${item.name}」的供貨`, submitLabel: '儲存',
        hint: '預購：角色下單後要等到到貨日才會收到，用的是現實的日子（到貨日一到，下次打開谷子圖鑑時就會到貨）。改回現貨會讓已經訂的預購提早到貨。',
        fields: [
            { key: 'mode', label: '供貨', type: 'select', options, value: preset },
            { key: 'days', label: `自訂天數（選「自訂天數」才要填，1～${MAX_PREORDER_DAYS}）`, type: 'number', value: pre && preset === 'custom' ? pre.days : '' },
            { key: 'limit', label: '預購限量幾份（留空＝不限）', type: 'number', value: pre?.limit || '' }
        ]
    });
    if (!form) return;
    const supply = form.mode === 'stock' ? { mode: 'stock' } : { mode: 'preorder', days: form.mode === 'custom' ? form.days : Number(form.mode), limit: form.limit };
    const r = await supplyFor(item.id, supply);
    if (r.ok) createToast(r.preorder ? `「${item.name}」改成預購，${md(r.preorder.until)} 到貨` : `「${item.name}」改成現貨`); else createToast(r.reason, 'error');
    ctx.refresh();
}

const warn = item => (needsDescription(item.design) ? '<small class="gz-warn">沒有敘述</small>' : '');
function descButton(ctx, item) {
    const b = createElement('button', 'gz-btn gz-ghost', { textContent: '敘述' });
    b.onclick = () => editDescription(ctx, item);
    return b;
}

// 店面：營業時間與看店的人。點了就存；填錯會說明原因
function shopCard(ctx, shop, now) {
    const { hours: h, keeper: k } = shop;
    const card = createElement('details', 'gz-card gz-shopcfg');
    card.open = cfgOpen;
    card.ontoggle = () => { cfgOpen = card.open; };
    card.insertAdjacentHTML('afterbegin', `<summary><strong>🏪 店面</strong><small><span class="gz-status">${esc(statusText(shop, now))}</span>・看店：${k.mode === 'self' ? '你自己' : `${esc(k.name)}（${esc(PERSONAS[k.persona].name)}）`}${shop.fans.on ? '・同擔：有' : ''}</small></summary>`);
    const change = async fn => { const r = await updateShop(fn); if (!r.ok) createToast(r.reason, 'error'); ctx.refresh(); };
    const label = text => createElement('div', 'gz-label', { textContent: text });
    const chips = (options, isOn, pick) => {
        const row = createElement('div', 'gz-chips');
        options.forEach(([key, text]) => {
            const b = createElement('button', 'gz-chip' + (isOn(key) ? ' on' : ''), { textContent: text });
            b.onclick = () => pick(key);
            row.appendChild(b);
        });
        return row;
    };

    card.append(label('營業時間（休息時角色不會來逛）'),
        chips([['all', '全天營業'], ['timed', '限定時段']], key => (key === 'timed') === h.on, key => change(s => setHours(s, { on: key === 'timed' }))));
    if (h.on) {
        const time = key => {
            const input = createElement('input', 'gz-name', { type: 'time', value: h[key] });
            input.onchange = () => change(s => setHours(s, { [key]: input.value }));
            return input;
        };
        const times = createElement('div', 'gz-times');
        times.append(time('open'), createElement('span', '', { textContent: '～' }), time('close'));
        card.append(times, label(h.open > h.close ? '休息日（亮起來的那幾天不營業；跨午夜時指開店那天）' : '休息日（亮起來的那幾天不營業）'),
            chips(WEEKDAYS.map((d, i) => [i, '週' + d]), i => h.off.includes(i),
                i => change(s => setHours(s, { off: s.hours.off.includes(i) ? s.hours.off.filter(x => x !== i) : [...s.hours.off, i] }))));
    }

    card.append(label('看店的人'), chips([['npc', 'NPC 店員'], ['self', '我自己']], key => k.mode === key, key => change(s => setKeeper(s, { mode: key }))));
    if (k.mode === 'npc') {
        const name = createElement('input', 'gz-name', { type: 'text', maxLength: 8, value: k.name, placeholder: '店員的名字' });
        name.onchange = () => change(s => setKeeper(s, { name: name.value }));
        const edit = createElement('button', 'gz-btn gz-ghost', { textContent: `改台詞（現在 ${linesOf(k).length} 句，進門時輪流說）` });
        edit.onclick = () => editLines(ctx, shop);
        card.append(label('店員的名字'), name, label('個性（換個性會換成那個個性的預設台詞）'),
            chips(Object.entries(PERSONAS).map(([key, p]) => [key, p.name]), key => k.persona === key, key => change(s => setKeeper(s, { persona: key, lines: null }))), edit);
    } else card.appendChild(createElement('p', 'gz-hint', { textContent: '角色逛店時會在櫃檯留話（想問的、想說的），你上線再回覆；她下次逛店就會知道。留言在下面的「櫃檯留言」。' }));
    card.append(label('同擔（模擬的粉絲，不是真人）'), chips([['off', '沒有'], ['on', '有']], key => (key === 'on') === shop.fans.on, key => change(s => setFans(s, key === 'on'))));
    if (shop.fans.on) card.appendChild(createElement('p', 'gz-hint', { textContent: '限量預購會被同擔搶光、可以組盲盒賣、完售的限量品有二手行情（只是數字）、限量品到貨有隨機編號。關掉就都不會發生。' }));
    return card;
}

// NPC 的台詞：一行一句，進門時輪流說（不呼叫 AI）
async function editLines(ctx, shop) {
    const form = await askForm({
        title: `${shop.keeper.name} 進門時說的話`,
        fields: [{ key: 'lines', label: '台詞（一行一句）', type: 'textarea', value: linesOf(shop.keeper).join('\n') }],
        hint: `每行一句，最多 ${MAX_LINES} 句、每句 ${MAX_LINE} 字；角色每次逛店，店員照順序說下一句。全部清空就用「${PERSONAS[shop.keeper.persona].name}」個性的預設台詞。`,
        submitLabel: '儲存'
    });
    if (!form) return;
    await updateShop(s => setKeeper(s, { lines: form.lines.split('\n') }));
    ctx.refresh();
}

// 你回覆櫃檯上的留言：她下次逛店時就會知道
async function replyTo(ctx, note, name, send = replyCounterNote) {
    const form = await askForm({
        title: `回覆${name}的留言`, submitLabel: '回覆', hint: `她下次來逛店時就會知道你的回覆（最多 ${MAX_REPLY} 字）。`,
        fields: [{ key: 'text', label: `她說：「${note.text}」`, placeholder: '寫一句回覆', required: true }]
    });
    if (!form) return;
    const r = await send(note.id, form.text);
    if (r.ok) createToast('已回覆，她下次逛店就會知道'); else createToast(r.reason, 'error');
    ctx.refresh();
}

// 櫃檯留言：看店的人是你自己時，角色在櫃檯留的話。還沒回的排前面
function notesSection(page, ctx, notes, nameOf) {
    const waiting = pendingNotes(notes).length;
    page.appendChild(section('櫃檯留言', waiting ? `${waiting} 則等你回` : '沒有新留言'));
    if (!notes.length) page.appendChild(createElement('p', 'gz-hint', { textContent: '角色逛店時可能會在櫃檯留話，你回覆之後她下次來就會知道。' }));
    [...notes].reverse().sort((a, b) => !!a.reply - !!b.reply).forEach(n => {
        const card = createElement('div', 'gz-card');
        card.innerHTML = `<div class="gz-visit-head"><strong>${esc(nameOf(n.charId))}</strong><small>${when(n.at)}</small></div>
          <p class="gz-story">「${esc(n.text)}」</p>
          ${n.reply ? `<div class="gz-line gz-muted">你回：${esc(n.reply)}・${n.heard ? '她知道了' : '她下次逛店就會知道'}</div>` : ''}`;
        const row = createElement('div', 'gz-actions');
        if (!n.reply) {
            const reply = createElement('button', 'gz-btn', { textContent: '回覆' });
            reply.onclick = () => replyTo(ctx, n, nameOf(n.charId));
            row.appendChild(reply);
        }
        const del = createElement('button', 'gz-btn gz-ghost', { textContent: '刪除' });
        del.onclick = async () => { await deleteCounterNote(n.id); ctx.refresh(); };
        row.appendChild(del);
        card.appendChild(row);
        page.appendChild(card);
    });
}

// 顧客留言板：角色逛店後留的星等與一句話（沒買也可以留）。釘選的在最上面；回覆之後她下次逛店就會知道
function drawBoard(page, ctx, board, nameOf) {
    page.appendChild(section('顧客留言板', board.length ? `${board.length} 則` : '還沒有留言'));
    if (!board.length) { page.appendChild(createElement('p', 'gz-hint', { textContent: '角色逛店後可能會在這裡留下星等與一句話（沒買也可以留）；你可以回覆、釘選或刪除。' })); return; }
    const ordered = orderBoard(board);
    (boardAll ? ordered : ordered.slice(0, BOARD_SHOWN)).forEach(c => {
        const card = createElement('div', 'gz-card');
        card.innerHTML = `<div class="gz-visit-head"><strong>${esc(nameOf(c.charId))} <span class="gz-stars">${starsText(c.stars)}</span></strong><small>${c.pinned ? '📌 ' : ''}${when(c.at)}</small></div>
          <div class="gz-line gz-muted">${c.itemName ? `《${esc(c.itemName)}》` : '整間店'}</div>
          <p class="gz-story">${esc(c.text)}</p>
          ${c.reply ? `<div class="gz-line gz-muted">你回：${esc(c.reply)}・${c.heard ? '她知道了' : '她下次逛店就會知道'}</div>` : ''}`;
        const row = createElement('div', 'gz-actions');
        const act = (text, fn, cls = 'gz-btn gz-ghost') => { const b = createElement('button', cls, { textContent: text }); b.onclick = fn; row.appendChild(b); };
        if (!c.reply) act('回覆', () => replyTo(ctx, c, nameOf(c.charId), replyComment), 'gz-btn');
        act(c.pinned ? '取消釘選' : '釘選', async () => { await pinComment(c.id); ctx.refresh(); });
        act('刪除', async () => { await deleteComment(c.id); ctx.refresh(); });
        card.appendChild(row);
        page.appendChild(card);
    });
    if (board.length > BOARD_SHOWN) {
        const more = createElement('button', 'gz-btn gz-ghost gz-big', { textContent: boardAll ? '收起' : `看全部 ${board.length} 則` });
        more.onclick = () => { boardAll = !boardAll; ctx.refresh(); };
        page.appendChild(more);
    }
}

// 盲盒組（同擔模式才有）：用你自己設計的谷子組成，角色買了才知道抽到哪一款；可以指定一款隱藏款
function drawBoxes(page, ctx, boxes, items) {
    page.appendChild(section('盲盒組', boxes.length ? `${boxes.length} 組・買了才知道抽到哪款` : '還沒有'));
    const nameOf = id => items.find(i => String(i.id) === String(id) && !i.owner)?.name;
    boxes.forEach(b => {
        const names = b.itemIds.map(nameOf).filter(Boolean), hidden = b.hiddenId != null ? nameOf(b.hiddenId) : '';
        const card = createElement('div', 'gz-card');
        card.innerHTML = `<div class="gz-visit-head"><strong>${esc(b.name)}</strong><small>$${b.price}・${names.length} 款</small></div>
          <div class="gz-line gz-muted">${names.map(esc).join('、')}${hidden ? `<br>隱藏款：${esc(hidden)}（抽中機率約 1/12）` : ''}</div>`;
        const row = createElement('div', 'gz-actions');
        const edit = createElement('button', 'gz-btn gz-ghost', { textContent: '編輯' });
        edit.onclick = () => editBox(ctx, items, b);
        const del = createElement('button', 'gz-btn gz-ghost', { textContent: '刪除' });
        del.onclick = async () => { await deleteBox(b.id); ctx.refresh(); };
        row.append(edit, del);
        card.appendChild(row);
        page.appendChild(card);
    });
    const add = createElement('button', 'gz-btn gz-ghost gz-big', { textContent: '＋新增盲盒組' });
    add.onclick = () => editBox(ctx, items, null);
    page.appendChild(add);
}

// 新增或編輯盲盒：最多 6 款（用選單挑你自己的設計）、一款隱藏款、標價
async function editBox(ctx, items, box) {
    const mine = items.filter(i => !i.owner && i.design);
    if (mine.length < 2) { createToast('先設計至少 2 個谷子，才能組盲盒', 'error'); return; }
    const pick = [{ value: '', label: '（不放）' }, ...mine.map(i => ({ value: String(i.id), label: i.name }))];
    const form = await askForm({
        title: box ? `編輯「${box.name}」` : '新增盲盒組', submitLabel: '儲存',
        hint: `把你自己設計的 2～${MAX_BOX_ITEMS} 款放進盲盒，角色買了才知道抽到哪一款；可以指定一款當隱藏款（抽中的機率很低）。標價是款式平均成本的 1～3 倍。`,
        fields: [
            { key: 'name', label: '盲盒名稱', value: box?.name || '', required: true },
            { key: 'price', label: '標價', type: 'number', value: box?.price || '', required: true },
            ...Array.from({ length: MAX_BOX_ITEMS }, (_, n) => ({ key: `s${n}`, label: `第 ${n + 1} 款`, type: 'select', options: pick, value: String(box?.itemIds[n] ?? '') })),
            { key: 'hidden', label: '隱藏款（要是上面放的其中一款）', type: 'select', options: [{ value: '', label: '沒有隱藏款' }, ...pick.slice(1)], value: String(box?.hiddenId ?? '') }
        ]
    });
    if (!form) return;
    const r = await saveBoxFor({ id: box?.id, name: form.name, price: form.price, hiddenId: form.hidden, itemIds: Array.from({ length: MAX_BOX_ITEMS }, (_, n) => form[`s${n}`]).filter(Boolean) });
    if (r.ok) createToast(`已儲存「${r.box.name}」`); else createToast(r.reason, 'error');
    ctx.refresh();
}

// 套組（福袋）：把你自己設計的 2～6 件包成一份，角色買了整組都會收到（她已經有的那幾件略過）；不用開同擔模式
function drawPacks(page, ctx, packs, items) {
    page.appendChild(section('套組（福袋）', packs.length ? `${packs.length} 組・買了整組都會收到` : '還沒有'));
    const nameOf = id => items.find(i => String(i.id) === String(id) && !i.owner)?.name;
    packs.forEach(p => {
        const names = p.itemIds.map(nameOf).filter(Boolean);
        const card = createElement('div', 'gz-card');
        card.innerHTML = `<div class="gz-visit-head"><strong>${esc(p.name)}</strong><small>$${p.price}・${names.length} 件</small></div>
          <div class="gz-line gz-muted">${names.map(esc).join('、')}${names.length < 2 ? '<br>設計被刪掉了，剩不到 2 件，角色看不到這個套組：請編輯或刪除' : ''}</div>`;
        const row = createElement('div', 'gz-actions');
        const edit = createElement('button', 'gz-btn gz-ghost', { textContent: '編輯' });
        edit.onclick = () => editPack(ctx, items, p);
        const del = createElement('button', 'gz-btn gz-ghost', { textContent: '刪除' });
        del.onclick = async () => { await deletePack(p.id); ctx.refresh(); };
        row.append(edit, del);
        card.appendChild(row);
        page.appendChild(card);
    });
    const add = createElement('button', 'gz-btn gz-ghost gz-big', { textContent: '＋新增套組' });
    add.onclick = () => editPack(ctx, items, null);
    page.appendChild(add);
}

// 新增或編輯套組：最多 6 件（用選單挑你自己的設計）、標價
async function editPack(ctx, items, pack) {
    const mine = items.filter(i => !i.owner && i.design);
    if (mine.length < 2) { createToast('先設計至少 2 個谷子，才能組套組', 'error'); return; }
    const pick = [{ value: '', label: '（不放）' }, ...mine.map(i => ({ value: String(i.id), label: i.name }))];
    const form = await askForm({
        title: pack ? `編輯「${pack.name}」` : '新增套組', submitLabel: '儲存',
        hint: `把你自己設計的 2～${MAX_PACK_ITEMS} 件包成一份，角色買了整組都會收到（她已經有的那幾件略過）。標價是整組成本合計的 1～3 倍。`,
        fields: [
            { key: 'name', label: '套組名稱', value: pack?.name || '', required: true },
            { key: 'price', label: '標價', type: 'number', value: pack?.price || '', required: true },
            ...Array.from({ length: MAX_PACK_ITEMS }, (_, n) => ({ key: `s${n}`, label: `第 ${n + 1} 件`, type: 'select', options: pick, value: String(pack?.itemIds[n] ?? '') }))
        ]
    });
    if (!form) return;
    const r = await savePackFor({ id: pack?.id, name: form.name, price: form.price, itemIds: Array.from({ length: MAX_PACK_ITEMS }, (_, n) => form[`s${n}`]).filter(Boolean) });
    if (r.ok) createToast(`已儲存「${r.pack.name}」`); else createToast(r.reason, 'error');
    ctx.refresh();
}

// 購入特典：角色買了這件，就一起收到附贈的設計（最多 3 件）。特典不單賣，只能選還沒上架的設計
async function editBonus(ctx, item, items) {
    const pool = items.filter(i => !i.owner && i.design && !isListed(i) && String(i.id) !== String(item.id));
    if (!pool.length) { createToast('先設計另一個還沒上架的谷子，才能當特典', 'error'); return; }
    const chosen = (item.bonus || []).map(String);
    const pick = [{ value: '', label: '（不放）' }, ...pool.map(i => ({ value: String(i.id), label: i.name }))];
    const form = await askForm({
        title: `「${item.name}」的購入特典`, submitLabel: '儲存',
        hint: `角色買了「${item.name}」，會一起收到附贈的設計（最多 ${MAX_BONUS} 件）。特典不單賣：只能選還沒上架的設計，選了之後它也不能單獨上架。全部選「不放」就是取消特典。`,
        fields: Array.from({ length: MAX_BONUS }, (_, n) => ({ key: `b${n}`, label: `特典 ${n + 1}`, type: 'select', options: pick, value: chosen[n] || '' }))
    });
    if (!form) return;
    const r = await bonusFor(item.id, Array.from({ length: MAX_BONUS }, (_, n) => form[`b${n}`]).filter(Boolean));
    if (r.ok) createToast(r.bonus.length ? `「${item.name}」附贈 ${r.bonus.length} 件特典` : `已取消「${item.name}」的特典`); else createToast(r.reason, 'error');
    ctx.refresh();
}

// 預購訂單：還在等的（預計到貨日）與最近到貨的（她收到時說的話）
function drawOrders(page, orders, items, nameOf, now) {
    if (!orders.length) return;
    const untilOf = o => items.find(i => String(i.id) === String(o.itemId))?.preorder?.until || now;
    const waiting = pendingOrders(orders).sort((a, b) => untilOf(a) - untilOf(b));
    const arrived = orders.filter(o => o.arrivedAt).sort((a, b) => b.arrivedAt - a.arrivedAt).slice(0, 5);
    page.appendChild(section('預購訂單', waiting.length ? `${waiting.length} 份等到貨` : '都到貨了'));
    const card = createElement('div', 'gz-card');
    card.innerHTML = [
        ...waiting.map(o => `<div class="gz-line">📦 <b>${esc(nameOf(o.charId))}</b> 預購了《${esc(o.itemName)}》<small>預計 ${md(untilOf(o))} 到貨（還有 ${Math.max(1, Math.ceil((untilOf(o) - now) / DAY))} 天）</small></div>`),
        ...arrived.map(o => `<div class="gz-line">🎁 <b>${esc(nameOf(o.charId))}</b> 收到了《${esc(o.itemName)}》${o.reaction ? `<small>「${esc(o.reaction)}」</small>` : ''}</div>`)
    ].join('');
    page.appendChild(card);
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
    const [items, map, shop, notes, board, orders, boxes, packs] = [await loadItems(), await loadCharMap(), await loadShop(), await loadNotes(), await loadBoard(), await loadOrders(), await loadBoxes(), await loadPacks()];
    const state = charStateOf(map, char.id);
    const open = listingsOf(items), idle = items.filter(i => !i.owner && i.design && !isListed(i));
    const nameOf = id => ctx.characters.find(c => c.id === id)?.name || '角色';

    const now = Date.now(), closed = isOpen(shop, now) ? '' : statusText(shop, now);
    const card = shopCard(ctx, shop, now), visitLabel = `讓 ${char.name} 來逛逛我的店`, visit = visitButton(ctx, char, visitLabel, closed);
    page.append(chipRow(ctx), charCard(char, state, items), card, visit);
    // 店休中，頁面開著等到開店：只換按鈕與狀態文字，不重畫整頁（重畫會關掉正開著的視窗）。多等 1 秒，確保已經過了開店的那一分鐘
    const reopenAt = closed ? nextOpen(shop, now) : null;
    if (reopenAt) ctx.later(() => { visit.replaceWith(visitButton(ctx, char, visitLabel)); card.querySelector('.gz-status').textContent = statusText(shop, Date.now()); }, reopenAt - now + 1000);
    const last = (state.visits || []).slice(-1)[0];
    if (last) page.appendChild(visitCard(last, char.name));
    if (shop.keeper.mode === 'self' || notes.length) notesSection(page, ctx, notes, nameOf);
    drawBoard(page, ctx, board, nameOf);
    drawOrders(page, orders, items, nameOf, now);
    drawPacks(page, ctx, packs, items);
    if (shop.fans.on) drawBoxes(page, ctx, boxes, items);

    page.appendChild(section('架上的設計', open.length ? `${open.length} 件・她買了不用付錢，標價只是參考` : '還沒有上架'));
    const shelf = createElement('div', 'gz-grid');
    open.forEach(item => {
        const buyers = items.filter(i => i.owner && String(i.fromId) === String(item.id)).map(i => nameOf(i.owner));
        const orderers = pendingOrders(orders).filter(o => String(o.itemId) === String(item.id)).map(o => nameOf(o.charId));
        const supply = supplyOf(item, orders, null, now, shop.fans.on);
        const rating = ratingOf(board, item.id);
        const tile = designTile(item, `<b>$${item.listPrice}</b><small>${[buyers.length ? esc(buyers.join('、')) + ' 買了' : '', orderers.length ? esc(orderers.join('、')) + ' 預購了' : ''].filter(Boolean).join('・') || '還沒人買'}${rating ? `・<span class="gz-stars">★</span>${rating.avg}（${rating.count}）` : ''}</small>${warn(item)}`);
        const row = createElement('div', 'gz-actions');
        const edit = createElement('button', 'gz-btn gz-ghost', { textContent: '改價' });
        edit.onclick = () => setPrice(ctx, item);
        const off = createElement('button', 'gz-btn gz-ghost', { textContent: '下架' });
        off.onclick = () => takeDown(ctx, item);
        const sup = createElement('button', 'gz-btn gz-ghost', { textContent: '供貨' });
        sup.onclick = () => editSupply(ctx, item);
        const bon = createElement('button', 'gz-btn gz-ghost', { textContent: '特典' });
        bon.onclick = () => editBonus(ctx, item, items);
        row.append(edit, sup, descButton(ctx, item), bon, off);
        const tags = tile.querySelector('.gz-tags'), market = shop.fans.on ? marketOf(item) : null;
        const bonusNames = (item.bonus || []).map(id => items.find(d => !d.owner && String(d.id) === String(id))?.name).filter(Boolean);
        if (bonusNames.length) tags.insertAdjacentHTML('beforeend', `<span class="gz-tag gz-pre">特典：${bonusNames.map(esc).join('、')}</span>`);
        if (supply) tags.insertAdjacentHTML('beforeend', `<span class="gz-tag gz-pre">預購・${md(supply.until)} 到貨・已訂 ${supply.ordered}${supply.limit ? '/' + supply.limit : ''}${supply.fans ? `（同擔 ${supply.fans}）` : ''}</span>`);
        if (market) tags.insertAdjacentHTML('beforeend', `<span class="gz-tag gz-pre">完售・二手行情 $${market.price}</span>`);
        tile.appendChild(row);
        shelf.appendChild(tile);
    });
    page.appendChild(shelf);

    page.appendChild(section('還沒上架的設計', idle.length ? `${idle.length} 件` : ''));
    const stock = createElement('div', 'gz-grid');
    idle.forEach(item => {
        const [lo, hi] = priceRange(item.design), host = bonusHost(items, item); // 特典不單賣：只能在主件那邊拿掉
        const tile = designTile(item, `<small>${host ? `特典・附在「${esc(host.name)}」，不單賣` : `可標 $${lo}～$${hi}`}</small>${warn(item)}`);
        const up = createElement('button', 'gz-btn', { textContent: '上架' });
        up.onclick = () => setPrice(ctx, item);
        const bon = createElement('button', 'gz-btn gz-ghost', { textContent: '特典' }); // 主件下架後也能在這裡改特典；特典本身不再附贈特典
        bon.onclick = () => editBonus(ctx, item, items);
        const row = createElement('div', 'gz-actions');
        row.append(...(host ? [] : [up]), descButton(ctx, item), ...(host ? [] : [bon]));
        tile.appendChild(row);
        stock.appendChild(tile);
    });
    page.appendChild(stock);
    if (!open.length && !idle.length) page.appendChild(createElement('p', 'gz-hint', { textContent: '到「設計」做一個谷子、存進圖鑑，就能在這裡上架。' }));
}
