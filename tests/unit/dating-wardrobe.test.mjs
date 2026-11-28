import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAILS, HAIRPINS, CHARMS, CATEGORIES } from '../../js/apps/dating/wardrobe-items.js';
import { DEFAULT_LOOK, sanitizeLook, randomLook, lookFromSeed, spriteSvg, OUTFITS, OUTFIT_COLOR_NAMES, ACCESSORIES } from '../../js/apps/dating/pixel.js';
import {
    sanitizeOwned, eligibleItems, nextLocked, wornNames, describeOutfit, buildPickPrompt, parsePick, fallbackPick, pickLine,
    favoriteColor, buildReactPrompt, fallbackReaction
} from '../../js/apps/dating/wardrobe.js';
import { buildDatePrompt, emptyRelation, SCENES, timeSlot, STAGES } from '../../js/apps/dating/dating-data.js';

const HEX = /^#[0-9a-f]{6}$/i;

test('飾品目錄：第 0 個是「沒有」，其餘有名稱、說明、好感度門檻，圖案在小人範圍內', () => {
    for (const cat of CATEGORIES) {
        assert.ok(cat.items.length >= 4, `${cat.name} 至少要有幾件`);
        assert.equal(cat.items[0].min, undefined, '第 0 個是沒有，不能被送');
        assert.equal(new Set(cat.items.map(i => i.name)).size, cat.items.length, `${cat.name} 名稱不重複`);
        assert.ok(cat.items.filter(i => i.min <= emptyRelation().affection).length >= 2, `${cat.name} 一開始（好感度 ${emptyRelation().affection}）就有東西可以挑`);
        cat.items.slice(1).forEach(item => {
            assert.ok(item.name && item.desc);
            assert.ok(Number.isInteger(item.min) && item.min >= 0 && item.min <= 100);
            if (cat.key === 'nails') assert.match(item.color, HEX);
            else {
                assert.ok(item.icon && item.px.length > 0, `${item.name} 要有圖示與圖案`);
                for (const [x, y, c] of item.px) { assert.ok(x >= 0 && x < 15 && y >= 0 && y < 21); assert.match(c, HEX); }
            }
        });
    }
});

test('小人：飾品畫得出來，換了飾品圖就不一樣；隨機與名字產生的外觀不帶飾品', () => {
    const base = spriteSvg(DEFAULT_LOOK);
    assert.notEqual(base, spriteSvg({ ...DEFAULT_LOOK, nails: 3 }));
    assert.notEqual(base, spriteSvg({ ...DEFAULT_LOOK, hairpin: 2 }));
    assert.notEqual(base, spriteSvg({ ...DEFAULT_LOOK, charm: 4 }));
    for (let h = 0; h < HAIRPINS.length; h++) for (let c = 0; c < CHARMS.length; c++) {
        const svg = spriteSvg({ ...DEFAULT_LOOK, nails: h % NAILS.length, hairpin: h, charm: c, outfit: (h + c) % OUTFITS.length });
        assert.ok(svg.endsWith('</svg>') && !/undefined|NaN/.test(svg));
    }
    assert.deepEqual(sanitizeLook({ nails: 99, hairpin: -1, charm: 2 }), { ...DEFAULT_LOOK, charm: 2 });
    for (const look of [randomLook(), lookFromSeed('小夜')]) { const l = sanitizeLook(look); assert.deepEqual([l.nails, l.hairpin, l.charm], [0, 0, 0]); }
});

test('收到的東西：壞掉的值、重複、超出範圍、第 0 個都會被丟掉', () => {
    assert.deepEqual(sanitizeOwned(undefined), { nails: [], hairpin: [], charm: [] });
    assert.deepEqual(sanitizeOwned({ nails: [3, 1, 3, 0, 99, 'x', '2'], hairpin: 'abc' }), { nails: [1, 2, 3], hairpin: [], charm: [] });
});

test('能送哪些：好感度夠、還沒有；還差多少看下一件', () => {
    const at0 = eligibleItems('nails', {}, 0).map(e => e.item.name);
    assert.deepEqual(at0, ['裸粉', '奶茶']);
    assert.ok(eligibleItems('nails', { nails: [1] }, 0).every(e => e.index !== 1));
    assert.equal(eligibleItems('nails', {}, 100).length, NAILS.length - 1);
    assert.equal(eligibleItems('nails', { nails: [1, 2, 3, 4, 5, 6, 7] }, 100).length, 0);
    assert.equal(eligibleItems('nope', {}, 100).length, 0);
    assert.equal(nextLocked('nails', {}, 0).item.name, '薄荷綠');
    assert.equal(nextLocked('nails', { nails: [3] }, 12).item.name, '櫻花粉');
    assert.equal(nextLocked('nails', {}, 100), null);
});

test('描述：戴著的飾品、這身衣服', () => {
    assert.equal(wornNames(DEFAULT_LOOK), '');
    assert.equal(wornNames({ ...DEFAULT_LOOK, nails: 1, hairpin: 2 }), '美甲「裸粉」、髮飾「蝴蝶結」');
    assert.equal(describeOutfit({ ...DEFAULT_LOOK, outfit: 2, outfitColor: 1, accessory: 2 }), `${OUTFITS[2]}（${OUTFIT_COLOR_NAMES[1]}）、${ACCESSORIES[2]}`);
    assert.equal(describeOutfit({ ...DEFAULT_LOOK, accessory: 0 }).includes('、'), false);
});

test('挑禮物：提示詞有清單與標籤；解析編號、名字、好感增減與台詞', () => {
    const cat = CATEGORIES[1], stage = STAGES[1];
    const choices = eligibleItems('hairpin', {}, 30);
    const p = buildPickPrompt({ charName: '小夜', userName: '阿明', category: cat, choices, stage, affection: 30, userLook: '浴衣（藍鼠）' });
    assert.ok(p.includes('1. 星星髮夾') && p.includes('<pick>') && p.includes('<affection>') && p.includes('浴衣（藍鼠）') && p.includes('好感度 30/100'));

    const r = parsePick('（遞出髮夾）「給你。」\n<pick>2</pick>\n<affection>2</affection>', choices);
    assert.equal(r.choice, choices[1]);
    assert.equal(r.delta, 2);
    assert.equal(r.line, '（遞出髮夾）「給你。」');
    assert.equal(parsePick('<pick>99</pick>我選蝴蝶結', choices).choice.item.name, '蝴蝶結'); // 編號不對，用名字找
    assert.equal(parsePick('隨便', choices).choice, null);
    assert.equal(parsePick('<pick>1</pick><affection>9</affection>', choices).delta, 3);
    assert.equal(parsePick('<pick>1</pick><affection>-4</affection>', choices).delta, 0);
    assert.equal(parsePick('<pick>1</pick>', choices).delta, 1);
    assert.equal(parsePick('「好」<pick>1', choices).line, '「好」'); // 被截斷的標籤也清掉
});

test('挑禮物的備用：同一天固定、一定在可選範圍；台詞依關係階段', () => {
    const choices = eligibleItems('charm', {}, 100);
    const a = fallbackPick('c1', choices, '2026-01-01');
    assert.equal(a, fallbackPick('c1', choices, '2026-01-01'));
    assert.ok(choices.includes(a));
    const lines = new Set(['stranger', 'friend', 'close', 'lover', 'engaged', 'married'].map(id => pickLine(id, '小夜', '小熊')));
    assert.equal(lines.size, 4, '訂婚、已婚和交往中一樣親密');
    for (const l of lines) assert.ok(l.includes('小夜') || l.includes('小熊'));
});

test('幫角色挑衣服：喜歡的顏色固定；反應依關係與是否喜歡', () => {
    assert.equal(favoriteColor('c1'), favoriteColor('c1'));
    for (let i = 0; i < 20; i++) { const f = favoriteColor('id' + i); assert.ok(f >= 0 && f < OUTFIT_COLOR_NAMES.length); }
    assert.equal(fallbackReaction('friend', '小夜', true).delta, 2);
    assert.equal(fallbackReaction('stranger', '小夜', false).delta, 0, '剛認識、不喜歡的顏色，不加好感');
    assert.equal(fallbackReaction('lover', '小夜', false).delta, 1);
    assert.notEqual(fallbackReaction('close', '小夜', true).text, fallbackReaction('close', '小夜', false).text);
    const p = buildReactPrompt({ charName: '小夜', userName: '阿明', outfitText: '浴衣（朱紅）', stage: STAGES[2], affection: 55 });
    assert.ok(p.includes('浴衣（朱紅）') && p.includes('<affection>') && p.includes('好感度 55/100'));
});

test('約會提示詞：戴著你送的東西、你幫角色挑的打扮，有才多一句', () => {
    const base = { charName: '小夜', userName: '阿明', scene: SCENES[0], slot: timeSlot(new Date(2026, 0, 1, 10)), affection: 30 };
    const plain = buildDatePrompt(base);
    assert.ok(!plain.includes('你送的') && !plain.includes('幫你挑'));
    const p = buildDatePrompt({ ...base, wearing: '美甲「裸粉」', charOutfit: '浴衣（朱紅）' });
    assert.ok(p.includes('對方身上戴著你送的：美甲「裸粉」') && p.includes('你今天的打扮是對方幫你挑的：浴衣（朱紅）'));
});
