import { createElement, createToast, createKakaoBottomSheet } from '../components.js';
import { SettingsDB } from '../db.js';
import Router from '../router.js';
import { normalizePrefs, sizeOf, hiddenBelow, normalizeFree } from './widget-layout.js';
import { describeEvent, pickForWidget } from './countdown.js';
import { pickImageFile } from './image-tools.js';
import { fileToDataUrl } from './appearance-media.js';
import { openCropper, rememberSource, sourceFor } from './image-crop.js';

export const WIDGETS = [
    { id: 'w1', name: '天氣', icon: '☁️', size: 'small', sizes: ['small', 'medium'], path: '/weather' },
    { id: 'w2', name: '時鐘', icon: '🕐', size: 'small', sizes: ['small', 'medium'], path: null },
    { id: 'w3', name: '行事曆', icon: '📅', size: 'medium', sizes: ['medium', 'large'], path: '/timetree' },
    { id: 'w4', name: '音樂', icon: '🎵', size: 'medium', sizes: ['small', 'medium'], path: '/music' },
    { id: 'w5', name: '備忘錄', icon: '📝', size: 'small', sizes: ['small', 'medium', 'large'], path: null },
    { id: 'w6', name: '健康', icon: '❤️', size: 'large', sizes: ['medium', 'large'], path: '/health' },
    { id: 'w7', name: '盼日子', icon: '⏳', size: 'small', sizes: ['small', 'medium'], path: '/countdown' },
    { id: 'w8', name: '照片', icon: '🖼️', size: 'medium', sizes: ['small', 'medium', 'large'], path: null }
];

const ACTIVE_KEY = 'widget_active';
const MEMO_KEY = 'widget_memo';
const PREFS_KEY = 'widget_prefs';
const FREE_KEY = 'widget_free';
const PHOTO_KEY = 'widget_photo';

export async function getActiveWidgetIds() {
    const saved = await SettingsDB.get(ACTIVE_KEY);
    return Array.isArray(saved) ? saved.filter(id => WIDGETS.some(w => w.id === id)) : [];
}

export const setActiveWidgetIds = ids => SettingsDB.set(ACTIVE_KEY, ids);

// 排版設定：風格與每個小工具的尺寸（沒設定過就是預設的「紙」風格與各自的預設尺寸）
export async function getWidgetPrefs() {
    return normalizePrefs(await SettingsDB.get(PREFS_KEY), WIDGETS);
}
export const setWidgetPrefs = prefs => SettingsDB.set(PREFS_KEY, prefs);

// 自由擺放：拖到頁面上的小工具位置（沒有記錄的就排在主畫面最上面那一排）。格式與整理見 widget-layout.js 的 normalizeFree
export const setWidgetFree = free => SettingsDB.set(FREE_KEY, free);

const pad = n => String(n).padStart(2, '0');

// 元素離開畫面後自動停止計時，不需要額外的清理呼叫
function tickWhileConnected(el, fn, ms) {
    const timer = setInterval(() => {
        if (!el.isConnected) { clearInterval(timer); return; }
        fn();
    }, ms);
}

async function weatherBody(body) {
    const location = await SettingsDB.get('weather_location');
    const raw = await SettingsDB.get('weather_cache');
    let cache = null;
    try { cache = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { cache = null; }
    const temp = cache?.data?.current?.temperature_2m;
    if (!location || typeof temp !== 'number') {
        body.appendChild(createElement('div', 'hw-main', { textContent: '--°' }));
        body.appendChild(createElement('div', 'hw-sub', { textContent: location ? '點擊更新天氣' : '尚未設定地點' }));
        return;
    }
    body.appendChild(createElement('div', 'hw-main', { textContent: Math.round(temp) + '°' }));
    const ageMin = Math.max(0, Math.round((Date.now() - (cache.timestamp || Date.now())) / 60000));
    body.appendChild(createElement('div', 'hw-sub', { textContent: location + (ageMin > 60 ? '（資料較舊）' : '') }));
}

function clockBody(body) {
    const time = createElement('div', 'hw-main');
    const date = createElement('div', 'hw-sub');
    const update = () => {
        const d = new Date();
        time.textContent = pad(d.getHours()) + ':' + pad(d.getMinutes());
        date.textContent = (d.getMonth() + 1) + '月' + d.getDate() + '日 週' + '日一二三四五六'[d.getDay()];
    };
    update();
    body.append(time, date);
    tickWhileConnected(body, update, 1000);
}

async function calendarBody(body) {
    const events = (await SettingsDB.get('timetree_events')) || [];
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const today = now.getDate();
    const marked = new Set(events.map(e => new Date(e.date)).filter(d => d.getFullYear() === y && d.getMonth() === m).map(d => d.getDate()));
    body.appendChild(createElement('div', 'hw-sub', { textContent: y + ' 年 ' + (m + 1) + ' 月' }));
    const grid = createElement('div', 'hw-cal');
    '日一二三四五六'.split('').forEach(w => grid.appendChild(createElement('span', 'hw-cal-w', { textContent: w })));
    for (let i = 0; i < new Date(y, m, 1).getDay(); i++) grid.appendChild(createElement('span'));
    for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) {
        grid.appendChild(createElement('span', 'hw-cal-d' + (d === today ? ' today' : '') + (marked.has(d) ? ' marked' : ''), { textContent: String(d) }));
    }
    body.appendChild(grid);
    const todays = events.filter(e => {
        const d = new Date(e.date);
        return d.getFullYear() === y && d.getMonth() === m && d.getDate() === today;
    });
    body.appendChild(createElement('div', 'hw-sub', { textContent: todays.length ? '今天：' + todays.map(e => e.title).join('、') : '今天沒有事件' }));
}

async function musicBody(body) {
    const playlist = await SettingsDB.get('music_playlist');
    const list = Array.isArray(playlist) ? playlist : [];
    body.appendChild(createElement('div', 'hw-main', { textContent: list.length ? list.length + ' 首歌' : '還沒有歌單' }));
    const first = list[0];
    body.appendChild(createElement('div', 'hw-sub', { textContent: first ? '最近：' + (first.title || first.name || '未命名') : '點擊匯入歌單' }));
}

async function memoBody(body) {
    const area = createElement('textarea', 'hw-memo', { placeholder: '寫點什麼…' });
    area.value = (await SettingsDB.get(MEMO_KEY)) || '';
    let timer = null;
    area.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => SettingsDB.set(MEMO_KEY, area.value), 400);
    });
    area.addEventListener('blur', () => { clearTimeout(timer); SettingsDB.set(MEMO_KEY, area.value); });
    // 在備忘錄內操作不應該觸發主畫面的滑動換頁
    ['touchstart', 'touchmove', 'mousedown'].forEach(ev => area.addEventListener(ev, e => e.stopPropagation(), { passive: true }));
    body.appendChild(area);
}

function healthBody(body) {
    const d = new Date();
    body.appendChild(createElement('div', 'hw-main', { textContent: '健康紀錄' }));
    body.appendChild(createElement('div', 'hw-sub', { textContent: (d.getMonth() + 1) + '月' + d.getDate() + '日　點擊記錄用藥與經期' }));
}

// 盼日子：置頂的那個日子，沒有置頂就是最近要到的
async function countdownBody(body) {
    const event = pickForWidget((await SettingsDB.get('countdown_events')) || []);
    if (!event) {
        body.appendChild(createElement('div', 'hw-sub', { textContent: '點擊新增期待的日子' }));
        return;
    }
    body.appendChild(createElement('div', 'hw-main', { textContent: describeEvent(event).label }));
    const title = createElement('div', 'hw-sub', { textContent: `${event.icon || '⭐'} ${event.title}` });
    title.setAttribute('data-no-i18n', '');
    body.appendChild(title);
}

// 照片：整張卡片就是照片。沒有照片時點一下選；有照片時點一下換一張、調整或拿掉
async function photoBody(body) {
    const card = body.parentElement;
    card.classList.add('hw-photo');
    card.style.cursor = 'pointer';
    // 寫在元素上：小工具「紙」「墨」風格用 background 簡寫，會把樣式表裡的 cover／置中蓋掉
    card.style.backgroundSize = 'cover';
    card.style.backgroundPosition = 'center';
    const hint = createElement('div', 'hw-sub', { textContent: '點一下選照片' });
    body.appendChild(hint);
    let photo = (await SettingsDB.get(PHOTO_KEY)) || '';
    const show = url => {
        photo = url;
        card.classList.toggle('has-photo', !!url);
        card.style.backgroundImage = url ? `url("${url}")` : '';
        hint.hidden = !!url;
    };
    const crop = async (src, view) => {
        const { width, height } = card.getBoundingClientRect(); // 照現在這張卡片的形狀裁
        const done = await openCropper({ src, view, aspect: width / height || 2, width: 900, title: '調整照片' });
        if (!done) return;
        await SettingsDB.set(PHOTO_KEY, done.url);
        await rememberSource('widgetPhoto', done.url, src, done.view);
        show(done.url);
    };
    const pick = async () => {
        const file = await pickImageFile();
        if (!file) return;
        try { await crop(await fileToDataUrl(file, 1600)); }
        catch (e) { createToast(e.message || '這張圖片無法使用', 'error'); }
    };
    card.addEventListener('click', () => {
        if (!photo) { pick(); return; }
        createKakaoBottomSheet([
            { icon: 'image', label: '換一張', onSelect: pick },
            { icon: 'crop', label: '調整', onSelect: async () => { const { src, view } = await sourceFor('widgetPhoto', photo); await crop(src, view); } },
            { icon: 'delete', label: '拿掉照片', onSelect: async () => { await SettingsDB.set(PHOTO_KEY, null); show(''); } }
        ], { title: '照片' }).open();
    });
    show(photo);
}

const BODIES = { w1: weatherBody, w2: clockBody, w3: calendarBody, w4: musicBody, w5: memoBody, w6: healthBody, w7: countdownBody, w8: photoBody };

export async function createWidgetElement(id, prefs = null) {
    const w = WIDGETS.find(x => x.id === id);
    if (!w) return null;
    const card = createElement('div', 'home-widget hw-' + (prefs ? sizeOf(prefs, w) : w.size));
    card.dataset.widget = w.id;
    const title = createElement('div', 'hw-title');
    title.append(createElement('span', 'hw-ico', { textContent: w.icon + ' ' }), w.name); // 圖示在「紙」「墨」風格會被藏起來
    card.appendChild(title);
    const body = createElement('div', 'hw-body');
    card.appendChild(body);
    await BODIES[w.id](body);
    if (w.path) {
        card.style.cursor = 'pointer';
        card.addEventListener('click', () => Router.navigate(w.path));
    }
    return card;
}

// 主畫面用：啟用中的小工具各做一張卡片（一次做好，之後在最上面一排與各頁之間搬來搬去，不用重做）。單一小工具失敗不影響其他
export async function loadWidgetCards() {
    const ids = await getActiveWidgetIds();
    const prefs = await getWidgetPrefs();
    const free = normalizeFree(await SettingsDB.get(FREE_KEY), ids);
    const cards = new Map();
    for (const id of ids) {
        try {
            const el = await createWidgetElement(id, prefs);
            if (el) cards.set(id, el);
        } catch { /* 單一小工具失敗不影響主畫面 */ }
    }
    return { ids, prefs, free, cards };
}

// 主畫面最上面那一排：沒有被拖到頁面上的小工具照順序放在這裡（有高度上限，放不下就在裡面捲動）
export function buildWidgetStrip(cardList, style) {
    const section = createElement('div', 'home-widgets');
    section.dataset.wstyle = style;
    cardList.forEach(c => section.appendChild(c));
    return section;
}

// 小工具多到區塊放不下、要在裡面捲動時：底部淡出，下面多一顆「↓ 還有 N 個小工具」（點一下往下捲）；放得下或已經看完就不顯示。
// section 要先放進主畫面（hint 插在它後面）；區塊或卡片尺寸改變（轉向、字級、內容更新）都會重算
export function watchWidgetOverflow(section) {
    const hint = createElement('button', 'hw-more', { type: 'button' });
    hint.hidden = true;
    section.after(hint);
    const update = () => {
        const bottom = section.getBoundingClientRect().bottom;
        const n = hiddenBelow([...section.children].map(c => c.getBoundingClientRect().bottom), bottom);
        section.classList.toggle('hw-fade', n > 0);
        hint.hidden = n === 0;
        if (n > 0) hint.textContent = '↓ 還有 ' + n + ' 個小工具';
    };
    section.addEventListener('scroll', update, { passive: true });
    hint.addEventListener('click', () => section.scrollBy({ top: Math.round(section.clientHeight * 0.8), behavior: 'smooth' }));
    const ro = new ResizeObserver(update);
    ro.observe(section);
    [...section.children].forEach(c => ro.observe(c));
    update();
    return hint;
}
