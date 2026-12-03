import test from 'node:test';
import assert from 'node:assert/strict';
import {
    MAX_LAYERS, emptyDesign, normalizeDesign, normalizeLayer, addLayer, removeLayer, updateLayer, moveLayer, duplicateLayer,
    hitLayer, layerBox, designCost, describeDesign, aspectOf, ASPECT, placeNew, fitToWindows, MAX_DESC, needsDescription
} from '../../js/apps/guzi-guide/design.js';
import { priceOf, KINDS } from '../../js/apps/guzi-guide/data.js';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';

test('normalizeDesign：垃圾資料變成合法的空設計；欄位限縮、數字夾住', () => {
    for (const bad of [null, undefined, 5, 'x', [], {}]) {
        const d = normalizeDesign(bad);
        assert.equal(d.kind, 'badge');
        assert.equal(d.finish, 'plain');
        assert.deepEqual(d.layers, []);
    }
    const d = normalizeDesign({
        kind: 'standee', finish: 'holo', bg: '#ABCDEF', evil: '<script>',
        layers: [{ type: 'text', text: '  你好世界  ', x: 5, y: -3, scale: 99, rot: 999, opacity: 0, color: 'red', extra: 1 }]
    });
    assert.equal(d.kind, 'standee');
    assert.equal(d.finish, 'holo');
    assert.equal(d.bg, '#abcdef');
    assert.equal(d.evil, undefined);
    const l = d.layers[0];
    assert.deepEqual([l.x, l.y, l.scale, l.rot, l.opacity], [1, 0, 4, 180, 0.1]);
    assert.equal(l.text, '你好世界');
    assert.equal(l.color, '#5b4636');
    assert.equal(l.extra, undefined);
});

test('normalizeDesign：壞圖層丟掉、未知的種類／工藝回到預設、超過上限截斷、id 不重複', () => {
    const d = normalizeDesign({
        kind: 'dragon', finish: 'lava',
        layers: [{ type: 'text', text: '' }, { type: 'nope' }, { type: 'emoji', text: '' }, { type: 'shape', shape: 'blob' },
            { type: 'emoji', text: '🌙🌙🌙' }, { type: 'text', text: 'a', id: 'dup' }, { type: 'text', text: 'b', id: 'dup' }]
    });
    assert.equal(d.kind, 'badge');
    assert.equal(d.finish, 'plain');
    assert.deepEqual(d.layers.map(l => l.type), ['shape', 'emoji', 'text', 'text']);
    assert.equal(d.layers[0].shape, 'circle');
    assert.equal(d.layers[1].text, '🌙🌙');
    assert.equal(new Set(d.layers.map(l => l.id)).size, d.layers.length);
    const many = normalizeDesign({ layers: Array.from({ length: 50 }, () => ({ type: 'emoji', text: '⭐' })) });
    assert.equal(many.layers.length, MAX_LAYERS);
});

test('圖片圖層：只收小的 data URL；外部連結與過大的圖都不收', () => {
    assert.ok(normalizeLayer({ type: 'image', src: PNG }, 'l1'));
    assert.equal(normalizeLayer({ type: 'image', src: 'https://example.com/a.png' }, 'l1'), null);
    assert.equal(normalizeLayer({ type: 'image', src: 'javascript:alert(1)' }, 'l1'), null);
    assert.equal(normalizeLayer({ type: 'image', src: 'data:image/svg+xml;base64,AAAA' }, 'l1'), null);
    assert.equal(normalizeLayer({ type: 'image', src: PNG + 'A'.repeat(200000) }, 'l1'), null);
    assert.equal(normalizeLayer({ type: 'avatar', ref: 'c1' }, 'l1').ref, 'c1');
});

test('addLayer / removeLayer / updateLayer：不改原物件；新圖層在最上面；超過上限會丟錯', () => {
    const d0 = emptyDesign('badge');
    const { design: d1, layer: a } = addLayer(d0, { type: 'emoji', text: '🌙' });
    const { design: d2, layer: b } = addLayer(d1, { type: 'text', text: '早安' });
    assert.equal(d0.layers.length, 0);
    assert.deepEqual(d2.layers.map(l => l.id), [a.id, b.id]);
    assert.notEqual(a.id, b.id);
    assert.equal(removeLayer(d2, a.id).layers.length, 1);
    const d3 = updateLayer(d2, b.id, { x: 0.2, text: '晚安', scale: 100 });
    assert.equal(d3.layers[1].x, 0.2);
    assert.equal(d3.layers[1].text, '晚安');
    assert.equal(d3.layers[1].scale, 4);
    assert.equal(d2.layers[1].text, '早安');
    assert.equal(updateLayer(d2, b.id, { text: '' }).layers[1].text, '早安', '清空文字不合法，維持原樣');
    assert.throws(() => addLayer(d0, { type: 'text', text: '' }), /不完整/);
    let full = d0;
    for (let i = 0; i < MAX_LAYERS; i++) full = addLayer(full, { type: 'emoji', text: '⭐' }).design;
    assert.throws(() => addLayer(full, { type: 'emoji', text: '⭐' }), /最多/);
    // 刪掉後再新增，id 不會跟現有的撞在一起
    const ids = removeLayer(d2, a.id);
    const again = addLayer(ids, { type: 'emoji', text: '🌟' }).layer;
    assert.ok(!ids.layers.some(l => l.id === again.id));
});

test('moveLayer：上移／下移／置頂／置底；邊界不動', () => {
    let d = emptyDesign();
    for (const t of ['a', 'b', 'c']) d = addLayer(d, { type: 'text', text: t }).design;
    const ids = d.layers.map(l => l.id), text = x => x.layers.map(l => l.text).join('');
    assert.equal(text(moveLayer(d, ids[0], 'up')), 'bac');
    assert.equal(text(moveLayer(d, ids[2], 'down')), 'acb');
    assert.equal(text(moveLayer(d, ids[0], 'top')), 'bca');
    assert.equal(text(moveLayer(d, ids[2], 'bottom')), 'cab');
    assert.equal(moveLayer(d, ids[2], 'up'), d);
    assert.equal(moveLayer(d, ids[0], 'down'), d);
    assert.equal(moveLayer(d, 'zzz', 'up'), d);
    assert.equal(moveLayer(d, ids[0], 'sideways'), d);
});

test('duplicateLayer：複製一個稍微偏移的圖層，放最上面', () => {
    const { design } = addLayer(emptyDesign(), { type: 'emoji', text: '🌙', x: 0.4, y: 0.4 });
    const r = duplicateLayer(design, design.layers[0].id);
    assert.equal(r.design.layers.length, 2);
    assert.equal(r.layer.text, '🌙');
    assert.ok(r.layer.x > 0.4 && r.layer.y > 0.4);
    assert.notEqual(r.layer.id, design.layers[0].id);
    assert.equal(duplicateLayer(design, 'zzz').layer, null);
});

test('hitLayer：最上層優先；考慮旋轉與畫布寬高比；沒點到回傳 null', () => {
    let d = emptyDesign('badge');
    d = addLayer(d, { type: 'shape', shape: 'square', x: 0.5, y: 0.5, scale: 2 }).design; // 大的在下面
    const small = addLayer(d, { type: 'emoji', text: '🌙', x: 0.5, y: 0.5, scale: 0.5 });
    d = small.design;
    assert.equal(hitLayer(d, 0.5, 0.5), small.layer.id, '重疊時選最上面的');
    assert.equal(hitLayer(d, 0.5 + 0.25, 0.5), d.layers[0].id, '點在小圖外、大圖內');
    assert.equal(hitLayer(d, 0.95, 0.95), null);
    // 旋轉 90 度的細長文字：原本是橫的，轉直之後高度方向才點得到
    const t = addLayer(emptyDesign('badge'), { type: 'text', text: '一二三四五六', x: 0.5, y: 0.5, rot: 90 });
    const { w } = layerBox(t.layer);
    assert.equal(hitLayer(t.design, 0.5, 0.5 + w / 2 - 0.01), t.layer.id);
    assert.equal(hitLayer(t.design, 0.5 + w / 2 - 0.01, 0.5), null);
    // 立牌比較窄：同樣的比例座標下，水平方向的實際距離比較短
    assert.ok(aspectOf('standee') < aspectOf('badge'));
});

test('designCost 與定價一致；describeDesign 說得出文字與圖樣', () => {
    const d = normalizeDesign({ kind: 'standee', finish: 'emboss', layers: [{ type: 'text', text: '你好' }, { type: 'emoji', text: '🌙' }] });
    assert.equal(designCost(d), priceOf('standee', 'emboss', 'common'));
    const s = describeDesign(d, '月夜');
    assert.match(s, /月夜/);
    assert.match(s, /燙色立牌/);
    assert.match(s, /「你好」/);
    assert.match(s, /🌙/);
});

test('每一種商品都有畫布寬高比（新增商品忘了設定就會在這裡被抓到）', () => {
    assert.deepEqual(Object.keys(ASPECT).sort(), Object.keys(KINDS).sort());
    for (const kind of Object.keys(KINDS)) assert.ok(aspectOf(kind) > 0.3 && aspectOf(kind) < 2, kind);
});

test('placeNew：沒有位置表就原樣不動；照片依序放進下一個窗，其他東西跟著最後一張照片，文字用 ty，大小不超過那一格', () => {
    const slots = [{ x: 0.3, y: 0.2, ty: 0.3, fit: 0.375 }, { x: 0.7, y: 0.2, ty: 0.3, fit: 0.375 }];
    const text = { type: 'text', text: '文字', y: 0.78 }, img = { type: 'image', scale: 2 }, emoji = { type: 'emoji', scale: 1.6 };
    const have = (...types) => types.map(type => ({ type }));
    assert.deepEqual(placeNew(null, text), text);
    assert.deepEqual(placeNew(slots, img, []), { type: 'image', scale: 0.375 / 0.3, x: 0.3, y: 0.2 }); // 第一張進第一格，縮到不蓋到隔壁
    assert.equal(placeNew(slots, img, have('image')).x, 0.7);               // 第二張進第二格
    assert.equal(placeNew(slots, img, have('image', 'avatar')).x, 0.3);     // 窗都有了就從頭
    assert.equal(placeNew(slots, emoji, []).x, 0.3);                        // 還沒有照片：第一格
    assert.equal(placeNew(slots, emoji, have('image', 'image')).x, 0.7);    // 跟著最後一張照片
    assert.deepEqual(placeNew(slots, text, have('image')), { type: 'text', text: '文字', x: 0.3, y: 0.3 });
    assert.equal(placeNew(slots, { type: 'image', scale: 1 }, []).scale, 1); // 本來就比窗小：不放大
    assert.equal(placeNew([{ x: 0.5, y: 0.4, ty: 0.6 }], img, []).scale, 2);  // 沒有 fit：不縮
});

test('fitToWindows：在窗裡的不動；不在任何窗裡就移到最近的窗（文字放 ty）；太大的縮到放得進那一格；沒有硬性範圍的原樣不動', () => {
    const win = x => ({ x, y: 0.2, ty: 0.3, fit: 0.375, rx: 0.1875, ry: 0.15 });
    const slots = [win(0.3), win(0.7)];
    const L = o => ({ id: 'l1', type: 'emoji', text: '⭐', x: 0.5, y: 0.5, scale: 1, rot: 0, opacity: 1, color: '#000000', ...o });
    assert.deepEqual(fitToWindows(null, L()), L());
    assert.deepEqual(fitToWindows([{ x: 0.5, y: 0.4, ty: 0.6, fit: 0.78 }], L({ scale: 4 })), L({ scale: 4 })); // 沒有 rx：只是建議的位置，不動
    assert.deepEqual(fitToWindows(slots, L({ x: 0.7, y: 0.25 })), L({ x: 0.7, y: 0.25 })); // 在窗裡
    assert.deepEqual(fitToWindows(slots, L({ x: 0.55, y: 0.5 })), L({ x: 0.7, y: 0.2 }));  // 窗縫外：移到最近的窗
    assert.deepEqual(fitToWindows(slots, L({ type: 'text', text: '文字', x: 0.6, y: 0.8 })), L({ type: 'text', text: '文字', x: 0.7, y: 0.3 })); // 文字放 ty
    const big = fitToWindows(slots, L({ x: 0.3, y: 0.2, scale: 3 }));
    assert.ok(Math.abs(layerBox(big).w - 0.375) < 1e-9 && big.x === 0.3); // 縮到剛好放進窗，位置不動
    const wide = fitToWindows(slots, L({ type: 'text', text: '十二個字的文字會太寬喔喔', x: 0.3, y: 0.2 }));
    assert.ok(layerBox(wide).w <= 0.375 + 1e-9 || wide.scale === 0.2);
});

test('fitToWindows：只有一個窗的商品，越界的移進窗裡，但太大的不縮（整片鋪滿的背景圖形是正常的設計）', () => {
    const one = [{ x: 0.5, y: 0.4, ty: 0.6, fit: 0.78, rx: 0.39, ry: 0.32 }];
    const L = o => ({ id: 'l1', type: 'shape', shape: 'circle', x: 0.5, y: 0.4, scale: 3, rot: 0, opacity: 1, color: '#000000', ...o });
    assert.deepEqual(fitToWindows(one, L()), L());                      // 在窗裡又很大：不動
    assert.deepEqual(fitToWindows(one, L({ y: 0.9 })), L({ y: 0.4 })); // 在窗外面：移進窗裡，大小不變
});

test('敘述（desc）：normalizeDesign 留住並夾在上限內，空的就不存；AI 看得到敘述，也知道哪些圖片沒有敘述', () => {
    assert.equal('desc' in normalizeDesign({ kind: 'badge', desc: '   ' }), false);
    assert.equal(normalizeDesign({ kind: 'badge', desc: '  戴著貓耳的\n月亮  ' }).desc, '戴著貓耳的 月亮');
    assert.equal(normalizeDesign({ kind: 'badge', desc: '字'.repeat(100) }).desc.length, MAX_DESC);
    const base = { kind: 'badge', layers: [{ type: 'image', src: PNG }, { type: 'avatar', ref: 'c1' }] };
    const without = normalizeDesign(base), withDesc = normalizeDesign({ ...base, desc: '粉色背景的小熊' });
    assert.match(describeDesign(without), /含 2 張圖片或頭像（沒有敘述，看不出內容）/);
    assert.match(describeDesign(withDesc), /含 2 張圖片或頭像，/);
    assert.doesNotMatch(describeDesign(withDesc), /沒有敘述/);
    assert.match(describeDesign(withDesc), /敘述：粉色背景的小熊/);
    assert.doesNotMatch(describeDesign(normalizeDesign({ kind: 'badge', layers: [{ type: 'text', text: '早安' }] })), /敘述|圖片/, '只有文字與貼圖的設計，AI 本來就看得懂，不囉嗦');
});

test('needsDescription：有圖片或頭像又沒敘述才需要提醒', () => {
    const img = [{ type: 'image', src: PNG }];
    assert.equal(needsDescription(normalizeDesign({ kind: 'badge', layers: img })), true);
    assert.equal(needsDescription(normalizeDesign({ kind: 'badge', layers: [{ type: 'avatar', ref: 'c1' }] })), true);
    assert.equal(needsDescription(normalizeDesign({ kind: 'badge', layers: img, desc: '小熊' })), false);
    assert.equal(needsDescription(normalizeDesign({ kind: 'badge', layers: [{ type: 'text', text: '早安' }, { type: 'emoji', text: '🌙' }] })), false);
});
