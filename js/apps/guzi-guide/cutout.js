// 上傳的 Q 版圖去背：上傳時圖片一律鋪了白底、存成 JPEG（ui-design.js 的 fileToDataUrl），沒有透明度可以用，
// 所以從四周把「跟背景色差不多」的像素往內填掉，剩下的就是角色。眼白、牙齒這類被輪廓線包住的白色，從外面走不進去，會留著。
// 純函式，不碰瀏覽器，可以在 Node 裡測試。
const TOL2 = 48 * 48; // 跟背景色的 RGB 距離（平方）在這之內就算背景；JPEG 的雜訊與白邊的淡灰都吃得下，輪廓線（深色）不會
const KEEP = 0.02; // 面積不到最大那一塊 2% 的小島（雜點、漂浮的小亮片）丟掉
const MIN_CUT = 0.01, MAX_CUT = 0.98; // 去掉的面積不到 1%（背景不是單色）或超過 98%（整張都是背景色）：不去背，照原圖

const median = arr => Uint8Array.from(arr).sort()[arr.length >> 1];

// 圖片四周一圈的中位數顏色（角色就算貼著邊，大部分的邊還是背景）
function borderColor(src, w, h) {
    const r = [], g = [], b = [], add = p => { r.push(src[p * 4]); g.push(src[p * 4 + 1]); b.push(src[p * 4 + 2]); };
    for (let x = 0; x < w; x++) { add(x); add((h - 1) * w + x); }
    for (let y = 1; y < h - 1; y++) { add(y * w); add(y * w + w - 1); }
    return [median(r), median(g), median(b)];
}

// src 是 RGBA（Uint8ClampedArray），回傳 { rgba, keyed }：keyed 為假表示沒去背（rgba 就是 src）；
// 為真時 rgba 是新的一份，背景的 alpha 是 0、角色是 255，邊緣有大約一個像素的柔邊
export function cutout(src, w, h) {
    const n = w * h, bg = borderColor(src, w, h), out = new Uint8Array(n); // out：1 是背景
    const near = p => { const a = src[p * 4] - bg[0], b = src[p * 4 + 1] - bg[1], c = src[p * 4 + 2] - bg[2]; return a * a + b * b + c * c <= TOL2; };
    const stack = new Int32Array(n);
    let sp = 0, removed = 0;
    const push = p => { if (!out[p] && near(p)) { out[p] = 1; removed++; stack[sp++] = p; } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
    while (sp) { // 四個方向走（不走斜的，細細的斜縫不會讓背景漏進角色裡）
        const p = stack[--sp], x = p % w;
        if (x > 0) push(p - 1);
        if (x < w - 1) push(p + 1);
        if (p >= w) push(p - w);
        if (p < n - w) push(p + w);
    }
    if (removed < n * MIN_CUT || removed > n * MAX_CUT) return { rgba: src, keyed: false };

    // 角色分成幾塊：小島丟掉
    const label = new Int32Array(n), areas = [0];
    for (let s = 0; s < n; s++) {
        if (out[s] || label[s]) continue;
        const id = areas.length;
        let area = 0;
        label[s] = id; stack[sp++] = s;
        while (sp) {
            const p = stack[--sp], x = p % w;
            area++;
            for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p >= w ? p - w : -1, p < n - w ? p + w : -1]) if (q >= 0 && !out[q] && !label[q]) { label[q] = id; stack[sp++] = q; }
        }
        areas.push(area);
    }
    const big = areas.reduce((m, a) => Math.max(m, a), 0), keep = new Uint8Array(n);
    for (let p = 0; p < n; p++) keep[p] = !out[p] && areas[label[p]] >= big * KEEP ? 1 : 0;

    // 內縮一個像素（去掉邊緣殘留的白邊；貼著圖片邊的不縮），再平均一圈變成柔邊：alpha 的 128 剛好落在內縮後的邊上
    const eroded = new Uint8Array(n);
    for (let p = 0; p < n; p++) {
        if (!keep[p]) continue;
        const x = p % w;
        eroded[p] = (x === 0 || keep[p - 1]) && (x === w - 1 || keep[p + 1]) && (p < w || keep[p - w]) && (p >= n - w || keep[p + w]) ? 1 : 0;
    }
    const rgba = new Uint8ClampedArray(src);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) sum += eroded[Math.min(h - 1, Math.max(0, y + dy)) * w + Math.min(w - 1, Math.max(0, x + dx))];
        rgba[(y * w + x) * 4 + 3] = Math.round((sum * 255) / 9);
    }
    return { rgba, keyed: true };
}
