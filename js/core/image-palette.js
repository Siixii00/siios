// 從圖片取色、配出看得清楚的聊天顏色。純函式（可在 node 測試），圖片只在自己的裝置上處理。
import { mixHex } from './appearance-palette.js';

export const VARIANTS = 3; // 柔和、鮮明、夜晚
const WHITE = '#ffffff', BLACK = '#000000', INK = '#1f1d1b';

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const hex = values => '#' + values.map(n => Math.round(n).toString(16).padStart(2, '0')).join('');
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// RGBA 像素 → 最多 count 個主要顏色，依多寡排序；透明的不算
export function paletteFromPixels(data, count = 6) {
    const buckets = new Map();
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
        let b = buckets.get(key);
        if (!b) buckets.set(key, b = [0, 0, 0, 0]);
        b[0] += data[i]; b[1] += data[i + 1]; b[2] += data[i + 2]; b[3]++;
    }
    const picked = [];
    for (const [r, g, b, n] of [...buckets.values()].sort((a, z) => z[3] - a[3])) {
        const color = [r / n, g / n, b / n];
        if (picked.every(p => distance(p, color) > 48)) picked.push(color);
        if (picked.length === count) break;
    }
    return picked.map(hex);
}

const channel = v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = h => { const [r, g, b] = rgb(h).map(channel); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export function contrast(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

// 底色配上讀得清楚的字色；中間調兩種字都不夠清楚時，把底色稍微調亮或調暗
function readable(bg) {
    let b = bg;
    for (let i = 0; i < 20; i++) {
        const text = contrast(b, INK) >= contrast(b, WHITE) ? INK : WHITE;
        if (contrast(b, text) >= 4.5) return [b, text];
        b = mixHex(b, text === INK ? WHITE : BLACK, 0.1);
    }
    return [WHITE, INK];
}

const saturation = h => { const c = rgb(h); const max = Math.max(...c); return max ? (max - Math.min(...c)) / max : 0; };

export function skinColors(palette, variant = 0) {
    const list = palette.length ? palette : ['#b4503f'];
    // 主色：鮮豔、不要太黑太白、越常出現越好
    const usable = list.filter(c => luminance(c) > 0.03 && luminance(c) < 0.85);
    const accent = (usable.length ? usable : list)
        .map((c, i) => ({ c, score: saturation(c) * (1 - i * 0.08) }))
        .sort((a, b) => b.score - a.score)[0].c;
    const second = list.find(c => distance(rgb(c), rgb(accent)) > 80 && saturation(c) > 0.12) || mixHex(accent, BLACK, 0.25);
    const dark = [...list].sort((a, b) => luminance(a) - luminance(b))[0];

    const v = ((variant % VARIANTS) + VARIANTS) % VARIANTS;
    const [chatBg, left, right, header, input] = [
        [mixHex(accent, WHITE, 0.88), WHITE, mixHex(accent, WHITE, 0.5), mixHex(accent, WHITE, 0.74), WHITE],
        [mixHex(second, WHITE, 0.8), mixHex(second, WHITE, 0.55), accent, mixHex(accent, WHITE, 0.3), mixHex(second, WHITE, 0.92)],
        [mixHex(dark, BLACK, 0.6), mixHex(second, BLACK, 0.6), mixHex(accent, BLACK, 0.3), mixHex(dark, BLACK, 0.4), mixHex(dark, BLACK, 0.3)]
    ][v];
    const out = { chatBg };
    for (const [name, bg] of [['left', left], ['right', right], ['header', header], ['input', input]]) {
        [out[name + 'Bg'], out[name + 'Text']] = readable(bg);
    }
    return out;
}
