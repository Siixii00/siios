// Radiance .hdr（RGBE）解碼，順便縮小：環境光不需要原圖那麼大，解碼時每 k×k 格平均成一格（最寬 maxWidth），
// 不然 4K 的浮點貼圖在 iPhone 上要吃掉上百 MB。純函式，不碰瀏覽器，方便測試。
// 回傳 { width, height, data }：data 是 Float32Array（RGBA、線性、alpha = 1），第一列是畫面的最下面一列（直接給 WebGL 上傳，不用再翻）。
// 格式不對或資料不完整會丟錯（訊息直接顯示給使用者）。只支援一般方向（-Y N +X M）的 .hdr，這是幾乎所有檔案的樣子

export function parseHdr(bytes, maxWidth = 1024) {
    let p = 0;
    const line = () => { let s = ''; while (p < bytes.length && bytes[p] !== 10) s += String.fromCharCode(bytes[p++]); p++; return s; };
    if (!/^#\?(RADIANCE|RGBE)/.test(line())) throw new Error('這不是 .hdr 檔');
    let format = '';
    for (let l = line(); l !== '' && p < bytes.length; l = line()) if (l.startsWith('FORMAT=')) format = l.slice(7).trim();
    if (format && format !== '32-bit_rle_rgbe') throw new Error('不支援這種 .hdr 格式');
    const size = /^-Y (\d+) \+X (\d+)\s*$/.exec(line());
    if (!size) throw new Error('只支援一般方向的 .hdr');
    const H = +size[1], W = +size[2];
    if (!W || !H) throw new Error('.hdr 的尺寸不對');

    const k = Math.max(1, Math.ceil(W / maxWidth)), w = Math.floor(W / k), h = Math.floor(H / k);
    if (!w || !h) throw new Error('.hdr 太小了');
    const row = new Uint8Array(W * 4), acc = new Float32Array(w * 3), out = new Float32Array(w * h * 4);
    const need = n => { if (p + n > bytes.length) throw new Error('.hdr 資料不完整'); };

    for (let y = 0; y < H; y++) {
        need(4);
        if (W >= 8 && W < 32768 && bytes[p] === 2 && bytes[p + 1] === 2 && !(bytes[p + 2] & 128)) { // 新式壓縮：每列開頭 2 2 寬度，四個通道各自做連續重複的壓縮
            if (((bytes[p + 2] << 8) | bytes[p + 3]) !== W) throw new Error('.hdr 資料壞了');
            p += 4;
            for (let c = 0; c < 4; c++) {
                for (let x = 0; x < W;) {
                    need(1);
                    let n = bytes[p++];
                    if (n > 128) { n -= 128; need(1); if (x + n > W) throw new Error('.hdr 資料壞了'); const v = bytes[p++]; while (n--) row[4 * x++ + c] = v; }
                    else { if (!n || x + n > W) throw new Error('.hdr 資料壞了'); need(n); while (n--) row[4 * x++ + c] = bytes[p++]; }
                }
            }
        } else { // 沒壓縮：每個像素四個位元組
            need(W * 4);
            for (let i = 0; i < W * 4; i++) row[i] = bytes[p++];
        }
        if (y >= h * k) continue; // 除不盡的最後幾列不要
        for (let x = 0; x < w * k; x++) {
            const e = row[4 * x + 3], f = e ? 2 ** (e - 136) : 0, o = Math.floor(x / k) * 3; // RGBE：三個 8 位元的尾數共用一個指數
            acc[o] += row[4 * x] * f; acc[o + 1] += row[4 * x + 1] * f; acc[o + 2] += row[4 * x + 2] * f;
        }
        if (y % k === k - 1) { // 滿 k 列：平均成一列，從最下面一列開始放
            const oy = h - 1 - (y - (k - 1)) / k, area = k * k;
            for (let x = 0; x < w; x++) out.set([acc[x * 3] / area, acc[x * 3 + 1] / area, acc[x * 3 + 2] / area, 1], (oy * w + x) * 4);
            acc.fill(0);
        }
    }
    return { width: w, height: h, data: out };
}
