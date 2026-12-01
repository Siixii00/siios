import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FREE_DAILY_CAP, freeLeft, useFree } from '../../js/core/wallet-limits.js';

test('沒有紀錄時，今天有完整額度', () => {
    assert.equal(freeLeft(null, '2026-12-1'), FREE_DAILY_CAP);
    assert.equal(freeLeft({ day: '2026-11-30', used: 300 }, '2026-12-1'), FREE_DAILY_CAP);
});

test('額度夠就扣掉，累計不能超過每日上限', () => {
    let r = useFree(null, 200, '2026-12-1');
    assert.equal(r.ok, true);
    assert.deepEqual(r.state, { day: '2026-12-1', used: 200 });
    r = useFree(r.state, 100, '2026-12-1');
    assert.equal(r.ok, true);
    assert.equal(r.left, 0);
    r = useFree(r.state, 1, '2026-12-1');
    assert.equal(r.ok, false);
    assert.equal(r.left, 0);
});

test('額度不夠時狀態不變，換一天重新計算', () => {
    const s = { day: '2026-12-1', used: 250 };
    const r = useFree(s, 100, '2026-12-1');
    assert.equal(r.ok, false);
    assert.equal(r.left, 50);
    assert.equal(r.state, s);
    assert.equal(useFree(s, 300, '2026-12-2').ok, true);
});
