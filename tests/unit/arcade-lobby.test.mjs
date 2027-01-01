// 街機廳大廳：機台清單、今日挑戰要開哪一台
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DAILY_GAMES, nextDaily, lobbyHtml } from '../../js/apps/arcade/lobby.js';

const GAMES = [
    { id: 'gacha', name: '抽卡模擬' },
    { id: 'gomoku', name: '五子棋' },
    { id: 'g2048', name: '2048', store: '2048', total: 10 },
    { id: 'memory', name: '翻牌配對', store: 'memory', total: 27 }
];

test('今日挑戰清單就是真的有每日挑戰的那幾個遊戲', () => {
    const dir = new URL('../../js/apps/arcade/games/', import.meta.url);
    const has = ['bulls', 'g2048', 'gomoku', 'lights', 'memory', 'mines', 'slide', 'snake', 'sudoku']
        .filter(id => readFileSync(new URL(id + '.js', dir), 'utf8').includes('completeDaily('));
    assert.deepEqual([...DAILY_GAMES].sort(), has.sort());
});

test('今日挑戰：開第一個今天還沒做的；全做完回 null', () => {
    assert.equal(nextDaily({}), DAILY_GAMES[0]);
    assert.equal(nextDaily({ [DAILY_GAMES[0]]: true }), DAILY_GAMES[1]);
    assert.equal(nextDaily(Object.fromEntries(DAILY_GAMES.map(id => [id, true]))), null);
});

test('大廳：每個遊戲一台機台（抽卡是祈願機），星數照進度，沒關卡的不寫星數', () => {
    const html = lobbyHtml({ games: GAMES, stars: { memory: 5 }, total: 5, all: 111, gems: 1234, done: {}, last: 'memory' });
    for (const g of GAMES) assert.equal(html.split(`data-game="${g.id}"`).length - 1, 1, g.id);
    assert.match(html, /祈願機/);
    assert.match(html, /★ 5 \/ 81/);
    assert.match(html, /★ 0 \/ 30/);
    assert.match(html, /★ 5 \/ 111/);
    assert.match(html, /1234/);
    assert.ok(!/data-game="gomoku"[^]*?★[^]*?data-game="g2048"/.test(html), '五子棋沒有關卡星數');
    assert.match(html, /ar-last" data-game="memory"/);
    // 機台照順序一台一台出現；今日挑戰還有沒做的才有流光
    assert.deepEqual([...html.matchAll(/--i:(\d+)/g)].map(m => m[1]), ['0', '1', '2']);
    assert.match(html, /ar-dock-main fx-beam/);
    const allDone = Object.fromEntries(DAILY_GAMES.map(id => [id, true]));
    assert.ok(!lobbyHtml({ games: GAMES, stars: {}, total: 0, all: 0, gems: 0, done: allDone }).includes('fx-beam'));
});
