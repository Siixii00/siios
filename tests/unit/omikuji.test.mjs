// 抽籤：籤的內容、重抽、存檔整理、版面與飄落動畫（純函式）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    RANKS, LABELS, POEMS, ROW_TEXTS, LUCKY, MAX_SLIPS, toneOf, newSlip, drawNew, redraw, setRank, normalizeDesign,
    SLIP, sheetSize, slipX, slipAt, particle, slideAt, isVertical
} from '../../js/core/omikuji.js';
import { ENTRIES } from '../../js/apps/help/help-data.js';

// 固定的亂數：依序回傳給定的值，用完從頭
const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };

test('內建內容：三種語氣各有籤詩和三欄籤解，籤詩是兩句，沒有重複', () => {
    for (const tone of ['good', 'mild', 'bad']) {
        assert.ok(POEMS[tone].length >= 8, tone);
        for (const poem of POEMS[tone]) {
            assert.equal(poem.length, 2);
            for (const line of poem) assert.equal([...line].length, 7, line);
        }
        assert.equal(ROW_TEXTS[tone].length, LABELS.length);
        for (const pool of ROW_TEXTS[tone]) assert.ok(pool.length >= 6);
    }
    assert.ok(LUCKY.length >= 16);
    const all = [...Object.values(POEMS).flat(2), ...Object.values(ROW_TEXTS).flat(2), ...LUCKY];
    assert.equal(new Set(all).size, all.length);
});

test('吉凶的語氣：七級固定分三種，自己打的看有沒有「吉」「凶」', () => {
    assert.deepEqual(RANKS, ['大吉', '中吉', '小吉', '吉', '末吉', '凶', '大凶']);
    assert.deepEqual(RANKS.map(toneOf), ['good', 'good', 'mild', 'good', 'mild', 'bad', 'bad']);
    assert.equal(toneOf('超吉'), 'good');
    assert.equal(toneOf('半凶'), 'bad');
    assert.equal(toneOf('戀愛'), 'mild');
});

test('新的籤：內容和吉凶的語氣對得上；內建字會經過介面語言轉換，名字和圖是空的', () => {
    const slip = newSlip(seq(0.999), s => '~' + s, 1);
    assert.equal(slip.rank, '大凶'); // 吉凶本身不轉（繁簡同形，籤上就寫漢字）
    assert.deepEqual(slip.poem, POEMS.bad.at(-1).map(s => '~' + s));
    assert.deepEqual(slip.rows.map(r => r.label), LABELS.map(s => '~' + s));
    assert.deepEqual(slip.rows.map(r => r.text), ROW_TEXTS.bad.map(pool => '~' + pool.at(-1)));
    assert.equal(slip.lucky, '~' + LUCKY.at(-1));
    assert.equal(slip.name, '');
    assert.equal(slip.image, '');
    assert.equal(slip.edited, false);
    assert.notEqual(newSlip(seq(0), undefined, 0).accent, slip.accent, '第二支換一個顏色');
});

test('抽一支換吉凶和內容；換籤詩只換內容；兩種都保留名字、顏色和圖', () => {
    const mine = { ...newSlip(seq(0)), name: '小夜', accent: '#112233', paper: '#eeeeee', image: 'data:image/png;base64,AAAA', zoom: 2, edited: true };
    const keep = s => [s.name, s.accent, s.paper, s.image, s.zoom];
    const drawn = drawNew(mine, seq(0.999));
    assert.equal(drawn.rank, '大凶');
    assert.deepEqual(drawn.poem, POEMS.bad.at(-1));
    assert.deepEqual(keep(drawn), keep(mine));
    assert.equal(drawn.edited, false);
    const again = redraw({ ...mine, rank: '吉' }, seq(0.999));
    assert.equal(again.rank, '吉');
    assert.deepEqual(again.poem, POEMS.good.at(-1));
    assert.deepEqual(keep(again), keep(mine));
});

test('改吉凶：沒改過字的籤內容跟著換語氣；改過字的不動他打的字', () => {
    const slip = newSlip(seq(0)); // 大吉
    const bad = setRank(slip, '凶', seq(0));
    assert.deepEqual(bad.poem, POEMS.bad[0]);
    assert.equal(bad.rank, '凶');
    // 同一種語氣不重抽
    assert.deepEqual(setRank(slip, '中吉', seq(0.999)).poem, slip.poem);
    const edited = { ...slip, poem: ['我自己寫的', '第二句'], edited: true };
    assert.deepEqual(setRank(edited, '大凶', seq(0)).poem, ['我自己寫的', '第二句']);
});

test('存檔整理：壞掉的資料變成一支新籤；最多 4 支；超長的字、怪顏色、外部網址、超出範圍的數字都擋掉', () => {
    for (const junk of [undefined, null, 'x', {}, { slips: 'no' }, { slips: [null, 3] }]) {
        const d = normalizeDesign(junk);
        assert.equal(d.slips.length, 1);
        assert.ok(RANKS.includes(d.slips[0].rank));
        assert.match(d.bg.color, /^#[0-9a-f]{6}$/i);
        assert.deepEqual(d.fx, { petals: false, sparkle: false, snow: false, draw: false });
    }
    const d = normalizeDesign({
        slips: Array.from({ length: 9 }, () => ({ name: '名'.repeat(50), rank: '超級無敵大吉', poem: ['詩'.repeat(40)], rows: [{ label: '很長很長的標籤', text: '字'.repeat(60) }], lucky: 5, accent: 'red', paper: 'url(x)', image: 'https://example.com/a.png', zoom: 99, x: -9, y: 'a' })),
        bg: { color: 'javascript:1', image: 'data:text/html;base64,AAAA' }, fx: { petals: 1, sparkle: '', snow: 'y', draw: null }
    });
    assert.equal(d.slips.length, MAX_SLIPS);
    const s = d.slips[0];
    assert.deepEqual([s.name.length, s.rank.length, s.poem.length, s.poem[0].length, s.poem[1]], [12, 4, 2, 16, '']);
    assert.deepEqual([s.rows.length, s.rows[0].label.length, s.rows[0].text.length, s.rows[2].text], [3, 4, 24, '']);
    assert.deepEqual([s.lucky, s.image, s.zoom, s.x, s.y], ['', '', 3, -1, 0]);
    assert.match(s.accent, /^#[0-9a-f]{6}$/i);
    assert.equal(s.paper, '#fbf7ef');
    assert.equal(d.bg.image, '');
    assert.deepEqual(d.fx, { petals: true, sparkle: false, snow: true, draw: false });
});

test('存檔整理：正常的設計原樣讀回來', () => {
    const design = { slips: [{ ...newSlip(seq(0.3)), name: '小夜', image: 'data:image/jpeg;base64,AAAA', zoom: 1.5, x: 0.25, y: -0.5, edited: true }], bg: { color: '#123456', image: 'data:image/webp;base64,BBBB' }, fx: { petals: true, sparkle: true, snow: false, draw: true } };
    assert.deepEqual(normalizeDesign(structuredClone(design)), design);
});

test('版面：支數越多越寬；點畫面的 x 座標找得到是哪一支', () => {
    assert.equal(sheetSize(1).width, SLIP.pad * 2 + SLIP.w);
    assert.equal(sheetSize(3).width - sheetSize(2).width, SLIP.w + SLIP.gap);
    assert.equal(sheetSize(1).height, sheetSize(4).height);
    assert.equal(slipAt(slipX(1) + 10, 3), 1);
    assert.equal(slipAt(slipX(2) + SLIP.w - 1, 3), 2);
    assert.equal(slipAt(1, 3), -1);
    assert.equal(slipAt(slipX(2) + 10, 2), -1);
});

test('飄落特效：一個循環的頭尾位置相同（GIF 接得起來），而且真的有在動', () => {
    const { width, height } = sheetSize(2);
    for (let i = 0; i < 40; i++) {
        const a = particle(i, 0, width, height), b = particle(i, 1, width, height), half = particle(i, 0.5, width, height);
        assert.ok(Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6, `粒子 ${i}`);
        assert.ok(Math.abs(half.y - a.y) > 1 || Math.abs(half.x - a.x) > 1, `粒子 ${i} 沒動`);
        assert.ok(a.y >= -20 && a.y <= height + 20);
    }
});

test('抽籤出場：開始在畫面下方、結束全部到位，後面的比前面晚', () => {
    for (let i = 0; i < 4; i++) {
        assert.equal(slideAt(i, 4, 0), 1);
        assert.equal(slideAt(i, 4, 1), 0);
    }
    assert.ok(slideAt(0, 4, 0.4) < slideAt(3, 4, 0.4));
});

test('直書：中日韓文直排，英文數字橫排', () => {
    for (const s of ['春風先到我窗前', 'さくら', '행운', '大吉!']) assert.equal(isVertical(s), true, s);
    for (const s of ['Good luck', '777', '', 'Chúc may mắn']) assert.equal(isVertical(s), false, s);
});

test('接線：App 有註冊、主畫面有入口、使用說明有條目', () => {
    const src = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
    assert.match(src('js/apps/registry.js'), /import\('\.\/omikuji\/index\.js'\)/);
    assert.match(src('js/apps/omikuji/index.js'), /navItem: \{ label: '抽籤'[^}]*path: '\/omikuji'/);
    const entry = ENTRIES.find(e => e.id === 'omikuji');
    assert.equal(entry?.path, '/omikuji');
});
