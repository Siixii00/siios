import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    SPECS, MAKEUP, JEWELRY, OUTFIT, outfitToLook, lookToOutfit, initialOutfits, optionsOf, isVisible, sanitizeValues, sanitizeDesignOf, defaultDesignOf, describeDesign, sanitizeLib, wornDesigns, wornText, MAX_LIB,
    fallbackCharDesign, buildDesignPrompt, parseDesign, fallbackDesignOpinion, buildDesignOpinionPrompt, valuesFromRow
} from '../../js/apps/dating/design-specs.js';
import { STAGES } from '../../js/apps/dating/dating-data.js';
import { DEFAULT_LOOK, sanitizeLook, TOPS, SHOES } from '../../js/apps/dating/pixel.js';

const STYLE_SAMPLES = { gentle: '溫柔體貼', cool: '冷靜理性', lively: '活潑開朗', romantic: '浪漫深情', mystic: '神秘成熟', artsy: '文藝憂鬱' };

test('規格：欄位不重複、選項夠多、顏色欄位有調色盤與名稱', () => {
    for (const spec of Object.values(SPECS)) {
        const keys = spec.fields.map(f => f.key);
        assert.equal(new Set(keys).size, keys.length, spec.key);
        for (const f of spec.fields) {
            assert.ok(f.label && ['choice', 'color', 'text'].includes(f.kind), f.key);
            if (f.kind === 'choice') for (let t = 0; t < 4; t++) assert.ok(optionsOf(f, { type: t }).length >= 2, f.key);
            if (f.kind === 'color') {
                assert.ok(f.palette.length >= 5);
                assert.equal(new Set(f.palette.map(p => p.name)).size, f.palette.length);
                for (const p of f.palette) assert.match(p.hex, /^#[0-9a-f]{6}$/);
            }
        }
        for (const row of Object.values(spec.byStyle || {})) assert.ok(row.length <= spec.fields.length);
        assert.ok(spec.byStyle || spec.fromStyle, '沒有 AI 時要能依風格挑');
        assert.deepEqual(Object.keys(spec.poems).sort(), ['artsy', 'cool', 'gentle', 'lively', 'mystic', 'romantic']);
    }
});

test('整理：壞掉的值補預設；款式的選項依種類；色名換色碼；刻字截短', () => {
    assert.deepEqual(sanitizeValues(MAKEUP, undefined).base, 0);
    const m = sanitizeValues(MAKEUP, { blush: 3, blushColor: '玫瑰', lips: 99, lipColor: '#ABCDEF', extras: 4 });
    assert.deepEqual([m.blush, m.blushColor, m.lips, m.lipColor, m.extras], [3, '#e8788a', 0, '#abcdef', 4]);
    const ring = sanitizeValues(JEWELRY, { type: 0, style: 3 }), earring = sanitizeValues(JEWELRY, { type: 1, style: 3 });
    assert.equal(ring.style, 3);
    assert.equal(earring.style, 3);
    assert.equal(sanitizeValues(JEWELRY, { type: 0, style: 9 }).style, 0);
    assert.equal(sanitizeValues(JEWELRY, { engraving: '  永遠愛你永遠愛你永遠 ' }).engraving, '永遠愛你永遠愛你');
    const d = sanitizeDesignOf(JEWELRY, { name: '  ', v: { type: 2, style: 2 }, note: 'x'.repeat(300), id: 'i'.repeat(80) });
    assert.equal(d.name, '我的飾品');
    assert.equal(d.note.length, 200);
    assert.equal(d.id.length, 40);
    for (const spec of Object.values(SPECS)) assert.deepEqual(sanitizeDesignOf(spec, sanitizeDesignOf(spec, { v: { lips: 3 } })), sanitizeDesignOf(spec, { v: { lips: 3 } }));
    const hidden = MAKEUP.fields.find(f => f.key === 'blushColor');
    assert.equal(isVisible(hidden, { blush: 0 }), false);
    assert.equal(isVisible(hidden, { blush: 1 }), true);
});

test('文字描述：妝容、飾品都寫成字（模型看不到圖）', () => {
    assert.equal(describeDesign(MAKEUP, defaultDesignOf(MAKEUP)), '底妝自然；睫毛自然；眉形自然');
    const m = sanitizeDesignOf(MAKEUP, { note: '像春天', v: { base: 2, blush: 1, blushColor: '#f4a6a0', eyeshadow: 2, shadowColor: '#c98a8a', eyeliner: 2, lashes: 2, brows: 1, lips: 5, lipColor: '#c8365a', extras: 3 } });
    const text = describeDesign(MAKEUP, m);
    for (const w of ['底妝水光', '腮紅蘋果肌（蜜桃）', '眼影漸層（玫瑰粉）', '眼線貓眼上揚', '睫毛娃娃感', '眉形平直', '唇妝水光（正紅）', '點綴臉頰小愛心', '設計想法：像春天']) assert.ok(text.includes(w), w);
    assert.equal(describeDesign(JEWELRY, defaultDesignOf(JEWELRY)), '黃金素圈戒指；不鑲石頭');
    const j = sanitizeDesignOf(JEWELRY, { v: { type: 1, metal: 1, style: 1, stone: 5, size: 1, engraving: 'A&Y' } });
    assert.equal(describeDesign(JEWELRY, j), '玫瑰金水滴垂墜耳環；中顆珍珠；內側刻字「A&Y」');
    assert.equal(describeDesign(JEWELRY, { v: { type: 0, metal: 4, style: 3, stone: 2, stoneColor: '#d6304a', size: 2 } }), '黑金麻花戒指；大顆紅寶石心形');
});

test('收藏：最多 20 組；每個部位只戴一件，部位對不上的丟掉', () => {
    const mk = (spec, n, type = 0) => Array.from({ length: n }, (_, i) => sanitizeDesignOf(spec, { id: 'd' + i, v: { type } }));
    const lib = sanitizeLib(JEWELRY, { designs: [...mk(JEWELRY, 25), { v: {} }], worn: { 0: 'd3', 1: 'd4', x: 'd1', 2: 'nope' } });
    assert.equal(lib.designs.length, MAX_LIB);
    assert.deepEqual(lib.worn, { 0: 'd3' }, '耳環那格放了戒指的設計 → 丟掉');
    const two = sanitizeLib(JEWELRY, { designs: [sanitizeDesignOf(JEWELRY, { id: 'r', v: { type: 0 } }), sanitizeDesignOf(JEWELRY, { id: 'e', v: { type: 1 } })], worn: { 0: 'r', 1: 'e' } });
    assert.deepEqual(wornDesigns(JEWELRY, two).map(d => d.id), ['r', 'e']);
    assert.ok(wornText(JEWELRY, two).includes('戒指') && wornText(JEWELRY, two).includes('耳環'));
    assert.equal(wornText(MAKEUP, sanitizeLib(MAKEUP, undefined)), '');
    const mlib = sanitizeLib(MAKEUP, { designs: mk(MAKEUP, 2), worn: { all: 'd1' } });
    assert.deepEqual(mlib.worn, { all: 'd1' });
});

test('沒有 AI 時角色依個性挑：每種風格都合法、同一天固定、台詞依階段', () => {
    for (const spec of Object.values(SPECS)) {
        for (const [style, personality] of Object.entries(STYLE_SAMPLES)) {
            const base = { charId: 'c1', personality, charName: '小夜', userName: '阿明', day: '2026-01-01', stageId: 'lover' };
            const a = fallbackCharDesign(spec, base);
            assert.deepEqual(a, fallbackCharDesign(spec, base), `${spec.key}/${style}`);
            assert.deepEqual(sanitizeDesignOf(spec, a.design), a.design);
            assert.equal(a.design.by, 'char');
            assert.ok(a.design.name.includes('小夜') && a.line.includes(spec.poems[style]), `${spec.key}/${style}`);
        }
        const lines = new Set(['stranger', 'friend', 'close', 'lover', 'engaged', 'married'].map(id => fallbackCharDesign(spec, { charId: 'c', personality: '溫柔', charName: '小夜', stageId: id }).line));
        assert.equal(lines.size, 4);
    }
    const v = valuesFromRow(MAKEUP, MAKEUP.byStyle.romantic);
    assert.equal(v.blushColor, '#e8788a');
    assert.equal(valuesFromRow(JEWELRY, JEWELRY.byStyle.mystic).stoneColor, '#d6304a');
});

test('請角色設計：提示詞列出欄位與選項；解析 JSON（款式的名字依種類）；格式不對回傳 null', () => {
    const args = { charName: '小夜', userName: '阿明', personality: '浪漫', stage: STAGES[2], dates: 5, userLook: '粉紫長髮', season: '秋天' };
    const p = buildDesignPrompt(JEWELRY, args);
    for (const w of ['小夜', '阿明', '約會過 5 次', '粉紫長髮', 'type（種類）', '戒指、耳環、項鍊、手鍊', '黑金', '紅寶石', '"values"', '種類為耳環時：耳釘、水滴垂墜']) assert.ok(p.includes(w), w);
    assert.ok(buildDesignPrompt(MAKEUP, args).includes('lips（唇妝）：素唇、滿唇'));

    const raw = '```json\n' + JSON.stringify({ name: '星屑', note: '像你說的星星', line: '（遞出）「給你。」', values: { type: '耳環', metal: '玫瑰金', style: '水滴垂墜', stone: '圓潤寶石', stoneColor: '紫水晶', size: '中', engraving: 'Y' } }) + '\n```';
    const r = parseDesign(JEWELRY, raw);
    assert.deepEqual([r.design.v.type, r.design.v.metal, r.design.v.style, r.design.v.stone, r.design.v.stoneColor, r.design.v.size, r.design.v.engraving], [1, 1, 1, 6, '#9a62d0', 1, 'Y']);
    assert.equal(r.design.by, 'char');
    assert.equal(r.note, '像你說的星星');
    assert.equal(parseDesign(MAKEUP, JSON.stringify({ values: { lips: '水光', lipColor: '酒紅', blush: '蘋果肌' } })).design.v.lipColor, '#8f2f3f');
    assert.equal(parseDesign(MAKEUP, '不是 JSON'), null);
    assert.equal(parseDesign(MAKEUP, '{"name":"x"}'), null);
    assert.equal(parseDesign(MAKEUP, '{ 壞掉'), null);
});

test('問角色的意見：配色合風格就高分；同樣的輸入同樣的結果；提示詞帶設計的文字', () => {
    const cool = fallbackCharDesign(MAKEUP, { charId: 'c', personality: '冷靜理性', charName: '小夜' }).design;
    const hi = fallbackDesignOpinion(MAKEUP, { personality: '冷靜理性', design: cool, charName: '小夜', stageId: 'lover' });
    assert.ok(hi.score >= 4);
    const lively = defaultDesignOf(MAKEUP);
    const lo = fallbackDesignOpinion(MAKEUP, { personality: '冷靜理性', design: lively, charName: '小夜', stageId: 'lover' });
    assert.ok(lo.score < hi.score);
    assert.deepEqual(lo, fallbackDesignOpinion(MAKEUP, { personality: '冷靜理性', design: lively, charName: '小夜', stageId: 'lover' }));
    assert.ok(hi.line.includes('小夜'));
    const p = buildDesignOpinionPrompt(JEWELRY, { charName: '小夜', userName: '阿明', designText: '黃金素圈戒指；不鑲石頭', stage: STAGES[1], dates: 3 });
    assert.ok(p.includes('黃金素圈戒指；不鑲石頭') && p.includes('金工飾品') && p.includes('<score>') && p.includes('約會過 3 次'));
});

test('衣服：自訂顏色只能是調色盤裡的（小人才畫得出來）；預設值；文字描述含布料、版型、細節', () => {
    const d = sanitizeValues(OUTFIT, { topColor: '#123456', bottomColor: '朱紅', top: 1 });
    assert.equal(d.topColor, '#3f5a6e', '不在調色盤的色碼 → 預設色');
    assert.equal(d.bottomColor, '#b4503f');
    assert.equal(d.sleeve, 1);
    const v = sanitizeValues(OUTFIT, { top: 4, topColor: '#d98aa0', topPattern: 2, sleeve: 3, neckline: 1, fabric: 6, fit: 1, detail: 4, style: 1, bottom: 3, bottomColor: '#e9e4da', shoes: 3, socks: 1, note2: '袖口繡了小星星' });
    const text = OUTFIT.describe(v);
    for (const w of ['甜美風', '桃粉格紋長袖毛衣', '針織', '寬鬆', 'V 領', '刺繡', '生成白長裙', '白短襪', '袖口繡了小星星']) assert.ok(text.includes(w), w);
    assert.ok(!OUTFIT.describe(sanitizeValues(OUTFIT, { top: 6 })).includes('長褲'), '洋裝沒有下身');
    assert.equal(isVisible(OUTFIT.fields.find(f => f.key === 'bottom'), { top: 6 }), false);
    assert.equal(isVisible(OUTFIT.fields.find(f => f.key === 'bottom'), { top: 0 }), true);
});

test('衣服 ↔ 小人：設計換成小人的選項，再換回來不變', () => {
    const look = sanitizeLook({ ...DEFAULT_LOOK, top: 3, topColor: 7, topPattern: 1, bottom: 2, bottomColor: 4, shoes: 1, shoeColor: 6, socks: 2, headgear: 4, gearColor: 2, neckwear: 3, bag: 1 });
    const v = lookToOutfit(look);
    assert.deepEqual(outfitToLook(v), { top: 3, topColor: 7, topPattern: 1, bottom: 2, bottomColor: 4, shoes: 1, shoeColor: 6, socks: 2, headgear: 4, gearColor: 2, neckwear: 3, bag: 1, outer: 0, outerColor: 6 });
    const patched = sanitizeLook({ ...look, ...outfitToLook(sanitizeValues(OUTFIT, { top: 6, topColor: '#d98aa0', shoes: 3 })) });
    assert.equal(patched.top, 6);
    assert.equal(patched.topColor, 7);
    assert.equal(patched.shoes, 3);
    assert.equal(patched.hair, look.hair, '只換衣服，臉和頭髮不動');
});

test('初始衣櫃：只有兩件（日常服、依個性的外出服），id 固定、同樣的角色同樣的衣櫃', () => {
    const look = sanitizeLook({ ...DEFAULT_LOOK, top: 0, topColor: 1 });
    const a = initialOutfits({ look, personality: '冷靜理性', charId: 'c1' }), b = initialOutfits({ look, personality: '冷靜理性', charId: 'c1' });
    assert.deepEqual(a, b);
    assert.deepEqual(a.map(d => d.id), ['init-daily', 'init-out']);
    assert.equal(a[0].name, '日常服');
    assert.equal(a[0].v.top, look.top);
    assert.equal(a[1].v.top, 5, '冷靜 → 襯衫');
    assert.notDeepEqual(a[0].v, a[1].v);
    for (const d of a) assert.deepEqual(sanitizeDesignOf(OUTFIT, d), d);
    assert.equal(initialOutfits({ look, personality: '浪漫', charId: 'c1' })[1].v.top, 6, '浪漫 → 洋裝');
    assert.equal(sanitizeLib(OUTFIT, { designs: a, worn: { all: 'init-out' }, init: true }).init, true);
    assert.equal(sanitizeLib(OUTFIT, undefined).init, false);
});

test('角色替你設計衣服：用依風格的備用；提示詞有衣服的欄位', () => {
    for (const [style, personality] of Object.entries(STYLE_SAMPLES)) {
        const r = fallbackCharDesign(OUTFIT, { charId: 'c1', personality, charName: '小夜', userName: '阿明', day: '2026-01-01', stageId: 'close' });
        assert.deepEqual(sanitizeDesignOf(OUTFIT, r.design), r.design, style);
        assert.ok(r.line.includes(OUTFIT.poems[style]), style);
    }
    const p = buildDesignPrompt(OUTFIT, { charName: '小夜', userName: '阿明', stage: STAGES[1], dates: 3 });
    for (const w of ['top（上衣）', 'fabric（布料）', 'style（風格）', 'topColor（上衣色）', '毛衣']) assert.ok(p.includes(w), w);
    const parsed = parseDesign(OUTFIT, JSON.stringify({ values: { top: '洋裝', topColor: '桃粉', shoes: '皮鞋', fabric: '絲綢', style: '甜美', detail: '荷葉邊' } }));
    assert.deepEqual([parsed.design.v.top, parsed.design.v.topColor, parsed.design.v.shoes, parsed.design.v.fabric, parsed.design.v.style, parsed.design.v.detail], [6, '#d98aa0', 3, 2, 1, 2]);
    assert.equal(TOPS[parsed.design.v.top], '洋裝');
    assert.equal(SHOES[parsed.design.v.shoes], '皮鞋');
});

test('穿戴的文字：妝容、飾品、衣服收在一起，沒有戴的不出現；每個人的衣櫃各自獨立', async () => {
    const { wornAppearance } = await import('../../js/apps/dating/designer-ui.js');
    const mk = (spec, id, v) => sanitizeDesignOf(spec, { id, v });
    const db = {
        get: async () => ({
            makeup: { me: { designs: [mk(MAKEUP, 'm1', { lips: 5, lipColor: '#c8365a' })], worn: { all: 'm1' } } },
            jewelry: { me: { designs: [mk(JEWELRY, 'j1', { type: 0, metal: 1 }), mk(JEWELRY, 'j2', { type: 1 })], worn: { 0: 'j1', 1: 'j2' } } },
            outfit: {
                me: { designs: [mk(OUTFIT, 'o1', { top: 5, topColor: '#e9e4da' })], worn: { all: 'o1' }, init: true },
                'char:c1': { designs: [mk(OUTFIT, 'o2', { top: 6, topColor: '#d98aa0' })], worn: { all: 'o2' }, init: true }
            }
        })
    };
    const me = await wornAppearance(db, 'me');
    for (const w of ['妝容：', '唇妝水光', '金工飾品：玫瑰金素圈戒指', '金工飾品：黃金水滴垂墜'.slice(0, 7), '衣服：', '生成白長袖襯衫'.slice(0, 2)]) assert.ok(me.includes(w), w);
    const char = await wornAppearance(db, 'char:c1');
    assert.ok(char.includes('洋裝') && !char.includes('襯衫') && !char.includes('妝容'));
    assert.equal(await wornAppearance(db, 'nobody'), '');
});

test('衣服：外搭寫進文字描述，沒穿就不寫；舊的設計沒有這欄當作沒穿', () => {
    const with3 = OUTFIT.describe(sanitizeValues(OUTFIT, { top: 6, outer: 3, outerColor: '#3f5a6e' }));
    assert.ok(with3.includes('藍鼠西裝外套'), with3);
    assert.equal(sanitizeValues(OUTFIT, { top: 1 }).outer, 0);
    assert.ok(!OUTFIT.describe(sanitizeValues(OUTFIT, { top: 1 })).includes('開衫'));
    for (const top of [2, 6, 10]) assert.equal(isVisible(OUTFIT.fields.find(f => f.key === 'bottom'), { top }), false, '整件的沒有下身 ' + top);
});
