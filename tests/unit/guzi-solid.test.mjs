import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, KIND_GROUPS, priceOf, selectable } from '../../js/apps/guzi-guide/data.js';
import { isSolid, solidOf, mainOf, normalizeParts, partsOf, colorName, partsText, formKinds } from '../../js/apps/guzi-guide/form3d.js';
import { emptyDesign, normalizeDesign, setKind, describeDesign, addLayer, aspectOf } from '../../js/apps/guzi-guide/design.js';
import { drawDesign, slotsOf, outlineOf } from '../../js/apps/guzi-guide/canvas-render.js';
import { detailRows } from '../../js/apps/guzi-guide/album-core.js';
import { boundsOf } from '../../js/apps/guzi-guide/outline.js';
import { buildDesignMessages, parseDesignReply } from '../../js/apps/guzi-guide/char-design.js';

const SOLID_KINDS = ['figure', 'plush', 'capsule', 'acrylic_cube'];
const DISC_KINDS = ['cd', 'vinyl', 'cassette']; // 音樂周邊也是立體實物的一種，細節在 guzi-disc.test.mjs
const HEX = /^#[0-9a-f]{6}$/;

test('立體實物都登記了：四種玩具在「立體實物」分組、三種音樂周邊在「音樂周邊」分組，都是立體外形、有價格', () => {
    assert.ok(KIND_GROUPS.includes('立體實物') && KIND_GROUPS.includes('音樂周邊'));
    for (const k of DISC_KINDS) { assert.equal(KINDS[k].group, '音樂周邊', k); assert.ok(priceOf(k) > 0, k); }
    assert.deepEqual(formKinds().filter(isSolid).sort(), [...SOLID_KINDS, 'cotton_doll', ...DISC_KINDS].sort()); // 棉花娃娃的細節在 guzi-doll.test.mjs
    for (const k of SOLID_KINDS) {
        assert.equal(KINDS[k].group, '立體實物', k);
        assert.ok(priceOf(k) > 0, k);
    }
    assert.ok(!isSolid('badge') && !isSolid('不存在'));
    assert.equal(solidOf('mug'), null);
});

test('每一種立體實物的部位：key 不重複、預設值合法、款式至少兩種、有主色；臉在球面上的（有 face）角度合理', () => {
    for (const k of SOLID_KINDS) {
        const s = solidOf(k), keys = s.parts.map(p => p.key);
        assert.equal(new Set(keys).size, keys.length, `${k} 的部位 key 不重複`);
        assert.ok(HEX.test(s.main.def) && s.main.label, `${k} 的主色`);
        for (const p of s.parts) {
            assert.ok(p.label, `${k}.${p.key} 的名稱`);
            if (p.choices) { assert.ok(p.choices.length >= 2 && p.choices.some(([id]) => id === p.def), `${k}.${p.key} 的款式`); }
            else assert.ok(HEX.test(p.def), `${k}.${p.key} 的預設色`);
        }
        if (s.face) assert.ok(s.face.half > 10 && s.face.half < 80 && Math.abs(s.face.el) + s.face.half < 89, `${k} 的臉角度`);
    }
    assert.equal(solidOf('acrylic_cube').face, null); // 立方的臉是浮在中間的插片，不貼球面
});

test('normalizeParts：缺的用預設、壞顏色與不存在的款式退回預設、顏色轉小寫；不是立體商品回傳 null', () => {
    assert.deepEqual(normalizeParts('figure', null), { hair: '#5b4636', outfit: '#8fb8de', base: '#f2e4cf', style: 'cap' });
    const p = normalizeParts('figure', { hair: '#FF0000', outfit: 'red', base: 123, style: 'twin', extra: '#000000' });
    assert.deepEqual(p, { hair: '#ff0000', outfit: '#8fb8de', base: '#f2e4cf', style: 'twin' });
    assert.equal(normalizeParts('figure', { style: 'afro' }).style, 'cap');
    assert.equal(normalizeParts('badge', { hair: '#ff0000' }), null);
    assert.equal(partsOf({ kind: 'plush' }).style, 'bear');
    assert.equal(partsOf({ kind: 'tote' }), null);
});

test('normalizeDesign：立體實物留下整理過的 parts，其他商品就算帶了 parts 也丟掉', () => {
    const d = normalizeDesign({ kind: 'plush', parts: { style: 'bunny', belly: '#112233', paw: 'x' } });
    assert.deepEqual(d.parts, { inner: '#f2b5b5', belly: '#112233', paw: '#d9a679', style: 'bunny' });
    assert.deepEqual(normalizeDesign({ kind: 'plush' }).parts, normalizeParts('plush', null)); // 沒給也補上預設
    assert.equal('parts' in normalizeDesign({ kind: 'badge', parts: { hair: '#ff0000' } }), false);
    assert.equal(normalizeDesign({ kind: 'figure' }).bg, mainOf('figure'), '沒給 bg：立體實物用自己的主色預設');
    assert.equal(normalizeDesign({ kind: 'badge' }).bg, '#fff8f0');
    assert.deepEqual(normalizeDesign(normalizeDesign({ kind: 'capsule', parts: { top: '#aabbcc' } })), normalizeDesign({ kind: 'capsule', parts: { top: '#aabbcc' } })); // 整理兩次一樣
});

test('setKind：換到立體實物會帶預設部位與主色；換走就拿掉；自己挑過的主色保留', () => {
    const badge = emptyDesign('badge');
    const fig = setKind(badge, 'figure');
    assert.equal(fig.kind, 'figure');
    assert.deepEqual(fig.parts, normalizeParts('figure', null));
    assert.equal(fig.bg, mainOf('figure'), '還是預設底色，就換成公仔的膚色預設');
    const back = setKind(fig, 'badge');
    assert.equal('parts' in back, false);
    assert.equal(back.bg, '#fff8f0', '公仔的預設膚色換走後回到一般預設底色');
    const mine = setKind({ ...badge, bg: '#123456' }, 'plush');
    assert.equal(mine.bg, '#123456', '自己挑的底色不被蓋掉');
    const fig2 = { ...fig, parts: { ...fig.parts, hair: '#ff0000' }, layers: addLayer(fig, { type: 'emoji', text: '🙂' }).design.layers };
    const plush = setKind(fig2, 'plush');
    assert.equal(plush.bg, mainOf('plush'));
    assert.deepEqual(plush.parts, normalizeParts('plush', null), '部位換成新種類的預設');
    assert.equal(plush.layers.length, 1, '圖層留著');
    assert.equal(setKind(fig, 'figure'), fig, '同一種不變');
    assert.equal(setKind(fig, '不存在'), fig);
});

test('colorName：幾個代表色叫得出大概的名字', () => {
    const cases = { '#000000': '黑', '#ffffff': '白', '#808080': '灰', '#5b4636': '深棕', '#ff0000': '紅', '#ffc0cb': '粉紅', '#8fb8de': '藍', '#cfe8f7': '淺藍', '#3a7d44': '綠', '#ffd34f': '黃', '#9b59b6': '紫', '#fbe3d0': '淺橘' };
    for (const [hex, name] of Object.entries(cases)) assert.equal(colorName(hex), name, hex);
});

test('partsText：主色、各部位的顏色名與款式；describeDesign 把它放在種類後面，其他商品的描述不變', () => {
    const d = normalizeDesign({ kind: 'figure', bg: '#fbe3d0', parts: { hair: '#5b4636', style: 'twin' } });
    assert.equal(partsText(d), '膚色淺橘、髮色深棕、衣服藍、底座淺橘、雙馬尾');
    assert.ok(describeDesign(d, '小圓').startsWith('小圓：一般公仔（膚色淺橘、髮色深棕、衣服藍、底座淺橘、雙馬尾），0 個圖層'));
    assert.equal(partsText(emptyDesign('badge')), '');
    assert.equal(describeDesign(emptyDesign('badge')), '一般吧唧，0 個圖層');
    assert.ok(partsText({ ...emptyDesign('plush'), bg: 'zzz' }).startsWith('毛色'), '壞底色用預設色');
});

// ───── 2D 正面圖與 AI ─────
function fakeCtx() {
    const calls = [], sets = [], gradient = () => ({ addColorStop() {} });
    return {
        calls, sets,
        ctx: new Proxy({}, {
            get(t, prop) {
                if (/^create(Linear|Radial|Conic)Gradient$/.test(prop)) return (...a) => { calls.push([prop, a]); return gradient(); };
                if (prop in t) return t[prop];
                return (...a) => { calls.push([prop, a]); };
            },
            set(t, prop, v) { t[prop] = v; sets.push([prop, v]); return true; }
        })
    };
}
const fills = d => { const f = fakeCtx(); drawDesign(f.ctx, d, 300, Math.round(300 / aspectOf(d.kind))); return new Set(f.sets.filter(s => s[0] === 'fillStyle').map(s => s[1])); };

test('2D 正面圖：部位的顏色真的畫出來（髮色、衣服、底座、毛色、肚皮、上半殼、小東西、方塊、燈座）', () => {
    const mk = (kind, parts, bg) => normalizeDesign({ kind, bg, parts });
    assert.ok(fills(mk('figure', { hair: '#aa0001', outfit: '#00aa02', base: '#0000aa' })).has('#aa0001'));
    assert.ok(fills(mk('figure', { hair: '#aa0001', outfit: '#00aa02', base: '#0000aa' })).has('#00aa02'));
    assert.ok(fills(mk('figure', { base: '#0000aa' })).has('#0000aa'));
    assert.ok(fills(mk('plush', { belly: '#aa0003', paw: '#00aa04', inner: '#0000aa' }, '#112233')).has('#aa0003'));
    assert.ok(fills(mk('plush', { belly: '#aa0003', paw: '#00aa04' }, '#112233')).has('#112233'), '毛色就是底色');
    assert.ok(fills(mk('capsule', { top: '#aa0005', prize: '#00aa06', ring: '#0000aa' })).has('#aa0005'));
    assert.ok(fills(mk('capsule', { prize: '#00aa06' })).has('#00aa06'));
    assert.ok(fills(mk('acrylic_cube', { tint: '#aa0007', base: '#00aa08' })).has('#aa0007'));
    assert.ok(fills(mk('acrylic_cube', { tint: '#aa0007', base: '#00aa08' })).has('#00aa08'));
    const style = (kind, st) => { const f = fakeCtx(); drawDesign(f.ctx, normalizeDesign({ kind, parts: { style: st } }), 300, 330); return JSON.stringify(f.calls); };
    assert.notEqual(style('figure', 'cap'), style('figure', 'twin'));
    assert.notEqual(style('figure', 'twin'), style('figure', 'bun'));
    assert.notEqual(style('plush', 'bear'), style('plush', 'cat'));
    assert.notEqual(style('plush', 'cat'), style('plush', 'bunny'));
});

test('臉的預設位置：每一種立體實物都有硬性範圍，在畫布裡，而且就是畫出來的臉（印刷範圍）的外框', () => {
    for (const k of SOLID_KINDS) {
        const [s] = slotsOf(k), W = 400, H = Math.round(W / aspectOf(k)), b = boundsOf(outlineOf(k, W, H, 'art')[0].outline);
        assert.ok(s.rx > 0 && s.ry > 0 && s.x - s.rx >= 0 && s.x + s.rx <= 1 && s.y - s.ry >= 0 && s.y + s.ry <= 1, `${k} 的範圍在畫布內`);
        const near = (a, c) => Math.abs(a - c) < 1.5;
        assert.ok(near((s.x - s.rx) * W, b.x0) && near((s.x + s.rx) * W, b.x1) && near((s.y - s.ry) * H, b.y0) && near((s.y + s.ry) * H, b.y1), `${k} 的範圍與畫出來的臉一致`);
        assert.ok(s.ty > s.y - s.ry && s.ty < s.y + s.ry, `${k} 的文字位置在臉裡`);
    }
});

test('AI 設計：提示詞列出立體實物的部位與可填的值；回覆的 parts 被整理，圖層被移進臉裡；其他種類帶 parts 會被丟掉', () => {
    const sys = buildDesignMessages({ charName: '小明', state: { balance: 300 } })[0].content;
    for (const k of [...SOLID_KINDS, 'cotton_doll']) {
        const line = sys.split('\n').find(l => l.startsWith(`  - ${k}（${KINDS[k].name}）：bg 是`));
        assert.equal(!!line, selectable(k), `${k} 的部位說明`); // 舊款（公仔、絨毛玩偶）不再讓 AI 選，所以不在提示詞裡
        if (line) for (const p of solidOf(k).parts) assert.ok(line.includes(`"${p.key}"`) && line.includes(p.label), `${k}.${p.key}`);
    }
    assert.ok(!sys.includes('"style":"cap｜twin｜bun"'));
    assert.match(sys, /"style":"plain｜print"/);
    const r = parseDesignReply(JSON.stringify({ name: '小圓', why: '想做', kind: 'figure', finish: 'plain', bg: '#FBE3D0', parts: { hair: '#112233', style: 'twin', outfit: 'bad' },
        layers: [{ type: 'emoji', text: '🙂', x: 0.5, y: 0.9, scale: 1.2 }, { type: 'text', text: '晚安', x: 0.5, y: 0.1 }] }));
    assert.deepEqual(r.design.parts, { hair: '#112233', outfit: '#8fb8de', base: '#f2e4cf', style: 'twin' });
    const [s] = slotsOf('figure');
    for (const l of r.design.layers) assert.ok(Math.abs(l.x - s.x) <= s.rx + 1e-9 && Math.abs(l.y - s.y) <= s.ry + 1e-9, `${l.type} 在臉外面`);
    const badge = parseDesignReply(JSON.stringify({ name: 'x', kind: 'badge', layers: [{ type: 'emoji', text: '🌙' }], parts: { hair: '#ff0000' } })).design;
    assert.equal('parts' in badge, false);
    const noParts = parseDesignReply(JSON.stringify({ name: 'x', kind: 'capsule', layers: [{ type: 'emoji', text: '🌙' }] })).design;
    assert.deepEqual(noParts.parts, normalizeParts('capsule', null), '沒給 parts 就用預設');
});

test('圖鑑詳情頁：立體實物多一列「外觀」（主色與各部位），其他商品與手動收藏沒有這一列', () => {
    const item = (kind, extra = {}) => ({ id: 1, name: 'x', kind, finish: 'plain', category: '其他', design: normalizeDesign({ kind, parts: { style: 'bun' } }), ...extra });
    const look = rows => rows.find(([k]) => k === '外觀')?.[1];
    assert.equal(look(detailRows(item('figure'))), '膚色淺橘、髮色深棕、衣服藍、底座淺橘、包包頭');
    assert.equal(look(detailRows(item('badge'))), undefined);
    assert.equal(look(detailRows({ id: 2, name: '手動', category: '其他' })), undefined);
});
