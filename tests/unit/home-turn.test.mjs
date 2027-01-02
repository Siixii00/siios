import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ART, COLS, ROWS, footprint, turn, snap, canPlace, autoPlace, normalize, itemAt } from '../../js/apps/home/room.js';
import { furnitureParts, roomSpec } from '../../js/apps/home/room3d.js';
import { sanitizeRoom } from '../../js/apps/home/house.js';
import { boundsOf } from '../../js/core/props3d.js';

test('家具轉向：轉 90 度後佔的格子長寬對調', () => {
    assert.deepEqual(footprint('desk2', 0), { w: 3, h: 1 });
    assert.deepEqual(footprint('desk2', 1), { w: 1, h: 3 });
    assert.deepEqual(footprint('desk2', 2), { w: 3, h: 1 });
    assert.deepEqual(footprint('desk2', 3), { w: 1, h: 3 });
    const placed = { bed: 'bed2' }, pos = { bed: { x: 0, y: 0, dir: 1 } };
    assert.equal(itemAt(placed, pos, 0, 1), 'bed');
    assert.equal(itemAt(placed, pos, 1, 0), null);
    assert.deepEqual(snap('desk2', 6, 5, 1), { x: 6, y: ROWS - 3 });
});

test('turn：沒有東西擋就原地轉，轉四次回到原來的樣子', () => {
    const placed = { bed: 'bed2' }, pos = { bed: { x: 2, y: 1 } };
    const seen = [];
    for (let i = 0; i < 4; i++) { pos.bed = turn(placed, pos, 'bed'); seen.push(pos.bed); }
    assert.deepEqual(seen, [{ x: 2, y: 1, dir: 1 }, { x: 2, y: 1, dir: 2 }, { x: 2, y: 1, dir: 3 }, { x: 2, y: 1 }]);
});

test('turn：靠邊或旁邊有東西時，挪到最近放得下的地方，不超出房間也不疊在一起', () => {
    const bottom = turn({ desk: 'desk2' }, { desk: { x: 0, y: ROWS - 1 } }, 'desk');
    assert.deepEqual(bottom, { x: 0, y: ROWS - 3, dir: 1 });
    const placed = { bed: 'bed2', tv: 'tv1', desk: 'desk1' }, pos = { bed: { x: 2, y: 2 }, tv: { x: 2, y: 3 }, desk: { x: 0, y: 0 } };
    const to = turn(placed, pos, 'bed');
    assert.equal(to.dir, 1);
    assert.ok(canPlace(placed, pos, 'bed', to.x, to.y, to.dir), JSON.stringify(to));
    assert.ok(Math.abs(to.x - 2) + Math.abs(to.y - 2) <= 2, '不要跑太遠：' + JSON.stringify(to));
});

test('存檔：方向留得住，怪值丟掉；換家具、重排位置時不會疊到直的家具', () => {
    assert.deepEqual(sanitizeRoom({ placed: { bed: 'bed2' }, pos: { bed: { x: 2, y: 1, dir: 3 } } }, 'mine').pos.bed, { x: 2, y: 1, dir: 3 });
    for (const dir of [0, 4, -1, 1.5, '1', null]) assert.deepEqual(normalize({ bed: 'bed2' }, { bed: { x: 2, y: 1, dir } }).bed, { x: 2, y: 1 }, String(dir));
    const placed = { bed: 'bed2', tv: 'tv1' };
    assert.deepEqual(autoPlace(placed, { bed: { x: 0, y: 0, dir: 1 } }, 'tv'), { x: 1, y: 0 });
    assert.deepEqual(autoPlace(placed, { bed: { x: 5, y: 5, dir: 1 }, tv: { x: 0, y: 0 } }, 'bed'), { x: 1, y: 0, dir: 1 }, '自己原本的方向要留著');
});

test('立體房間：每件家具四個方向都待在自己佔的格子裡', () => {
    for (const id of Object.keys(ART)) for (const dir of [0, 1, 2, 3]) {
        const spec = roomSpec({ placed: { x: id }, pos: { x: { x: 0, y: 0, dir } } }, '#fff').items[0], fp = footprint(id, dir);
        assert.equal(spec.parts.length, furnitureParts(id).length);
        for (const q of spec.parts) {
            const b = boundsOf(q), where = `${id} 方向 ${dir} ${JSON.stringify(q)}`;
            assert.ok(b.min[0] >= -0.02 && b.max[0] <= fp.w + 0.02 && b.min[2] >= -0.02 && b.max[2] <= fp.h + 0.02, where);
        }
        assert.deepEqual([spec.w, spec.d], [fp.w, fp.h]);
    }
});

test('立體房間：順時針轉，床頭從左邊到後面、右邊、前面', () => {
    // 床頭板是最薄的那塊深色板子
    const head = dir => {
        const q = roomSpec({ placed: { bed: 'bed2' }, pos: { bed: { x: 0, y: 0, dir } } }, '#fff').items[0].parts[3];
        return [q.p[0], q.p[2]].map(n => Math.round(n * 100) / 100);
    };
    assert.deepEqual(head(0), [0.07, 0.5]);
    assert.deepEqual(head(1), [0.5, 0.07]);
    assert.deepEqual(head(2), [1.93, 0.5]);
    assert.deepEqual(head(3), [0.5, 1.93]);
});
