import test from 'node:test';
import assert from 'node:assert/strict';
import { cutout } from '../../js/apps/guzi-guide/cutout.js';
import { inflate, bleed } from '../../js/apps/guzi-guide/inflate.js';
import { KINDS, KIND_GROUPS, priceOf, selectable } from '../../js/apps/guzi-guide/data.js';
import { aspectOf, normalizeDesign, addLayer, placeNew, emptyDesign, BASE_SIZE } from '../../js/apps/guzi-guide/design.js';
import { isSolid, solidOf, partsText, sizeMm, formOf } from '../../js/apps/guzi-guide/form3d.js';
import { drawDesign, drawArtOnly, slotsOf } from '../../js/apps/guzi-guide/canvas-render.js';

// 合成一張「大頭小身體」的 Q 版圖：白底、膚色的頭（深色輪廓、眼睛是被輪廓包住的白色）、身體、一條細細的手、右下角一個小雜點
const W = 160, H = 200;
function chibi({ bg = [255, 255, 255], touchBottom = false } = {}) {
    const px = new Uint8ClampedArray(W * H * 4);
    const set = (x, y, [r, g, b]) => { const i = (y * W + x) * 4; px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255; };
    const fill = (test, color) => { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (test(x, y)) set(x, y, color); };
    fill(() => true, bg);
    const dist = (x, y, cx, cy) => Math.hypot(x - cx, y - cy);
    fill((x, y) => dist(x, y, 80, 70) <= 46, [40, 30, 30]); // 輪廓
    fill((x, y) => dist(x, y, 80, 70) <= 43, [250, 215, 190]); // 頭
    for (const ex of [64, 96]) { fill((x, y) => dist(x, y, ex, 72) <= 9, [40, 30, 30]); fill((x, y) => dist(x, y, ex, 72) <= 7, [255, 255, 255]); fill((x, y) => dist(x, y, ex, 74) <= 3, [30, 30, 90]); } // 眼睛：白色被輪廓包住
    const bottom = touchBottom ? H : 170;
    fill((x, y) => x >= 58 && x < 102 && y >= 112 && y < bottom, [40, 30, 30]); // 身體輪廓
    fill((x, y) => x >= 60 && x < 100 && y >= 114 && y < bottom - (touchBottom ? 0 : 2), [140, 180, 225]);
    fill((x, y) => x >= 102 && x < 126 && y >= 120 && y < 126, [40, 30, 30]); // 細細的手
    fill((x, y) => x >= 150 && x < 153 && y >= 190 && y < 193, [60, 60, 60]); // 右下角的雜點（跟角色不相連）
    return px;
}
const alphaAt = (rgba, x, y) => rgba[(y * W + x) * 4 + 3];

test('去背：背景變透明、角色留著、被輪廓包住的白眼睛留著、不相連的小雜點丟掉', () => {
    const { rgba, keyed } = cutout(chibi(), W, H);
    assert.equal(keyed, true);
    assert.equal(alphaAt(rgba, 2, 2), 0, '左上角是背景');
    assert.equal(alphaAt(rgba, 5, 120), 0, '身體旁邊是背景');
    assert.equal(alphaAt(rgba, 80, 70), 255, '頭');
    assert.equal(alphaAt(rgba, 80, 140), 255, '身體');
    assert.equal(alphaAt(rgba, 64, 72), 255, '眼白被輪廓包住，要留著（不是洞）');
    assert.equal(alphaAt(rgba, 151, 191), 0, '不相連的小雜點');
    assert.ok(alphaAt(rgba, 112, 123) > 200, '細細的手還在');
    // 顏色沒被動到
    assert.deepEqual([rgba[(70 * W + 80) * 4], rgba[(70 * W + 80) * 4 + 1], rgba[(70 * W + 80) * 4 + 2]], [250, 215, 190]);
});

test('去背：背景不一定要是白的（取圖片四周的顏色）；貼著圖片邊的角色不會被邊緣吃掉', () => {
    const pink = cutout(chibi({ bg: [255, 228, 236] }), W, H);
    assert.equal(pink.keyed, true);
    assert.equal(alphaAt(pink.rgba, 2, 2), 0);
    assert.equal(alphaAt(pink.rgba, 80, 70), 255);
    const touch = cutout(chibi({ touchBottom: true }), W, H);
    assert.equal(alphaAt(touch.rgba, 80, H - 1), 255, '身體貼著下緣');
    assert.equal(alphaAt(touch.rgba, 70, H - 1), 255);
});

test('去背：背景不是單色（雜訊）或整張都是背景色，就不去背、照原圖', () => {
    const noise = new Uint8ClampedArray(W * H * 4);
    let s = 7;
    for (let i = 0; i < W * H; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; noise.set([s & 255, (s >> 8) & 255, (s >> 16) & 255, 255], i * 4); }
    const a = cutout(noise, W, H);
    assert.equal(a.keyed, false); assert.equal(a.rgba, noise);
    const white = new Uint8ClampedArray(W * H * 4).fill(255);
    const b = cutout(white, W, H);
    assert.equal(b.keyed, false); assert.equal(b.rgba, white);
});

// ───── 吹氣 ─────
const cut = () => cutout(chibi(), W, H).rgba;

function stats({ positions, indices }) {
    const edges = new Map(), n = indices.length / 3;
    let vol = 0;
    for (let t = 0; t < n; t++) {
        const [a, b, c] = [indices[t * 3], indices[t * 3 + 1], indices[t * 3 + 2]];
        for (const [u, v] of [[a, b], [b, c], [c, a]]) { const k = Math.min(u, v) + ',' + Math.max(u, v); edges.set(k, (edges.get(k) || 0) + 1); }
        const P = i => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
        const [p, q, r] = [P(a), P(b), P(c)];
        vol += (p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0])) / 6; // 有號體積
    }
    return { edges, vol };
}

test('吹氣：封閉的網格（每條邊剛好兩個三角形共用）、法向朝外（有號體積為正）、正面背面各一半、沒有壞數字', () => {
    const m = inflate(cut(), W, H);
    assert.ok(m.front > 0 && m.front === m.back && m.front % 3 === 0 && m.indices.length === m.front + m.back);
    const { edges, vol } = stats(m);
    for (const [k, c] of edges) assert.equal(c, 2, `邊 ${k} 被 ${c} 個三角形共用`);
    assert.ok(vol > 0, '三角形的方向要朝外');
    const count = m.positions.length / 3;
    assert.equal(m.uvs.length, count * 2); assert.equal(m.colors.length, count * 3);
    for (const arr of [m.positions, m.uvs, m.colors]) for (const v of arr) assert.ok(Number.isFinite(v));
    for (const i of m.indices) assert.ok(i < count);
    for (let i = 0; i < count; i++) { assert.ok(m.uvs[i * 2] >= 0 && m.uvs[i * 2] <= 1 && m.uvs[i * 2 + 1] >= 0 && m.uvs[i * 2 + 1] <= 1, 'uv 在 0～1'); }
    for (const c of m.colors) assert.ok(c > 0 && c <= 1);
});

test('吹氣：正反對稱、最外一圈高度 0 且正反面共用、越靠中間越鼓；大頭比細細的手厚', () => {
    const m = inflate(cut(), W, H), count = m.positions.length / 3;
    const zs = Array.from({ length: count }, (_, i) => m.positions[i * 3 + 2]), top = Math.max(...zs);
    assert.ok(top > 0 && Math.abs(top + Math.min(...zs)) < 1e-4, '最高與最低對稱');
    assert.ok(Math.abs(top - m.height) < m.height * 0.5 + 1e-6 && top <= m.height + 1e-4);
    assert.equal(zs.filter(z => z === 0).length > 20, true, '最外一圈在 z = 0');
    // 在 xy 上同一個位置，正面一個頂點、背面一個頂點，z 相反
    const at = new Map();
    for (let i = 0; i < count; i++) { const k = m.positions[i * 3].toFixed(3) + ',' + m.positions[i * 3 + 1].toFixed(3); at.set(k, [...(at.get(k) || []), zs[i]]); }
    for (const list of at.values()) { assert.ok(list.length === 1 && list[0] === 0 || list.length === 2 && Math.abs(list[0] + list[1]) < 1e-4); }
});

test('吹氣：頭（大圓）比手（窄條）鼓，而且最鼓的地方在頭', () => {
    const m = inflate(cut(), W, H), count = m.positions.length / 3;
    // 置中後的座標：x0 = 34（頭輪廓 80-46）、右邊到手的尾端 126 → 外框寬 92，所以 cx = 80 附近；用 uv 回推畫面座標最直接
    const near = (px, py) => { // 在 (px, py) 附近的正面頂點中最高的 z
        let z = -1;
        for (let i = 0; i < count; i++) { const x = m.uvs[i * 2] * W, y = (1 - m.uvs[i * 2 + 1]) * H; if (Math.hypot(x - px, y - py) <= 3 && m.positions[i * 3 + 2] > z) z = m.positions[i * 3 + 2]; }
        return z;
    };
    const head = near(80, 70), arm = near(114, 123), body = near(80, 140);
    assert.ok(head > arm * 1.8, `頭 ${head} 要比手 ${arm} 鼓很多`);
    assert.ok(head >= body && head > 0 && arm > 0 && body > 0);
});

test('吹氣：大圖也不會太多三角形（最長邊分成約 170 格）；什麼都沒畫時給一個空白的靠枕，一樣是封閉網格', () => {
    const big = new Uint8ClampedArray(512 * 600 * 4);
    for (let y = 40; y < 560; y++) for (let x = 60; x < 450; x++) if (Math.hypot(x - 255, y - 300) < 240) big[(y * 512 + x) * 4 + 3] = 255;
    const m = inflate(big, 512, 600);
    assert.ok(m.positions.length / 3 < 60000 && m.indices.length / 3 < 120000, `頂點 ${m.positions.length / 3}、三角形 ${m.indices.length / 3}`);
    assert.ok(m.cell >= 3);
    const blank = inflate(new Uint8ClampedArray(100 * 120 * 4), 100, 120);
    assert.ok(blank.front > 0);
    for (const c of stats(blank).edges.values()) assert.equal(c, 2);
});

test('貼圖外擴：全部不透明、原本不透明的像素顏色不變、娃娃外面的像素拿到最近的娃娃顏色；沒有內容就是一片白', () => {
    const w = 8, h = 4, px = new Uint8ClampedArray(w * h * 4); // 左邊兩欄是紅色不透明，其餘透明（RGB 是黑的）
    for (let y = 0; y < h; y++) for (let x = 0; x < 2; x++) px.set([200, 10, 20, 255], (y * w + x) * 4);
    const out = bleed(px, w, h);
    for (let p = 0; p < w * h; p++) assert.equal(out[p * 4 + 3], 255);
    assert.deepEqual([...out.slice(0, 3)], [200, 10, 20]);
    assert.deepEqual([...out.slice((0 * w + 3) * 4, (0 * w + 3) * 4 + 3)], [200, 10, 20], '外面的像素是紅的，不是黑的');
    assert.deepEqual([...out.slice((0 * w + 7) * 4, (0 * w + 7) * 4 + 3)], [200, 10, 20], '離得遠一點也被傳到');
    assert.deepEqual([...bleed(new Uint8ClampedArray(w * h * 4), w, h).slice(0, 4)], [255, 255, 255, 255]);
});

test('吹氣：亂數畫的各種形狀（好幾個圓、細線、很小的點）都還是封閉、朝外的網格，沒有壞數字', () => {
    let seed = 12345;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let round = 0; round < 12; round++) {
        const w = 120 + Math.floor(rnd() * 200), h = 120 + Math.floor(rnd() * 200), px = new Uint8ClampedArray(w * h * 4);
        const dot = (x, y, r) => { for (let yy = Math.max(0, Math.floor(y - r)); yy < Math.min(h, y + r + 1); yy++) for (let xx = Math.max(0, Math.floor(x - r)); xx < Math.min(w, x + r + 1); xx++) if (Math.hypot(xx - x, yy - y) <= r) px[(yy * w + xx) * 4 + 3] = 255; };
        const blobs = round === 11 ? 0 : 1 + Math.floor(rnd() * 5);
        for (let b = 0; b < blobs; b++) dot(rnd() * w, rnd() * h, 6 + rnd() * 40);
        for (let l = 0; l < (round % 3); l++) { const [x0, y0, x1, y1] = [rnd() * w, rnd() * h, rnd() * w, rnd() * h]; for (let t = 0; t <= 1; t += 0.01) dot(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, 0.6 + rnd() * 2); } // 細線
        if (round === 11) dot(w / 2, h / 2, 1.2); // 只有一個很小的點
        const m = inflate(px, w, h), { edges, vol } = stats(m);
        assert.ok(m.front > 0, `第 ${round} 張沒有網格`);
        for (const [k, c] of edges) { // 細的 S 形彎處，邊緣格點之間的一條邊可能被正反兩面各兩個三角形共用（兩端都在 z = 0，只是那裡捏成一條線）；其他地方一定剛好兩個
            const [a, b] = k.split(',').map(Number);
            assert.ok(c === 2 || (c === 4 && m.positions[a * 3 + 2] === 0 && m.positions[b * 3 + 2] === 0), `第 ${round} 張：邊 ${k} 被 ${c} 個三角形共用`);
        }
        assert.ok(vol > 0, `第 ${round} 張：方向朝內`);
        for (const v of m.positions) assert.ok(Number.isFinite(v));
    }
});

// ───── 商品登記與 2D 版面 ─────
function fakeCtx() {
    const calls = [], sets = [];
    const gradient = () => ({ addColorStop() {} });
    return { calls, sets, ctx: new Proxy({}, {
        get(t, prop) {
            if (/^create(Linear|Radial|Conic)Gradient$/.test(prop)) return (...a) => { calls.push([prop, a]); return gradient(); };
            if (prop in t) return t[prop];
            return (...a) => { calls.push([prop, a]); };
        },
        set(t, prop, v) { t[prop] = v; sets.push([prop, v, calls.length]); return true; }
    }) };
}

test('棉花娃娃登記好了：立體實物分組、有價格與尺寸、是立體商品、版面比例、預設的背面布色與款式', () => {
    assert.equal(KINDS.cotton_doll.name, '棉花娃娃');
    assert.equal(KINDS.cotton_doll.group, '立體實物');
    assert.ok(priceOf('cotton_doll') > 0);
    assert.ok(isSolid('cotton_doll') && formOf('cotton_doll').cutout === true);
    assert.equal(solidOf('cotton_doll').face, null);
    assert.equal(sizeMm('cotton_doll').long, 200);
    assert.ok(aspectOf('cotton_doll') > 0.5 && aspectOf('cotton_doll') < 1.2);
    const d = normalizeDesign({ kind: 'cotton_doll' });
    assert.equal(d.bg, '#f6e8d8');
    assert.deepEqual(d.parts, { style: 'plain' });
    assert.equal(normalizeDesign({ kind: 'cotton_doll', parts: { style: 'print' } }).parts.style, 'print');
    assert.equal(normalizeDesign({ kind: 'cotton_doll', parts: { style: 'x' } }).parts.style, 'plain');
    assert.ok(partsText(d).includes('背面布色') && partsText(d).includes('純色背面'));
    // 其他立體商品不受影響：沒有 cutout 旗標
    for (const k of ['figure', 'plush', 'capsule', 'acrylic_cube', 'cd']) assert.ok(!formOf(k).cutout, k);
});

test('棉花娃娃的 2D 版面：不填底色（沒畫東西的地方是透明的）、上傳的圖整張放進去不裁成正方形、工藝只畫在有東西的地方', () => {
    const W = 300, H = Math.round(W / aspectOf('cotton_doll'));
    const mk = finish => addLayer({ ...emptyDesign('cotton_doll'), finish }, { type: 'image', src: 'data:image/png;base64,iVBORw0KGgo=', scale: 2.5 }).design;
    const img = { width: 100, height: 200 }; // 直式的圖
    const f = fakeCtx();
    drawArtOnly(f.ctx, mk('plain'), W, H, { getImage: () => img });
    assert.ok(!f.calls.some(c => c[0] === 'fillRect'), '不填底色');
    const draw = f.calls.find(c => c[0] === 'drawImage');
    assert.ok(draw, '圖有畫出來');
    const s = BASE_SIZE * 2.5 * W;
    assert.ok(Math.abs(draw[1][4] - s) < 1e-6 && Math.abs(draw[1][3] - s / 2) < 1e-6, '整張放進方框：高度剛好是方框、寬度照比例（不是裁成正方形）');
    const g = fakeCtx();
    drawArtOnly(g.ctx, mk('laser'), W, H, { getImage: () => img });
    const at = g.sets.findIndex(x => x[0] === 'globalCompositeOperation' && x[1] === 'source-atop');
    assert.ok(at >= 0, '工藝用 source-atop');
    assert.ok(g.calls.findIndex((c, i) => c[0] === 'fillRect' && i >= g.sets[at][2]) >= 0, '工藝的 fillRect 在 source-atop 之後');
    // 一般的商品（徽章）還是填底色、圖片裁成正方形
    const b = fakeCtx();
    drawArtOnly(b.ctx, addLayer(emptyDesign('badge'), { type: 'image', src: 'data:image/png;base64,iVBORw0KGgo=', scale: 2 }).design, W, W, { getImage: () => img });
    assert.ok(b.calls.some(c => c[0] === 'fillRect'));
    const cover = b.calls.find(c => c[0] === 'drawImage')[1];
    assert.ok(cover[4] > cover[3] * 1.5 && cover[3] >= BASE_SIZE * 2 * W - 1e-6, '徽章：照圖片比例鋪滿方框（超出的被裁掉）');
    // 整個預覽（含排版用的底）畫得出來
    const p = fakeCtx();
    assert.doesNotThrow(() => drawDesign(p.ctx, mk('holo'), W, H, { getImage: () => img, selectedId: 'l1' }));
});

test('棉花娃娃的預設位置：圖片一開始放大到版面放得下的最大、放在正中央；文字、貼圖也都在版面裡', () => {
    const slots = slotsOf('cotton_doll');
    assert.equal(slots.length, 1);
    const [s] = slots;
    assert.ok(s.fit > 0.7 && s.rx > 0.4 && s.ry > 0.4);
    const image = placeNew(slots, { type: 'image', scale: 4 }, []);
    assert.ok(Math.abs(image.scale - s.fit / BASE_SIZE) < 1e-9, '夾到放得下的大小');
    assert.ok(Math.abs(image.x - 0.5) < 1e-9 && Math.abs(image.y - 0.5) < 1e-9);
    const text = placeNew(slots, { type: 'text', y: 0.78 }, [image]);
    assert.ok(text.y > 0.5 && text.y < 1);
});

// ───── 棉花娃娃取代公仔與絨毛玩偶 ─────
test('公仔與絨毛玩偶是舊款：新的設計選不到（只有已經是它們的設計稿還看得到），已存下來的設計稿照樣能整理、能畫', () => {
    const legacy = Object.keys(KINDS).filter(k => KINDS[k].legacy);
    assert.deepEqual(legacy.sort(), ['figure', 'plush']);
    for (const id of Object.keys(KINDS)) {
        assert.equal(selectable(id), !KINDS[id].legacy, id);
        assert.ok(selectable(id, id), id + '：自己這一種永遠選得到');
    }
    assert.equal(selectable('figure', 'plush'), false);
    // 立體實物分組：新設計看到的是扭蛋、亞克力立方、棉花娃娃；打開舊的公仔設計稿時，公仔也在
    const group = cur => Object.keys(KINDS).filter(id => KINDS[id].group === '立體實物' && selectable(id, cur));
    assert.deepEqual(group('badge'), ['capsule', 'acrylic_cube', 'cotton_doll']);
    assert.deepEqual(group('figure'), ['figure', 'capsule', 'acrylic_cube', 'cotton_doll']);
    assert.ok(KIND_GROUPS.includes('立體實物'));
    // 舊設計稿：種類、部位、價格、2D 畫法都還在
    for (const kind of legacy) {
        const d = normalizeDesign({ kind, layers: [{ type: 'emoji', text: '🙂', x: 0.5, y: 0.5, scale: 1 }] });
        assert.equal(d.kind, kind);
        assert.ok(isSolid(kind) && solidOf(kind).face && priceOf(kind) > 0 && slotsOf(kind));
        const f = fakeCtx();
        assert.doesNotThrow(() => drawDesign(f.ctx, d, 300, 300, { getImage: () => null }));
        assert.ok(f.calls.length > 0);
    }
});
