// 照圖切形（異形壓克力、異形貼紙）：從一張透明度遮罩算出切割外形。
// 步驟：圖案往外長 margin 格 → 掛件在上面加一個圓耳朵（吊孔）、立牌把下緣切平 → 分開的幾塊接起來、中間的洞填滿（壓克力是整片的）→ 沿著邊走一圈、磨順、簡化。
// 純函式，不碰瀏覽器，可以在 Node 裡測試。
const SOLID = 128;

// 照圖案切的商品。margin 是預設留邊、tab 是吊耳半徑、foot 是平底高度（都是毫米）；white 表示留邊是白色（貼紙）
export const DIECUT = {
    diecut_charm: { margin: 2.5, tab: 4 },
    diecut_stand: { margin: 2.5, foot: 8 },
    diecut_sticker: { margin: 3, white: true }
};
export const isDiecut = kind => Object.hasOwn(DIECUT, kind);
export const MARGIN_MM = [1, 8, 0.5]; // 留邊的範圍：[最小, 最大, 步進]
export const marginOf = design => {
    const n = Number(design.margin);
    return Number.isFinite(n) && n > 0 ? Math.min(MARGIN_MM[1], Math.max(MARGIN_MM[0], n)) : DIECUT[design.kind]?.margin ?? 0;
};
const DIAG = Math.SQRT2;

// 每一格到最近的圖案格的距離（兩趟掃描的近似值）
function spread(dist, W, H) {
    const relax = (i, j, step) => { if (dist[j] + step < dist[i]) dist[i] = dist[j] + step; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (x > 0) relax(i, i - 1, 1);
        if (y > 0) { relax(i, i - W, 1); if (x > 0) relax(i, i - W - 1, DIAG); if (x < W - 1) relax(i, i - W + 1, DIAG); }
    }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
        const i = y * W + x;
        if (x < W - 1) relax(i, i + 1, 1);
        if (y < H - 1) { relax(i, i + W, 1); if (x < W - 1) relax(i, i + W + 1, DIAG); if (x > 0) relax(i, i + W - 1, DIAG); }
    }
}

const around = (i, W, n) => [i % W > 0 ? i - 1 : -1, i % W < W - 1 ? i + 1 : -1, i >= W ? i - W : -1, i < n - W ? i + W : -1];

function disk(m, W, H, cx, cy, r) {
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++)
        for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++)
            if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) m[y * W + x] = 1;
}

// 分開的幾塊：從最大那塊往外找最近的另一塊，沿路鋪一條寬度跟留邊一樣的橋，直到只剩一塊
function connect(m, W, H, r) {
    const n = W * H;
    for (;;) {
        const label = new Int32Array(n), cells = [[]];
        for (let s = 0; s < n; s++) {
            if (!m[s] || label[s]) continue;
            const id = cells.length, list = [s];
            label[s] = id;
            for (let k = 0; k < list.length; k++) for (const q of around(list[k], W, n)) if (q >= 0 && m[q] && !label[q]) { label[q] = id; list.push(q); }
            cells.push(list);
        }
        if (cells.length <= 2) return;
        const main = cells.reduce((best, c, i) => (c.length > cells[best].length ? i : best), 1);
        const from = new Int32Array(n).fill(-1), queue = cells[main].slice();
        for (const i of queue) from[i] = i;
        let found = -1;
        for (let k = 0; k < queue.length && found < 0; k++) for (const q of around(queue[k], W, n)) {
            if (q < 0 || from[q] >= 0) continue;
            from[q] = queue[k];
            if (m[q]) { found = q; break; } // 不是最大那塊的圖案：碰到了
            queue.push(q);
        }
        for (let i = found; from[i] !== i; i = from[i]) disk(m, W, H, (i % W) + 0.5, Math.floor(i / W) + 0.5, r);
    }
}

// 從畫面外圍走得到的空格才是外面，其餘（圖案中間的洞）都算壓克力
function fillHoles(m, W, H) {
    const n = W * H, out = new Uint8Array(n), stack = [0];
    out[0] = 1;
    while (stack.length) for (const q of around(stack.pop(), W, n)) if (q >= 0 && !m[q] && !out[q]) { out[q] = 1; stack.push(q); }
    for (let i = 0; i < n; i++) m[i] = out[i] ? 0 : 1;
}

// 沿著格子的邊走一圈（順時針，裡面永遠在右手邊），回傳格子角點的多邊形
function trace(m, W, H) {
    const at = (x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x] === 1;
    const start = m.indexOf(1), sx = start % W, sy = Math.floor(start / W);
    const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // 東、南、西、北
    const RIGHT = [[0, 0], [-1, 0], [-1, -1], [0, -1]]; // 朝這個方向走時，右前方那一格（相對目前的角點）
    const LEFT = [[0, -1], [0, 0], [-1, 0], [-1, -1]]; // 左前方那一格
    let x = sx, y = sy, d = 0;
    const pts = [];
    do {
        pts.push([x, y]);
        x += DIR[d][0]; y += DIR[d][1];
        if (!at(x + RIGHT[d][0], y + RIGHT[d][1])) d = (d + 1) % 4;
        else if (at(x + LEFT[d][0], y + LEFT[d][1])) d = (d + 3) % 4;
    } while (x !== sx || y !== sy || d !== 0);
    return pts;
}

// 把階梯狀的邊磨順：每個點跟前後兩點平均，做三遍
function smooth(pts) {
    let cur = pts;
    for (let pass = 0; pass < 3; pass++) {
        const n = cur.length;
        cur = cur.map((_, i) => {
            let sx = 0, sy = 0;
            for (let k = -2; k <= 2; k++) { const p = cur[(i + k + n * 2) % n]; sx += p[0]; sy += p[1]; }
            return [sx / 5, sy / 5];
        });
    }
    return cur;
}

// Douglas–Peucker：差不到 eps 格的點拿掉
function simplify(pts, eps) {
    const keep = new Uint8Array(pts.length);
    const run = (a, b) => {
        const [ax, ay] = pts[a], [bx, by] = pts[b % pts.length], len = Math.hypot(bx - ax, by - ay) || 1e-9;
        let far = -1, max = eps;
        for (let i = a + 1; i < b; i++) {
            const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / len;
            if (d > max) { max = d; far = i; }
        }
        if (far >= 0) { keep[far] = 1; run(a, far); run(far, b); }
    };
    const mid = pts.length >> 1;
    keep[0] = keep[mid] = 1;
    run(0, mid); run(mid, pts.length);
    return pts.filter((_, i) => keep[i]);
}

// alpha：w×h 的透明度（0～255）。margin 留邊、tab 吊耳的半徑（0＝不要吊孔）、foot 平底的高度（0＝不切），單位都是格。
// 回傳 { outline: [[x, y]…], hole: {x, y, r} | null }（座標是傳進來的那張圖的格子，留邊會超出圖的範圍）；沒有圖案回 null
export function diecutOutline(alpha, w, h, { margin = 4, tab = 0, foot = 0 } = {}) {
    const pad = Math.ceil(margin + tab * 2) + 3, W = w + pad * 2, H = h + pad * 2, n = W * H;
    const dist = new Float64Array(n).fill(Infinity);
    let any = false;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (alpha[y * w + x] >= SOLID) { dist[(y + pad) * W + x + pad] = 0; any = true; }
    if (!any) return null;
    spread(dist, W, H);
    const m = new Uint8Array(n);
    let count = 0, sumX = 0;
    for (let i = 0; i < n; i++) if (dist[i] <= margin) { m[i] = 1; count++; sumX += (i % W) + 0.5; }
    const cx = sumX / count;

    let hole = null;
    if (tab) {
        // 吊耳放在重心正上方那一段圖案的最高處；重心上方沒有東西（左右兩塊分開）就用整張的最高點
        const half = Math.max(2, tab);
        let top = -1, tx = cx;
        for (let i = 0; i < n && top < 0; i++) if (m[i] && Math.abs((i % W) + 0.5 - cx) <= half) top = Math.floor(i / W);
        if (top < 0) { const i = m.indexOf(1); top = Math.floor(i / W); tx = (i % W) + 0.5; }
        const r = tab * 0.45, ty = Math.min(top - tab * 0.35, top + margin - r - 0.5); // 孔的下緣不能打到圖案
        disk(m, W, H, tx, ty, tab);
        hole = { x: tx - pad, y: ty - pad, r };
    }
    if (foot) {
        const bottom = Math.floor(m.lastIndexOf(1) / W);
        let x0 = W, x1 = 0;
        for (let y = Math.max(0, Math.round(bottom - foot)); y <= bottom; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
        const min = foot * 3, grow = Math.max(0, (min - (x1 - x0)) / 2);
        x0 = Math.max(1, Math.floor(x0 - grow)); x1 = Math.min(W - 2, Math.ceil(x1 + grow));
        for (let y = Math.max(0, Math.round(bottom - foot)); y <= bottom; y++) for (let x = x0; x <= x1; x++) m[y * W + x] = 1;
    }
    connect(m, W, H, Math.max(2, margin));
    fillHoles(m, W, H);
    const outline = simplify(smooth(trace(m, W, H)), 0.5).map(([x, y]) => [x - pad, y - pad]);
    return { outline, hole };
}
