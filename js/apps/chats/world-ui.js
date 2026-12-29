// 世界狀態的畫面：聊天室上方的一列數值、設定面板、重新生成時倒回去。計算在 core/world-vars.js
import { createElement, createKakaoBottomSheet, createToast } from '../../components.js';
import { ChatsDB } from '../../db.js';
import { askForm, askConfirm } from '../../core/dialogs.js';
import { normalizeState, normalizeVar, tick, advanceDays, exampleState, restore, today } from '../../core/world-vars.js';

const load = async chatId => normalizeState((await ChatsDB.getById(chatId))?.world_state);
const save = (chatId, state) => ChatsDB.update(chatId, { world_state: state });
// 使用者自己取的名字和值：不自動翻譯
const own = (tag, cls, text) => { const el = createElement(tag, cls, { textContent: text }); el.setAttribute('data-no-i18n', ''); return el; };
const signed = n => (n > 0 ? '+' : '') + Math.round(n * 100) / 100;
const OPS = { '>=': '≥', '<=': '≤', '=': '＝' };

/** 聊天室上方那一列：第幾天、各個數值；changes 是剛剛那則回覆造成的變化 */
export async function paintWorldStrip(main, chatId, changes = []) {
    const state = tick(await load(chatId), today()).state;
    main.querySelector('.world-strip')?.remove();
    if (!state.enabled) return;
    const strip = createElement('button', 'world-strip', { type: 'button' });
    strip.appendChild(createElement('b', '', { textContent: `第 ${state.day} 天` }));
    for (const v of state.vars) {
        const c = changes.find(x => x.name === v.name);
        const delta = c && v.type === 'number' ? `（${signed(c.to - c.from)}）` : '';
        strip.appendChild(own('span', c ? 'world-changed' : '', `${v.name} ${v.value}${delta}`));
    }
    strip.onclick = () => openWorldSheet(chatId, () => paintWorldStrip(main, chatId));
    main.prepend(strip);
}

/** 重新生成或刪掉最後一則回覆前呼叫：數值回到那則回覆之前 */
export async function rewindWorld(chatId, message) {
    const before = message?.meta?.world?.before;
    if (before) await save(chatId, restore(await load(chatId), before));
}

export async function openWorldSheet(chatId, onChange) {
    const ticked = tick(await load(chatId), today());
    let state = ticked.state;
    if (ticked.changes.length) await save(chatId, state);

    const box = createElement('div', 'world-sheet');
    const sheet = createKakaoBottomSheet([], { title: '世界狀態', customContent: box });
    sheet.sheet.style.maxHeight = '85%';

    const update = async () => {
        state = normalizeState(state);
        render();
        await save(chatId, state);
        onChange?.();
    };
    const button = (text, onclick, cls = 'world-btn') => createElement('button', cls, { type: 'button', textContent: text, onclick });
    const heading = text => createElement('div', 'world-heading', { textContent: text });
    const hint = text => createElement('p', 'world-hint', { textContent: text });
    const item = (text, onEdit, onRemove) => {
        const row = createElement('div', 'world-item');
        const main = own('button', 'world-item-main', text);
        main.type = 'button';
        main.onclick = onEdit;
        const del = button('✕', onRemove, 'world-del');
        del.setAttribute('aria-label', '刪除');
        row.append(main, del);
        return row;
    };
    const field = (key, label, value, placeholder = '可以不填') => ({ key, label, value: value ?? '', placeholder });

    async function editVar(v) {
        const r = await askForm({
            title: v ? '編輯變量' : '新增變量',
            fields: [
                { ...field('name', '名稱', v?.name, '例如：金錢、線索、天氣'), required: true },
                { key: 'type', label: '種類', type: 'select', value: v?.type || 'number', options: [{ value: 'number', label: '數字（會加減）' }, { value: 'text', label: '文字（會換內容）' }] },
                field('value', '目前的值', v?.value, ''),
                field('rule', '什麼時候變（給角色看）', v?.rule, '例如：花錢或賺錢時'),
                field('min', '最低（數字用）', v?.min),
                field('max', '最高（數字用）', v?.max),
                field('step', '一次最多變多少（數字用）', v?.step),
                field('daily', '每過一天自動加減（數字用）', v?.daily || '', '例如：-20')
            ]
        });
        if (!r) return;
        const next = normalizeVar({ ...r, id: v?.id });
        state.vars = v ? state.vars.map(x => (x.id === v.id ? next : x)) : [...state.vars, next];
        await update();
    }

    async function editEvent(e) {
        const r = await askForm({
            title: e ? '編輯事件' : '新增事件',
            fields: [
                { key: 'varId', label: '看哪個變量', type: 'select', value: e?.varId || state.vars[0].id, options: state.vars.map(v => ({ value: v.id, label: v.name })) },
                { key: 'op', label: '條件', type: 'select', value: e?.op || '>=', options: [{ value: '>=', label: '大於等於' }, { value: '<=', label: '小於等於' }, { value: '=', label: '剛好等於' }] },
                { ...field('value', '多少（文字變量填文字）', e?.value, ''), required: true },
                { key: 'text', label: '發生什麼（會告訴角色）', type: 'textarea', value: e?.text, required: true },
                { key: 'once', label: '多久', type: 'select', value: e && !e.once ? 'while' : 'once', options: [{ value: 'once', label: '只發生一次，之後一直記得' }, { value: 'while', label: '條件成立的期間' }] }
            ]
        });
        if (!r) return;
        const next = { id: e?.id, varId: r.varId, op: r.op, value: r.value, text: r.text, once: r.once === 'once', done: false };
        state.events = e ? state.events.map(x => (x.id === e.id ? next : x)) : [...state.events, next];
        await update();
    }

    function render() {
        box.replaceChildren();
        const onRow = createElement('label', 'world-row');
        const check = createElement('input', 'world-check', { type: 'checkbox', checked: state.enabled });
        check.onchange = () => { state.enabled = check.checked; update(); };
        onRow.append(createElement('span', '', { textContent: '啟用世界狀態' }), check);
        box.append(onRow, hint('數值由手機保存和計算，角色只回報加減。開啟後，這間聊天室每次回覆會多帶一段狀態（多用一點 token）。'));
        if (!state.enabled) return;

        const clockRow = createElement('label', 'world-row');
        const clock = createElement('select', 'world-select');
        [['story', '跟劇情（角色回覆時推進）'], ['real', '跟現實日期']].forEach(([value, textContent]) => clock.appendChild(createElement('option', '', { value, textContent })));
        clock.value = state.clock;
        clock.onchange = () => { state.clock = clock.value; state.lastDate = state.clock === 'real' ? today() : ''; update(); };
        clockRow.append(createElement('span', '', { textContent: '時間怎麼走' }), clock);
        const dayRow = createElement('div', 'world-row');
        dayRow.appendChild(createElement('b', '', { textContent: `第 ${state.day} 天` }));
        if (state.clock === 'story') dayRow.appendChild(button('過一天', () => {
            const r = advanceDays(state, 1);
            state = r.state;
            r.fired.forEach(t => createToast('事件：' + t));
            update();
        }));
        box.append(clockRow, dayRow);

        box.appendChild(heading('變量'));
        state.vars.forEach(v => box.appendChild(item(`${v.name}：${v.value}`, () => editVar(v), async () => {
            if (!await askConfirm(`刪除「${v.name}」？用到它的事件也會一起刪掉。`)) return;
            state.vars = state.vars.filter(x => x.id !== v.id);
            state.events = state.events.filter(x => x.varId !== v.id);
            update();
        })));
        box.appendChild(button('＋新增變量', () => editVar(null)));
        if (!state.vars.length) {
            box.appendChild(button('放入範例（金錢、體力、心情）', () => { state = exampleState(state); update(); }));
            return;
        }

        box.appendChild(heading('事件'));
        state.events.forEach(e => {
            const name = state.vars.find(v => v.id === e.varId)?.name || '？';
            box.appendChild(item(`${name} ${OPS[e.op]} ${e.value}：${e.text}${e.once && e.done ? ' ✓' : ''}`, () => editEvent(e), () => { state.events = state.events.filter(x => x.id !== e.id); update(); }));
        });
        box.appendChild(button('＋新增事件', () => editEvent(null)));

        if (state.log.length) {
            box.appendChild(heading('最近的變化'));
            state.log.slice(-10).reverse().forEach(l => box.appendChild(own('div', 'world-log', `第 ${l.day} 天　${l.text}`)));
        }
    }

    render();
    sheet.open();
}
