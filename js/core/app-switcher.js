// iOS 外觀的 App 切換器：從螢幕底部的橫條往上滑（或長按橫條），目前的畫面縮小，跳出最近使用的 App 卡片（橫向輪播）。
// 卡片：點一下回到那個 App 離開時的頁面；往上甩把它從清單移除；點空白處或按 Esc 關閉。
// 只在外觀設定選了 iOS 時啟用（setAppSwitcher(true)）；樣式在 css/ios.css；清單的讀寫在 recents.js（和安卓外觀的「最近使用」共用）。
import Router from '../router.js';
import { createElement } from '../components.js';
import { getAllApps } from '../apps/registry.js';
import { loadRecents, saveRecents, recordVisit, timeAgo, appForPath, loadThumbs, saveThumb, removeThumb, clearThumbs } from './recents.js';
import { snapshot } from './thumbnail.js';
import { appName } from './i18n.js';

const OPEN_DISTANCE = 80;     // 橫條往上拖超過這麼多 px 放開，就打開切換器
const HOLD_MS = 450;          // 長按橫條這麼久也會打開（備用，手勢和 Safari 的邊緣手勢打架時用）；要比手機瀏覽器長按選單（約 500ms）快
const REMOVE_DISTANCE = 100;  // 卡片往上甩超過這麼多 px 就從清單移除
const SHRINK = 0.62;          // 打開時，目前的畫面縮成幾倍

let active = false, handle = null, view = null, hashHandler = null, unbinds = [], swallowClick = false;

// 桌面有手機外框（.phone-screen），手機上沒有外框、App 直接放在 body：橫條和切換器用 position: fixed，兩種情況都以「看得到的那塊螢幕」為準
const screen = () => document.querySelector('.phone-screen') || document.body;
const screenHeight = () => (document.querySelector('.phone-screen') || document.documentElement).clientHeight;
const appEl = () => document.getElementById('app');

// ───── 目前畫面縮小（progress 0 = 原樣，1 = 縮到最小）─────
function shrink(progress, animate) {
    const a = appEl();
    if (!a) return;
    const h = screenHeight();
    a.style.transition = animate ? 'transform .22s ease, clip-path .22s ease' : 'none';
    a.style.transformOrigin = '50% 55%';
    a.style.transform = progress ? `translateY(${-h * 0.05 * progress}px) scale(${1 - (1 - SHRINK) * progress})` : '';
    a.style.clipPath = progress ? `inset(0 round ${Math.round(34 * progress)}px)` : '';
}

function unshrink(animate) {
    const a = appEl();
    if (!a) return;
    a.style.visibility = '';
    shrink(0, animate);
    setTimeout(() => { if (!view && !a.style.transform) { a.style.transition = ''; a.style.transformOrigin = ''; } }, animate ? 260 : 0);
}

// 橫條蓋在螢幕最底部中間，底下可能剛好有按鈕（例如分頁列）：輕點（沒拖、沒長按）就把點擊交給底下的元素
// 但 iOS 會自己把原生的點擊校正給附近可點的元素（也就是那顆按鈕），所以補送之後緊接著的那一下原生點擊要擋掉，不然會點兩次
let forwarded = null;
const swallowNativeClick = e => {
    if (!forwarded || !e.isTrusted || performance.now() - forwarded.t > 600) return;
    if (e.target === forwarded.el || forwarded.el.contains(e.target)) { e.stopImmediatePropagation(); e.preventDefault(); forwarded = null; }
};

function forwardTap(el, x, y) {
    if (el !== handle) return;
    el.style.pointerEvents = 'none';
    const t = document.elementFromPoint(x, y);
    el.style.pointerEvents = '';
    if (!t || t === document.body || t === document.documentElement) return;
    forwarded = { el: t, t: performance.now() };
    t.focus?.();
    t.click?.();
}

// ───── 卡片的畫面縮圖：使用者停下來之後在閒置時拍一張（最多每 3 秒一次），按住橫條的那一刻再拍一張最新的 ─────
// （thumbnail.js 畫的是簡化版：底色、圖片與文字色塊，不是真的截圖）
const SHOT_IDLE_MS = 1500, SHOT_MIN_GAP = 3000, SHOT_EVENTS = ['pointerup', 'input', 'scroll']; // 這些事情之後畫面可能變了，等安靜下來再拍
let shotTimer = null, lastShot = -Infinity;
const currentBase = () => appForPath(getAllApps(), location.hash)?.navItem?.path || '';

function capture(force) {
    const a = appEl(), base = currentBase();
    if (!a || !base || view || document.hidden || window.App?.isLocked || a.style.transform) return; // 桌面、切換器開著、畫面正在縮小都不拍
    if (!force && performance.now() - lastShot < SHOT_MIN_GAP) { scheduleShot(); return; }
    lastShot = performance.now();
    try { const shot = snapshot(a); if (shot) saveThumb(base, shot); } catch (e) { console.warn('[切換器] 拍縮圖失敗：', e); }
}

function scheduleShot() {
    clearTimeout(shotTimer);
    shotTimer = setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(() => capture(false), { timeout: 2000 }) : capture(false)), SHOT_IDLE_MS);
}

// ───── 底部橫條的手勢：往上拖＝畫面跟著縮小，放開時超過距離就打開；長按也打開 ─────
function bindGesture(el) {
    let g = null;
    const down = e => {
        if (view || e.button > 0 || window.App?.isLocked) return;
        e.preventDefault(); // 不然瀏覽器會當成選取文字／原生拖放，指標事件被搶走，手勢就斷了
        capture(true); // 還沒開始動，趁畫面是原樣先拍一張最新的（最多 80 毫秒，手指還沒開始拖，看不出來）
        g = { id: e.pointerId, y: e.clientY, dy: 0, opened: false };
        try { el.setPointerCapture(e.pointerId); } catch (_) { /* 指標已失效就略過 */ }
        g.timer = setTimeout(() => { if (g && g.dy < 8) { g.opened = true; swallowClick = true; open(); } }, HOLD_MS); // 長按打開後，放開手指那一下的 click 會落在剛出現的切換器上，要吃掉
    };
    const move = e => {
        if (!g || e.pointerId !== g.id) return;
        g.dy = Math.max(0, g.y - e.clientY);
        if (g.dy > 8) { clearTimeout(g.timer); shrink(Math.min(g.dy / (screenHeight() * 0.4), 1), false); }
    };
    const up = e => {
        if (!g || e.pointerId !== g.id) return;
        clearTimeout(g.timer);
        const was = g; g = null;
        if (was.opened) { setTimeout(() => { swallowClick = false; }, 60); return; }
        if (was.dy >= OPEN_DISTANCE) open();
        else { unshrink(true); if (was.dy < 8) forwardTap(el, e.clientX, e.clientY); }
    };
    const cancel = e => { if (!g || e.pointerId !== g.id) return; clearTimeout(g.timer); const was = g; g = null; if (was.opened) setTimeout(() => { swallowClick = false; }, 60); else unshrink(true); };
    const events = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', cancel], ['contextmenu', e => e.preventDefault()]]; // 手機長按會跳選單並取消手勢，所以選單要擋掉
    events.forEach(([n, f]) => el.addEventListener(n, f));
    return () => events.forEach(([n, f]) => el.removeEventListener(n, f));
}

// ───── 切換器 ─────
function open() {
    if (view) return;
    view = buildView(loadRecents(), loadThumbs());
    screen().appendChild(view);
    shrink(1, true);
    requestAnimationFrame(() => requestAnimationFrame(() => view?.classList.add('on')));
    setTimeout(() => { const a = appEl(); if (view && a) a.style.visibility = 'hidden'; }, 240); // 卡片蓋住之後，底下的畫面就不用畫了
    document.addEventListener('keydown', onKey);
}

function teardown() {
    document.removeEventListener('keydown', onKey);
    const v = view; view = null;
    return v;
}

function close() {
    const v = teardown();
    if (!v) return;
    v.classList.remove('on');
    unshrink(true);
    setTimeout(() => v.remove(), 220);
}

function closeNow() {
    const v = teardown();
    if (!v) return;
    v.remove();
    unshrink(false);
}

function onKey(e) { if (e.key === 'Escape') close(); }

function pick(r) { closeNow(); Router.navigate(r.last || r.path); }

function buildCard(r, shot, onRemoved) {
    const card = createElement('div', 'sx-sw-card');
    card.style.setProperty('--sw-h', [...r.path].reduce((s, c) => s + c.charCodeAt(0) * 37, 0) % 360);
    const head = createElement('div', 'sx-sw-head');
    head.append(createElement('span', 'material-symbols-outlined sx-sw-ico', { textContent: r.icon || 'apps' }), createElement('span', 'sx-sw-name', { textContent: appName(r.label) }));
    const body = createElement('div', 'sx-sw-body');
    if (shot) { // 有縮圖就顯示畫面（深色模式時縮圖存的是反相前的顏色，套上當時 #app 的濾鏡）；沒有就是圖示卡片
        const img = createElement('img', 'sx-sw-shot', { src: shot.url, alt: '', draggable: false });
        if (shot.filter) img.style.filter = shot.filter;
        body.classList.add('has-shot'); body.appendChild(img);
    }
    body.append(createElement('span', 'material-symbols-outlined sx-sw-big', { textContent: r.icon || 'apps' }), createElement('span', 'sx-sw-when', { textContent: timeAgo(r.at) }));
    card.append(head, body);

    // 往上甩＝移除；橫向滑動交給瀏覽器捲動（touch-action: pan-x），所以這裡只會收到垂直的拖曳
    let g = null, moved = false;
    card.addEventListener('pointerdown', e => { if (e.button > 0) return; e.preventDefault(); g = { id: e.pointerId, x: e.clientX, y: e.clientY, mode: null, dy: 0 }; moved = false; });
    card.addEventListener('pointermove', e => {
        if (!g || e.pointerId !== g.id) return;
        const dx = e.clientX - g.x, dy = e.clientY - g.y;
        if (!g.mode && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) g.mode = Math.abs(dy) > Math.abs(dx) && dy < 0 ? 'v' : 'h';
        if (g.mode) moved = true;
        if (g.mode !== 'v') return;
        g.dy = dy;
        try { card.setPointerCapture(e.pointerId); } catch (_) { /* 指標已失效就略過 */ }
        card.style.transition = 'none';
        card.style.transform = `translateY(${dy}px)`;
        card.style.opacity = String(Math.max(0.3, 1 + dy / 400));
    });
    card.addEventListener('pointerup', e => {
        if (!g || e.pointerId !== g.id) return;
        const was = g; g = null;
        if (was.mode !== 'v') return;
        card.style.transition = '';
        if (was.dy < -REMOVE_DISTANCE) {
            card.style.transform = 'translateY(-120%)'; card.style.opacity = '0';
            saveRecents(loadRecents().filter(x => x.path !== r.path)); removeThumb(r.path);
            setTimeout(() => { card.remove(); onRemoved(); }, 200);
        } else { card.style.transform = ''; card.style.opacity = ''; }
    });
    card.addEventListener('pointercancel', e => { if (g && e.pointerId === g.id) { g = null; card.style.transition = ''; card.style.transform = ''; card.style.opacity = ''; } });
    card.addEventListener('click', () => { if (moved) { moved = false; return; } pick(r); });
    return card;
}

function buildView(list, thumbs) {
    const el = createElement('div', 'sx-switcher');
    const row = createElement('div', 'sx-sw-row');
    const dots = createElement('div', 'sx-sw-dots');
    const empty = createElement('div', 'sx-sw-empty', { textContent: '沒有最近使用的 App' });
    const clear = createElement('button', 'sx-sw-clear', { textContent: '全部清除', type: 'button' });
    clear.onclick = e => { e.stopPropagation(); saveRecents([]); clearThumbs(); [...row.children].forEach(c => c.remove()); refresh(); };
    // 小圓點：有幾個 App、現在看到第幾個
    const refresh = () => {
        const cards = [...row.children];
        empty.hidden = cards.length > 0; row.hidden = dots.hidden = clear.hidden = !cards.length;
        while (dots.children.length < cards.length) dots.appendChild(document.createElement('span'));
        while (dots.children.length > cards.length) dots.lastChild.remove();
        const mid = row.scrollLeft + row.clientWidth / 2;
        let best = 0, bd = Infinity;
        cards.forEach((c, i) => { const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } });
        [...dots.children].forEach((s, i) => s.classList.toggle('on', i === best));
    };
    list.forEach(r => row.appendChild(buildCard(r, thumbs[r.path], refresh)));
    row.addEventListener('scroll', refresh, { passive: true });
    // 桌面用滑鼠滾輪也能左右翻
    row.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { row.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    el.addEventListener('click', e => { if (!swallowClick && !e.target.closest('.sx-sw-card')) close(); });
    el.append(row, dots, clear, empty);
    requestAnimationFrame(refresh);
    return el;
}

// ───── 開關 ─────
export function setAppSwitcher(on) {
    if (on === active) return;
    active = on;
    if (on) {
        handle = createElement('div', 'sx-switch-handle', { title: '往上滑：切換 App' });
        screen().appendChild(handle);
        unbinds = [handle, document.querySelector('.phone-home-indicator')].filter(Boolean).map(bindGesture);
        hashHandler = () => { recordVisit(location.hash, getAllApps()); closeNow(); scheduleShot(); };
        window.addEventListener('hashchange', hashHandler);
        document.addEventListener('click', swallowNativeClick, true);
        SHOT_EVENTS.forEach(n => document.addEventListener(n, scheduleShot, { passive: true, capture: true }));
        scheduleShot();
        recordVisit(location.hash, getAllApps());
    } else {
        closeNow();
        unbinds.forEach(f => f()); unbinds = [];
        handle?.remove(); handle = null;
        window.removeEventListener('hashchange', hashHandler);
        document.removeEventListener('click', swallowNativeClick, true); forwarded = null;
        SHOT_EVENTS.forEach(n => document.removeEventListener(n, scheduleShot, { capture: true })); clearTimeout(shotTimer);
    }
}
