// GIF89a 編碼器：所有畫面共用一個 256 色調色盤（中位切分），LZW 壓縮，無限循環。
// encodeGif({ width, height, frames, delay })：frames 是每格的 RGBA 像素（不看透明度），delay 是每格毫秒。回傳 Uint8Array。

const bin = (d, i) => ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3); // 顏色先分成 32×32×32 格

function buildPalette(frames) {
    const count = new Float64Array(32768), sum = [new Float64Array(32768), new Float64Array(32768), new Float64Array(32768)];
    for (const d of frames) {
        for (let i = 0; i < d.length; i += 4) {
            const b = bin(d, i);
            count[b]++;
            sum[0][b] += d[i]; sum[1][b] += d[i + 1]; sum[2][b] += d[i + 2];
        }
    }
    const used = [];
    for (let b = 0; b < 32768; b++) if (count[b]) used.push(b);

    const channel = [b => b >> 10, b => (b >> 5) & 31, b => b & 31];
    const measure = bins => {
        let ch = 0, range = 0, total = 0;
        channel.forEach((get, k) => {
            let lo = 31, hi = 0;
            for (const b of bins) { const v = get(b); if (v < lo) lo = v; if (v > hi) hi = v; }
            if (hi - lo > range) { range = hi - lo; ch = k; }
        });
        for (const b of bins) total += count[b];
        return { bins, ch, weight: range * Math.sqrt(total), total }; // 開根號：大片背景不要把色階全吃掉
    };
    const boxes = [measure(used)];
    while (boxes.length < 256) {
        let at = -1;
        boxes.forEach((box, i) => { if (box.weight > 0 && (at < 0 || box.weight > boxes[at].weight)) at = i; });
        if (at < 0) break;
        const { bins, ch, total } = boxes[at], get = channel[ch];
        bins.sort((a, b) => get(a) - get(b));
        let cut = 0, seen = 0;
        while (cut < bins.length - 1 && seen + count[bins[cut]] <= total / 2) seen += count[bins[cut++]];
        boxes.splice(at, 1, measure(bins.slice(0, cut || 1)), measure(bins.slice(cut || 1)));
    }

    const colors = new Uint8Array(768), indexOf = new Uint8Array(32768);
    boxes.forEach((box, n) => {
        for (let k = 0; k < 3; k++) colors[n * 3 + k] = Math.round(box.bins.reduce((s, b) => s + sum[k][b], 0) / box.total);
        for (const b of box.bins) indexOf[b] = n;
    });
    return { colors, indexOf };
}

function lzw(pixels, push) {
    const CLEAR = 256, END = 257, dict = new Map();
    let size = 9, next = END + 1, acc = 0, bits = 0;
    const emit = code => {
        acc |= code << bits; bits += size;
        while (bits >= 8) { push(acc & 255); acc >>>= 8; bits -= 8; }
    };
    emit(CLEAR);
    let prefix = pixels[0];
    for (let i = 1; i < pixels.length; i++) {
        const k = pixels[i], key = (prefix << 8) | k, code = dict.get(key);
        if (code !== undefined) { prefix = code; continue; }
        emit(prefix);
        if (next < 4096) {
            dict.set(key, next++);
            if (next > (1 << size) && size < 12) size++;
        } else { // 字典滿了：清掉重來
            emit(CLEAR); dict.clear(); next = END + 1; size = 9;
        }
        prefix = k;
    }
    emit(prefix); emit(END);
    if (bits > 0) push(acc & 255);
}

export function encodeGif({ width, height, frames, delay = 80 }) {
    const { colors, indexOf } = buildPalette(frames);
    const out = [];
    const put = (...bytes) => { for (const b of bytes) out.push(b); };
    const word = n => put(n & 255, (n >> 8) & 255);
    const text = s => put(...[...s].map(c => c.charCodeAt(0)));

    text('GIF89a'); word(width); word(height); put(0xf7, 0, 0); put(...colors);
    put(0x21, 0xff, 11); text('NETSCAPE2.0'); put(3, 1, 0, 0, 0); // 無限循環
    for (const d of frames) {
        put(0x21, 0xf9, 4, 4); word(Math.round(delay / 10)); put(0, 0);
        put(0x2c); word(0); word(0); word(width); word(height); put(0, 8);
        const pixels = new Uint8Array(width * height);
        for (let i = 0; i < pixels.length; i++) pixels[i] = indexOf[bin(d, i * 4)];
        const data = [];
        lzw(pixels, b => data.push(b));
        for (let i = 0; i < data.length; i += 255) {
            const n = Math.min(255, data.length - i);
            put(n);
            for (let k = 0; k < n; k++) out.push(data[i + k]);
        }
        put(0);
    }
    put(0x3b);
    return Uint8Array.from(out);
}
