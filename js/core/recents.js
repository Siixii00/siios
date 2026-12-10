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
