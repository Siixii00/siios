import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    SHAPES, PATTERNS, PALETTE, nameColor, matchName, sanitizeDesign, pickStyle, parseOpinion, seeded
} from '../../js/apps/dating/nails.js';
import { buildDatePrompt, SCENES, timeSlot } from '../../js/apps/dating/dating-data.js';

test('顏色說成名字：很接近調色盤就直接用，否則說接近誰；不是色碼回傳空字串', () => {
    assert.equal(nameColor('#f2b8b0'), '裸粉');
    assert.equal(nameColor('#f3b9b1'), '裸粉');
    assert.match(nameColor('#123456'), /^接近.+的顏色$/);
    assert.equal(nameColor('red'), '');
    for (const p of PALETTE) assert.equal(nameColor(p.hex), p.name);
});

test('名字對應：數字、全名、部分名稱都行，對不上用預設', () => {
    assert.equal(matchName(SHAPES, 5), 5);
    assert.equal(matchName(SHAPES, '杏仁形'), 3);
    assert.equal(matchName(SHAPES, '杏仁'), 3);
    assert.equal(matchName(PATTERNS, '法式邊'), 1);
    assert.equal(matchName(SHAPES, '不存在', 1), 1);
    assert.equal(matchName(SHAPES, undefined, 2), 2);
    assert.equal(matchName(SHAPES, 99, 2), 2);
});

test('設計：壞掉的資料補回預設、色碼轉小寫、色名換成色碼、長度有上限', () => {
    const d = sanitizeDesign(undefined);
    assert.equal(d.fingers.length, 5);
    assert.deepEqual([d.shape, d.length], [3, 1]);
    const x = sanitizeDesign({ name: ' '.repeat(3), shape: 99, length: 2, note: 'x'.repeat(500), id: 'a'.repeat(100),
        fingers: [{ base: '#ABCDEF', accent: '酒紅', pattern: 99, finish: 2, decor: -1 }, { base: 'nope' }] });
    assert.equal(x.name, '我的美甲');
    assert.equal(x.shape, 3);
    assert.equal(x.length, 2);
    assert.equal(x.note.length, 200);
    assert.equal(x.id.length, 40);
    assert.deepEqual(x.fingers[0], { base: '#abcdef', accent: '#8f2f3f', pattern: 0, finish: 2, decor: 0 });
    assert.equal(x.fingers[1].base, '#f2b8b0');
    assert.equal(x.fingers.length, 5);
    assert.deepEqual(sanitizeDesign(sanitizeDesign(x)), sanitizeDesign(x), '整理過再整理一次不會變');
});

test('依個性挑風格：關鍵字多的贏、沒有就溫柔', () => {
    assert.equal(pickStyle('溫柔體貼，很會照顧人').id, 'gentle');
    assert.equal(pickStyle('冷靜理性、沉穩，說話很冷').id, 'cool');
    assert.equal(pickStyle('活潑開朗又愛玩').id, 'lively');
    assert.equal(pickStyle('神秘而成熟，有點腹黑').id, 'mystic');
    assert.equal(pickStyle('').id, 'gentle');
    assert.equal(pickStyle('隨便').id, 'gentle');
});

test('解析角色的意見：取出 1 到 5 的分數與台詞，被截斷的標籤連數字一起清掉', () => {
    const r = parseOpinion('（湊近看）「很適合你。」\n<score>5</score>');
    assert.deepEqual([r.score, r.line], [5, '（湊近看）「很適合你。」']);
    assert.equal(parseOpinion('<score>9</score>好').score, 5);
    assert.equal(parseOpinion('<score>0</score>').score, 1);
    assert.equal(parseOpinion('沒有標籤').score, null);
    assert.equal(parseOpinion('「好」<score>4').line, '「好」');
});

test('亂數：同樣的種子產生同樣的序列', () => {
    const a = seeded(7), b = seeded(7);
    assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
    assert.notEqual(seeded(7)(), seeded(8)());
});

test('約會提示詞：有「對方今天的外貌與打扮」才多一句', () => {
    const base = { charName: '小夜', userName: '阿明', scene: SCENES[0], slot: timeSlot(new Date(2026, 0, 1, 10)), dates: 2 };
    assert.ok(!buildDatePrompt(base).includes('外貌與打扮'));
    const p = buildDatePrompt({ ...base, appearance: '粉紫長髮；美甲：杏仁形中甲' });
    assert.ok(p.includes('對方今天的外貌與打扮：粉紫長髮；美甲：杏仁形中甲'));
});
