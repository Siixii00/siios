// 世界狀態（變量計算）：數值由程式保存和計算，角色只回報「加多少、減多少」。每間聊天室一份（chat.world_state）。
// 純資料邏輯，不碰資料庫和畫面。
import { fold } from './zh-fold.js';

export const MAX_DAYS = 30;  // 一次最多往後算幾天
export const MAX_LOG = 50;
const DAY_NAMES = ['天數', '天数'];
const BLOCK = /(?:```[\w-]*\s*)?<vars>([\s\S]*?)(?:<\/vars>(?:\s*```)?|$)/gi;

const uid = () => Math.random().toString(36).slice(2, 8);
const num = v => (v === '' || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));
const round = n => Math.round(n * 100) / 100;
const clamp = (n, v) => round(Math.min(v.max ?? Infinity, Math.max(v.min ?? -Infinity, n)));
const copy = o => JSON.parse(JSON.stringify(o));

export function normalizeVar(v = {}) {
    const type = v.type === 'text' ? 'text' : 'number';
    const out = { id: v.id || uid(), name: String(v.name || '').trim().slice(0, 20), type, rule: String(v.rule || '').trim().slice(0, 100) };
    if (type === 'text') return { ...out, value: String(v.value ?? '').trim().slice(0, 40) };
    const step = num(v.step);
    const range = { min: num(v.min), max: num(v.max) };
    return { ...out, ...range, step: step > 0 ? step : null, daily: num(v.daily) ?? 0, value: clamp(num(v.value) ?? 0, range) };
}

export function normalizeState(raw) {
    const s = raw || {};
    return {
        enabled: s.enabled === true,
        clock: s.clock === 'real' ? 'real' : 'story',
        day: s.day >= 1 ? Math.floor(s.day) : 1,
        lastDate: s.lastDate || '',
        vars: (s.vars || []).map(normalizeVar).filter(v => v.name),
        events: (s.events || []).map(e => ({ id: e.id || uid(), varId: e.varId, op: ['>=', '<=', '='].includes(e.op) ? e.op : '>=', value: e.value, text: String(e.text || '').trim().slice(0, 200), once: e.once !== false, done: e.done === true })).filter(e => e.text),
        log: (s.log || []).slice(-MAX_LOG),
        seq: s.seq || 0
    };
}

/** 回覆裡的 <vars> 區塊：text 是給人看的話，lines 是要算的更新，block 是原本的區塊 */
export function splitVars(reply) {
    const source = String(reply ?? '');
    const blocks = [...source.matchAll(BLOCK)];
    if (!blocks.length) return { text: source, lines: [], block: '' };
    return {
        text: source.replace(BLOCK, '').trim(),
        lines: blocks.flatMap(m => m[1].split('\n')).map(l => l.trim()).filter(l => l && l !== '```'),
        block: blocks.map(m => m[0]).join('\n')
    };
}

export function conditionMet(event, state) {
    const v = state.vars.find(x => x.id === event.varId);
    if (!v) return false;
    if (v.type === 'text') return fold(v.value) === fold(String(event.value ?? '').trim());
    const target = num(event.value);
    if (target === null) return false;
    return event.op === '>=' ? v.value >= target : event.op === '<=' ? v.value <= target : v.value === target;
}

// 事件、紀錄收尾（直接改 s）
function finish(s, changes) {
    const fired = [];
    for (const e of s.events) {
        if (e.once && !e.done && conditionMet(e, s)) { e.done = true; fired.push(e.text); }
    }
    const texts = [...changes.map(c => `${c.name} ${c.from} → ${c.to}${c.reason ? `（${c.reason}）` : ''}`), ...fired.map(t => `事件：${t}`)];
    for (const text of texts) s.log.push({ n: ++s.seq, day: s.day, text });
    s.log = s.log.slice(-MAX_LOG);
    return { state: s, changes, fired };
}

// 同一個名稱在一次更新裡變好幾次，只留頭尾
function note(changes, name, from, to, reason = '') {
    const old = changes.find(c => c.name === name);
    if (old) { old.to = to; old.reason = old.reason || reason; } else changes.push({ name, from, to, reason });
}

function passDays(s, days, changes, reason = '') {
    const n = Math.min(MAX_DAYS, Math.floor(days));
    if (!(n > 0)) return;
    note(changes, '天數', s.day, s.day + n, reason);
    s.day += n;
    for (const v of s.vars) {
        if (v.type !== 'number' || !v.daily) continue;
        const from = v.value;
        v.value = clamp(v.value + v.daily * n, v);
        if (v.value !== from) note(changes, v.name, from, v.value);
    }
}

export function advanceDays(state, days) {
    const s = copy(state), changes = [];
    passDays(s, days, changes);
    return finish(s, changes);
}

/** 跟現實日期的聊天室：打開或回覆前，把過去的天數補上。today 是 'YYYY-MM-DD' */
export function tick(state, today) {
    const s = copy(state), changes = [];
    if (!s.enabled || s.clock !== 'real') return { state: s, changes, fired: [] };
    const gap = s.lastDate ? Math.round((Date.parse(today) - Date.parse(s.lastDate)) / 86400000) : 0;
    if (gap > 0) passDays(s, gap, changes);
    if (!s.lastDate || gap > 0) s.lastDate = today;
    return finish(s, changes);
}

// "-30｜晚餐" → 加減的結果；看不懂回 null
function nextNumber(old, part) {
    const t = part.normalize('NFKC').replace(/,/g, '').replace(/−/g, '-').trim();
    const arrow = t.split(/→|->/);
    const m = (arrow.length > 1 ? arrow.at(-1).trim() : t).match(/^(\+=|-=|\+|-|=)?\s*([+-]?\d+(?:\.\d+)?)/);
    if (!m) return null;
    const n = Number(m[2]);
    return m[1]?.startsWith('+') ? old + n : m[1]?.startsWith('-') ? old - n : n;
}

export function applyUpdates(state, lines) {
    const s = copy(state), changes = [];
    const names = [...s.vars.map(v => ({ name: v.name, v })), ...DAY_NAMES.map(name => ({ name, day: true }))]
        .sort((a, b) => b.name.length - a.name.length);
    for (const raw of lines) {
        const line = String(raw).replace(/^[\s\-*•·>]+/, '');
        const hit = names.find(x => fold(line).startsWith(fold(x.name)));
        if (!hit) continue;
        const rest = line.slice(hit.name.length).replace(/^\s*[:：]?\s*/, '');
        // 原因寫在分隔符後面；文字變量的值可能有括號，所以只認直線和井號
        const sep = rest.match(hit.v?.type === 'text' ? /\s*[｜|#]\s*/ : /\s*(?:[｜|#（(]|\/\/)\s*/);
        const part = sep ? rest.slice(0, sep.index) : rest;
        const reason = sep ? rest.slice(sep.index + sep[0].length).replace(/[）)]\s*$/, '').trim().slice(0, 40) : '';
        if (hit.day) {
            const to = nextNumber(s.day, part);
            if (s.clock === 'story' && to !== null) passDays(s, to - s.day, changes, reason);
            continue;
        }
        const v = hit.v;
        if (v.type === 'text') {
            const value = part.replace(/^[=＝→]\s*/, '').trim().slice(0, 40);
            if (!value || value === v.value) continue;
            note(changes, v.name, v.value, value, reason);
            v.value = value;
            continue;
        }
        let to = nextNumber(v.value, part);
        if (to === null) continue;
        if (v.step) to = v.value + Math.max(-v.step, Math.min(v.step, to - v.value));
        to = clamp(to, v);
        if (to === v.value) continue;
        note(changes, v.name, v.value, to, reason);
        v.value = to;
    }
    return finish(s, changes);
}

function describeVar(v) {
    const limits = v.type === 'number' ? [v.min !== null && `最少 ${v.min}`, v.max !== null && `最多 ${v.max}`, v.step && `一次最多變 ${v.step}`].filter(Boolean).join('；') : '';
    return `- ${v.name}：${v.value}${limits ? `（${limits}）` : ''}${v.rule ? `。什麼時候變：${v.rule}` : ''}`;
}

/** 放進聊天提示詞的那一段；沒開或沒有變量回空字串 */
export function promptFor(state) {
    if (!state.enabled || !state.vars.length) return '';
    const past = state.events.filter(e => e.once && e.done);
    const now = state.events.filter(e => !e.once && conditionMet(e, state));
    const number = state.vars.find(v => v.type === 'number');
    const text = state.vars.find(v => v.type === 'text');
    return [
        '【世界狀態】下面的數值由系統保存和計算，以這裡寫的為準。讓回覆自然地反映它們，不要照抄這份清單。',
        `現在是第 ${state.day} 天。`,
        ...state.vars.map(describeVar),
        ...(past.length ? ['已經發生、要記得的事：', ...past.map(e => `- ${e.text}`)] : []),
        ...(now.length ? ['目前的狀況：', ...now.map(e => `- ${e.text}`)] : []),
        '如果這次回覆讓哪些東西改變了，在回覆的最後另外加一段，名稱照抄；沒有改變就整段不要加。數字只寫加多少、減多少，不要自己算總數：',
        '<vars>',
        ...(number ? [`${number.name} -10｜原因`] : []),
        ...(text ? [`${text.name} = 新的狀態｜原因`] : []),
        ...(state.clock === 'story' ? ['天數 +1｜原因（故事裡過了一天才寫這行）'] : []),
        '</vars>'
    ].join('\n');
}

export const snapshot = state => ({ day: state.day, seq: state.seq, values: Object.fromEntries(state.vars.map(v => [v.id, v.value])), done: state.events.filter(e => e.done).map(e => e.id) });

/** 重新生成或刪掉最後一則回覆時，數值回到那則回覆之前（定義的變量和事件保留目前的） */
export function restore(state, before) {
    const s = copy(state);
    s.day = before.day;
    s.vars.forEach(v => { if (v.id in before.values) v.value = before.values[v.id]; });
    s.events.forEach(e => { e.done = before.done.includes(e.id); });
    s.log = s.log.filter(x => x.n <= before.seq);
    s.seq = before.seq;
    return s;
}

export function exampleState(state) {
    const money = uid(), energy = uid();
    return normalizeState({
        ...state,
        vars: [...state.vars,
            { id: money, name: '金錢', type: 'number', value: 500, min: 0, daily: -20, rule: '花錢或賺錢時' },
            { id: energy, name: '體力', type: 'number', value: 80, min: 0, max: 100, step: 30, rule: '做事累了就減，休息、睡覺就加' },
            { name: '心情', type: 'text', value: '平靜', rule: '心情明顯改變時' }],
        events: [...state.events,
            { varId: money, op: '<=', value: 100, text: '手頭變得很緊，得想辦法賺錢。', once: true },
            { varId: energy, op: '<=', value: 20, text: '很累，反應變慢，想早點休息。', once: false }]
    });
}

export const today = () => new Date().toLocaleDateString('sv'); // 本地日期 YYYY-MM-DD
