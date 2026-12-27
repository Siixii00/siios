import Router from '../../router.js';
import { createElement, createToast } from '../../components.js';
import {askForm, askConfirm } from '../../core/dialogs.js';
import { loadEvents, addEvent, updateEvent, deleteEvent, eventsOn, dateKey } from '../../core/calendar.js';
import { CharactersDB } from '../../db.js';
import { normalizeWork, workBlocks, labelDays, KIND_ICON, fmt } from '../../core/char-schedule.js';
import { weekdayHead } from '../../core/i18n.js';

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

// 目前檢視的月份與選取日期（離開 app 再回來時重置為今天）
let viewYear = null;
let viewMonth = null;
let selected = null;
// 目前看誰的行程：'me' 是自己的（原本的行事曆），否則是有開工作時間的角色 id
let layer = 'me';
const ensured = new Set();   // 這次進來已經補算過的角色（每次進來每個角色只自動補一次）
const pending = new Set();   // 正在請 AI 整理的角色

const pad = n => String(n).padStart(2, '0');
const keyOf = (y, m, d) => y + '-' + pad(m + 1) + '-' + pad(d);
const live = () => import('../../core/char-schedule-live.js');

async function renderTimetree() {
  const now = new Date();
  if (viewYear === null) { viewYear = now.getFullYear(); viewMonth = now.getMonth(); selected = dateKey(now); }
  const todayKey = dateKey(now);
  let chars = [];

  const container = createElement('div', 'app-container timetree-app');
  container.innerHTML = `
    <header class="ios-header">
      <button class="ios-back-btn"><i class="fas fa-chevron-left"></i> 返回</button>
      <h1 class="menu-title">時間樹</h1>
    </header>
    <div class="page">
      <div class="tt-layers"></div>
      <div class="calendar-nav">
        <button class="cal-prev" aria-label="上個月">‹</button>
        <button class="calendar-header cal-title"></button>
        <button class="cal-next" aria-label="下個月">›</button>
      </div>
      <div class="calendar-grid">
        <div class="calendar-weekdays">${WEEKDAYS.map(w => `<span>${weekdayHead(w)}</span>`).join('')}</div>
        <div class="calendar-days"></div>
      </div>
      <div class="day-events">
        <div class="day-events-head"><h3 class="day-events-title"></h3></div>
        <div class="tt-info"></div>
        <div class="day-events-list"></div>
      </div>
      <button class="add-event-btn"><i class="fas fa-plus"></i> 新增事件</button>
      <button class="gen-event-btn" hidden>生成今天的日常</button>
    </div>`;
  container.querySelector('.ios-back-btn').onclick = () => Router.back();

  const daysEl = container.querySelector('.calendar-days');
  const titleEl = container.querySelector('.cal-title');
  const listEl = container.querySelector('.day-events-list');
  const dayTitle = container.querySelector('.day-events-title');
  const layersEl = container.querySelector('.tt-layers');
  const infoEl = container.querySelector('.tt-info');
  const addBtn = container.querySelector('.add-event-btn');
  const genBtn = container.querySelector('.gen-event-btn');

  async function loadLayers() {
    chars = (await CharactersDB.getAll()).filter(c => c.id && normalizeWork(c.work));
    if (layer !== 'me' && !chars.some(c => c.id === layer)) layer = 'me';
    layersEl.replaceChildren();
    if (!chars.length) return; // 沒有角色開工作時間：畫面和以前完全一樣
    [{ id: 'me', name: '我的' }, ...chars].forEach(c => {
      const b = createElement('button', 'tt-chip' + (c.id === layer ? ' active' : ''), { textContent: c.name || '角色' });
      b.onclick = () => { layer = c.id; loadLayers().then(draw); ensureChar(); };
      layersEl.appendChild(b);
    });
  }

  // 切到某個角色時，自動補算她的日常（有開自動生成才會呼叫 AI；沒設 API 就略過）
  async function ensureChar() {
    const char = chars.find(c => c.id === layer);
    if (!char || ensured.has(char.id)) return;
    ensured.add(char.id);
    pending.add(char.id);
    draw();
    try { await (await live()).schedules.ensure(char); }
    catch (e) { console.warn('[時間樹] 補算角色日常失敗：', e); }
    pending.delete(char.id);
    if (container.isConnected) draw();
  }

  async function draw() {
    const events = await loadEvents();
    const char = layer === 'me' ? null : chars.find(c => c.id === layer) || null;
    const rec = char ? await (await live()).schedules.loadChar(char.id) : null;
    const marked = k => (char ? !!rec.days[k]?.entries?.length : eventsOn(events, k).length > 0);
    titleEl.textContent = viewYear + ' 年 ' + (viewMonth + 1) + ' 月';
    daysEl.replaceChildren();
    const first = new Date(viewYear, viewMonth, 1).getDay();
    const count = new Date(viewYear, viewMonth + 1, 0).getDate();
    for (let i = 0; i < first; i++) daysEl.appendChild(createElement('div', 'day empty'));
    for (let d = 1; d <= count; d++) {
      const k = keyOf(viewYear, viewMonth, d);
      const cell = createElement('button', 'day' + (k === todayKey ? ' today' : '') + (k === selected ? ' selected' : '') + (marked(k) ? ' has-event' : ''), { textContent: String(d) });
      cell.onclick = () => { selected = k; draw(); };
      daysEl.appendChild(cell);
    }

    const [sy, sm, sd] = selected.split('-').map(Number);
    dayTitle.textContent = sm + ' 月 ' + sd + ' 日（週' + weekdayHead(WEEKDAYS[new Date(sy, sm - 1, sd).getDay()]) + '）' + (selected === todayKey ? ' 今天' : '');
    listEl.replaceChildren();
    infoEl.replaceChildren();
    addBtn.innerHTML = char ? '<i class="fas fa-plus"></i> 幫' + escapeText(char.name || '角色') + '加行程' : '<i class="fas fa-plus"></i> 新增事件';
    genBtn.hidden = !char || selected !== todayKey;
    if (char) { genBtn.textContent = rec.days[todayKey]?.entries?.some(e => e.by !== 'user') ? '重新生成今天的日常' : '生成今天的日常'; genBtn.disabled = pending.has(char.id); }
    if (char) return drawChar(char, rec);

    const todays = eventsOn(events, selected);
    if (todays.length === 0) listEl.appendChild(createElement('div', 'no-events', { textContent: '這天沒有事件' }));
    todays.forEach(e => {
      const row = createElement('div', 'event-row');
      row.appendChild(createElement('span', 'event-time', { textContent: e.time || '全天' }));
      row.appendChild(createElement('span', 'event-title', { textContent: e.title }));
      const edit = createElement('button', 'event-btn', { textContent: '編輯' });
      edit.onclick = () => openForm(e);
      const del = createElement('button', 'event-btn danger', { textContent: '刪除' });
      del.onclick = async () => {
        if (!await askConfirm('刪除「' + e.title + '」？')) return;
        await deleteEvent(e.id);
        createToast('已刪除');
        draw();
      };
      row.append(edit, del);
      listEl.appendChild(row);
    });
  }

  // 角色的行程：上班時段、她的回報、每一筆（AI 排的與你替她加的）
  function drawChar(char, rec) {
    const work = normalizeWork(char.work);
    const blocks = workBlocks(work, selected);
    infoEl.appendChild(createElement('div', '', { textContent: (char.occupation ? char.occupation + '・' : '') + (blocks.length ? '上班 ' + blocks.map(([a, b]) => fmt(a) + '–' + fmt(b)).join('、') : '休假日') + '（' + labelDays(work.days) + '）' }));
    if (!work.auto) infoEl.appendChild(createElement('div', 'tt-note', { textContent: '自動生成已關閉：按下面的按鈕才會呼叫 AI（可在「設定 → Char 設定」開啟）' }));
    const day = rec.days[selected];
    if (day?.report) infoEl.appendChild(createElement('div', 'tt-report', { textContent: '「' + day.report + '」' }));
    const entries = day?.entries || [];
    if (pending.has(char.id) && !entries.length) listEl.appendChild(createElement('div', 'no-events', { textContent: (char.name || '她') + '正在整理今天的日常…' }));
    else if (!entries.length) listEl.appendChild(createElement('div', 'no-events', { textContent: '這天還沒有行程' }));
    entries.forEach(e => {
      const row = createElement('div', 'event-row');
      row.appendChild(createElement('span', 'event-time', { textContent: e.start + '–' + e.end }));
      row.appendChild(createElement('span', 'event-title', { textContent: (KIND_ICON[e.kind] || '') + ' ' + e.title + (e.place ? '（' + e.place + '）' : '') + (e.by === 'user' ? ' ・你加的' : '') }));
      const del = createElement('button', 'event-btn danger', { textContent: '刪除' });
      del.onclick = async () => {
        if (!await askConfirm('刪除「' + e.title + '」？')) return;
        await (await live()).schedules.removeEntry(char.id, selected, e.id);
        createToast('已刪除');
        draw();
      };
      row.appendChild(del);
      listEl.appendChild(row);
    });
  }

  async function openCharForm() {
    const char = chars.find(c => c.id === layer);
    if (!char) return;
    const form = await askForm({
      title: '幫' + (char.name || '角色') + '加行程（' + selected + '）',
      fields: [
        { key: 'title', label: '標題', required: true, placeholder: '例如：看牙醫' },
        { key: 'start', label: '開始', type: 'time', required: true, value: '10:00' },
        { key: 'end', label: '結束', type: 'time', required: true, value: '11:00' },
        { key: 'place', label: '地點（選填）' }
      ],
      hint: '這是你替她安排的行程：AI 生成日常時會保留，並避開這段時間。',
      submitLabel: '加入'
    });
    if (!form) return;
    try { await (await live()).schedules.addEntry(char.id, selected, form); createToast('已加入'); }
    catch (e) { createToast(e.message || '加入失敗', 'error'); }
    draw();
  }

  // 手動生成今天（會呼叫 AI、花 token，所以先問一次）
  async function generateToday() {
    const char = chars.find(c => c.id === layer);
    if (!char || genBtn.disabled) return;
    if (!await askConfirm('會呼叫一次 AI（花一些 token）來排' + (char.name || '她') + '今天的日常；你自己加的行程會保留。', { title: genBtn.textContent + '？', confirmLabel: '生成' })) return;
    genBtn.disabled = true; pending.add(char.id); draw();
    try {
      const r = await (await live()).schedules.ensure(char, { force: true });
      createToast(r.status === 'generated' ? '已排好今天的日常' : r.status === 'no_api' ? '還沒設定 AI：到「設定 → API 設定」填好之後才能生成' : '這次沒排好' + (r.error ? '：' + r.error : '，再試一次看看'), r.status === 'generated' ? 'success' : 'error');
    } catch (e) { createToast(e?.message || '生成失敗', 'error'); }
    pending.delete(char.id);
    if (container.isConnected) draw();
  }

  async function openForm(existing) {
    const form = await askForm({
      title: existing ? '編輯事件' : '新增事件（' + selected + '）',
      fields: [
        { key: 'title', label: '標題', required: true, placeholder: '例如：開會', value: existing?.title },
        { key: 'time', label: '時間（選填）', type: 'time', value: existing?.time || '' },
        ...(existing ? [{ key: 'date', label: '日期', type: 'date', required: true, value: dateKey(existing.date) }] : [])
      ],
      submitLabel: existing ? '儲存' : '新增'
    });
    if (!form) return;
    if (existing) await updateEvent(existing.id, { title: form.title, time: form.time, dateStr: form.date });
    else await addEvent({ title: form.title, time: form.time, dateStr: selected });
    createToast(existing ? '已更新' : '已新增');
    if (existing && form.date) {
      const [y, m] = form.date.split('-').map(Number);
      selected = form.date; viewYear = y; viewMonth = m - 1;
    }
    draw();
  }

  container.querySelector('.cal-prev').onclick = () => { viewMonth--; if (viewMonth < 0) { viewMonth = 11; viewYear--; } draw(); };
  container.querySelector('.cal-next').onclick = () => { viewMonth++; if (viewMonth > 11) { viewMonth = 0; viewYear++; } draw(); };
  titleEl.onclick = () => { const t = new Date(); viewYear = t.getFullYear(); viewMonth = t.getMonth(); selected = dateKey(t); draw(); };
  addBtn.onclick = () => (layer === 'me' ? openForm(null) : openCharForm());
  genBtn.onclick = generateToday;

  await loadLayers();
  await draw();
  ensureChar();
  return { element: container, cleanup: () => { viewYear = null; viewMonth = null; selected = null; layer = 'me'; ensured.clear(); pending.clear(); } };
}

const escapeText = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export default {
  id: 'timetree',
  name: '時間樹',
  icon: 'calendar_month',
  routes: [{ path: '/timetree', render: renderTimetree }],
  navItem: { label: '時間樹', icon: 'calendar_month', path: '/timetree', showInNav: true, order: 125 },
  stylesPath: 'js/apps/timetree/style.css'
};
