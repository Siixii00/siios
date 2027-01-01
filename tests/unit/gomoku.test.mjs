import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, emptyBoard, winLine, isFull, aiMove, threatOf, talkMessages } from '../../js/apps/arcade/games/gomoku-core.js';

const at = (x, y) => y * SIZE + x;
const put = (cells, who, board = emptyBoard()) => { for (const [x, y] of cells) board[at(x, y)] = who; return board; };
const row = (x, y, n) => Array.from({ length: n }, (_, i) => [x + i, y]);

test('五連才算贏，四個還不算；斜的也算', () => {
    assert.equal(winLine(put(row(2, 3, 4), 1), at(5, 3)), null);
    assert.equal(winLine(put(row(2, 3, 5), 1), at(4, 3)).length, 5);
    assert.equal(winLine(put([[1, 5], [2, 4], [3, 3], [4, 2], [5, 1]], 2), at(3, 3)).length, 5);
});

test('不會跨行接起來', () => {
    const board = put([[SIZE - 2, 0], [SIZE - 1, 0], [0, 1], [1, 1], [2, 1]], 1);
    assert.equal(winLine(board, at(0, 1)), null);
});

test('滿盤判定', () => {
    assert.equal(isFull(emptyBoard()), false);
    assert.equal(isFull(emptyBoard().map(() => 1)), true);
});

test('空盤下正中間', () => {
    assert.equal(aiMove(emptyBoard(), 2), at(6, 6));
});

for (const level of ['easy', 'hard']) {
    test(`${level}：能贏就贏，就算對手也快贏了`, () => {
        const board = put(row(0, 0, 4), 1, put(row(3, 8, 4), 2));
        assert.ok([at(2, 8), at(7, 8)].includes(aiMove(board, 2, level, () => 0.99)));
    });
    test(`${level}：對手四連一定擋`, () => {
        assert.equal(aiMove(put(row(0, 0, 4), 1), 2, level, () => 0.99), at(4, 0));
    });
}

test('認真下會擋活三', () => {
    const move = aiMove(put(row(4, 5, 3), 1), 2, 'hard');
    assert.ok([at(3, 5), at(7, 5)].includes(move), String(move));
});

test('只下空格', () => {
    let board = emptyBoard();
    for (let i = 0, who = 1; i < SIZE * SIZE; i++, who = 3 - who) {
        const move = aiMove(board, who, i % 2 ? 'easy' : 'hard', () => 0.5);
        assert.equal(board[move], 0);
        board[move] = who;
        if (winLine(board, move)) break;
    }
});

test('威脅：活三與四叫得出來，兩邊被堵住的不算', () => {
    assert.equal(threatOf(put(row(4, 5, 3), 1), at(5, 5)), 'three');
    assert.equal(threatOf(put(row(4, 5, 4), 1), at(5, 5)), 'four');
    assert.equal(threatOf(put([[3, 5], [7, 5]], 2, put(row(4, 5, 3), 1)), at(5, 5)), null);
    assert.equal(threatOf(put(row(4, 5, 2), 1), at(5, 5)), null);
});

test('角色回話的提示詞帶人設和局面', () => {
    const [system, user] = talkMessages({ systemPrompt: '你是小夜', userName: '阿星', event: 'userThree' });
    assert.match(system.content, /你是小夜/);
    assert.match(user.content, /阿星/);
    assert.match(user.content, /活三/);
});
