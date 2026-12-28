import Router from './router.js';
import { createElement, createIcon, createToast } from './components.js';
import { getNavItems } from './apps/registry.js';
import { applyWallpaper } from './core/wallpapers.js';
import { loadWidgetCards, buildWidgetStrip, watchWidgetOverflow, setActiveWidgetIds, setWidgetFree, createWidgetElement, WIDGETS } from './core/widgets.js';
import { placeFree, autoPlace } from './core/widget-layout.js';
import { SettingsDB } from './db.js';
import { getLang, localText, appName } from './core/i18n.js';
import { loadIconPrefs, paintIcon, openIconEditor } from './core/app-icon-editor.js';
import { normalizeIcons } from './core/app-icons.js';
import { arrange, moveTo, setHidden, setDock, pageCount, normalizeLayout, MAX_DOCK } from './core/home-layout.js';

const APPS_PER_PAGE = 8;
const LAYOUT_KEY = 'home_layout';
const PAGE_KEY = 'sx_home_page'; // 停在第幾頁：從 App 返回、重新打開都回到同一頁
const LONG_PRESS_MS = 550;
const DRAG_THRESHOLD = 6;
const TRAY_ROOM = 88; // 編輯時底下托盤大約佔的高度（沒在編輯時量不到，估一個）

const HomeScreen = {
    apps: [],
    layout: normalizeLayout(null),
    icons: normalizeIcons(null), // 使用者自訂的圖示與顏色
    currentPage: 0,
    totalPages: 1,
    touchStartX: 0,
    touchCurrentX: 0,
    isDragging: false,
    editing: false,
    pagesContainer: null,
    pagesWrapper: null,
    dotsContainer: null,
    dockEl: null,
    trayEl: null,
    container: null,
    drag: null,
    android: false,
    drawer: null,
    touchStartY: 0,
    touchCurrentY: 0,
    // 小工具：卡片做一次，在最上面一排（沒動過的）與各頁的自由圖層（拖到頁面上的）之間搬來搬去
    widgetEls: new Map(),
    activeIds: [],
    widgetPrefs: null,
    widgetFree: {},
    stripEl: null,
    hintEl: null,
    wdrag: null,

    async create() {
        this.apps = (await getNavItems()).map(a => ({ ...a, id: a.label.toLowerCase().replace(/\s+/g, '-') }));
        try { this.layout = normalizeLayout(await SettingsDB.get(LAYOUT_KEY)); } catch (_) { this.layout = normalizeLayout(null); }
        this.icons = await loadIconPrefs();
        this.currentPage = Number(localStorage.getItem(PAGE_KEY)) || 0; // 超出頁數時 renderAll 會拉回最後一頁
        this.editing = false;
        this.drawer = null;
        this.android = document.documentElement.dataset.sxUi === 'android';

        const container = createElement('div', 'home-screen' + (this.android ? ' android' : ''));
        this.container = container;

        const wallpaper = createElement('div', 'home-wallpaper');
        container.appendChild(wallpaper);
        await applyWallpaper(wallpaper, 'home');
        if (wallpaper.style.background.includes('url(')) container.classList.add('photo-wall');

        const content = createElement('div', 'home-content');

        if (this.android) content.appendChild(this.createGlance());

        const wd = await loadWidgetCards();
        this.widgetEls = wd.cards; this.activeIds = wd.ids; this.widgetPrefs = wd.prefs; this.widgetFree = wd.free;
        this.content = content; this.stripEl = null; this.hintEl = null; this.wdrag = null;
        wd.cards.forEach((card, id) => this.wireWidget(card, id));

        const pagesWrapper = createElement('div', 'home-pages-wrapper');
        this.pagesWrapper = pagesWrapper;
        this.pagesContainer = createElement('div', 'home-pages');
        pagesWrapper.appendChild(this.pagesContainer);
        content.appendChild(pagesWrapper);

        this.dotsContainer = createElement('div', 'home-page-dots');
        content.appendChild(this.dotsContainer);

        // 編輯模式才會出現：隱藏的 App 放在這裡，點一下就放回主畫面
        this.trayEl = createElement('div', 'home-tray');
        content.appendChild(this.trayEl);

        // Android：Dock 上面有一條搜尋列，點下去（或在桌面往上滑）打開 App 抽屜
        if (this.android) {
            const search = createElement('button', 'home-search');
            search.append(createIcon('search', 'home-search-icon', true), createElement('span', '', { textContent: '搜尋 App' }));
            search.onclick = () => this.openDrawer(true);
            content.appendChild(search);
        }

        this.dockEl = createElement('div', 'home-dock');
        content.appendChild(this.dockEl);

        const done = createElement('button', 'home-edit-done', { textContent: '完成' });
        done.onclick = () => this.exitEdit();
        container.appendChild(done);

        container.appendChild(content);
        this.renderAll();
        this.setupSwipe(pagesWrapper);
        return container;
    },

    // ───── 畫面 ─────
    arranged() { return arrange(this.apps, this.layout, this.android ? 4 : 3); },

    // Android 桌面最上面的日期（Pixel 的「一覽」）
    createGlance() {
        const now = new Date();
        const box = createElement('div', 'home-glance');
        box.appendChild(createElement('div', 'home-glance-date', { textContent: now.toLocaleDateString({ en: 'en-US', ja: 'ja-JP', ko: 'ko-KR', vi: 'vi-VN' }[getLang()] || 'zh-TW', { month: 'long', day: 'numeric', weekday: 'long' }) }));
        return box;
    },

    // ───── Android 的 App 抽屜：裝了的 App（包含主畫面隱藏的）依名稱排序，可搜尋 ─────
    openDrawer(focusSearch = false) {
        if (this.drawer || this.editing) return;
        const drawer = createElement('div', 'home-drawer');
        const handle = createElement('button', 'home-drawer-handle', { title: '收起' });
        handle.onclick = () => this.closeDrawer();
        const input = createElement('input', 'home-drawer-search', { type: 'search', placeholder: '搜尋 App' });
        const list = createElement('div', 'home-drawer-grid');
        const installed = this.layout.installed;
        const sorted = this.apps.filter(a => !installed || installed.includes(a.path)).sort((a, b) => String(appName(a.label)).localeCompare(String(appName(b.label)), 'zh-Hant'));
        const draw = () => {
            const q = input.value.trim().toLowerCase();
            list.replaceChildren();
            sorted.filter(a => !q || [appName(a.label), a.label].some(n => localText(n).toLowerCase().includes(localText(q)))).forEach(app => {
                const item = createElement('div', 'home-app-icon');
                const bg = createElement('div', 'home-app-icon-bg');
                paintIcon(bg, app, this.icons, 'text-3xl');
                item.append(bg, createElement('span', 'home-app-label', { textContent: appName(app.label) }));
                item.onclick = () => { this.closeDrawer(); Router.navigate(app.path); };
                list.appendChild(item);
            });
            if (!list.children.length) list.appendChild(createElement('div', 'home-drawer-empty', { textContent: '沒有符合的 App' }));
            else if (installed && !q) list.appendChild(this.createAddTile());
        };
        input.oninput = draw;
        // 往下拉（在清單最上面時）收起
        let y0 = null;
        list.addEventListener('touchstart', e => { y0 = list.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
        list.addEventListener('touchend', e => { if (y0 !== null && e.changedTouches[0].clientY - y0 > 90) this.closeDrawer(); y0 = null; });
        drawer.append(handle, input, list);
        this.container.appendChild(drawer);
        this.drawer = drawer;
        draw();
        setTimeout(() => drawer.classList.add('open'), 20); // 下一個 tick 再加，才會有滑上來的動畫
        if (focusSearch) setTimeout(() => input.focus(), 250);
    },

    closeDrawer() {
        const d = this.drawer; if (!d) return;
        this.drawer = null;
        d.classList.remove('open');
        setTimeout(() => d.remove(), 250);
    },

    // 自由組合的桌面才有：打開 App 目錄。不算 App，不能拖、也不進 Dock
    createAddTile() {
        const tile = createElement('div', 'home-add-tile', { role: 'button', tabindex: '0' });
        const bg = createElement('div', 'home-app-icon-bg');
        bg.appendChild(createIcon('add', 'text-white text-3xl'));
        tile.append(bg, createElement('span', 'home-app-label', { textContent: '加 App' }));
        tile.onclick = () => { if (this.justDragged) return; if (this.editing) this.exitEdit(); Router.navigate('/apps'); };
        return tile;
    },

    renderAll() {
        const { grid, hidden, dock } = this.arranged();
        const combo = !!this.layout.installed;
        this.totalPages = pageCount(grid.length + (combo ? 1 : 0), APPS_PER_PAGE);
        if (this.currentPage >= this.totalPages) this.currentPage = this.totalPages - 1;

        this.pagesContainer.replaceChildren();
        for (let p = 0; p < this.totalPages; p++) {
            const page = createElement('div', 'home-page');
            const gridEl = createElement('div', 'home-app-grid');
            grid.slice(p * APPS_PER_PAGE, (p + 1) * APPS_PER_PAGE).forEach(app => gridEl.appendChild(this.createAppIcon(app)));
            if (combo && p === Math.floor(grid.length / APPS_PER_PAGE)) gridEl.appendChild(this.createAddTile());
            page.appendChild(gridEl);
            page.appendChild(createElement('div', 'hw-free')); // 拖到這一頁的小工具放在這個圖層
            this.pagesContainer.appendChild(page);
        }
        this.pagesContainer.style.transition = 'none';
        this.pagesContainer.style.transform = `translateX(-${this.currentPage * 100}%)`;
        this.renderDots();

        this.dockEl.replaceChildren();
        dock.forEach(app => this.dockEl.appendChild(this.createDockIcon(app)));

        this.renderWidgets();

        this.trayEl.replaceChildren();
        if (this.editing) {
            this.trayEl.appendChild(createElement('span', 'home-tray-label', { textContent: '點圖示可以換樣子和顏色' }));
            this.trayEl.appendChild(createElement('span', 'home-tray-label', { textContent: hidden.length ? '已隱藏（點一下放回）' : '長按拖曳可以換位置；點 ✕ 可以隱藏' }));
            hidden.forEach(app => {
                const chip = createElement('button', 'home-tray-chip', { textContent: '＋ ' + appName(app.label) });
                chip.onclick = () => this.update(l => setHidden(this.apps, l, app.path, false));
                this.trayEl.appendChild(chip);
            });
            const spare = WIDGETS.filter(w => !this.activeIds.includes(w.id));
            const free = this.freeMode();
            this.trayEl.appendChild(createElement('span', 'home-tray-label', { textContent: (free ? '小工具：拖到頁面上想放的位置' : '小工具：長按拖到頁面上，就能放在任何一頁的任何位置') + (spare.length ? '；點一下加入' : '') }));
            if (free) {
                const back = createElement('button', 'home-tray-chip', { textContent: '↩ 全部放回最上面一排' });
                back.onclick = () => this.resetWidgets();
                this.trayEl.appendChild(back);
            }
            spare.forEach(w => {
                const chip = createElement('button', 'home-tray-chip', { textContent: '＋ ' + w.name });
                chip.onclick = () => this.addWidget(w.id);
                this.trayEl.appendChild(chip);
            });
        }
        this.container.classList.toggle('editing', this.editing);
    },

    renderDots() {
        this.dotsContainer.innerHTML = '';
        for (let i = 0; i < this.totalPages; i++) {
            const dot = createElement('span', `home-page-dot${i === this.currentPage ? ' active' : ''}`);
            this.dotsContainer.appendChild(dot);
        }
    },

    goToPage(index) {
        if (index < 0 || index >= this.totalPages) return;
        this.currentPage = index;
        localStorage.setItem(PAGE_KEY, index);
        this.pagesContainer.style.transition = 'transform 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94)';
        this.pagesContainer.style.transform = `translateX(-${index * 100}%)`;
        this.renderDots();
    },

    // 改排列：存起來再重畫
    async update(fn) {
        this.layout = fn(this.layout);
        this.renderAll();
        try { await SettingsDB.set(LAYOUT_KEY, this.layout); } catch (e) { console.warn('[Home] 儲存排列失敗：', e); }
    },

    enterEdit() {
        if (this.editing) return;
        this.editing = true;
        // Dock 沒設定過時是「網格的前 3 個」：開始編輯就先固定下來，不然拖動網格順序時 Dock 會跟著變
        if (this.layout.dock === null) this.layout = { ...this.layout, dock: this.arranged().dock.map(a => a.path) };
        this.renderAll();
    },

    exitEdit() {
        this.editing = false;
        this.endDrag(false);
        this.endWidgetDrag(false);
        this.renderAll();
    },

    // ───── 換頁（滑動）─────
    setupSwipe(wrapper) {
        const handleStart = (x, y) => {
            if (this.editing) return;
            this.isDragging = true;
            this.touchStartX = x;
            this.touchCurrentX = x;
            this.touchStartY = y;
            this.touchCurrentY = y;
            this.pagesContainer.style.transition = 'none';
        };

        const handleMove = (x, y) => {
            if (!this.isDragging) return;
            this.touchCurrentX = x;
            this.touchCurrentY = y;
            const diff = this.touchCurrentX - this.touchStartX;
            const offset = -this.currentPage * 100;
            const pxToPercent = (diff / wrapper.offsetWidth) * 100;
            this.pagesContainer.style.transform = `translateX(${offset + pxToPercent}%)`;
        };

        const handleEnd = () => {
            if (!this.isDragging) return;
            this.isDragging = false;
            this.pagesContainer.style.transition = 'transform 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94)';

            const diff = this.touchCurrentX - this.touchStartX;
            const threshold = wrapper.offsetWidth * 0.2;
            // Android：明顯往上滑（直的比橫的多）打開 App 抽屜
            const dy = this.touchStartY - this.touchCurrentY;
            if (this.android && dy > 70 && dy > Math.abs(diff)) { this.goToPage(this.currentPage); this.openDrawer(); return; }

            if (diff < -threshold && this.currentPage < this.totalPages - 1) {
                this.goToPage(this.currentPage + 1);
            } else if (diff > threshold && this.currentPage > 0) {
                this.goToPage(this.currentPage - 1);
            } else {
                this.goToPage(this.currentPage);
            }
        };

        wrapper.addEventListener('touchstart', (e) => {
            handleStart(e.touches[0].clientX, e.touches[0].clientY);
        }, { passive: true });

        wrapper.addEventListener('touchmove', (e) => {
            handleMove(e.touches[0].clientX, e.touches[0].clientY);
        }, { passive: true });

        wrapper.addEventListener('touchend', handleEnd);

        wrapper.addEventListener('mousedown', (e) => {
            handleStart(e.clientX, e.clientY);
        });

        wrapper.addEventListener('mousemove', (e) => {
            if (this.isDragging) handleMove(e.clientX, e.clientY);
        });

        wrapper.addEventListener('mouseup', handleEnd);
        wrapper.addEventListener('mouseleave', handleEnd);
    },

    getColorForApp(name) {
        const colors = {
            'Chats': '#34C759',
            'KakaoTalk': '#34C759',
            'World Info': '#5856D6',
            'Settings': '#8E8E93',
            'Album': '#8E8E93',
            'Weather': '#5856D6',
            'Music': '#1D1B20',
            'Pomodoro': '#8E8E93',
            'Memory': '#8E8E93',
            'Stay': '#8E8E93'
        };
        return colors[name] || '#007AFF';
    },

    // ───── 圖示：點一下開啟；長按進入編輯；編輯時可以拖曳 ─────
    createAppIcon(app) {
        const iconContainer = createElement('div', 'home-app-icon');
        iconContainer.dataset.path = app.path;

        const iconBg = createElement('div', 'home-app-icon-bg');
        paintIcon(iconBg, app, this.icons, 'text-3xl');
        iconContainer.appendChild(iconBg);

        const label = createElement('span', 'home-app-label', { textContent: appName(app.label) });
        iconContainer.appendChild(label);

        const x = createElement('button', 'home-icon-x', { textContent: '✕', title: '隱藏' });
        x.addEventListener('pointerdown', e => e.stopPropagation());
        x.onclick = e => { e.stopPropagation(); this.update(l => setHidden(this.apps, l, app.path, true)); };
        iconContainer.appendChild(x);

        this.wireIcon(iconContainer, app, 'grid');
        return iconContainer;
    },

    createDockIcon(app) {
        const iconContainer = createElement('div', 'home-dock-icon');
        iconContainer.dataset.path = app.path;

        const iconBg = createElement('div', 'home-dock-icon-bg');
        paintIcon(iconBg, app, this.icons, 'text-2xl');
        iconContainer.appendChild(iconBg);

        this.wireIcon(iconContainer, app, 'dock');
        return iconContainer;
    },

    wireIcon(el, app, from) {
        let pressTimer = null, sx = 0, sy = 0, pressed = false;
        const cancel = () => { clearTimeout(pressTimer); pressTimer = null; };
        el.addEventListener('click', e => {
            if (this.justDragged) { e.preventDefault(); return; }
            if (this.editing) { openIconEditor({ app, prefs: this.icons, onChange: next => { this.icons = next; this.renderAll(); } }); return; }
            Router.navigate(app.path);
        });
        el.addEventListener('pointerdown', e => {
            if (e.button !== undefined && e.button > 0) return;
            sx = e.clientX; sy = e.clientY; pressed = true;
            if (this.editing) return; // 編輯中：移動超過門檻才開始拖（見下面 move）
            pressTimer = setTimeout(() => {
                pressTimer = null;
                if (!pressed) return;
                this.enterEdit();
                // 手指還按著：直接開始拖那個圖示
                const fresh = this.container.querySelector(`[data-path="${CSS.escape(app.path)}"].${from === 'dock' ? 'home-dock-icon' : 'home-app-icon'}`);
                if (fresh) this.beginDrag(fresh, app, from, sx, sy, e.pointerId);
            }, LONG_PRESS_MS);
        });
        el.addEventListener('pointermove', e => {
            if (!pressed) return;
            const dist = Math.hypot(e.clientX - sx, e.clientY - sy);
            if (!this.editing) { if (dist > DRAG_THRESHOLD) cancel(); return; }
            if (!this.drag && dist > DRAG_THRESHOLD) this.beginDrag(el, app, from, sx, sy, e.pointerId);
        });
        const release = () => { pressed = false; cancel(); };
        el.addEventListener('pointerup', release);
        el.addEventListener('pointercancel', release);
        el.addEventListener('contextmenu', e => { if (this.editing || pressTimer !== null) e.preventDefault(); });
    },

    // ───── 小工具：最上面一排，或自由擺放在各頁 ─────
    // 預設（沒有任何位置記錄）：小工具照順序排在最上面一排。在編輯模式把任何一個拖到頁面上之後，就進入「自由擺放」：
    // 每個小工具都有自己的位置（頁、左邊比例、離頁面上緣 px），最上面那一排不再出現，沒有位置的（剩下的、之後新加入的）自動排在圖示下面的空地。
    // 兩種模式不混用：最上面那一排會佔掉頁面的空地，頁面上放好的位置就對不上了
    freeMode() { return Object.keys(this.widgetFree).length > 0; },

    renderWidgets() {
        this.stripEl?.remove(); this.hintEl?.remove(); this.stripEl = this.hintEl = null;
        const cards = this.activeIds.map(id => [id, this.widgetEls.get(id)]).filter(([, c]) => c);
        const pages = [...this.pagesContainer.children];
        pages.forEach(p => { const layer = p.querySelector('.hw-free'); if (layer) layer.dataset.wstyle = this.widgetPrefs.style; });
        if (!this.freeMode()) {
            cards.forEach(([, c]) => { c.style.left = c.style.top = ''; });
            if (!cards.length) return;
            this.stripEl = buildWidgetStrip(cards.map(([, c]) => c), this.widgetPrefs.style);
            this.content.insertBefore(this.stripEl, this.pagesWrapper);
            this.hintEl = watchWidgetOverflow(this.stripEl);
            return;
        }
        const missing = [];
        for (const [id, card] of cards) {
            if (this.widgetFree[id]) this.attachPinned(card, this.widgetFree[id], pages); else missing.push([id, card]);
        }
        if (missing.length) this.autoPlaceMissing(missing, pages);
        this.clampPinned();
    },

    attachPinned(card, pos, pages) {
        const layer = pages[Math.min(pos.page, pages.length - 1)]?.querySelector('.hw-free');
        if (!layer) return;
        card.style.left = (pos.x * 100) + '%';
        card.style.top = pos.y + 'px';
        card.style.visibility = '';
        layer.appendChild(card);
    },

    // 還沒有位置的小工具（第一次拖出去時剩下的、之後新加入的）：先放進第 1 頁（看不見）量大小，再依序排進各頁圖示下面的空地，並記下來。
    // 空地一律照編輯時（托盤佔掉底下、頁面較矮）的高度算，離開編輯後位置一樣、編輯時也不會被往上擠而疊在一起
    autoPlaceMissing(missing, pages) {
        const layer0 = pages[0]?.querySelector('.hw-free');
        if (!layer0) return;
        for (const [, card] of missing) { card.style.left = '0'; card.style.top = '0'; card.style.visibility = 'hidden'; layer0.appendChild(card); }
        const sizes = Object.fromEntries(missing.map(([id, c]) => [id, { w: c.offsetWidth, h: c.offsetHeight }]));
        const geo = pages.map((page, i) => {
            const grid = page.querySelector('.home-app-grid');
            const others = this.pinnedOnPage(i).filter(([id]) => !missing.some(([m]) => m === id)).map(([, c]) => ({ left: (parseFloat(c.style.left) / 100) * page.offsetWidth, top: parseFloat(c.style.top) || 0, w: c.offsetWidth, h: c.offsetHeight }));
            return { w: page.offsetWidth, h: page.clientHeight - (this.editing ? 0 : TRAY_ROOM), blockers: grid ? [{ left: 0, top: grid.offsetTop, w: page.offsetWidth, h: grid.offsetHeight }] : [], others };
        });
        const placed = autoPlace(missing.map(([id]) => id), sizes, geo);
        for (const [id, card] of missing) { this.widgetFree[id] = placed[id]; this.attachPinned(card, placed[id], pages); }
        if (this.editing) createToast('其他小工具也排到頁面上了（放不下的在下一頁），可以再拖動；想恢復就點「全部放回最上面一排」');
        setWidgetFree(this.widgetFree).catch(e => console.warn('[Home] 儲存小工具位置失敗：', e));
    },

    // 編輯模式下面多了托盤，頁面比較矮：太靠下的小工具暫時往上靠一點讓它還看得到、拖得到（記下來的位置不變，離開編輯就恢復）
    clampPinned() {
        requestAnimationFrame(() => {
            for (const page of this.pagesContainer.children) {
                const room = page.clientHeight;
                page.querySelectorAll('.hw-free > .home-widget').forEach(c => { const max = Math.max(0, room - c.offsetHeight); if ((parseFloat(c.style.top) || 0) > max) c.style.top = max + 'px'; });
            }
        });
    },

    pinnedOnPage(page, exceptId) {
        const last = this.pagesContainer.children.length - 1;
        return this.activeIds.filter(id => id !== exceptId && this.widgetFree[id] && Math.min(this.widgetFree[id].page, last) === page && this.widgetEls.get(id)?.isConnected).map(id => [id, this.widgetEls.get(id)]);
    },

    resetWidgets() {
        this.widgetFree = {};
        this.renderAll();
        setWidgetFree({}).catch(e => console.warn('[Home] 儲存小工具位置失敗：', e));
    },

    async addWidget(id) {
        try {
            const card = await createWidgetElement(id, this.widgetPrefs);
            if (!card) return;
            this.wireWidget(card, id);
            this.widgetEls.set(id, card);
            this.activeIds = [...this.activeIds, id];
            await setActiveWidgetIds(this.activeIds);
        } catch (e) { console.warn('[Home] 加入小工具失敗：', e); }
        this.renderAll();
    },

    async removeWidget(id) {
        this.activeIds = this.activeIds.filter(x => x !== id);
        this.widgetEls.get(id)?.remove();
        this.widgetEls.delete(id);
        delete this.widgetFree[id];
        this.renderAll();
        try { await setActiveWidgetIds(this.activeIds); await setWidgetFree(this.widgetFree); } catch (e) { console.warn('[Home] 移除小工具後儲存失敗：', e); }
    },

    // 長按進入編輯並直接拖；編輯中移動超過門檻就開始拖；編輯中點一下不會打開小工具
    wireWidget(card, id) {
        card.addEventListener('click', e => { if (e.target.closest('.hw-x')) return; if (this.editing || this.justDragged) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
        const x = createElement('button', 'hw-x', { textContent: '✕', title: '移除這個小工具', type: 'button' });
        x.addEventListener('pointerdown', e => e.stopPropagation());
        x.onclick = e => { e.stopPropagation(); this.removeWidget(id); };
        card.appendChild(x);
        let timer = null, sx = 0, sy = 0, pressed = false;
        const cancel = () => { clearTimeout(timer); timer = null; };
        card.addEventListener('pointerdown', e => {
            if ((e.button !== undefined && e.button > 0) || e.target.closest('.hw-x')) return;
            sx = e.clientX; sy = e.clientY; pressed = true;
            // 移動與放開都聽 window 的：滑鼠移動很快、第一個移動事件已經不在卡片上時，也不會漏掉
            const move = ev => {
                if (!pressed) return;
                const dist = Math.hypot(ev.clientX - sx, ev.clientY - sy);
                if (!this.editing) { if (dist > DRAG_THRESHOLD) cancel(); return; }
                if (!this.wdrag && dist > DRAG_THRESHOLD) { this.beginWidgetDrag(card, id, sx, sy, ev.pointerId); this.moveWidgetDrag(ev); } // 開始拖的這一下也要算位置
            };
            const end = () => { pressed = false; cancel(); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', end);
            window.addEventListener('pointercancel', end);
            if (this.editing || (e.target.closest('textarea') && document.activeElement === e.target)) return; // 正在備忘錄裡打字：不要變成長按（沒在打字就可以長按來移動它）
            timer = setTimeout(() => {
                timer = null;
                if (!pressed) return;
                this.enterEdit();
                this.beginWidgetDrag(card, id, sx, sy, e.pointerId);
            }, LONG_PRESS_MS);
        });
        card.addEventListener('contextmenu', e => { if (this.editing || timer !== null) e.preventDefault(); });
    },

    beginWidgetDrag(card, id, x, y, pointerId) {
        if (this.wdrag || this.drag) return;
        const rect = card.getBoundingClientRect();
        const ghost = card.cloneNode(true);
        ghost.classList.add('home-ghost');
        ghost.querySelector('.hw-x')?.remove();
        Object.assign(ghost.style, { position: 'fixed', left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px', margin: 0, zIndex: 50, pointerEvents: 'none' });
        (this.container.parentElement || document.body).appendChild(ghost);
        card.classList.add('home-dragging');
        this.stripEl?.classList.add('hw-collapsed'); // 還在最上面一排的時候：先收起來，頁面的空地才夠放（放開後依結果重畫）
        if (this.hintEl) this.hintEl.hidden = true;
        this.wdrag = { id, card, ghost, offX: x - rect.left, offY: y - rect.top, w: rect.width, h: rect.height, target: null, edgeTimer: null, marker: null };
        try { card.setPointerCapture?.(pointerId); } catch (_) { /* 沒有也沒關係 */ }
        this.onWMove = e => this.moveWidgetDrag(e);
        this.onWUp = e => { this.moveWidgetDrag(e); this.endWidgetDrag(true); }; // 用放開手指那一點算最後的位置（中間少了移動事件也對）
        this.onWCancel = () => this.endWidgetDrag(false);
        window.addEventListener('pointermove', this.onWMove);
        window.addEventListener('pointerup', this.onWUp);
        window.addEventListener('pointercancel', this.onWCancel);
    },

    // 放在哪裡：在頁面範圍內 → 這一頁的自由位置（對齊格線、不蓋圖示、不和同一頁其他小工具重疊）；其他地方（Dock、托盤等）→ 不動
    moveWidgetDrag(e) {
        const d = this.wdrag; if (!d) return;
        const gl = e.clientX - d.offX, gt = e.clientY - d.offY;
        d.ghost.style.left = gl + 'px';
        d.ghost.style.top = gt + 'px';
        const wrap = this.pagesWrapper.getBoundingClientRect();
        const edge = e.clientX < wrap.left + 28 ? -1 : e.clientX > wrap.right - 28 ? 1 : 0;
        if (edge && !d.edgeTimer) d.edgeTimer = setTimeout(() => { d.edgeTimer = null; this.goToPage(this.currentPage + edge); }, 650);
        if (!edge && d.edgeTimer) { clearTimeout(d.edgeTimer); d.edgeTimer = null; }
        d.marker?.remove(); d.marker = null;
        if (e.clientY >= wrap.top && e.clientY <= wrap.bottom) {
            const page = this.pagesContainer.children[this.currentPage];
            const pr = page.getBoundingClientRect();
            const k = pr.width / page.offsetWidth || 1; // #app 有 zoom（文字大小）時，螢幕座標與版面座標差一個倍率
            const others = this.pinnedOnPage(this.currentPage, d.id).map(([, c]) => { const r = c.getBoundingClientRect(); return { left: (r.left - pr.left) / k, top: (r.top - pr.top) / k, w: r.width / k, h: r.height / k }; });
            const grid = page.querySelector('.home-app-grid'); // App 圖示區不能被蓋住（蓋住就按不到了）：小工具只能放在圖示下面的空地
            const icons = grid ? [{ left: 0, top: grid.offsetTop, w: page.offsetWidth, h: grid.offsetHeight }] : [];
            const spot = placeFree({ left: (gl - pr.left) / k, top: (gt - pr.top) / k, w: d.w / k, h: d.h / k }, { w: page.offsetWidth, h: page.clientHeight }, others, icons);
            d.target = { kind: 'free', page: this.currentPage, x: spot.x, y: spot.y };
            const m = createElement('div', 'hw-drop-rect');
            Object.assign(m.style, { left: (spot.x * 100) + '%', top: spot.y + 'px', width: (d.w / k) + 'px', height: (d.h / k) + 'px' });
            page.querySelector('.hw-free')?.appendChild(m);
            d.marker = m;
            return;
        }
        d.target = null;
    },

    endWidgetDrag(commit) {
        const d = this.wdrag; if (!d) return;
        window.removeEventListener('pointermove', this.onWMove);
        window.removeEventListener('pointerup', this.onWUp);
        window.removeEventListener('pointercancel', this.onWCancel);
        clearTimeout(d.edgeTimer);
        d.ghost.remove(); d.marker?.remove();
        d.card.classList.remove('home-dragging');
        this.stripEl?.classList.remove('hw-collapsed');
        this.wdrag = null;
        this.justDragged = true; setTimeout(() => { this.justDragged = false; }, 250); // 拖完那一下的 click 不要當成開啟
        if (!commit || !d.target) return;
        this.widgetFree[d.id] = { page: d.target.page, x: d.target.x, y: d.target.y }; // 第一次拖出去：進入自由擺放，renderWidgets 會把剩下的也排到頁面上
        this.renderAll();
        setWidgetFree(this.widgetFree).catch(e => console.warn('[Home] 儲存小工具位置失敗：', e));
    },

    // ───── 拖曳 ─────
    beginDrag(el, app, from, x, y, pointerId) {
        if (this.drag) return;
        const rect = el.getBoundingClientRect();
        const ghost = el.cloneNode(true);
        ghost.classList.add('home-ghost');
        Object.assign(ghost.style, { position: 'fixed', left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', margin: 0, zIndex: 50, pointerEvents: 'none' });
        (this.container.parentElement || document.body).appendChild(ghost);
        el.classList.add('home-dragging');
        this.drag = { app, from, ghost, el, offX: x - rect.left, offY: y - rect.top, target: null, edgeTimer: null, pointerId };
        try { el.setPointerCapture?.(pointerId); } catch (_) { /* 沒有也沒關係 */ }
        this.onMove = e => this.moveDrag(e);
        this.onUp = e => this.endDrag(true, e);
        window.addEventListener('pointermove', this.onMove);
        window.addEventListener('pointerup', this.onUp);
        window.addEventListener('pointercancel', this.onUp);
    },

    moveDrag(e) {
        const d = this.drag; if (!d) return;
        d.ghost.style.left = (e.clientX - d.offX) + 'px';
        d.ghost.style.top = (e.clientY - d.offY) + 'px';
        const dockRect = this.dockEl.getBoundingClientRect();
        const wrapRect = this.pagesWrapper.getBoundingClientRect();
        // 靠近左右邊緣：停一下就換頁
        const edge = e.clientX < wrapRect.left + 28 ? -1 : e.clientX > wrapRect.right - 28 ? 1 : 0;
        if (edge && !d.edgeTimer) d.edgeTimer = setTimeout(() => { d.edgeTimer = null; this.goToPage(this.currentPage + edge); }, 650);
        if (!edge && d.edgeTimer) { clearTimeout(d.edgeTimer); d.edgeTimer = null; }

        this.container.querySelectorAll('.home-drop').forEach(n => n.classList.remove('home-drop'));
        if (e.clientY >= dockRect.top - 10 && e.clientY <= dockRect.bottom + 10 && e.clientX >= dockRect.left && e.clientX <= dockRect.right) {
            const icons = [...this.dockEl.querySelectorAll('.home-dock-icon')].filter(n => n !== d.el);
            let idx = icons.findIndex(n => { const r = n.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; });
            if (idx < 0) idx = icons.length;
            d.target = { kind: 'dock', index: idx };
            this.dockEl.classList.add('home-drop');
            return;
        }
        if (e.clientY >= wrapRect.top && e.clientY <= wrapRect.bottom) {
            const icons = [...this.pagesContainer.children[this.currentPage]?.querySelectorAll('.home-app-icon') || []].filter(n => n !== d.el);
            let best = null, bd = Infinity;
            for (const n of icons) { const r = n.getBoundingClientRect(); const dist = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)); if (dist < bd) { bd = dist; best = n; } }
            const grid = this.arranged().grid;
            if (best) {
                const to = grid.findIndex(a => a.path === best.dataset.path);
                const r = best.getBoundingClientRect();
                d.target = { kind: 'grid', index: to + (e.clientX > r.left + r.width / 2 ? 1 : 0), ref: best.dataset.path };
                best.classList.add('home-drop');
            } else d.target = { kind: 'grid', index: Math.min(grid.length, (this.currentPage + 1) * APPS_PER_PAGE) };
            return;
        }
        d.target = null;
    },

    endDrag(commit, e) {
        const d = this.drag; if (!d) return;
        window.removeEventListener('pointermove', this.onMove);
        window.removeEventListener('pointerup', this.onUp);
        window.removeEventListener('pointercancel', this.onUp);
        clearTimeout(d.edgeTimer);
        d.ghost.remove(); d.el.classList.remove('home-dragging');
        this.dockEl?.classList.remove('home-drop');
        this.drag = null;
        // 拖完那一下的 click 不要當成開啟 App
        this.justDragged = true; setTimeout(() => { this.justDragged = false; }, 250);
        if (!commit || !d.target) return;
        const t = d.target, path = d.app.path;
        if (t.kind === 'dock') {
            this.update(l => setDock(this.apps, l, path, true, t.index));
        } else {
            // 從 Dock 拖出來放到網格：只是離開 Dock（網格裡本來就有）
            if (d.from === 'dock') this.update(l => setDock(this.apps, l, path, false));
            else {
                // 目標位置是「放在它前面」；自己原本在前面時，移走之後後面的會往前補一格
                const grid = this.arranged().grid;
                const from = grid.findIndex(a => a.path === path);
                const to = t.index - (from >= 0 && from < t.index ? 1 : 0);
                this.update(l => moveTo(this.apps, l, path, to));
            }
        }
    }
};

export { MAX_DOCK };
export default HomeScreen;
