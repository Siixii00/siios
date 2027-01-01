// 五子棋：判勝負、電腦怎麼下、角色回話的提示詞（純函式）。自由規則：沒有禁手，五個以上連成線就贏
export const SIZE = 13; // 13 路：手機上每格還點得準
const LINES = [[1, 0], [0, 1], [1, 1], [1, -1]];

export const emptyBoard = () => new Array(SIZE * SIZE).fill(0); // 0 空、1 使用者、2 角色

const index = (x, y) => (x >= 0 && x < SIZE && y >= 0 && y < SIZE ? y * SIZE + x : -1);

export function winLine(board, move) {
    const who = board[move], x = move % SIZE, y = Math.floor(move / SIZE);
    if (!who) return null;
    for (const [dx, dy] of LINES) {
        const line = [move];
        for (const s of [1, -1]) {
            for (let k = 1; board[index(x + dx * k * s, y + dy * k * s)] === who; k++) line.push(index(x + dx * k * s, y + dy * k * s));
        }
        if (line.length >= 5) return line;
    }
    return null;
}

export const isFull = board => board.every(v => v !== 0);

// 假設 who 下在 move：在這個方向上，含這一格、沒有對手棋子的每個五格區間各有幾顆自己的棋
function windows(board, move, who, [dx, dy]) {
    const x = move % SIZE, y = Math.floor(move / SIZE), out = [];
    for (let start = -4; start <= 0; start++) {
        let count = 0, k = 0;
        for (; k < 5; k++) {
            const i = index(x + dx * (start + k), y + dy * (start + k));
            if (i < 0 || (board[i] && board[i] !== who)) break;
            if (i === move || board[i] === who) count++;
        }
        if (k === 5) out.push(count);
    }
    return out;
}

const WEIGHT = [0, 1, 20, 300, 5000, 1e7];
const value = (board, move, who) => LINES.reduce((sum, d) => sum + windows(board, move, who, d).reduce((a, n) => a + WEIGHT[n], 0), 0);
const makesFive = (board, move, who) => LINES.some(d => windows(board, move, who, d).includes(5));

// 只考慮旁邊兩格內有棋子的空格
function candidates(board) {
    const out = [];
    for (let i = 0; i < board.length; i++) {
        if (board[i]) continue;
        const x = i % SIZE, y = Math.floor(i / SIZE);
        let near = false;
        for (let dx = -2; dx <= 2 && !near; dx++) {
            for (let dy = -2; dy <= 2; dy++) if (board[index(x + dx, y + dy)]) { near = true; break; }
        }
        if (near) out.push(i);
    }
    return out.length ? out : [index(SIZE >> 1, SIZE >> 1)];
}

// level：'hard' 下分數最高的；'easy'（讓你一點）在前幾名裡隨便挑，也不太防你，但快輸快贏還是看得到
export function aiMove(board, who, level = 'hard', random = Math.random) {
    const foe = 3 - who, cells = candidates(board);
    const win = cells.find(i => makesFive(board, i, who)) ?? cells.find(i => makesFive(board, i, foe));
    if (win !== undefined) return win;
    const defence = level === 'easy' ? 0.3 : 1;
    const ranked = cells.map(i => [i, value(board, i, who) * 1.1 + value(board, i, foe) * defence]).sort((a, b) => b[1] - a[1]);
    return level === 'easy' ? ranked[Math.floor(random() * Math.min(5, ranked.length))][0] : ranked[0][0];
}

// 剛下的這一手有沒有造成威脅：'four'（下一手能連五）、'three'（活三，下一手能變成兩頭空的四）
export function threatOf(board, move) {
    const who = board[move], x = move % SIZE, y = Math.floor(move / SIZE);
    if (LINES.some(d => windows(board, move, who, d).includes(4))) return 'four';
    const open = LINES.some(([dx, dy]) => [-4, -3, -2, -1, 1, 2, 3, 4].some(k => {
        const e = index(x + dx * k, y + dy * k);
        if (e < 0 || board[e]) return false;
        const next = board.slice();
        next[e] = who;
        return windows(next, move, who, [dx, dy]).filter(n => n === 4).length >= 2;
    }));
    return open ? 'three' : null;
}

const EVENTS = {
    start: '棋局剛開始，對方執黑先下。',
    userThree: '對方剛下出一個活三，你得擋。',
    userFour: '對方剛下出四連，再一子就贏了。',
    aiThree: '你剛下出一個活三。',
    aiFour: '你剛下出四連，就差一子。',
    userWin: '對方連成五子，這盤你輸了。',
    aiWin: '你連成五子，這盤你贏了。',
    draw: '棋盤下滿了，這盤和局。'
};

export function talkMessages({ systemPrompt, userName = '', event }) {
    return [
        { role: 'system', content: `${systemPrompt}\n\n你正在和${userName || '對方'}面對面下五子棋。照你的個性和口氣說一句話（40 字內），像當場脫口而出；不寫旁白、不加引號、不解釋規則。` },
        { role: 'user', content: `（棋局狀況：${userName ? `對方是${userName}。` : ''}${EVENTS[event]}）` }
    ];
}
