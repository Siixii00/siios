// Char 設定裡的「工作時間與日常」區塊（只有畫面；邏輯在 core/char-schedule.js）。
// 預設關閉：沒有開的角色完全不變、也不會呼叫 AI。read() 回傳要存進 char.work 的物件（沒動過且沒開就回傳 undefined）。
import { createElement, createToast } from '../../components.js';
import { getLang } from '../../core/i18n.js';
import { normalizeWork, labelHours, localParts, toMin, DEFAULT_WORK } from '../../core/char-schedule.js';

const DAY_NUMS = [1, 2, 3, 4, 5, 6, 0];
const DAYS = {
    en: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'], ja: ['月', '火', '水', '木', '金', '土', '日'],
    ko: ['월', '화', '수', '목', '금', '토', '일'], vi: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
    th: ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา']
};
const dayLabels = () => DAYS[getLang()] || ['一', '二', '三', '四', '五', '六', '日'];
const COST = '開啟時，進入這個角色的聊天室或時間樹，每天最多呼叫 1 次 AI（約 1,500～3,500 tokens；離開很久最多補最近 3 天，一起算一次），並在聊天室留一張「今天的行程」卡片、寫一筆她的記憶。關閉的話，只有時間樹裡的「生成今天的日常」按鈕才會呼叫 AI。';

function toggle(on, onChange) {
    const btn = createElement('button', 'relative w-12 h-7 rounded-full transition-colors');
    btn.type = 'button';
    btn.style.flex = '0 0 48px'; // 說明文字很長時，開關不能被擠扁
    const knob = createElement('div', 'absolute top-1 w-5 h-5 bg-white rounded-full shadow transition-transform');
    btn.appendChild(knob);
    const paint = v => { btn.className = 'relative w-12 h-7 rounded-full transition-colors ' + (v ? 'bg-green-500' : 'bg-gray-300'); knob.style.transform = v ? 'translateX(24px)' : 'translateX(4px)'; btn.setAttribute('aria-pressed', String(v)); };
    paint(on);
    btn.onclick = e => { e.stopPropagation(); on = !on; paint(on); onChange(on); };
    return btn;
}

export function switchRow(title, desc, on, onChange) {
    const row = createElement('div', 'flex items-center justify-between gap-3');
    const text = createElement('div', 'min-w-0');
    text.appendChild(createElement('div', 'text-sm font-medium', { textContent: title }));
    text.appendChild(createElement('div', 'text-xs text-ios-muted mt-1', { textContent: desc }));
    row.append(text, toggle(on, onChange));
    return row;
}

export function buildWorkSection(char) {
    const saved = char.work && typeof char.work === 'object' ? char.work : null;
    const state = {
        enabled: saved?.enabled === true,
        auto: saved ? saved.auto !== false : true,
        days: new Set(Array.isArray(saved?.days) ? saved.days : DEFAULT_WORK.days),
        start: saved?.start || DEFAULT_WORK.start,
        end: saved?.end || DEFAULT_WORK.end
    };

    const element = createElement('div');
    const head = createElement('div', 'mb-2 ml-8 mt-4'); // 和其他區塊一樣：只有標題縮排
    head.appendChild(createElement('p', 'ios-section-header', { textContent: '工作時間與日常（選填）' }));
    element.appendChild(head);
    const group = createElement('div', 'ios-grouped-list mx-4');
    const cell = createElement('div', 'p-4');
    const body = createElement('div', 'mt-4');

    cell.appendChild(switchRow('啟用工作時間與日常', '開啟後，聊天時她會知道自己現在在上班、外出或下班，時間樹裡也會有她的行程。預設關閉，沒開的角色完全不變。', state.enabled, v => { state.enabled = v; body.style.display = v ? '' : 'none'; }));

    // 上班日
    body.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: '上班日' }));
    const dayRow = createElement('div', 'flex gap-2 flex-wrap');
    const chips = dayLabels().map((label, k) => {
        const n = DAY_NUMS[k];
        const b = createElement('button', '', { type: 'button', textContent: label });
        const paint = () => { const on = state.days.has(n); b.style.cssText = `width:38px;height:38px;border-radius:19px;font-size:15px;border:1px solid var(--ios-border);background:${on ? 'var(--ios-blue)' : 'transparent'};color:${on ? '#fff' : 'inherit'};`; b.setAttribute('aria-pressed', String(on)); };
        b.onclick = () => { state.days.has(n) ? state.days.delete(n) : state.days.add(n); paint(); };
        paint();
        dayRow.appendChild(b);
        return b;
    });
    body.appendChild(dayRow);
    body.appendChild(createElement('p', 'text-xs text-ios-muted mt-1', { textContent: '一天都不選 = 沒有固定上班日（每天都是休假）。' }));

    // 上下班時間
    const timeRow = createElement('div', 'flex gap-4 mt-3');
    const mk = (label, key) => {
        const f = createElement('div', 'flex-1');
        f.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: label }));
        const input = createElement('input', 'ios-input w-full', { type: 'time', value: state[key] });
        input.oninput = () => { state[key] = input.value; refreshNote(); };
        f.appendChild(input);
        timeRow.appendChild(f);
        return input;
    };
    const startInput = mk('上班', 'start'), endInput = mk('下班', 'end');
    body.appendChild(timeRow);
    const note = createElement('p', 'text-xs text-ios-muted mt-1');
    const refreshNote = () => {
        const s = toMin(state.start), e = toMin(state.end);
        note.textContent = s === null || e === null ? '請填上班與下班時間。' : s === e ? '上班與下班時間不能相同。' : labelHours({ start: state.start, end: state.end });
    };
    refreshNote();
    body.appendChild(note);

    // AI 建議
    const suggest = createElement('button', 'ios-btn w-full mt-3 py-2', { type: 'button', textContent: '讓 AI 依個性建議上班時間' });
    suggest.onclick = async () => {
        suggest.disabled = true; const label = suggest.textContent; suggest.textContent = 'AI 想一下…';
        try {
            const { schedules } = await import('../../core/char-schedule-live.js');
            const r = await schedules.suggestWork(char);
            if (r.status === 'no_api') createToast('還沒設定 AI：到「設定 → API 設定」填好之後才能建議');
            else if (r.status === 'bad') createToast('這次沒建議好，再試一次看看');
            else {
                state.days = new Set(r.work.days); state.start = r.work.start; state.end = r.work.end;
                startInput.value = state.start; endInput.value = state.end;
                chips.forEach((b, i) => { const on = state.days.has(DAY_NUMS[i]); b.style.background = on ? 'var(--ios-blue)' : 'transparent'; b.style.color = on ? '#fff' : 'inherit'; b.setAttribute('aria-pressed', String(on)); });
                refreshNote();
                createToast('已填入建議，確認後按下面的「儲存角色設定」');
            }
        } catch (e) { createToast('這次建議失敗：' + (e?.message || e)); }
        suggest.disabled = false; suggest.textContent = label;
    };
    body.appendChild(suggest);

    // 自動生成（會花 API）
    const autoRow = switchRow('自動讓 AI 生成每天的日常', COST, state.auto, v => { state.auto = v; });
    autoRow.style.marginTop = '16px';
    body.appendChild(autoRow);
    body.appendChild(createElement('p', 'text-xs text-ios-muted mt-3', { textContent: '聊天時，每則訊息會多帶一小段她現在的狀況（約 150～250 tokens），她仍然會正常回覆，不會因為在忙就變慢或變冷淡。職業沿用上面「職業／處境」，沒填 AI 會依角色設定推測。' }));

    body.style.display = state.enabled ? '' : 'none';
    cell.appendChild(body);
    group.appendChild(cell);
    element.appendChild(group);

    return {
        element,
        // 回傳要存的 char.work；沒開過也沒開 → undefined（不動這個角色）。時間不對會丟錯誤讓呼叫端提示
        read() {
            if (!state.enabled) return saved ? { ...saved, enabled: false } : undefined;
            const s = toMin(state.start), e = toMin(state.end);
            if (s === null || e === null || s >= 1440) throw new Error('請填好上班與下班時間');
            if (s === e) throw new Error('上班與下班時間不能相同');
            const w = normalizeWork({ enabled: true, auto: state.auto, days: [...state.days], start: state.start, end: state.end, since: saved?.enabled && saved.since ? saved.since : localParts(Date.now()).day });
            return { enabled: true, auto: w.auto, days: w.days, start: w.start, end: w.end, since: w.since };
        }
    };
}
