import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeGif } from '../../js/core/gif.js';

// 測試用的最小 GIF 解碼器：讀回每一格的 RGB、延遲時間和是否循環
function decode(bytes) {
    let p = 0;
    const u8 = () => bytes[p++], u16 = () => u8() | (u8() << 8), take = n => bytes.subarray(p, (p += n));
    const sub = () => { const out = []; for (let n = u8(); n; n = u8()) out.push(...take(n)); return out; };
    assert.equal(String.fromCharCode(...take(6)), 'GIF89a');
    const width = u16(), height = u16(), flags = u8(); p += 2;
    const palette = flags & 0x80 ? take(3 * (2 << (flags & 7))) : null;
    const frames = [];
    let delay = 0, loops = false;
    for (;;) {
        const block = u8();
        if (block === 0x3b) break;
        if (block === 0x21) {
            const label = u8(), data = sub();
            if (label === 0xf9) delay = data[1] | (data[2] << 8);
            if (label === 0xff) loops = String.fromCharCode(...data.slice(0, 11)) === 'NETSCAPE2.0';
            continue;
        }
        assert.equal(block, 0x2c, '不認得的區塊');
        p += 4;
        assert.deepEqual([u16(), u16(), u8()], [width, height, 0]);
        const min = u8(), data = sub(), clear = 1 << min, end = clear + 1, pixels = [];
        let size = min + 1, table = [], prev = null, bits = 0, acc = 0, i = 0;
        const reset = () => { table = Array.from({ length: clear + 2 }, (_, c) => [c]); size = min + 1; prev = null; };
        reset();
        for (;;) {
            while (bits < size) { assert.ok(i < data.length, '資料提早結束'); acc |= data[i++] << bits; bits += 8; }
            const code = acc & ((1 << size) - 1); acc >>= size; bits -= size;
            if (code === clear) { reset(); continue; }
            if (code === end) break;
            const entry = code < table.length ? table[code] : [...prev, prev[0]];
            assert.ok(code <= table.length, '超出字典');
            for (const c of entry) pixels.push(c);
            if (prev && table.length < 4096) { table.push([...prev, entry[0]]); if (table.length === 1 << size && size < 12) size++; }
            prev = entry;
        }
        assert.equal(pixels.length, width * height);
        frames.push({ delay, rgb: pixels.map(c => [palette[c * 3], palette[c * 3 + 1], palette[c * 3 + 2]]) });
    }
    return { width, height, loops, frames };
}

const rgba = colors => new Uint8ClampedArray(colors.flatMap(([r, g, b]) => [r, g, b, 255]));

test('兩格小圖：大小、顏色、延遲、無限循環都對得回來', () => {
    const red = [255, 0, 0], blue = [0, 0, 255], white = [255, 255, 255];
    const gif = decode(encodeGif({ width: 2, height: 2, delay: 80, frames: [rgba([red, blue, white, red]), rgba([blue, blue, red, white])] }));
    assert.equal(gif.width, 2);
    assert.equal(gif.height, 2);
    assert.equal(gif.loops, true);
    assert.deepEqual(gif.frames.map(f => f.delay), [8, 8]); // 單位是 1/100 秒
    assert.deepEqual(gif.frames[0].rgb, [red, blue, white, red]);
    assert.deepEqual(gif.frames[1].rgb, [blue, blue, red, white]);
});

test('大量雜訊（字典會滿、要重設）也解得回來，顏色誤差小', () => {
    let seed = 1;
    const rand = () => (seed = (seed * 16807) % 2147483647) % 256;
    const source = Array.from({ length: 160 * 120 }, () => { const v = rand(); return [v, 255 - v, v >> 1]; });
    const gif = decode(encodeGif({ width: 160, height: 120, delay: 50, frames: [rgba(source)] }));
    const worst = Math.max(...gif.frames[0].rgb.map((c, i) => Math.max(...c.map((x, k) => Math.abs(x - source[i][k])))));
    assert.ok(worst <= 12, `誤差 ${worst}`);
});

test('顏色超過 256 種時也能編', () => {
    const source = Array.from({ length: 64 * 64 }, (_, i) => [(i % 64) * 4, Math.floor(i / 64) * 4, 128]);
    const gif = decode(encodeGif({ width: 64, height: 64, delay: 100, frames: [rgba(source)] }));
    const mean = gif.frames[0].rgb.reduce((s, c, i) => s + Math.abs(c[0] - source[i][0]) + Math.abs(c[1] - source[i][1]), 0) / (2 * source.length);
    assert.ok(mean < 10, `平均誤差 ${mean}`);
});
