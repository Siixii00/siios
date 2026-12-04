import test from 'node:test';
import assert from 'node:assert/strict';
import { recordPath, shapesOf, boundsOf } from '../../js/apps/guzi-guide/outline.js';
import { outlineOf } from '../../js/apps/guzi-guide/canvas-render.js';
import { KINDS } from '../../js/apps/guzi-guide/data.js';
import { aspectOf } from '../../js/apps/guzi-guide/design.js';
import { formOf, hasForm, formKinds, MATERIALS } from '../../js/apps/guzi-guide/form3d.js';

const record = fn => { const r = recordPath(); fn(r.ctx); return r.polygons(); };
const near = (a, b, eps = 0.5) => assert.ok(Math.abs(a - b) <= eps, `${a} 應該接近 ${b}`);
const area = pts => Math.abs(pts.reduce((s, [x0, y0], i) => { const [x1, y1] = pts[(i + 1) % pts.length]; return s + x0 * y1 - x1 * y0; }, 0) / 2);

test('圓：一條封閉路徑，每個點都在半徑上，面積接近 πr²', () => {
    const [p] = record(c => { c.beginPath(); c.arc(100, 80, 50, 0, Math.PI * 2); });
    p.forEach(([x, y]) => near(Math.hypot(x - 100, y - 80), 50, 0.01));
    near(area(p), Math.PI * 2500, 40);
});

test('圓角矩形（arcTo）：外框就是矩形，四個角被切圓', () => {
    const [p] = record(c => {
        c.beginPath(); c.moveTo(30, 10); c.arcTo(110, 10, 110, 70, 20); c.arcTo(110, 70, 10, 70, 20); c.arcTo(10, 70, 10, 10, 20); c.arcTo(10, 10, 110, 10, 20); c.closePath();
    });
    const b = boundsOf(p);
    near(b.x0, 10, 0.01); near(b.x1, 110, 0.01); near(b.y0, 10, 0.01); near(b.y1, 70, 0.01);
    near(area(p), 100 * 60 - 4 * 400 * (1 - Math.PI / 4), 6); // 矩形減四個角的缺口（弧用線段近似，會再小一點點）
    assert.ok(p.every(([x, y]) => !(x < 11 && y < 11)), '左上角被切掉了');
});

test('曲線：貝茲與二次曲線有取樣，起點終點對', () => {
    const [p] = record(c => { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(0, 50, 100, 50, 100, 0); c.quadraticCurveTo(50, -40, 0, 0); c.closePath(); });
    assert.ok(p.length > 20);
    assert.deepEqual(p[0], [0, 0]);
    near(boundsOf(p).x1, 100, 0.01);
});

test('closePath 之後再畫是新的一條；少於三個點的不算；重複的點只留一個', () => {
    const polys = record(c => {
        c.beginPath(); c.rect(0, 0, 10, 10); c.moveTo(20, 20); c.lineTo(30, 20); c.moveTo(40, 40); c.lineTo(40, 40); c.lineTo(50, 40); c.lineTo(50, 50); c.closePath();
    });
    assert.equal(polys.length, 2);
    assert.equal(polys[1].length, 3);
});

test('其他畫圖指令（fill、clip、漸層、屬性）都當沒事，不會丟錯', () => {
    assert.doesNotThrow(() => record(c => {
        c.save(); c.createLinearGradient(0, 0, 1, 1).addColorStop(0, '#fff'); c.fillStyle = '#fff'; c.beginPath(); c.rect(0, 0, 5, 5); c.fill('evenodd'); c.clip(); c.restore();
    }));
});

test('洞：被包在裡面的路徑歸給外框，同方向也一樣（evenodd）', () => {
    const [shape] = shapesOf(record(c => { c.beginPath(); c.rect(0, 0, 100, 100); c.moveTo(60, 50); c.arc(50, 50, 10, 0, Math.PI * 2, true); }));
    assert.equal(shapesOf(record(c => { c.beginPath(); c.rect(0, 0, 100, 100); c.rect(20, 20, 10, 10); })).length, 1);
    assert.equal(shape.holes.length, 1);
    near(area(shape.holes[0]), Math.PI * 100, 5);
});

test('兩個分開的外形各自是一個 shape；裡面再包一個外框（島）也算外框', () => {
    const two = shapesOf(record(c => { c.beginPath(); c.rect(0, 0, 10, 10); c.rect(50, 0, 10, 10); }));
    assert.equal(two.length, 2);
    const island = shapesOf(record(c => { c.beginPath(); c.rect(0, 0, 100, 100); c.rect(10, 10, 80, 80); c.rect(30, 30, 20, 20); }));
    assert.equal(island.length, 2);
    assert.equal(island.find(s => s.holes.length).holes.length, 1);
});

test('每一種商品都有可以擠出的外形：整件與印刷範圍都有、在畫布裡、面積夠大', () => {
    for (const kind of Object.keys(KINDS)) {
        const W = 400, H = Math.round(400 / aspectOf(kind));
        for (const which of ['outer', 'art']) {
            const shapes = outlineOf(kind, W, H, which);
            assert.ok(shapes.length >= 1, `${kind}.${which} 沒有外形`);
            const main = shapes.reduce((a, b) => (area(b.outline) > area(a.outline) ? b : a));
            const b = boundsOf(main.outline);
            assert.ok(b.x0 >= -1 && b.y0 >= -1 && b.x1 <= W + 1 && b.y1 <= H + 1, `${kind}.${which} 跑出畫布`);
            assert.ok(area(main.outline) > W * H * 0.02, `${kind}.${which} 面積太小`);
        }
    }
});

test('洞要真的是洞：外形裡的洞完全在外框裡（掛件的孔）', () => {
    for (const kind of ['keychain', 'charm_heart', 'charm_star', 'charm_round']) {
        const [s] = outlineOf(kind, 400, Math.round(400 / aspectOf(kind)));
        assert.ok(s.holes.length >= 1, `${kind} 應該有吊孔`);
        const b = boundsOf(s.outline);
        for (const h of s.holes) { const hb = boundsOf(h); assert.ok(hb.x0 > b.x0 && hb.x1 < b.x1 && hb.y0 > b.y0 && hb.y1 < b.y1, kind); }
    }
});

test('3D 外形表：每一種商品都有登記，也沒有登記到不存在的種類；材質與厚度合理', () => {
    for (const kind of Object.keys(KINDS)) assert.ok(hasForm(kind), `${kind} 沒有 3D 外形`);
    for (const kind of formKinds()) assert.ok(KINDS[kind], `${kind} 不是商品種類`);
    for (const kind of Object.keys(KINDS)) {
        const f = formOf(kind);
        assert.ok(['plate', 'cylinder', 'solid'].includes(f.type), kind);
        if (f.type === 'solid') continue; // 立體實物不用材質表，部位與顏色在 guzi-solid.test.mjs 檢查
        assert.ok(MATERIALS[f.material], `${kind} 的材質 ${f.material} 不存在`);
        if (f.type === 'plate') assert.ok(f.depth > 0 && f.depth <= 0.3, `${kind} 厚度`);
        else assert.ok(/^#[0-9a-f]{6}$/i.test(f.wrap), `${kind} 的 wrap 顏色`);
    }
    assert.equal(formOf('不存在').type, 'plate');
});

test('立牌與燈牌有底座，杯子與瓶子是圓柱', () => {
    assert.equal(formOf('standee').base, 'disc');
    assert.equal(formOf('lightstand').base, 'box');
    for (const k of ['mug', 'tumbler', 'candle']) assert.equal(formOf(k).type, 'cylinder');
});
