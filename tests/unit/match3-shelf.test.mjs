// 消消樂選關：糖果櫃（每層 5 罐）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shelfHtml } from '../../js/apps/match-3/shelf.js';

const count = (s, re) => [...s.matchAll(re)].length;

test('30 罐分 6 層；沒解鎖的按不下去', () => {
    const out = shelfHtml({ unlocked: 3, stars: { 1: 3, 2: 1 } }, 30);
    assert.equal(count(out, /class="m3-shelf"/g), 6);
    assert.equal(count(out, /class="m3-jar[^"]*"/g), 30);
    assert.equal(count(out, /data-lv="\d+"[^>]* disabled/g), 27);
    assert.equal(count(out, /class="m3-jar done"/g), 2);
    assert.match(out, /class="m3-jar now" data-lv="3"/);
    assert.match(out, /★★☆|★☆☆/);
});

test('底下的大鍵直接開目前這一關；星數總計在抬頭', () => {
    const out = shelfHtml({ unlocked: 3, stars: { 1: 3, 2: 1 } }, 30);
    assert.match(out, /class="gx-key main fx-beam" data-lv="3">開始第 3 關</);
    assert.match(out, /★ 4 \/ 90/);
});
