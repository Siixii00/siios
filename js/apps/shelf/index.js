// 痛櫃：實體周邊收藏，按「推」分頁
import Router from '../../router.js';
import { createToast } from '../../components.js';
import { askForm, askConfirm } from '../../core/dialogs.js';
import { loadImage } from '../../core/image-tools.js';
import { dayKey } from '../../core/countdown.js';
import { localText } from '../../core/i18n.js';
import { shelfStats, filterGoods, yearSummary } from '../../core/shelf.js';
import { miniPage, loadList, saveList, newId, pickPhoto, el, asTyped, button } from '../mini/shell.js';

const GOODS_KEY = 'shelf_goods';
const OSHI_KEY = 'shelf_oshi';
const view = { oshi: 'all', status: 'own', query: '' }; // 換頁回來還在

async function addOshi() {
    const out = await askForm({ title: '新增推', fields: [{ key: 'name', label: '名字', required: true }] });
    if (!out) return;
    const oshi = { id: newId(), name: out.name };
    await saveList(OSHI_KEY, [...await loadList(OSHI_KEY), oshi]);
    view.oshi = oshi.id;
    Router.handleRoute();
}

async function removeOshi(oshi) {
    if (!await askConfirm(`移除「${oshi.name}」這個分頁？周邊會保留，改成沒分類。`)) return;
    await saveList(OSHI_KEY, (await loadList(OSHI_KEY)).filter(o => o.id !== oshi.id));
    await saveList(GOODS_KEY, (await loadList(GOODS_KEY)).map(g => (g.oshi === oshi.id ? { ...g, oshi: '' } : g)));
    view.oshi = 'all';
    Router.handleRoute();
}

async function edit(old, oshiList) {
    const out = await askForm({
        title: old.id ? '編輯周邊' : '新增周邊',
        submitLabel: '儲存',
        fields: [
            { key: 'photo', label: '照片', type: 'photo', value: old.photo, pick: () => pickPhoto(600) },
            { key: 'name', label: '名稱', required: true, value: old.name, placeholder: '例如：生日徽章' },
            { key: 'oshi', label: '推', type: 'select', value: old.oshi ?? (view.oshi === 'all' ? '' : view.oshi), options: [{ value: '', label: '沒分類' }, ...oshiList.map(o => ({ value: o.id, label: o.name }))] },
            { key: 'status', label: '狀態', type: 'select', value: old.status || view.status, options: [{ value: 'own', label: '已入手' }, { value: 'want', label: '想要' }] },
            { key: 'price', label: '單價（可不填）', type: 'number', value: old.price || '' },
            { key: 'qty', label: '數量', type: 'number', value: old.qty || 1 },
            { key: 'date', label: '入手日期', type: 'date', value: old.date ?? dayKey() },
            { key: 'note', label: '備註', type: 'textarea', value: old.note }
        ]
    });
    if (!out) return;
    const item = { ...old, ...out, id: old.id || newId(), qty: out.qty || 1, price: out.price || 0 };
    const list = await loadList(GOODS_KEY);
    await saveList(GOODS_KEY, list.some(g => g.id === item.id) ? list.map(g => (g.id === item.id ? item : g)) : [item, ...list]);
    createToast('已儲存');
    Router.handleRoute();
}

// 統整圖：把今年入手的照片拼成一張，分享或下載
async function exportSummary(goods, title) {
    const summary = yearSummary(goods, Number(dayKey().slice(0, 4)));
    if (!summary.goods.length) return createToast('今年還沒有填了入手日期的周邊');
    const shown = summary.goods.slice(0, 30);
    const cols = 5, cell = 200, head = 170;
    const canvas = document.createElement('canvas');
    canvas.width = cols * cell;
    canvas.height = head + Math.ceil(shown.length / cols) * cell + 20;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FAF9F6';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#141413';
    ctx.font = '600 48px sans-serif';
    ctx.fillText(`${summary.year} ${title}`, canvas.width / 2, 75);
    ctx.font = '30px sans-serif';
    ctx.fillText(localText(`${summary.pieces} 件・$${summary.spent.toLocaleString()}`), canvas.width / 2, 130);
    for (const [i, g] of shown.entries()) {
        const x = (i % cols) * cell + 6, y = head + Math.floor(i / cols) * cell + 6, size = cell - 12;
        ctx.fillStyle = '#ECEAE4';
        ctx.fillRect(x, y, size, size);
        if (g.photo) {
            const img = await loadImage(g.photo);
            const side = Math.min(img.naturalWidth, img.naturalHeight);
            ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, x, y, size, size);
        } else {
            ctx.fillStyle = '#141413';
            ctx.font = '22px sans-serif';
            ctx.fillText(g.name.slice(0, 8), x + size / 2, y + size / 2 + 8);
        }
    }
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    const file = new File([blob], `shelf-${summary.year}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); } catch (_) { /* 使用者取消分享 */ }
        return;
    }
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function render() {
    const [goods, oshiList] = await Promise.all([loadList(GOODS_KEY), loadList(OSHI_KEY)]);
    if (view.oshi !== 'all' && !oshiList.some(o => o.id === view.oshi)) view.oshi = 'all';
    const { container, main } = miniPage('痛櫃', { action: '＋ 新增', onAction: () => edit({}, oshiList) });
    const current = oshiList.find(o => o.id === view.oshi);

    const tabs = el('div', 'mn-chips');
    for (const o of [{ id: 'all', name: '全部' }, ...oshiList]) {
        const tab = button('mn-btn' + (view.oshi === o.id ? ' on' : ''), o.name, () => { view.oshi = o.id; Router.handleRoute(); });
        tabs.appendChild(o.id === 'all' ? tab : asTyped(tab));
    }
    tabs.appendChild(button('mn-btn', '＋ 推', addOshi));
    main.appendChild(tabs);

    const inTab = view.oshi === 'all' ? goods : goods.filter(g => g.oshi === view.oshi);
    const stats = shelfStats(inTab);
    const statsCard = el('div', 'mn-card mn-stats');
    for (const [value, label] of [[stats.pieces, '件'], ['$' + stats.spent.toLocaleString(), '花費'], [stats.wanted, '想要']]) {
        const box = el('div');
        box.append(el('b', '', String(value)), el('span', 'mn-sub', label));
        statsCard.appendChild(box);
    }
    main.appendChild(statsCard);

    const bar = el('div', 'mn-chips sh-bar');
    for (const [id, text] of [['own', '已入手'], ['want', '想要']]) {
        bar.appendChild(button('mn-btn' + (view.status === id ? ' on' : ''), text, () => { view.status = id; Router.handleRoute(); }));
    }
    bar.appendChild(button('mn-btn', '匯出今年統整圖', () => exportSummary(inTab, current ? current.name : localText('痛櫃'))));
    if (current) bar.appendChild(button('mn-btn', '移除這個推', () => removeOshi(current)));
    main.appendChild(bar);

    const search = Object.assign(el('input', 'ios-input w-full mb-2'), { type: 'search', placeholder: '搜尋名稱或備註', value: view.query });
    const grid = el('div', 'sh-grid');
    const empty = el('div', 'mn-empty');
    const draw = () => {
        grid.replaceChildren();
        const shown = filterGoods(goods, view);
        for (const g of shown) {
            const tile = button('sh-item', '', () => open(g));
            const pic = g.photo ? Object.assign(el('img', 'sh-pic'), { src: g.photo, alt: '' }) : el('span', 'sh-pic', '🎀');
            tile.append(pic, asTyped(el('span', 'sh-name', g.name)));
            if (g.qty > 1) tile.appendChild(el('span', 'sh-qty', `×${g.qty}`));
            grid.appendChild(tile);
        }
        empty.textContent = shown.length ? '' : view.query ? '找不到符合的周邊。' : '這裡還是空的，按右上角「＋ 新增」放第一件。';
        empty.style.display = shown.length ? 'none' : '';
    };
    search.oninput = () => { view.query = search.value; draw(); };
    main.append(search, grid, empty);
    draw();

    // 點一件：先看詳情，再決定編輯或刪除
    function open(g) {
        const box = el('div', 'mn-card');
        if (g.photo) box.appendChild(Object.assign(el('img', 'mn-photo'), { src: g.photo, alt: '' }));
        box.appendChild(asTyped(el('div', 'mn-title', g.name)));
        const bits = [oshiList.find(o => o.id === g.oshi)?.name, g.price ? `$${g.price.toLocaleString()} × ${g.qty}` : `× ${g.qty}`, g.date];
        box.appendChild(asTyped(el('div', 'mn-sub', bits.filter(Boolean).join('・'))));
        if (g.note) box.appendChild(asTyped(el('div', 'mn-text', g.note)));
        const actions = el('div', 'mn-actions');
        actions.append(
            button('mn-btn mn-primary', '編輯', () => edit(g, oshiList)),
            button('mn-btn', '刪除', async () => {
                if (!await askConfirm(`刪除「${g.name}」？`)) return;
                await saveList(GOODS_KEY, (await loadList(GOODS_KEY)).filter(x => x.id !== g.id));
                Router.handleRoute();
            }),
            button('mn-btn', '收起', () => box.remove())
        );
        box.appendChild(actions);
        main.querySelector('.sh-detail')?.remove();
        box.classList.add('sh-detail');
        main.insertBefore(box, search);
        box.scrollIntoView({ block: 'nearest' });
    }

    return { element: container };
}

export default {
    id: 'shelf',
    name: '痛櫃',
    icon: 'shelves',
    routes: [{ path: '/shelf', render }],
    navItem: { label: '痛櫃', icon: 'shelves', path: '/shelf', showInNav: true, order: 128 },
    stylesPath: 'js/apps/mini/style.css'
};
