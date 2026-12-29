import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diecutOutline } from '../../js/apps/guzi-guide/diecut.js';

const mask = (w, h, paint) => {
    const a = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (paint(x + 0.5, y + 0.5)) a[y * w + x] = 255;
    return a;
};
const square = (x0, y0, x1, y1) => (x, y) => x > x0 && x < x1 && y > y0 && y < y1;
const circle = (cx, cy, r) => (x, y) => Math.hypot(x - cx, y - cy) < r;
const inside = (poly, px, py) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
};
const bounds = poly => ({ x0: Math.min(...poly.map(p => p[0])), x1: Math.max(...poly.map(p => p[0])), y0: Math.min(...poly.map(p => p[1])), y1: Math.max(...poly.map(p => p[1])) });
const near = (a, b, tol = 1.5) => assert.ok(Math.abs(a - b) <= tol, `${a} 應該接近 ${b}`);

test('切割外形沿著圖案往外留邊', () => {
    const r = diecutOutline(mask(60, 60, square(20, 20, 40, 40)), 60, 60, { margin: 5 });
    const b = bounds(r.outline);
    near(b.x0, 15); near(b.x1, 45); near(b.y0, 15); near(b.y1, 45);
    assert.equal(r.hole, null);
});

test('分開的幾塊圖案會接成一片', () => {
    const two = (x, y) => square(8, 25, 18, 35)(x, y) || square(42, 25, 52, 35)(x, y);
    const r = diecutOutline(mask(60, 60, two), 60, 60, { margin: 3 });
    assert.ok(inside(r.outline, 13, 30) && inside(r.outline, 47, 30), '回傳的只有一條外形，兩塊都在裡面就是接起來了');
});

test('圖案中間的洞不挖掉（壓克力是整片的）', () => {
    const ring = (x, y) => circle(30, 30, 20)(x, y) && !circle(30, 30, 12)(x, y);
    const r = diecutOutline(mask(60, 60, ring), 60, 60, { margin: 2 });
    assert.ok(inside(r.outline, 30, 30));
});

test('吊孔在圖案上方，孔在壓克力上而且不打到圖案', () => {
    const r = diecutOutline(mask(80, 80, square(25, 30, 55, 60)), 80, 80, { margin: 4, tab: 8 });
    assert.ok(r.hole.r >= 2);
    assert.ok(r.hole.y + r.hole.r <= 30, '孔的下緣在圖案上面');
    assert.ok(inside(r.outline, r.hole.x, r.hole.y - r.hole.r - 1), '孔的上面還有壓克力');
    near(r.hole.x, 40, 3);
});

test('立牌的下緣切成平的', () => {
    const r = diecutOutline(mask(80, 80, circle(40, 35, 20)), 80, 80, { margin: 3, foot: 6 });
    const b = bounds(r.outline), bottom = r.outline.filter(p => p[1] > b.y1 - 0.8);
    const span = bounds(bottom);
    assert.ok(span.x1 - span.x0 >= 16, `平底寬度 ${span.x1 - span.x0}`);
});

test('圖案貼到畫面邊緣，外形仍然往外留邊', () => {
    const r = diecutOutline(mask(40, 40, square(0, 10, 20, 30)), 40, 40, { margin: 4 });
    near(bounds(r.outline).x0, -4);
});

test('沒有任何圖案回 null', () => {
    assert.equal(diecutOutline(new Uint8Array(100), 10, 10, { margin: 3 }), null);
});

test('外形的點數有限，不會一格一點', () => {
    const r = diecutOutline(mask(240, 240, circle(120, 120, 100)), 240, 240, { margin: 6 });
    assert.ok(r.outline.length > 12 && r.outline.length < 400, String(r.outline.length));
});
