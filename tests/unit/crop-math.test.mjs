import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_ZOOM, minZoom, normalizeView, drawRect, dragView } from '../../js/core/crop-math.js';

// 寬 400×高 200 的圖，放進 100×100 的框
test('預設（倍率 1、置中）＝填滿並裁中間，和以前自動裁切一樣', () => {
    assert.deepEqual(drawRect(400, 200, 100, 100, normalizeView(null, minZoom(400, 200, 100, 100))), { x: -50, y: 0, w: 200, h: 100 });
});

test('最小倍率：整張都看得到', () => {
    const min = minZoom(400, 200, 100, 100);
    assert.equal(min, 0.5);
    assert.deepEqual(drawRect(400, 200, 100, 100, { zoom: min, x: 0.5, y: 0.5 }), { x: 0, y: 25, w: 100, h: 50 });
});

test('倍率與位置超出範圍會夾回來；壞資料用預設值', () => {
    assert.deepEqual(normalizeView({ zoom: 99, x: -3, y: 7 }, 0.5), { zoom: MAX_ZOOM, x: 0, y: 1 });
    assert.deepEqual(normalizeView({ zoom: 0.01, x: 'a', y: NaN }, 0.5), { zoom: 0.5, x: 0.5, y: 0.5 });
});

test('拖曳：圖比框大時跟著手指走，拖到邊就停', () => {
    const v = { zoom: 1, x: 0.5, y: 0.5 };
    const right = dragView(v, 20, 0, 400, 200, 100, 100);
    assert.equal(drawRect(400, 200, 100, 100, right).x, -30); // 原本 -50，往右 20
    assert.equal(drawRect(400, 200, 100, 100, dragView(v, 999, 0, 400, 200, 100, 100)).x + 0, 0); // -100 × 0 是 -0
    assert.equal(drawRect(400, 200, 100, 100, dragView(v, -999, 0, 400, 200, 100, 100)).x, -100);
    assert.equal(right.y, 0.5); // 剛好一樣高的方向不動
});

test('拖曳：圖比框小時也跟著手指走，不會拖出框外', () => {
    const v = { zoom: 0.5, x: 0.5, y: 0.5 };
    assert.equal(drawRect(400, 200, 100, 100, dragView(v, 0, 10, 400, 200, 100, 100)).y, 35); // 原本 25
    assert.equal(drawRect(400, 200, 100, 100, dragView(v, 0, -999, 400, 200, 100, 100)).y, 0);
});
