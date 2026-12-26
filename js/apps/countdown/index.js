// 盼日子：倒數與紀念日
import Router from '../../router.js';
import { createToast } from '../../components.js';
import { askForm, askConfirm } from '../../core/dialogs.js';
import { dayKey, dayDiff, describeEvent, milestones, sortEvents } from '../../core/countdown.js';
import { miniPage, loadList, saveList, newId, pickPhoto, el, asTyped, button } from '../mini/shell.js';

export const EVENTS_KEY = 'countdown_events';
const ICONS = [['🎂', '🎂 生日'], ['💗', '💗 紀念日'], ['📚', '📚 考試'], ['🎁', '🎁 發售日'], ['✈️', '✈️ 出遊'], ['🎤', '🎤 演唱會'], ['💼', '💼 工作'], ['⭐', '⭐ 其他']];
const COLORS = [['#e85d5d', '紅'], ['#ee8a3c', '橘'], ['#3f9d6b', '綠'], ['#4a7fd6', '藍'], ['#8a68c9', '紫'], ['#e0699b', '粉紅']];
const TEMPLATES = [
    ['生日', { icon: '🎂', repeat: 'yearly' }],
    ['紀念日', { icon: '💗', kind: 'anniversary', color: '#e0699b' }],
    ['考試', { icon: '📚', color: '#4a7fd6' }],
    ['發售日', { icon: '🎁', color: '#ee8a3c' }]
];
const options = list => list.map(([value, label]) => ({ value, label }));

async function edit(old = {}) {
    const out = await askForm({
        title: old.id ? '編輯日子' : '新增日子',
        submitLabel: '儲存',
        fields: [
            { key: 'title', label: '名稱', required: true, value: old.title, placeholder: '例如：小夜的生日' },
            { key: 'date', label: '日期', type: 'date', required: true, value: old.date || dayKey() },
            { key: 'kind', label: '算法', type: 'select', value: old.kind || 'countdown', options: options([['countdown', '倒數（還有幾天）'], ['anniversary', '紀念日（第幾天）']]) },
            { key: 'repeat', label: '重複（倒數用）', type: 'select', value: old.repeat || 'none', options: options([['none', '不重複'], ['yearly', '每年']]) },
            { key: 'icon', label: '圖示', type: 'select', value: old.icon || '⭐', options: options(ICONS) },
            { key: 'color', label: '顏色', type: 'select', value: old.color || COLORS[0][0], options: options(COLORS) },
            { key: 'pinned', label: '置頂（小工具顯示它）', type: 'select', value: old.pinned ? '1' : '', options: options([['', '否'], ['1', '是']]) },
            { key: 'photo', label: '背景照片（可不放）', type: 'photo', value: old.photo, pick: () => pickPhoto(900) }
        ]
    });
    if (!out) return;
    const event = { ...old, ...out, id: old.id || newId(), pinned: !!out.pinned };
    const list = await loadList(EVENTS_KEY);
    await saveList(EVENTS_KEY, list.some(e => e.id === event.id) ? list.map(e => (e.id === event.id ? event : e)) : [...list, event]);
    createToast('已儲存');
    Router.handleRoute();
}

function card(ev, today) {
    const info = describeEvent(ev, today);
    const node = el('div', 'mn-card cd-card' + (ev.photo ? ' has-photo' : ''));
    node.style.setProperty('--cd-color', ev.color || COLORS[0][0]);
    if (ev.photo) node.style.backgroundImage = `linear-gradient(rgba(0,0,0,.35),rgba(0,0,0,.35)),url("${ev.photo}")`;
    const row = el('div', 'mn-row');
    const mid = el('div', 'mn-grow');
    mid.append(asTyped(el('div', 'mn-title', (ev.pinned ? '📌 ' : '') + ev.title)));
    const bits = ev.kind === 'anniversary' ? [`從 ${ev.date} 開始`] : [info.target];
    if (info.nth) bits.push(`第 ${info.nth} 次`);
    mid.append(el('div', 'mn-sub', bits.join('・')));
    row.append(el('span', 'cd-icon', ev.icon || '⭐'), mid, el('span', 'cd-count', info.label));
    node.appendChild(row);
    for (const m of milestones(ev, today)) node.appendChild(el('div', 'mn-sub', `${m.name}：${m.date}（D-${dayDiff(today, m.date)}）`));
    const actions = el('div', 'mn-actions');
    actions.append(
        button('mn-btn', '編輯', () => edit(ev)),
        button('mn-btn', '刪除', async () => {
            if (!await askConfirm(`刪除「${ev.title}」？`)) return;
            await saveList(EVENTS_KEY, (await loadList(EVENTS_KEY)).filter(e => e.id !== ev.id));
            Router.handleRoute();
        })
    );
    node.appendChild(actions);
    return node;
}

async function render() {
    const { container, main } = miniPage('盼日子', { action: '＋ 新增', onAction: () => edit() });
    const today = dayKey();
    const events = sortEvents(await loadList(EVENTS_KEY), today);
    for (const ev of events) main.appendChild(card(ev, today));
    if (!events.length) {
        main.appendChild(el('div', 'mn-empty', '把期待的日子放進來，每天看它越來越近。'));
        const quick = el('div', 'mn-actions');
        quick.style.justifyContent = 'center';
        for (const [name, preset] of TEMPLATES) quick.appendChild(button('mn-btn', `＋ ${name}`, () => edit({ ...preset, title: '' })));
        main.appendChild(quick);
    }
    return { element: container };
}

export default {
    id: 'countdown',
    name: '盼日子',
    icon: 'event_upcoming',
    routes: [{ path: '/countdown', render }],
    navItem: { label: '盼日子', icon: 'event_upcoming', path: '/countdown', showInNav: true, order: 127 },
    stylesPath: 'js/apps/mini/style.css'
};
