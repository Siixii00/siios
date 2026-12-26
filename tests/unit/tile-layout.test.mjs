import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tileLayout, cornerColor } from '../../js/core/tile-layout.js';

test('tileLayout：斜著排也蓋滿整張（四個角附近都有圖），兩張圖都用到、數量不爆', () => {
    const o = { width: 1000, height: 2000, cell: 300, angle: -20 };
    const t = tileLayout(o);
    for (const [cx, cy] of [[0, 0], [1000, 0], [0, 2000], [1000, 2000], [500, 1000]]) {
        assert.ok(t.some(p => Math.hypot(p.x - cx, p.y - cy) <= o.cell), `(${cx},${cy}) 附近沒有圖`);
    }
    assert.ok(t.some(p => p.which === 0) && t.some(p => p.which === 1));
    assert.ok(t.length < 200, String(t.length));
    // 兩張圖交錯：任一張最近的鄰居是另一張
    const mid = t.reduce((a, p) => (Math.hypot(p.x - 500, p.y - 1000) < Math.hypot(a.x - 500, a.y - 1000) ? p : a));
    const near = t.filter(p => p !== mid).sort((a, b) => Math.hypot(a.x - mid.x, a.y - mid.y) - Math.hypot(b.x - mid.x, b.y - mid.y))[0];
    assert.notEqual(near.which, mid.which);
    assert.notDeepEqual(tileLayout({ ...o, angle: 0 }), t);
});

const image = (w, h, [r, g, b, a]) => new Uint8ClampedArray(Array.from({ length: w * h }, () => [r, g, b, a]).flat());

test('cornerColor：四角是不透明的淺色（白底圖）就回傳那個顏色；透明或深色回傳 null', () => {
    assert.equal(cornerColor(image(4, 4, [255, 255, 255, 255]), 4, 4), '#ffffff');
    assert.equal(cornerColor(image(4, 4, [255, 240, 230, 255]), 4, 4), '#fff0e6');
    assert.equal(cornerColor(image(4, 4, [255, 255, 255, 0]), 4, 4), null);
    assert.equal(cornerColor(image(4, 4, [20, 20, 20, 255]), 4, 4), null);
});
