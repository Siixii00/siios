// 打工／消消樂／農場共用的像素小圖。每張 10×10 用字母畫（. 是透明），
// 輸出時補一圈深色外框成 12×12；用整數倍放大（24、36px）就是銳利的像素。純函式，不碰 DOM。

export const PALETTE = {
    k: '#2b1b17', w: '#ffffff', r: '#e8453c', R: '#a92d36', y: '#ffd23f', Y: '#d28f1c', g: '#7ccf4c', G: '#3c8a36',
    p: '#a678ec', P: '#6842b4', o: '#ff9a2e', b: '#a9713f', B: '#6f4426', t: '#eccb92', s: '#9fd6ff', S: '#4a90cc'
};

export const SPRITES = {
    apple: ['.....Bgg..', '.....B....', '..rrrBrrr.', '.rwwrrrrrr', '.rwrrrrrrR', '.rrrrrrrrR', '.rrrrrrrRR', '..rrrrrRR.', '..rrrrrRR.', '...RR.RR..'],
    banana: ['........B.', '.......yB.', '.......yy.', '.......yyy', '......wyyY', '.....wyyyY', 'yy..wyyyY.', 'yyyyyyyYY.', '.yyyyyYY..', '..YYYYY...'],
    grape: ['....Bgg...', '....B.....', '.ppppppp..', 'pwpppwppP.', 'ppPppPppP.', '.pwpppwpP.', '..PppPppP.', '..pwppPP..', '...pppP...', '....PP....'],
    strawberry: ['...ggg....', '.ggggggg..', '..rgGgrr..', '.rwrrrrrr.', 'rrryrryrrR', 'rrrrrrrrrR', '.ryrryrrR.', '..rrrrrRR.', '...ryrRR..', '....RR....'],
    orange: ['.....gg...', '....Bg....', '..ooooo...', '.owwooooo.', 'owooooooY.', 'ooooooooY.', 'ooooooooY.', 'ooooooYYY.', '.ooooYYY..', '..YYYYY...'],
    pear: ['.....Bg...', '.....B....', '....ggg...', '...gwggg..', '...gwggg..', '..gwggggg.', '.gwggggggG', '.ggggggggG', '.gggggggGG', '..GGGGGG..'],
    seed: ['...tttt...', '....bb....', '...tttt...', '..tttttt..', '.twttttttb', '.tttggtttb', '.ttgGggttb', '.tttGtttbb', '.ttttttbbb', '..bbbbbbb.'],
    can: ['..........', '...SSSS...', '..S....S..', 's.S....S..', 'ssssssssS.', '.sswsssSSS', '..swsssS.S', '..sssssSSS', '..sssssS..', '..SSSSSS..'],
    fert: ['..bbbbbb..', '...bbbb...', '..bbbbbb..', '.tttttttb.', '.tttgttbb.', '.ttggGtbb.', '.tggGGtbb.', '.ttGtttbb.', '.tttttbbb.', '..bbbbbb..'],
    basket: ['....BB....', '..BB..BB..', '.B......B.', '.B..rr.oB.', '..rrrrgooo', 'bbbbbbbbbb', 'btbtbtbtbb', '.tbtbtbtb.', '.btbtbtbb.', '..BBBBBB..'],
    crate: ['..........', 'bbbbbbbbbb', 'bttttttttb', 'bbbbbbbbbb', 'btBttttBtb', 'bttBttBttb', 'btttBBtttb', 'bttBttBttb', 'btBttttBtb', 'bbbbbbbbbb'],
    note: ['....yy....', '.bbyyyybb.', '.bwwwwwwb.', '.bwSSSSwb.', '.bwwwwwwb.', '.bwSSSwwb.', '.bwwwwwwb.', '.bwSSSSwb.', '.bwwwwwwb.', '.bbbbbbbb.'],
    paw: ['..........', '..bb..bb..', '..bb..bb..', 'bb......bb', 'bb......bb', '...bbbb...', '..bbbbbb..', '.bbbbbbbb.', '.bbbbbbbb.', '..bb..bb..'],
    book: ['..........', '.rr....rr.', 'rwwr..rwwr', 'rwSwwwwSwr', 'rwwwwBwwwr', 'rwSwwBwSwr', 'rwwwwBwwwr', 'rwwwwBwwwr', 'rrrrrBrrrr', '..........'],
    megaphone: ['.........r', '.......rrr', '.....rrwrr', 'bbrrrwwwrr', 'bbwwwwwwrr', 'bbrrrwwwrr', '.BB..rrwrr', '.BB....rrr', '.BBB.....r', '..........'],
    cup: ['..........', '..........', 'wBBBBBBw..', 'wwwwwwwwww', 'wwrrrrww.w', 'wwrrrrww.w', 'wwwwwwwwww', '.wwwwww...', '..wwww....', '.bbbbbbbb.'],
    books: ['..........', '..gggggg..', '..gwwwwG..', '..gggggg..', 'SSSSSSSS..', 'SwwwwwwS..', 'SSSSSSSS..', '.rrrrrrrrr', '.rwwwwwwwr', '.rrrrrrrrr']
};

// 順序對著 match-3 的 FRUITS：🍎🍌🍇🍓🍊🍐
export const FRUIT_SPRITES = ['apple', 'banana', 'grape', 'strawberry', 'orange', 'pear'];

// 補一圈深色外框：透明格只要上下左右有顏色就塗深色
export function outlined(rows) {
    const blank = '.'.repeat(rows[0].length + 2);
    const grid = [blank, ...rows.map(r => `.${r}.`), blank];
    const filled = (x, y) => grid[y]?.[x] && grid[y][x] !== '.';
    return grid.map((row, y) => [...row].map((c, x) => c === '.' && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) ? 'k' : c).join(''));
}

const cache = new Map();
export function pixelSvg(name) {
    if (!cache.has(name)) {
        const byColor = new Map(), grid = outlined(SPRITES[name]);
        grid.forEach((row, y) => {
            for (let x = 0; x < row.length;) {
                const c = row[x];
                let e = x + 1;
                while (row[e] === c) e++;
                if (c !== '.') byColor.set(c, (byColor.get(c) || '') + `M${x} ${y}h${e - x}v1h-${e - x}z`);
                x = e;
            }
        });
        const paths = [...byColor].map(([c, d]) => `<path fill="${PALETTE[c]}" d="${d}"/>`).join('');
        cache.set(name, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${grid[0].length} ${grid.length}" shape-rendering="crispEdges">${paths}</svg>`);
    }
    return cache.get(name);
}

export const pixelImg = (name, cls = '') => `<img class="px${cls ? ' ' + cls : ''}" src="data:image/svg+xml,${encodeURIComponent(pixelSvg(name))}" alt="" draggable="false">`;
