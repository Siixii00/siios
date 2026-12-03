import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WIDGET_STYLES, DEFAULT_STYLE, allowedSizes, normalizePrefs, sizeOf, withSize, withStyle, moveItem, hiddenBelow } from '../../js/core/widget-layout.js';

const W = [
    { id: 'a', size: 'small', sizes: ['small', 'medium'] },
    { id: 'b', size: 'medium', sizes: ['medium', 'large'] },
    { id: 'c', size: 'large' } // 沒指定 sizes：只有預設尺寸
];

test('預設風格是「紙」，三種風格都存在', () => {
    assert.equal(DEFAULT_STYLE, 'paper');
    assert.deepEqual(WIDGET_STYLES.map(s => s.id), ['paper', 'ink', 'glass']);
});

test('allowedSizes：有指定用指定的，沒指定就只有預設尺寸，不認得的尺寸會被濾掉', () => {
    assert.deepEqual(allowedSizes(W[0]), ['small', 'medium']);
    assert.deepEqual(allowedSizes(W[2]), ['large']);
    assert.deepEqual(allowedSizes({ id: 'x', size: 'small', sizes: ['small', 'huge'] }), ['small']);
});

test('normalizePrefs：沒資料、壞資料都回到預設；不合法的風格與尺寸被丟掉；已移除的小工具不留', () => {
    assert.deepEqual(normalizePrefs(undefined, W), { style: 'paper', sizes: {} });
    assert.deepEqual(normalizePrefs('壞掉', W), { style: 'paper', sizes: {} });
    assert.deepEqual(normalizePrefs({ style: 'neon', sizes: { a: 'huge', b: 'large', c: 'small', gone: 'small' } }, W), { style: 'paper', sizes: { b: 'large' } });
    assert.equal(normalizePrefs({ style: 'ink' }, W).style, 'ink');
});

test('normalizePrefs：和預設尺寸相同的設定不留（資料不會越存越多）', () => {
    assert.deepEqual(normalizePrefs({ sizes: { a: 'small' } }, W).sizes, {});
});

test('sizeOf：有設定用設定，沒有用預設', () => {
    assert.equal(sizeOf({ style: 'paper', sizes: { a: 'medium' } }, W[0]), 'medium');
    assert.equal(sizeOf({ style: 'paper', sizes: {} }, W[0]), 'small');
});

test('withSize：只能選允許的尺寸；選回預設尺寸會把設定拿掉；不改動原本的物件', () => {
    const base = { style: 'paper', sizes: {} };
    const medium = withSize(base, W[0], 'medium');
    assert.deepEqual(medium.sizes, { a: 'medium' });
    assert.deepEqual(base.sizes, {});
    assert.equal(withSize(medium, W[0], 'large'), medium); // 不允許：原樣回傳
    assert.deepEqual(withSize(medium, W[0], 'small').sizes, {});
});

test('withStyle：不認得的風格忽略', () => {
    const base = { style: 'paper', sizes: {} };
    assert.equal(withStyle(base, 'ink').style, 'ink');
    assert.equal(withStyle(base, 'neon'), base);
});

test('moveItem：往前、往後移；超出範圍或沒移動原樣回傳；不改動原陣列', () => {
    const ids = ['a', 'b', 'c', 'd'];
    assert.deepEqual(moveItem(ids, 3, 0), ['d', 'a', 'b', 'c']);
    assert.deepEqual(moveItem(ids, 0, 2), ['b', 'c', 'a', 'd']);
    assert.equal(moveItem(ids, 1, 1), ids);
    assert.equal(moveItem(ids, -1, 2), ids);
    assert.equal(moveItem(ids, 0, 9), ids);
    assert.deepEqual(ids, ['a', 'b', 'c', 'd']);
});

test('hiddenBelow：小工具區塊裡，底邊超出可視範圍（沒完整看到）的有幾個；剛好貼齊或差一兩像素不算', () => {
    const bottoms = [101, 161, 377, 490, 622, 744]; // 六個小工具的底邊，區塊可視範圍到 442
    assert.equal(hiddenBelow(bottoms, 442), 3);
    assert.equal(hiddenBelow(bottoms, 500), 2);
    assert.equal(hiddenBelow(bottoms, 744), 0);
    assert.equal(hiddenBelow([101, 161, 377], 377), 0, '剛好貼齊不算');
    assert.equal(hiddenBelow([101, 161, 379], 377), 0, '差一兩像素（四捨五入）不算');
    assert.equal(hiddenBelow([101, 161, 380], 377), 1);
    assert.equal(hiddenBelow([], 400), 0);
});

// ───── 自由擺放：小工具可以放在任何一頁的任何位置（widget_free）─────
import { normalizeFree, placeFree as placeFreeRaw, autoPlace, FREE_STEP } from '../../js/core/widget-layout.js';
const placeFree = (...args) => { const { x, y } = placeFreeRaw(...args); return { x, y }; }; // 位置的測試只看 x、y（ok 另外測）

test('normalizeFree：只留啟用中的小工具；壞資料、負數、非數字被丟掉或夾住', () => {
    assert.deepEqual(normalizeFree(undefined, ['w1']), {});
    assert.deepEqual(normalizeFree([], ['w1']), {});
    assert.deepEqual(normalizeFree('x', ['w1']), {});
    const raw = { w1: { page: 2, x: 0.4, y: 120 }, w2: { page: 0, x: 0, y: 0 }, w3: { page: -1, x: 0, y: 0 }, w4: { page: 0, x: 'a', y: 0 }, w5: null, gone: { page: 0, x: 0, y: 0 } };
    assert.deepEqual(normalizeFree(raw, ['w1', 'w3', 'w4', 'w5']), { w1: { page: 2, x: 0.4, y: 120 } });
    assert.deepEqual(normalizeFree({ w1: { page: 1.9, x: 3, y: -50.6 } }, ['w1']), { w1: { page: 1, x: 1, y: 0 } }, '頁碼取整數、x 夾在 0–1、y 不小於 0');
});

const PAGE = { w: 350, h: 520 };
test('placeFree：夾在頁面裡、對齊格線；中型與大型只能上下移（x 固定 0）', () => {
    assert.equal(FREE_STEP, 8);
    assert.deepEqual(placeFree({ left: 61, top: 203, w: 169, h: 100 }, PAGE), { x: 64 / 350, y: 200 });
    assert.deepEqual(placeFree({ left: -40, top: -9, w: 169, h: 100 }, PAGE), { x: 0, y: 0 }, '超出左上角：夾回 0');
    assert.deepEqual(placeFree({ left: 300, top: 900, w: 169, h: 100 }, PAGE), { x: (350 - 169) / 350, y: 420 }, '超出右下角：貼著邊');
    assert.deepEqual(placeFree({ left: 37, top: 100, w: 350, h: 100 }, PAGE), { x: 0, y: 104 }, '全寬的小工具沒有左右可以移');
    assert.deepEqual(placeFree({ left: 10, top: 10, w: 169, h: 800 }, PAGE), { x: 8 / 350, y: 0 }, '比頁面還高：貼在最上面');
});

test('placeFree：和同一頁其他自由小工具重疊時，往下推到旁邊空的位置；推不下就往上；都不行就維持原位', () => {
    const a = { left: 0, top: 100, w: 350, h: 100 }; // 全寬的在 100–200
    // 想放在 120：和 a 重疊 → 推到 a 的下面（200），比推到上面（0）近
    assert.deepEqual(placeFree({ left: 0, top: 120, w: 350, h: 100 }, PAGE, [a]), { x: 0, y: 200 });
    // 想放在 90：往上 0 比往下 200 近
    assert.deepEqual(placeFree({ left: 0, top: 90, w: 350, h: 100 }, PAGE, [a]), { x: 0, y: 0 });
    // 小的放在 a 的右邊沒有重疊（a 是半寬）
    const half = { left: 0, top: 100, w: 169, h: 100 };
    const side = placeFree({ left: 181, top: 100, w: 169, h: 100 }, PAGE, [half]);
    assert.equal(side.y, 104); assert.equal(Math.round(side.x * 350), 181, '對齊後超出右邊就貼著右邊');
    // 頁面被擠滿（上下都擠不下）：維持原位，不報錯
    const wall = [{ left: 0, top: 0, w: 350, h: 260 }, { left: 0, top: 260, w: 350, h: 260 }];
    assert.deepEqual(placeFree({ left: 0, top: 200, w: 350, h: 100 }, PAGE, wall), { x: 0, y: 200 });
});

test('placeFree：兩張小的重疊時，優先擠到旁邊（左右）而不是推到下面；旁邊沒位置才往上下', () => {
    const left = { left: 0, top: 100, w: 169, h: 100 };
    // 想放在 (100, 100)：和左邊那張重疊；右邊空著、離原位最近 → 擠到右邊，高度不變
    const r = placeFree({ left: 100, top: 100, w: 169, h: 100 }, PAGE, [left]);
    assert.equal(Math.round(r.x * 350), 176, '貼著左邊那張的右緣（往外進位到格線，不會又壓到）'); assert.equal(r.y, 104);
    // 左邊那張靠在右邊：新的擠到它的左邊
    const right = { left: 181, top: 100, w: 169, h: 100 };
    const l = placeFree({ left: 90, top: 100, w: 169, h: 100 }, PAGE, [right]);
    assert.equal(Math.round(l.x * 350), 8, '貼著右邊那張的左緣（往外捨去到格線）'); assert.equal(l.y, 104);
    // 左右都沒位置（第一張在中間）、上下有位置 → 往下推
    const middle = { left: 90, top: 100, w: 169, h: 100 };
    assert.deepEqual(placeFree({ left: 90, top: 100, w: 169, h: 100 }, PAGE, [middle]), { x: 88 / 350, y: 200 });
});

test('placeFree：App 圖示區（blockers）一定要避開：想放在圖示上就被推到圖示區下面；小工具之間擠不下時，寧可疊在小工具上也不蓋圖示', () => {
    const icons = { left: 0, top: 0, w: 350, h: 240 }; // 兩排圖示（含上下留白）
    assert.deepEqual(placeFree({ left: 20, top: 100, w: 169, h: 100 }, PAGE, [], [icons]), { x: 24 / 350, y: 240 }, '推到圖示區下面');
    assert.deepEqual(placeFree({ left: 0, top: 300, w: 350, h: 100 }, PAGE, [], [icons]), { x: 0, y: 304 }, '本來就在空的地方：不動（只對齊格線）');
    // 圖示區下面只剩 280px：已經有一張 200px 高的全寬小工具，再放一張 150 高的全寬：避開兩者放不下 → 只避開圖示（疊在小工具上）
    const wide = { left: 0, top: 240, w: 350, h: 200 };
    const r = placeFree({ left: 0, top: 260, w: 350, h: 150 }, PAGE, [wide], [icons]);
    assert.equal(r.y, 264, '照放開的位置（疊在小工具上），但沒有蓋住圖示');
    assert.ok(r.y >= 240);
    // 頁面小到連圖示區下面都放不下：維持原位，不報錯
    assert.deepEqual(placeFree({ left: 0, top: 100, w: 350, h: 500 }, { w: 350, h: 520 }, [], [icons]), { x: 0, y: 20 }, '連圖示區下面都放不下：維持原位（夾在頁面裡）');
});

test('placeFree：ok 表示找到完全不重疊的位置；只好疊在別的小工具上或蓋住圖示時是 false', () => {
    const icons = { left: 0, top: 0, w: 350, h: 240 };
    assert.equal(placeFreeRaw({ left: 0, top: 300, w: 169, h: 100 }, PAGE, [], [icons]).ok, true);
    assert.equal(placeFreeRaw({ left: 0, top: 100, w: 169, h: 100 }, PAGE, [], [icons]).ok, true, '被推到圖示下面也算找到');
    const wide = { left: 0, top: 240, w: 350, h: 200 };
    assert.equal(placeFreeRaw({ left: 0, top: 260, w: 350, h: 150 }, PAGE, [wide], [icons]).ok, false, '只好疊在小工具上');
    assert.equal(placeFreeRaw({ left: 0, top: 100, w: 350, h: 500 }, { w: 350, h: 520 }, [], [icons]).ok, false, '連圖示下面都放不下');
});

test('autoPlace：依序放在圖示下面的空地，兩張小的並排、全寬的往下排；這一頁放不下就換下一頁', () => {
    const icons = { left: 0, top: 0, w: 350, h: 240 };
    const page = { w: 350, h: 570, blockers: [icons], others: [] };
    const sizes = { a: { w: 169, h: 101 }, b: { w: 169, h: 101 }, c: { w: 350, h: 204 }, d: { w: 350, h: 204 } };
    const r = autoPlace(['a', 'b', 'c'], sizes, [page, page]);
    assert.deepEqual({ ...r.a, x: Math.round(r.a.x * 350) }, { page: 0, x: 0, y: 240 }, '第一張在圖示下面的左邊');
    assert.deepEqual({ ...r.b, x: Math.round(r.b.x * 350) }, { page: 0, x: 176, y: 240 }, '第二張擠到右邊（並排）');
    assert.deepEqual(r.c, { page: 0, x: 0, y: 344 }, '全寬的排在下面');
    // 第四張（又一張全寬）這一頁剩下 570-548=22，放不下 → 第 2 頁
    const r2 = autoPlace(['a', 'b', 'c', 'd'], sizes, [page, page]);
    assert.equal(r2.d.page, 1); assert.equal(r2.d.y, 240);
    // 已經有的小工具（others）要避開：第一頁圖示下面被一張全寬的佔了
    const taken = { w: 350, h: 570, blockers: [icons], others: [{ left: 0, top: 240, w: 350, h: 204 }] };
    assert.deepEqual(autoPlace(['a'], sizes, [taken, page]).a, { page: 0, x: 0, y: 448 }, '放在已有的那張下面');
    // 所有頁都放不下：放在第一頁圖示下面（疊著），不會不見
    const tiny = { w: 350, h: 300, blockers: [icons], others: [] };
    const big = autoPlace(['c'], sizes, [tiny]).c;
    assert.equal(big.page, 0); assert.ok(big.y >= 0);
});
