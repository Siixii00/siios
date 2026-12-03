// 主畫面小工具的「排版設定」：風格、每個小工具的尺寸、排序。純函式、不碰 IndexedDB，tests/unit/widget-layout.test.mjs 直接測。
// 資料另存在 widget_prefs（{ style, sizes }）；啟用清單 widget_active 的順序就是顯示順序，舊資料不用遷移。

export const WIDGET_STYLES = [
    { id: 'paper', name: '紙', hint: '米白底、墨色字' },
    { id: 'ink', name: '墨', hint: '深色底、淡色字' },
    { id: 'glass', name: '玻璃', hint: '半透明、看得到桌布' }
];
export const DEFAULT_STYLE = 'paper';
const SIZES = ['small', 'medium', 'large'];

// 小工具可用的尺寸：沒特別指定就只有預設那一種
export const allowedSizes = w => (Array.isArray(w.sizes) && w.sizes.length ? w.sizes : [w.size]).filter(s => SIZES.includes(s));

// 讀進來的資料可能缺欄位、有已移除的小工具或不合法的尺寸，一律整理成乾淨的樣子
export function normalizePrefs(raw, widgets) {
    const style = WIDGET_STYLES.some(s => s.id === raw?.style) ? raw.style : DEFAULT_STYLE;
    const sizes = {};
    for (const w of widgets) {
        const picked = raw?.sizes?.[w.id];
        if (picked && picked !== w.size && allowedSizes(w).includes(picked)) sizes[w.id] = picked;
    }
    return { style, sizes };
}

export const sizeOf = (prefs, w) => prefs.sizes[w.id] || w.size;

// 換尺寸；不在允許範圍內就原樣回傳。選回預設尺寸時不另外存，資料才不會越存越多
export function withSize(prefs, w, size) {
    if (!allowedSizes(w).includes(size)) return prefs;
    const sizes = { ...prefs.sizes };
    if (size === w.size) delete sizes[w.id]; else sizes[w.id] = size;
    return { ...prefs, sizes };
}

export function withStyle(prefs, style) {
    return WIDGET_STYLES.some(s => s.id === style) ? { ...prefs, style } : prefs;
}

// 主畫面的小工具區塊有高度上限、超過就在裡面捲動：有幾個小工具沒有完整看到（底邊在可視範圍下面）。
// bottoms 是每張卡片的底邊、boxBottom 是區塊可視範圍的底邊（同一個座標系）；差一兩像素（四捨五入）不算
export const hiddenBelow = (bottoms, boxBottom, slack = 2) => bottoms.filter(b => b > boxBottom + slack).length;

// 把第 from 個移到第 to 個的位置；超出範圍或沒移動就原樣回傳
export function moveItem(ids, from, to) {
    if (from === to || from < 0 || to < 0 || from >= ids.length || to >= ids.length) return ids;
    const next = ids.slice();
    next.splice(to, 0, next.splice(from, 1)[0]);
    return next;
}

// ───── 自由擺放：小工具可以放在任何一頁的任何位置 ─────
// 沒動過的小工具還是排在主畫面最上面那一排；在編輯模式拖到頁面上的，位置記在 widget_free：
// { [小工具 id]: { page, x, y } }，page 是頁碼（0 起）、x 是左邊界占頁面寬度的比例（0–1）、y 是離頁面上緣的 px
export const FREE_STEP = 8; // 對齊的格線（px）

// 讀進來的資料整理乾淨：只留啟用中的小工具，頁碼取整數、x 夾在 0–1、y 不小於 0；壞的丟掉
export function normalizeFree(raw, activeIds) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const id of activeIds) {
        const p = raw[id];
        if (!p || typeof p !== 'object') continue;
        const page = Math.floor(Number(p.page)), x = Number(p.x), y = Number(p.y);
        if (!Number.isFinite(page) || page < 0 || !Number.isFinite(x) || !Number.isFinite(y)) continue;
        out[id] = { page, x: Math.min(1, Math.max(0, x)), y: Math.max(0, Math.round(y)) };
    }
    return out;
}

// 放開手指時的位置。left/top 是卡片左上角相對頁面的 px，w/h 是卡片大小，bounds { w, h } 是頁面大小。
// 夾在頁面裡、對齊格線；再避開別人：blockers（一定要避開，例如這一頁的 App 圖示區，不然圖示會被蓋住按不到）、
// others（盡量避開，同一頁其他自由小工具）。都是 [{ left, top, w, h }]（px）。重疊時試每一張的上下左右邊，挑離原本最近、不重疊的；
// 兩種都避不開就只避開 blockers（小工具疊在小工具上，也比蓋住圖示好）；連這樣都擠不下（頁面太小）就維持原位。回傳 { x（比例）, y（px）}
export function placeFree({ left, top, w, h }, bounds, others = [], blockers = []) {
    const snap = v => Math.round(v / FREE_STEP) * FREE_STEP;
    const snapUp = v => Math.ceil(v / FREE_STEP) * FREE_STEP;   // 放在別人後面（右、下）：往外進位，才不會因為對齊又壓到
    const snapDown = v => Math.floor(v / FREE_STEP) * FREE_STEP; // 放在別人前面（左、上）：往外捨去
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    const maxLeft = Math.max(0, bounds.w - w), maxTop = Math.max(0, bounds.h - h);
    const px = clamp(snap(left), 0, maxLeft), py = clamp(snap(top), 0, maxTop);
    const find = avoid => {
        const fits = (x, y) => !avoid.some(o => x < o.left + o.w && o.left < x + w && y < o.top + o.h && o.top < y + h);
        if (fits(px, py)) return [px, py];
        const candidates = avoid.flatMap(o => [[px, snapUp(o.top + o.h)], [px, snapDown(o.top - h)], [snapUp(o.left + o.w), py], [snapDown(o.left - w), py]])
            .map(([x, y]) => [clamp(x, 0, maxLeft), clamp(y, 0, maxTop)])
            .filter(([x, y]) => fits(x, y));
        return candidates.length ? candidates.reduce((b, c) => (Math.hypot(c[0] - px, c[1] - py) < Math.hypot(b[0] - px, b[1] - py) ? c : b)) : null;
    };
    const best = find([...blockers, ...others]) || find(blockers) || [px, py];
    return { x: bounds.w > 0 ? best[0] / bounds.w : 0, y: best[1] };
}
