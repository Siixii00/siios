import test from 'node:test';
import assert from 'node:assert/strict';
import { drawDesign, slotsOf } from '../../js/apps/guzi-guide/canvas-render.js';
import { KINDS, FINISHES } from '../../js/apps/guzi-guide/data.js';
import { normalizeDesign, emptyDesign, addLayer, aspectOf, placeNew, layerBox, SHAPES } from '../../js/apps/guzi-guide/design.js';

// 假的 2D context：記下每個方法呼叫與屬性設定，漸層物件只需要 addColorStop
function fakeCtx({ conic = true } = {}) {
    const calls = [], sets = [];
    const gradient = () => ({ addColorStop() {} });
    const target = {};
    return {
        calls, sets,
        ctx: new Proxy(target, {
            get(t, prop) {
                if (prop === 'createConicGradient' && !conic) return undefined;
                if (/^create(Linear|Radial|Conic)Gradient$/.test(prop)) return (...a) => { calls.push([prop, a]); return gradient(); };
                if (prop in t) return t[prop];
                return (...a) => { calls.push([prop, a]); };
            },
            set(t, prop, v) { t[prop] = v; sets.push([prop, v]); return true; }
        })
    };
}
const names = f => f.calls.map(c => c[0]);
const allLayers = () => {
    let d = emptyDesign();
    d = addLayer(d, { type: 'text', text: '早安', x: 0.5, y: 0.8 }).design;
    d = addLayer(d, { type: 'emoji', text: '🌙', x: 0.5, y: 0.3 }).design;
    for (const shape of SHAPES) d = addLayer(d, { type: 'shape', shape, x: 0.3, y: 0.3 }).design;
    d = addLayer(d, { type: 'avatar', ref: 'c1' }).design;
    d = addLayer(d, { type: 'image', src: 'data:image/png;base64,iVBORw0KGgo=' }).design;
    return d;
};

test('每一種商品 × 每一種工藝 × 每一種圖層都能畫，不會丟錯', () => {
    for (const kind of Object.keys(KINDS)) for (const finish of Object.keys(FINISHES)) {
        const f = fakeCtx();
        const d = { ...allLayers(), kind, finish };
        assert.doesNotThrow(() => drawDesign(f.ctx, d, 320, 320, { selectedId: d.layers[0].id }), `${kind}/${finish}`);
        assert.ok(names(f).includes('clip'), '圖層要裁在商品外形裡');
    }
});

test('沒有 createConicGradient 的瀏覽器：雙閃改用線性漸層，不會壞', () => {
    const f = fakeCtx({ conic: false });
    assert.doesNotThrow(() => drawDesign(f.ctx, { ...emptyDesign(), finish: 'holo' }, 200, 200));
    assert.ok(names(f).includes('createLinearGradient'));
});

test('文字與 emoji 圖層會畫出對應的字；順序照圖層順序（後面的在上面）', () => {
    const f = fakeCtx();
    let d = emptyDesign();
    d = addLayer(d, { type: 'text', text: 'AAA' }).design;
    d = addLayer(d, { type: 'text', text: 'BBB' }).design;
    d = addLayer(d, { type: 'emoji', text: '🌙' }).design;
    drawDesign(f.ctx, d, 300, 300);
    const texts = f.calls.filter(c => c[0] === 'fillText').map(c => c[1][0]);
    assert.deepEqual(texts, ['AAA', 'BBB', '🌙']);
    assert.deepEqual(f.calls.filter(c => c[0] === 'strokeText').map(c => c[1][0]), ['AAA', 'BBB'], '文字有白邊');
});

test('頭像／圖片：有圖就畫圖，沒圖畫灰色位置；圖層的位置與旋轉用 translate／rotate 套用', () => {
    let d = emptyDesign();
    d = addLayer(d, { type: 'avatar', ref: 'c1', x: 0.25, y: 0.75, rot: 90 }).design;
    const noImg = fakeCtx();
    drawDesign(noImg.ctx, d, 400, 400, { getImage: () => null });
    assert.ok(!names(noImg).includes('drawImage'));
    const withImg = fakeCtx();
    drawDesign(withImg.ctx, d, 400, 400, { getImage: () => ({ naturalWidth: 100, naturalHeight: 50 }) });
    const di = withImg.calls.find(c => c[0] === 'drawImage');
    assert.ok(di, '有圖要畫');
    assert.deepEqual(withImg.calls.find(c => c[0] === 'translate' && c[1][0] === 100)?.[1], [100, 300], '中心在 (0.25, 0.75) × 畫布大小');
    assert.ok(withImg.calls.some(c => c[0] === 'rotate' && Math.abs(c[1][0] - Math.PI / 2) < 1e-9));
});

test('選取框：只有傳 selectedId 才畫（匯出與縮圖不傳）', () => {
    const { design } = addLayer(emptyDesign(), { type: 'emoji', text: '🌙' });
    const a = fakeCtx(), b = fakeCtx(), c = fakeCtx();
    drawDesign(a.ctx, design, 300, 300);
    drawDesign(b.ctx, design, 300, 300, { selectedId: design.layers[0].id });
    drawDesign(c.ctx, design, 300, 300, { selectedId: 'nope' });
    assert.equal(names(a).filter(n => n === 'strokeRect').length, 0);
    assert.equal(names(b).filter(n => n === 'strokeRect').length, 1);
    assert.equal(names(c).filter(n => n === 'strokeRect').length, 0);
});

test('底色用設計稿的 bg；閃粉每次畫的位置一樣（用固定種子）', () => {
    const d = normalizeDesign({ kind: 'badge', finish: 'glitter', bg: '#aabbcc' });
    const a = fakeCtx(), b = fakeCtx();
    drawDesign(a.ctx, d, 300, 300); drawDesign(b.ctx, d, 300, 300);
    assert.ok(a.sets.some(s => s[0] === 'fillStyle' && s[1] === '#aabbcc'));
    assert.deepEqual(a.calls.filter(c => c[0] === 'arc'), b.calls.filter(c => c[0] === 'arc'));
});

test('每一種商品都有自己的外形：畫出來的步驟跟備援的卡貼不一樣', () => {
    const steps = kind => { const f = fakeCtx(); drawDesign(f.ctx, { ...emptyDesign(), kind }, 320, 320); return JSON.stringify(f.calls); };
    const card = steps('card');
    for (const kind of Object.keys(KINDS)) if (kind !== 'card') assert.notEqual(steps(kind), card, kind);
});

// 畫出來的相片窗（拍立得家族的印刷範圍就是這些 rect，依序）
const printRects = kind => {
    const W = 300, H = Math.round(W / aspectOf(kind)), f = fakeCtx();
    drawDesign(f.ctx, { ...emptyDesign(), kind }, W, H);
    const rects = [...new Set(f.calls.filter(c => c[0] === 'rect').map(c => c[1].join(',')))].map(s => s.split(',').map(Number));
    return { W, H, rects };
};
test('多格拍立得：格數對得上，每個相片窗都在卡片裡、彼此不重疊', () => {
    for (const [kind, count] of [['polaroid_collage', 3], ['polaroid_4', 4], ['photostrip', 4], ['photostrip_2', 2], ['photostrip_3', 3]]) {
        const { W, H, rects } = printRects(kind);
        assert.equal(rects.length, count, kind);
        for (const [x, y, w, h] of rects) {
            assert.ok(w > 0 && h > 0, kind);
            assert.ok(x >= W * 0.06 && x + w <= W * 0.94 && y >= H * 0.03 && y + h <= H * 0.97, `${kind} 的窗超出卡片`);
        }
        rects.forEach((a, i) => rects.slice(i + 1).forEach(b => {
            assert.ok(a[0] + a[2] <= b[0] + 1e-6 || b[0] + b[2] <= a[0] + 1e-6 || a[1] + a[3] <= b[1] + 1e-6 || b[1] + b[3] <= a[1] + 1e-6, `${kind} 的窗互相重疊`);
        }));
    }
});

test('新圖層的預設位置：拍立得家族一個窗一個位置，位置與文字都落在對應的窗裡，大小不超過那一格', () => {
    for (const kind of ['polaroid', 'polaroid_collage', 'polaroid_4', 'photostrip', 'photostrip_2', 'photostrip_3']) {
        const { W, H, rects } = printRects(kind), slots = slotsOf(kind);
        assert.equal(slots.length, rects.length, kind);
        slots.forEach((s, i) => {
            const [x, y, w, h] = rects[i];
            for (const py of [s.y, s.ty]) assert.ok(s.x * W > x && s.x * W < x + w && py * H > y && py * H < y + h, `${kind} 第 ${i + 1} 格的預設位置不在窗裡`);
            assert.ok(s.fit * W <= Math.min(w, h) + 0.5, kind); // 畫布高度是整數，差半個像素以內不算超出
            assert.ok(Math.abs((s.x - s.rx) * W - x) < 0.5 && Math.abs((s.x + s.rx) * W - (x + w)) < 0.5 && Math.abs((s.y - s.ry) * H - y) < 0.5 && Math.abs((s.y + s.ry) * H - (y + h)) < 0.5, `${kind} 第 ${i + 1} 格的範圍與畫出來的窗不一致`);
        });
    }
    assert.equal(slotsOf('badge'), null); // 正中央就能印的商品不需要位置表
    assert.equal(slotsOf('fan').length, 1);
    for (const kind of ['bag', 'phonecase', 'fan']) { // 其他有硬性範圍的商品：範圍要在畫布內
        const [s] = slotsOf(kind);
        assert.ok(s.rx > 0 && s.ry > 0 && s.x - s.rx >= 0 && s.x + s.rx <= 1 && s.y - s.ry >= 0 && s.y + s.ry <= 1, kind);
    }
    assert.equal(slotsOf('polaroid_free')[0].rx, undefined); // 滿版：沒有硬性範圍
});

test('滿版拍立得：整張卡都能印，新圖層放在相片範圍、文字放在下面的白邊', () => {
    const [s] = slotsOf('polaroid_free'), W = 300, H = W / aspectOf('polaroid_free'), winBottom = H * 0.07 + W * 0.78;
    assert.ok(s.y * H > H * 0.07 && s.y * H < winBottom);
    assert.ok(s.ty * H > winBottom && s.ty * H < H * 0.97);
    assert.equal(printRects('polaroid_free').rects.length, 0); // 印刷範圍是整張卡，不是幾個窗
});

test('編輯器預設會加的形狀、貼圖、圖片、文字：有硬性範圍的商品，都放得進範圍裡', () => {
    const adds = [{ type: 'shape', shape: 'circle', scale: 2 }, { type: 'emoji', text: '⭐', scale: 1.6 }, { type: 'text', text: '文字', y: 0.78 }, { type: 'image', src: 'x', scale: 2 }];
    let checked = 0;
    for (const kind of Object.keys(KINDS)) {
        const slots = slotsOf(kind), a = aspectOf(kind);
        if (!slots?.some(s => s.rx)) continue;
        let layers = [];
        for (const p of adds) {
            const l = placeNew(slots, { scale: 1, ...p }, layers); layers = [...layers, l];
            const { w, h } = layerBox(l), text = l.type === 'text';
            assert.ok(slots.some(s => Math.abs(l.x - s.x) + (text ? 0 : w / 2) <= s.rx + 1e-9 && Math.abs(l.y - s.y) + (text ? 0 : (h / 2) * a) <= s.ry + 1e-9), `${kind} 的預設 ${l.type} 不在印刷範圍裡`);
        }
        checked++;
    }
    assert.ok(checked >= 20, '有硬性範圍的商品要有一定的數量，免得這個測試空轉');
});

test('帆布袋的預設範圍就是畫出來的印刷範圍；愛心與星形吧唧只給建議位置', () => {
    const { W, H, rects } = printRects('tote'), [s] = slotsOf('tote'), art = rects.find(r => Math.abs(r[0] - W * 0.09) < 0.5);
    assert.ok(art, '找不到帆布袋的印刷範圍');
    assert.ok(Math.abs((s.x - s.rx) * W - art[0]) < 0.5 && Math.abs((s.x + s.rx) * W - (art[0] + art[2])) < 0.5, '左右');
    assert.ok(Math.abs((s.y - s.ry) * H - art[1]) < 0.5 && Math.abs((s.y + s.ry) * H - (art[1] + art[3])) < 0.5, '上下');
    for (const kind of ['badge_heart', 'badge_star']) {
        const [soft] = slotsOf(kind);
        assert.ok(soft.fit > 0 && soft.rx === undefined && soft.ry === undefined, kind);
    }
});
