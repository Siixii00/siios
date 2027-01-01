import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOK_GROUPS, DEFAULT_LOOK, sanitizeLook, randomLook, spriteSvg, inactiveReason } from '../../js/apps/dating/pixel.js';
import { OUTFIT, outfitToLook, isVisible, sanitizeValues } from '../../js/apps/dating/design-specs.js';

// 使用者選了某個欄位的選項，小人卻完全沒變：介面要在那個欄位旁邊說明，不能讓人以為選了沒套用
const FIELDS = LOOK_GROUPS.flatMap(g => g.fields).map(([key, label, list]) => ({ key, label, n: list.length }));
const lcg = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const rng = lcg(20261202);
const SAMPLES = Array.from({ length: 300 }, () => sanitizeLook({ ...randomLook(rng), hairpin: 0, charm: 0 }));
const allSame = (look, f) => new Set(Array.from({ length: f.n }, (_, i) => spriteSvg({ ...look, [f.key]: i }))).size === 1;

test('小人：說「看不出來」的欄位，真的畫不出差別；沒說的，一定看得出來', () => {
    for (const f of FIELDS) for (const look of SAMPLES) {
        const why = inactiveReason(look, f.key);
        assert.equal(Boolean(why), allSame(look, f), `${f.key}（${f.label}）在 ${JSON.stringify(look)}：說明=${JSON.stringify(why)}`);
    }
});

test('小人：每個說看不出來的欄位都有說明文字，而且在預設狀態下最常見的三種情形（配件色、挑染、瞳色）都攔得到', () => {
    assert.ok(inactiveReason({ ...DEFAULT_LOOK }, 'gearColor'), '預設沒戴配件，配件色選了也看不出來');
    assert.ok(inactiveReason({ ...DEFAULT_LOOK }, 'hairTip'), '預設短髮沒有挑染');
    assert.ok(inactiveReason({ ...DEFAULT_LOOK, eyes: 1 }, 'eyeColor'), '笑眼看不到瞳孔');
    assert.equal(inactiveReason({ ...DEFAULT_LOOK, headgear: 4 }, 'gearColor'), '');
    assert.equal(inactiveReason({ ...DEFAULT_LOOK, neckwear: 1 }, 'gearColor'), '', '圍巾也吃配件色');
    assert.equal(inactiveReason({ ...DEFAULT_LOOK, hair: 2 }, 'hairTip'), '');
});

test('小人：頭上的每個選項畫出來都不一樣（圓框眼鏡不能和眼鏡一模一樣）', () => {
    const n = LOOK_GROUPS.flatMap(g => g.fields).find(f => f[0] === 'headgear')[2].length;
    const svgs = Array.from({ length: n }, (_, i) => spriteSvg({ ...DEFAULT_LOOK, headgear: i }));
    assert.equal(new Set(svgs).size, n);
});

test('衣服設計器：欄位什麼時候出現，和小人實際畫得出來的一致（圍巾的顏色選得到、眼鏡不會出現配件色）', () => {
    const base = sanitizeValues(OUTFIT, {});
    const show = (patch, key) => isVisible(OUTFIT.fields.find(f => f.key === key), { ...base, ...patch });
    assert.equal(show({ headgear: 0, neckwear: 1 }, 'gearColor'), true, '只戴圍巾也要能選顏色');
    assert.equal(show({ headgear: 0, neckwear: 3 }, 'gearColor'), true);
    assert.equal(show({ headgear: 0, neckwear: 0 }, 'gearColor'), false);
    assert.equal(show({ headgear: 1, neckwear: 0 }, 'gearColor'), false, '眼鏡沒有配件色');
    assert.equal(show({ headgear: 4, neckwear: 0 }, 'gearColor'), true);
    assert.equal(show({ shoes: 4 }, 'shoeColor'), false);
    assert.equal(show({ shoes: 0 }, 'shoeColor'), true);
    assert.equal(show({ top: 7 }, 'topPattern'), false);
    assert.equal(show({ top: 0 }, 'topPattern'), true);
    // 逐一核對：顯示出來的顏色／花紋欄位，換選項小人一定有變；不顯示的，一定沒變
    const rnd = lcg(7);
    for (let k = 0; k < 300; k++) {
        const v = sanitizeValues(OUTFIT, Object.fromEntries(OUTFIT.fields.map(f => [f.key, f.kind === 'choice' ? Math.floor(rnd() * f.options.length) : f.kind === 'color' ? f.palette[Math.floor(rnd() * f.palette.length)].hex : ''])));
        for (const key of ['topColor', 'topPattern', 'outerColor', 'bottomColor', 'shoeColor', 'gearColor']) {
            const f = OUTFIT.fields.find(x => x.key === key);
            const variants = f.kind === 'color' ? f.palette.map(p => p.hex) : f.options.map((_, i) => i);
            const sig = new Set(variants.map(x => spriteSvg({ ...DEFAULT_LOOK, ...outfitToLook({ ...v, [key]: x }) }))).size;
            assert.equal(isVisible(f, v), sig > 1, `${key} 在 ${JSON.stringify(v)}`);
        }
    }
});
