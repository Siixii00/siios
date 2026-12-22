import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HISTORY_KEEP, recentHistory } from '../../js/apps/arcade/gacha-rates.js';

// 抽卡紀錄是「新的推在最後面」；存檔要留下最新的，不是最舊的
const pulls = n => Array.from({ length: n }, (_, i) => ({ name: 'p' + (i + 1), rarity: 3 }));

test('recentHistory：超過上限時留最新的，丟掉最舊的', () => {
    const kept = recentHistory(pulls(HISTORY_KEEP + 10));
    assert.equal(kept.length, HISTORY_KEEP);
    assert.equal(kept[kept.length - 1].name, 'p' + (HISTORY_KEEP + 10), '剛抽到的那一筆還在');
    assert.equal(kept[0].name, 'p11', '最舊的 10 筆被丟掉');
});

test('recentHistory：沒超過上限就原樣保留，順序不變', () => {
    const h = pulls(7);
    assert.deepEqual(recentHistory(h), h);
    assert.deepEqual(recentHistory([]), []);
});

test('recentHistory：不改動傳進來的陣列（遊戲進行中還要繼續往後推）', () => {
    const h = pulls(HISTORY_KEEP + 5);
    recentHistory(h);
    assert.equal(h.length, HISTORY_KEEP + 5);
});

test('存檔真的用 recentHistory，而且保留的數量夠祈願紀錄頁（最近 40 筆）顯示', () => {
    const index = readFileSync(new URL('../../js/apps/arcade/index.js', import.meta.url), 'utf8');
    assert.ok(/history:\s*recentHistory\(gachaState\.history\)/.test(index));
    assert.ok(HISTORY_KEEP >= 40);
});
