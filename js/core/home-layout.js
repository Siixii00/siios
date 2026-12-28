// 主畫面的排列：App 圖示的順序、隱藏哪些、Dock 放哪些。純函式（可在 node 測試）；畫面與拖曳在 homescreen.js。
// 資料只記 App 的路徑（path）：之後新增或移除 App 時，新的會排在最後，不見的自動略過。
export const MAX_DOCK = 4;
export const DEFAULT_DOCK = 3;
// 自由組合：installed 有值時，桌面只放清單裡的 App（沒有這個欄位＝全部都在）。下面兩個一定在，也不能移除
export const BASE_APPS = ['/chats', '/settings'];
export const comboLayout = () => ({ order: [], hidden: [], dock: [...BASE_APPS], installed: [...BASE_APPS] });
// 全新安裝：資料庫裡什麼都沒有。只要有任何一筆設定或資料就當舊使用者，桌面不動
export const isFreshInstall = ({ settings, characters, users, chats }) => !Object.keys(settings || {}).length && !characters && !users && !chats;

const uniq = list => [...new Set(list)];
const strs = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.length > 0 && x.length < 100) : []);

export function normalizeLayout(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const layout = { order: uniq(strs(r.order)), hidden: uniq(strs(r.hidden)), dock: Array.isArray(r.dock) ? uniq(strs(r.dock)).slice(0, MAX_DOCK) : null };
    if (Array.isArray(r.installed)) layout.installed = uniq([...BASE_APPS, ...strs(r.installed)]);
    return layout;
}

// items：[{ path, ... }]（registry 給的 App 清單）。回傳 { grid, hidden, dock }
export function arrange(items, rawLayout, defaultDock = DEFAULT_DOCK) {
    const layout = normalizeLayout(rawLayout);
    const shown = layout.installed ? items.filter(i => layout.installed.includes(i.path)) : items;
    const byPath = new Map(shown.map(i => [i.path, i]));
    const ordered = [];
    for (const p of layout.order) if (byPath.has(p)) ordered.push(byPath.get(p));
    for (const i of shown) if (!layout.order.includes(i.path)) ordered.push(i);
    const hiddenSet = new Set(layout.hidden);
    const grid = ordered.filter(i => !hiddenSet.has(i.path));
    const hidden = ordered.filter(i => hiddenSet.has(i.path));
    // dock 沒設定過：沿用原本的行為（前 3 個）；設定過就照設定（不見的 App 略過）
    const dock = layout.dock === null ? grid.slice(0, defaultDock) : layout.dock.map(p => byPath.get(p)).filter(Boolean);
    return { grid, hidden, dock };
}

// 把 path 移到 grid 的第 toIndex 個位置（toIndex 是目前畫面上看得到的圖示順序）。回傳新的 layout
export function moveTo(items, rawLayout, path, toIndex) {
    const layout = normalizeLayout(rawLayout);
    const { grid, hidden } = arrange(items, layout);
    const from = grid.findIndex(i => i.path === path);
    if (from < 0) return layout;
    const paths = grid.map(i => i.path);
    paths.splice(from, 1);
    paths.splice(Math.max(0, Math.min(paths.length, toIndex)), 0, path);
    return { ...layout, order: [...paths, ...hidden.map(i => i.path)] };
}

export function setHidden(items, rawLayout, path, hide) {
    const layout = normalizeLayout(rawLayout);
    if (!items.some(i => i.path === path)) return layout;
    const hidden = hide ? uniq([...layout.hidden, path]) : layout.hidden.filter(p => p !== path);
    // 隱藏的 App 也要離開 Dock；還原時放回網格最後面
    const dock = layout.dock && hide ? layout.dock.filter(p => p !== path) : layout.dock;
    if (hide) return { ...layout, hidden, dock };
    // 還原：放到網格最後面（先把目前的完整順序寫下來，路徑才會真的排最後）
    const now = arrange(items, layout);
    const order = [...now.grid, ...now.hidden].map(i => i.path).filter(p => p !== path);
    return { ...layout, hidden, dock, order: [...order, path] };
}

// 把 App 加進／移出 Dock。第一次動 Dock 時先把目前預設的 Dock 展開成明確的清單。at：加入的位置（預設最後）
export function setDock(items, rawLayout, path, on, at = null) {
    const layout = normalizeLayout(rawLayout);
    const current = arrange(items, layout).dock.map(i => i.path);
    let dock = current.filter(p => p !== path);
    if (on) {
        if (!items.some(i => i.path === path) || layout.hidden.includes(path)) return { ...layout, dock: current };
        dock.splice(at === null ? dock.length : Math.max(0, Math.min(dock.length, at)), 0, path);
        if (dock.length > MAX_DOCK) dock = dock.slice(0, MAX_DOCK); // 滿了：最後一個擠出去
    }
    return { ...layout, dock };
}

// App 目錄的「加到桌面／移除」。移除只是不放在桌面，資料不動。
// 完整桌面（沒有 installed）的移除＝隱藏，之後新增的 App 照樣會自己出現
export function setInstalled(items, rawLayout, path, on) {
    const layout = normalizeLayout(rawLayout);
    if (!items.some(i => i.path === path)) return layout;
    if (on) {
        if (layout.installed && !layout.installed.includes(path)) layout.installed = [...layout.installed, path];
        else if (!layout.hidden.includes(path)) return layout; // 已經在桌面上
        return setHidden(items, layout, path, false); // 排到最後面
    }
    if (BASE_APPS.includes(path)) return layout;
    if (!layout.installed) return setHidden(items, layout, path, true);
    const without = list => list.filter(p => p !== path);
    return { ...layout, installed: without(layout.installed), hidden: without(layout.hidden), dock: layout.dock && without(layout.dock) };
}

export const pageCount = (n, perPage) => Math.max(1, Math.ceil(n / perPage));
export const isCustomized = raw => { const l = normalizeLayout(raw); return !!(l.order.length || l.hidden.length || l.dock); };
