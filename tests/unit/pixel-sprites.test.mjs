// 打工／消消樂／農場共用的像素小圖：每張 10×10 用字母畫，輸出時自動補一圈深色外框
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PALETTE, SPRITES, FRUIT_SPRITES, outlined, pixelSvg, pixelImg } from '../../js/core/pixel-sprites.js';
import { FRUITS } from '../../js/apps/match-3/engine.js';

test('每張圖都是 10×10、只用調色盤裡的字母，調色盤最多 16 色', () => {
    assert.ok(Object.keys(PALETTE).length <= 16);
    for (const [name, rows] of Object.entries(SPRITES)) {
        assert.equal(rows.length, 10, name);
        for (const row of rows) {
            assert.equal(row.length, 10, `${name}: ${row}`);
            for (const c of row) assert.ok(c === '.' || c in PALETTE, `${name} 沒有這個顏色：${c}`);
        }
    }
});

test('外框：有顏色的點四周都不會直接碰到透明', () => {
    for (const [name, rows] of Object.entries(SPRITES)) {
        const grid = outlined(rows);
        assert.equal(grid.length, 12, name);
        grid.forEach((row, y) => [...row].forEach((c, x) => {
            if (c === '.' || c === 'k') return;
            for (const n of [grid[y - 1]?.[x], grid[y + 1]?.[x], row[x - 1], row[x + 1]]) assert.ok(n && n !== '.', `${name} (${x},${y}) 露出邊緣`);
        }));
    }
});

test('SVG：12×12、硬邊；<img> 用 data URL，不擋無障礙標籤', () => {
    assert.match(pixelSvg('apple'), /viewBox="0 0 12 12"[^>]*shape-rendering="crispEdges"/);
    assert.match(pixelImg('apple', 'px-x'), /^<img class="px px-x" src="data:image\/svg\+xml,[^"]+" alt="" draggable="false">$/);
});

test('消消樂每種水果都有一張圖', () => {
    assert.equal(FRUIT_SPRITES.length, FRUITS.length);
    for (const name of FRUIT_SPRITES) assert.ok(SPRITES[name], name);
});
