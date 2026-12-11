// 「最近使用」的 App 清單：安卓外觀的導覽列「最近使用」和 iOS 外觀的 App 切換器共用同一份（localStorage 的 sx_recents）。
const KEY = 'sx_recents';
export const MAX_RECENTS = 8;

export const loadRecents = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]').filter(r => r && r.path); } catch (_) { return []; } };
export const saveRecents = list => { try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_RECENTS))); } catch (_) { /* 沒有 localStorage 也沒關係 */ } };

export function appForPath(apps, path) {
    const seg = '/' + String(path).replace(/^#?\/?/, '').split('/')[0];
    return apps.find(a => a.navItem?.path === seg || a.routes?.some(r => r.path === seg));
}

// 記下剛剛開了哪個 App（桌面、沒有選單項目的頁面不記）：最近的排最前面，同一個 App 只留一筆；last = 離開時停在哪一頁
export function recordVisit(hash, apps, now = Date.now()) {
    const path = hash.replace(/^#/, '') || '/home';
    if (path === '/home' || path === '/') return;
    const app = appForPath(apps, path);
    if (!app?.navItem) return;
    const base = app.navItem.path;
    const list = loadRecents().filter(r => r.path !== base);
    list.unshift({ path: base, label: app.navItem.label || app.name, icon: app.navItem.icon || 'apps', last: path, at: now });
    saveRecents(list);
}

export function timeAgo(at, now = Date.now()) {
    const m = Math.floor((now - at) / 60000);
    if (m < 1) return '剛剛';
    if (m < 60) return m + ' 分鐘前';
    const h = Math.floor(m / 60);
    if (h < 24) return h + ' 小時前';
    const d = Math.floor(h / 24);
    return d === 1 ? '昨天' : d + ' 天前';
}

// ───── 切換器卡片的畫面縮圖：{ [App 的路徑]: { url: JPEG 的 data URL, filter: 畫面當時的 CSS 濾鏡（深色模式的反相）} } ─────
// 只留在最近使用清單裡的 App；內容只收 data:image 開頭的圖與單純的濾鏡字串（存在 localStorage，不信任讀出來的東西）
const THUMBS_KEY = 'sx_recent_thumbs';
const okShot = s => s && typeof s.url === 'string' && /^data:image\/jpeg;base64,[\w+/=]+$/.test(s.url);
const cleanFilter = f => (typeof f === 'string' && /^[\w\s().,%-]*$/.test(f) ? f : '');

export function loadThumbs() {
    try {
        const raw = JSON.parse(localStorage.getItem(THUMBS_KEY) || '{}');
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
        return Object.fromEntries(Object.entries(raw).filter(([, s]) => okShot(s)).map(([k, s]) => [k, { url: s.url, filter: cleanFilter(s.filter) }]));
    } catch (_) { return {}; }
}
const writeThumbs = all => { try { Object.keys(all).length ? localStorage.setItem(THUMBS_KEY, JSON.stringify(all)) : localStorage.removeItem(THUMBS_KEY); } catch (_) { /* 滿了或不能存就算了，卡片退回圖示 */ } };
export function saveThumb(path, shot, keep = loadRecents().map(r => r.path)) {
    if (!okShot(shot)) return;
    const all = loadThumbs();
    all[path] = { url: shot.url, filter: cleanFilter(shot.filter) };
    for (const k of Object.keys(all)) if (k !== path && !keep.includes(k)) delete all[k];
    writeThumbs(all);
}
export function removeThumb(path) { const all = loadThumbs(); delete all[path]; writeThumbs(all); }
export const clearThumbs = () => writeThumbs({});
