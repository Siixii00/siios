import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHdr } from '../../js/apps/guzi-guide/hdr.js';

// ───── 造 .hdr 檔 ─────
const head = (W, H, extra = '') => [...Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n${extra}\n-Y ${H} +X ${W}\n`)];
// RGBE 像素：(128, 64, 32, 129) = 1.0、0.5、0.25（尾數 ÷ 256 × 2^(e − 128)）
const px = (r, g, b, e) => [r, g, b, e];
const raw = (W, H, pixelAt) => Uint8Array.from([...head(W, H), ...Array.from({ length: W * H }, (_, i) => pixelAt(i % W, Math.floor(i / W))).flat()]);
// 新式壓縮的一列：四個通道各自壓縮，runs 是 [數量, 值] 的連續重複，literal 是不重複的一串值
const rle = (W, channels) => [2, 2, W >> 8, W & 255, ...channels.flatMap(ch => ch.flatMap(part => (part.run ? [128 + part.run[0], part.run[1]] : [part.lit.length, ...part.lit])))];
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} 應該接近 ${b}`);
const rgbOf = (img, x, y) => [0, 1, 2].map(c => img.data[(y * img.width + x) * 4 + c]);

test('沒壓縮的 .hdr：尾數與指數換成線性亮度；第一列是畫面最下面一列（給 WebGL 直接用）', () => {
    const img = parseHdr(raw(4, 2, (x, y) => (y === 0 ? px(128, 0, 0, 129) : px(0, 0, 128, 129)))); // 上面紅、下面藍
    assert.deepEqual([img.width, img.height], [4, 2]);
    assert.deepEqual(rgbOf(img, 0, 0), [0, 0, 1], '資料第一列是最下面（藍）');
    assert.deepEqual(rgbOf(img, 3, 1), [1, 0, 0], '第二列是最上面（紅）');
    assert.equal(img.data[3], 1, 'alpha 一律是 1');
    assert.equal(img.data.length, 4 * 2 * 4);
});

test('指數可以大於 1（HDR 的重點：比螢幕白還亮的光源），指數 0 是純黑', () => {
    const img = parseHdr(raw(4, 1, x => (x === 0 ? px(128, 128, 128, 136) : px(0, 0, 0, 0)))); // 128 × 2^(136−136) = 128
    assert.deepEqual(rgbOf(img, 0, 0), [128, 128, 128]);
    assert.deepEqual(rgbOf(img, 1, 0), [0, 0, 0]);
    assert.ok(parseHdr(raw(4, 1, () => px(255, 255, 255, 129))).data[0] < 2);
});

test('新式壓縮（連續重複＋不重複的一串）：解出來跟沒壓縮的一樣', () => {
    const W = 16, [r, g, b, e] = px(128, 64, 32, 129);
    const flat = Uint8Array.from([...head(W, 1), ...rle(W, [[{ run: [16, r] }], [{ run: [10, g] }, { lit: [g, g, g, g, g, g] }], [{ lit: [b, b, b, b, b, b, b, b] }, { run: [8, b] }], [{ run: [16, e] }]])]);
    const img = parseHdr(flat);
    for (let x = 0; x < W; x++) assert.deepEqual(rgbOf(img, x, 0), [1, 0.5, 0.25], `x = ${x}`);
    // 不同的值也要放對位置
    const mixed = Uint8Array.from([...head(8, 1), ...rle(8, [[{ lit: [128, 64, 32, 16, 8, 4, 2, 1] }], [{ run: [8, 0] }], [{ run: [8, 0] }], [{ run: [8, 129] }]])]);
    const m = parseHdr(mixed);
    [1, 0.5, 0.25, 0.125, 0.0625, 0.03125, 0.015625, 0.0078125].forEach((v, x) => near(rgbOf(m, x, 0)[0], v));
});

test('縮小：寬度超過上限就每 k×k 格平均成一格；除不盡的邊緣丟掉', () => {
    const W = 16, H = 4, red = px(128, 0, 0, 129), blue = px(0, 0, 128, 129);
    const img = parseHdr(raw(W, H, x => (x % 2 ? blue : red)), 8); // 紅藍相間 → 平均成 (0.5, 0, 0.5)
    assert.deepEqual([img.width, img.height], [8, 2]);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 8; x++) assert.deepEqual(rgbOf(img, x, y), [0.5, 0, 0.5]);
    const odd = parseHdr(raw(10, 3, () => px(128, 128, 128, 129)), 4); // k = 3 → 3 × 1
    assert.deepEqual([odd.width, odd.height], [3, 1]);
    assert.deepEqual(rgbOf(odd, 2, 0), [1, 1, 1]);
    const same = parseHdr(raw(4, 2, () => px(128, 0, 0, 129)), 1024);
    assert.deepEqual([same.width, same.height], [4, 2], '沒超過上限就不縮');
});

test('縮小時列的順序還是對的：上半紅、下半藍，縮完第一列仍是藍', () => {
    const img = parseHdr(raw(8, 4, (x, y) => (y < 2 ? px(128, 0, 0, 129) : px(0, 0, 128, 129))), 4);
    assert.deepEqual([img.width, img.height], [4, 2]);
    assert.deepEqual(rgbOf(img, 0, 0), [0, 0, 1]);
    assert.deepEqual(rgbOf(img, 0, 1), [1, 0, 0]);
});

test('壞檔案：講得出哪裡不對，不會卡住也不會丟出看不懂的錯', () => {
    assert.throws(() => parseHdr(Uint8Array.from([...Buffer.from('GIF89a hello')])), /不是 \.hdr/);
    assert.throws(() => parseHdr(Uint8Array.from([...Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_xyze\n\n-Y 1 +X 4\n'), 0, 0, 0, 0])), /不支援/);
    assert.throws(() => parseHdr(Uint8Array.from([...Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n+Y 2 +X 4\n')])), /一般方向/);
    assert.throws(() => parseHdr(Uint8Array.from([...head(4, 2), 1, 2, 3, 4])), /不完整/, '資料少了');
    assert.throws(() => parseHdr(Uint8Array.from([...head(8, 1), 2, 2, 0, 9])), /壞了/, '列寬跟標頭不一致');
    assert.throws(() => parseHdr(Uint8Array.from([...head(8, 1), ...rle(8, [[{ run: [9, 1] }], [], [], []])])), /壞了/, '重複的長度超過一列');
    assert.throws(() => parseHdr(Uint8Array.from([...head(8, 1), 2, 2, 0, 8, 0, 1])), /壞了/, '不重複的長度是 0（會原地打轉）');
    assert.throws(() => parseHdr(Uint8Array.from([...head(8, 1), 2, 2, 0, 8])), /不完整/, '壓縮資料中途結束');
});
