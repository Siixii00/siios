// 棉花娃娃的外形：把一張有透明度的畫面（alpha ≥ 128 的地方是娃娃）「吹氣」成圓鼓鼓的立體，像把兩片布縫起來再塞棉花。
// 作法：把輪廓內分成方格，解「邊緣為 0、處處往中間鼓」的泊松方程式得到每個格點的 h，高度 = √h（寬的地方鼓得多、細的地方鼓得少，
// 靠邊的地方像圓的邊一樣垂直往外收，不會有距離場那種一條一條的折線），正面往 +z、背面往 -z；
// 最外一圈格點的高度是 0，正反面共用它們，所以是一個封閉的網格，不需要另外封邊。外圈的格點會再磨順（階梯狀的邊緣變成圓滑的線）。
// 貼圖用 (x, y) 直接投影（UV 就是格點在畫面上的位置），背面用同一組 UV 所以是鏡像。
// 純函式，不碰瀏覽器（輸出的是一般的陣列，three-doll.js 再組成 BufferGeometry），可以在 Node 裡測試。
const CELLS = 200; // 最長邊分成幾格（越多邊緣越平滑，三角形也越多：200 格大約 4 萬個頂點）
const PAD = 2; // 外框外面多留幾格空的，邊界的判斷就不用管越界
const Z_F = 1.9; // 高度 = 這個倍數 × √h（圓盤的話最高處是半徑的一半 × 這個倍數；越大越鼓）
const OMEGA = 1.95, ITER = 600; // 解泊松方程式用逐次超鬆弛法，鬆弛係數與最多跑幾輪（通常不到 150 輪就收斂）
const SMOOTH = 8; // 外圈格點磨順幾輪（每輪是一次內縮加一次外擴，不會越磨越小）
const SEAM = [0.74, 0.88]; // 縫線那一圈與它旁邊一圈的顏色明暗（頂點色，其他地方是 1）

// 回傳 { positions, uvs, colors, indices, front, back, cell, height }：
// positions 是 xyz（單位是畫面像素，y 向上、置中）、uvs 是 uv、colors 是 rgb（縫線處壓暗）、indices 是三角形（前 front 個索引是正面、接著 back 個是背面）
export function inflate(rgba, w, h) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rgba[(y * w + x) * 4 + 3] >= 128) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const empty = x1 < 0;
    if (empty) { x0 = Math.round(w * 0.1); x1 = Math.round(w * 0.9) - 1; y0 = Math.round(h * 0.1); y1 = Math.round(h * 0.9) - 1; } // 什麼都沒畫：一個空白的靠枕
    const solid = (x, y) => (empty ? x >= x0 && x <= x1 && y >= y0 && y <= y1 : x >= 0 && x < w && y >= 0 && y < h && rgba[(y * w + x) * 4 + 3] >= 128);
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, cs = Math.max(1, Math.ceil(Math.max(bw, bh) / CELLS));
    const N = Math.ceil(bw / cs) + 2 * PAD, M = Math.ceil(bh / cs) + 2 * PAD, at = (i, j) => j * N + i;

    // 格點在不在輪廓裡：它那一格有一半以上是娃娃
    const ins = new Uint8Array(N * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
        const bx = x0 + (i - PAD) * cs, by = y0 + (j - PAD) * cs;
        let c = 0;
        for (let y = by; y < by + cs; y++) for (let x = bx; x < bx + cs; x++) if (solid(x, y)) c++;
        ins[at(i, j)] = c * 2 >= cs * cs ? 1 : 0;
    }
    // 四個角都在輪廓裡的小方塊才算數；格點有一個鄰接的小方塊沒算數，就是邊緣
    const qin = new Uint8Array(N * M); // (i, j) 是小方塊左上角的格點
    for (let j = 0; j < M - 1; j++) for (let i = 0; i < N - 1; i++) qin[at(i, j)] = ins[at(i, j)] && ins[at(i + 1, j)] && ins[at(i, j + 1)] && ins[at(i + 1, j + 1)] ? 1 : 0;
    const around = (i, j) => [qin[at(i - 1, j - 1)], qin[at(i, j - 1)], qin[at(i - 1, j)], qin[at(i, j)]];
    const used = new Uint8Array(N * M), ring = new Uint8Array(N * M);
    for (let again = true; again;) { // 四個角全是邊緣的小方塊，表示那裡比兩格還細（正反面會貼在一起），拿掉；拿掉之後可能又冒出新的，所以重複到沒有為止
        used.fill(0); ring.fill(0); again = false;
        for (let j = 1; j < M - 1; j++) for (let i = 1; i < N - 1; i++) {
            const q = around(i, j), k = q[0] + q[1] + q[2] + q[3];
            if (k) { used[at(i, j)] = 1; ring[at(i, j)] = k < 4 ? 1 : 0; }
        }
        for (let j = 0; j < M - 1; j++) for (let i = 0; i < N - 1; i++) if (qin[at(i, j)] && ring[at(i, j)] && ring[at(i + 1, j)] && ring[at(i, j + 1)] && ring[at(i + 1, j + 1)]) { qin[at(i, j)] = 0; again = true; }
    }
    // （細細的 S 形彎處還是可能有一條邊，兩端都是邊緣格點、卻被正反兩面各兩個三角形共用：那裡捏成一條線，不影響顯示）
    if (!empty && !qin.includes(1)) return inflate(new Uint8ClampedArray(w * h * 4), w, h); // 畫的東西太小太細，一格都不到：改成空白的靠枕

    // 高度：解 ∇²h = -1（邊緣的 h 是 0），高度是 Z_F × √h（格）× cs（像素）
    const hs = new Float64Array(N * M), free = [];
    for (let p = 0; p < N * M; p++) if (used[p] && !ring[p]) free.push(p);
    const fr0 = Int32Array.from(free), nf = fr0.length;
    for (let it = 0; it < ITER; it++) {
        let moved = 0, top = 0;
        for (let k = 0; k < nf; k++) {
            const p = fr0[k], old = hs[p], v = old + OMEGA * ((hs[p - 1] + hs[p + 1] + hs[p - N] + hs[p + N] + 1) / 4 - old), dv = v > old ? v - old : old - v;
            if (dv > moved) moved = dv;
            if (v > top) top = v;
            hs[p] = v;
        }
        if (moved < 1e-4 * top) break;
    }
    const zOf = p => Z_F * cs * Math.sqrt(Math.max(0, hs[p]));
    // 緊鄰縫線的一圈（八個方向有邊緣格點的）顏色也壓暗一點
    const nearRing = p => { for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (ring[p + dj * N + di]) return true; return false; };

    // 格點的位置（格中心的畫面座標）；外圈格點沿著輪廓磨順，內側的格點跟著移動一點（位移往內擴散幾格），不然邊緣的三角形會被拉得很怪
    const gx = new Float64Array(N * M), gy = new Float64Array(N * M);
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { gx[at(i, j)] = x0 + (i - PAD + 0.5) * cs; gy[at(i, j)] = y0 + (j - PAD + 0.5) * cs; }
    const edge = (p, q, a, b) => (qin[a] ? 1 : 0) + (qin[b] ? 1 : 0) === 1 && ring[p] && ring[q]; // p、q 之間的邊只有一邊有小方塊 = 輪廓上的一段
    const nbr = new Map();
    for (let j = 1; j < M - 1; j++) for (let i = 1; i < N - 1; i++) {
        const p = at(i, j);
        if (!ring[p]) continue;
        const list = [];
        if (edge(p, p + 1, at(i, j - 1), at(i, j))) list.push(p + 1);
        if (edge(p, p - 1, at(i - 1, j - 1), at(i - 1, j))) list.push(p - 1);
        if (edge(p, p + N, at(i - 1, j), at(i, j))) list.push(p + N);
        if (edge(p, p - N, at(i - 1, j - 1), at(i, j - 1))) list.push(p - N);
        nbr.set(p, list);
    }
    const rings = [...nbr.keys()];
    for (let it = 0; it < SMOOTH * 2; it++) {
        const k = it % 2 ? -0.53 : 0.5, nx = new Map();
        for (const p of rings) {
            const list = nbr.get(p);
            if (!list.length) { nx.set(p, [gx[p], gy[p]]); continue; }
            let sx = 0, sy = 0;
            for (const q of list) { sx += gx[q]; sy += gy[q]; }
            nx.set(p, [gx[p] + k * (sx / list.length - gx[p]), gy[p] + k * (sy / list.length - gy[p])]);
        }
        for (const [p, [x, y]] of nx) { gx[p] = x; gy[p] = y; }
    }
    // 外圈的位移往內擴散（內側格點取四個鄰居位移的平均，外圈與更裡面的不動）
    const dx = new Float64Array(N * M), dy = new Float64Array(N * M), baseX = (p) => x0 + ((p % N) - PAD + 0.5) * cs, baseY = (p) => y0 + (Math.floor(p / N) - PAD + 0.5) * cs;
    for (const p of rings) { dx[p] = gx[p] - baseX(p); dy[p] = gy[p] - baseY(p); }
    for (let it = 0; it < 6; it++) {
        const ox = dx.slice(), oy = dy.slice();
        for (const p of free) { dx[p] = (ox[p - 1] + ox[p + 1] + ox[p - N] + ox[p + N]) / 4; dy[p] = (oy[p - 1] + oy[p + 1] + oy[p - N] + oy[p + N]) / 4; }
    }
    for (const p of free) { gx[p] = baseX(p) + dx[p]; gy[p] = baseY(p) + dy[p]; }

    // 頂點：每個用到的格點一個正面的；不是邊緣的再多一個背面的（邊緣的高度是 0，正反面共用）
    const front = new Int32Array(N * M).fill(-1), back = new Int32Array(N * M).fill(-1);
    let count = 0;
    for (let p = 0; p < N * M; p++) if (used[p]) { front[p] = count++; back[p] = ring[p] ? front[p] : count++; }
    const positions = new Float32Array(count * 3), uvs = new Float32Array(count * 2), colors = new Float32Array(count * 3);
    const cx = x0 + bw / 2, cy = y0 + bh / 2;
    let maxZ = 0;
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
        const p = at(i, j);
        if (!used[p]) continue;
        const px = Math.min(w, Math.max(0, gx[p])), py = Math.min(h, Math.max(0, gy[p])), z = ring[p] ? 0 : zOf(p);
        const shade = ring[p] ? SEAM[0] : nearRing(p) ? SEAM[1] : 1;
        maxZ = Math.max(maxZ, z);
        for (const [v, sign] of [[front[p], 1], [back[p], -1]]) {
            positions.set([px - cx, cy - py, z * sign], v * 3);
            uvs.set([px / w, 1 - py / h], v * 2);
            colors.set([shade, shade, shade], v * 3);
        }
    }

    // 三角形：正面逆時針（從 +z 看），背面反過來；對角線的方向交錯，免得光影看得出一條斜紋（選法見下）
    const fr = [], bk = [];
    for (let j = 0; j < M - 1; j++) for (let i = 0; i < N - 1; i++) {
        if (!qin[at(i, j)]) continue;
        const tl = at(i, j), tr = at(i + 1, j), bl = at(i, j + 1), br = at(i + 1, j + 1);
        // 對角線不要連在兩個邊緣格點之間（兩端高度都是 0，正反面會疊成一條對不上的邊）；兩條都可以的時候才交錯
        const diag = ring[tl] && ring[br] ? false : ring[tr] && ring[bl] ? true : (i + j) % 2 === 1;
        if (diag) {
            fr.push(front[tl], front[bl], front[br], front[tl], front[br], front[tr]);
            bk.push(back[tl], back[br], back[bl], back[tl], back[tr], back[br]);
        } else {
            fr.push(front[tl], front[bl], front[tr], front[tr], front[bl], front[br]);
            bk.push(back[tl], back[tr], back[bl], back[tr], back[br], back[bl]);
        }
    }
    return { positions, uvs, colors, indices: Uint32Array.from([...fr, ...bk]), front: fr.length, back: bk.length, cell: cs, height: maxZ };
}

// 貼圖用：娃娃以外的地方（alpha 不夠的像素）用最近的娃娃顏色填滿，並全部改成不透明。
// 材質在邊緣取樣（過濾、縮小）時才不會混進背景或透明的黑色而出現一圈白邊或黑邊。回傳新的 RGBA
export function bleed(src, w, h, passes = 6) {
    const out = new Uint8ClampedArray(src);
    let known = new Uint8Array(w * h), any = false;
    for (let p = 0; p < w * h; p++) if (src[p * 4 + 3] >= 200) { known[p] = 1; any = true; }
    if (!any) { out.fill(255); return out; } // 沒有任何內容：一片白
    for (let k = 0; k < passes; k++) {
        const next = known.slice();
        let changed = false, n = 0, r = 0, g = 0, b = 0;
        const take = q => { if (known[q]) { n++; r += out[q * 4]; g += out[q * 4 + 1]; b += out[q * 4 + 2]; } };
        for (let p = 0; p < w * h; p++) {
            if (known[p]) continue;
            const x = p % w;
            n = r = g = b = 0;
            if (x > 0) take(p - 1);
            if (x < w - 1) take(p + 1);
            if (p >= w) take(p - w);
            if (p < w * h - w) take(p + w);
            if (!n) continue;
            out[p * 4] = r / n; out[p * 4 + 1] = g / n; out[p * 4 + 2] = b / n;
            next[p] = 1; changed = true;
        }
        known = next;
        if (!changed) break;
    }
    for (let p = 0; p < w * h; p++) { if (!known[p]) { out[p * 4] = out[p * 4 + 1] = out[p * 4 + 2] = 255; } out[p * 4 + 3] = 255; } // 太遠的（不連通的小角落）給白色
    return out;
}
