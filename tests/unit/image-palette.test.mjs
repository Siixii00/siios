import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paletteFromPixels, contrast, skinColors, VARIANTS } from '../../js/core/image-palette.js';

const pixels = list => new Uint8ClampedArray(list.flatMap(([r, g, b, a = 255, n = 1]) => Array.from({ length: n }, () => [r, g, b, a]).flat()));
const hexNear = (hex, [r, g, b]) => [1, 3, 5].every((i, k) => Math.abs(parseInt(hex.slice(i, i + 2), 16) - [r, g, b][k]) <= 12);

test('paletteFromPixels：主要顏色都抓得到、依多寡排序、透明的不算', () => {
    const p = paletteFromPixels(pixels([[220, 40, 40, 255, 60], [30, 60, 200, 255, 30], [0, 255, 0, 0, 500]]));
    assert.ok(hexNear(p[0], [220, 40, 40]), p[0]);
    assert.ok(p.some(c => hexNear(c, [30, 60, 200])));
    assert.ok(!p.some(c => hexNear(c, [0, 255, 0])));
    assert.deepEqual(paletteFromPixels(pixels([[1, 2, 3, 0, 10]])), []);
});

test('skinColors：每種配法的字和底色對比都讀得清楚（WCAG 4.5 以上）', () => {
    const palettes = [
        ['#F4A7B9', '#FFFFFF', '#7A4B5A'], ['#808080'], ['#000000', '#111111'], ['#FFFFFF'],
        ['#7F7F00', '#00807F', '#800080'], ['#777777', '#888888'], []
    ];
    for (const p of palettes) {
        for (let v = 0; v < VARIANTS; v++) {
            const c = skinColors(p, v);
            for (const [bg, text] of [['leftBg', 'leftText'], ['rightBg', 'rightText'], ['headerBg', 'headerText'], ['inputBg', 'inputText']]) {
                assert.ok(contrast(c[bg], c[text]) >= 4.5, `${p.join(',')} 配法${v} ${bg}=${c[bg]} ${c[text]}`);
            }
            assert.match(c.chatBg, /^#[0-9a-f]{6}$/);
        }
    }
});

test('skinColors：三種配法不一樣；變數超過範圍就繞回來', () => {
    const p = ['#F4A7B9', '#7AB8F5', '#2F3A25'];
    const all = Array.from({ length: VARIANTS }, (_, v) => JSON.stringify(skinColors(p, v)));
    assert.equal(new Set(all).size, VARIANTS);
    assert.equal(JSON.stringify(skinColors(p, VARIANTS)), all[0]);
});
