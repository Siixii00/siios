import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    FINGERS, SHAPES, LENGTHS, PATTERNS, FINISHES, DECORS, PALETTE, nameColor, matchName, defaultDesign, sanitizeDesign, describeFinger, describeNails, paintSteps,
    sanitizeNailLib, MAX_DESIGNS, nailColorOf, pickStyle, fallbackDesign, buildNailPrompt, parseNailDesign, buildOpinionPrompt, parseOpinion, fallbackOpinion, seeded
} from '../../js/apps/dating/nails.js';
import { STAGES, buildDatePrompt, SCENES, timeSlot } from '../../js/apps/dating/dating-data.js';

const finger = o => ({ base: '#f2b8b0', accent: '#fbf7f0', pattern: 0, finish: 0, decor: 0, ...o });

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

test('文字描述：每根手指的底色、花紋、質感、裝飾，模型和人都看得懂', () => {
    assert.equal(describeFinger(finger({ pattern: 1 }), 0), '拇指：光澤裸粉底，純白法式邊');
    assert.equal(describeFinger(finger({ base: '#8f2f3f', accent: '#e6c15a', pattern: 2, finish: 3, decor: 5 }), 4), '小指：鏡面酒紅底，向指尖漸層成香檳金，鑲金箔');
    assert.equal(describeFinger(finger({ pattern: 6, accent: '#c8365a', decor: 2 }), 1), '食指：光澤裸粉底，玫瑰紅愛心，鑲珍珠');
    const text = describeNails({ ...defaultDesign(), note: '像櫻花' });
    assert.ok(text.startsWith('杏仁形中甲；拇指：'));
    for (const f of FINGERS) assert.ok(text.includes(f), f);
    assert.ok(text.endsWith('（設計想法：像櫻花）'));
    assert.deepEqual(paintSteps(finger({ pattern: 0 })), ['底色 裸粉（#f2b8b0）', '純色，不加花紋', '光澤']);
    assert.deepEqual(paintSteps(finger({ pattern: 4, decor: 1, finish: 4 })), ['底色 裸粉（#f2b8b0）', '圓點・純白（#fbf7f0）', '珠光・水鑽']);
});

test('收藏：沒有 id 的丟掉、最多 20 組、戴著的那組要真的存在；小人手上的指甲色是中指的底色', () => {
    const mk = n => Array.from({ length: n }, (_, i) => ({ ...defaultDesign(), id: 'd' + i }));
    const lib = sanitizeNailLib({ designs: [...mk(25), { ...defaultDesign(), id: '' }], current: 'd3' });
    assert.equal(lib.designs.length, MAX_DESIGNS);
    assert.equal(lib.current, 'd3');
    assert.equal(sanitizeNailLib({ designs: mk(2), current: 'zzz' }).current, '');
    assert.deepEqual(sanitizeNailLib(undefined), { designs: [], current: '' });
    const d = defaultDesign(); d.fingers[2].base = '#4a5a9a';
    assert.equal(nailColorOf(d), '#4a5a9a');
    assert.equal(nailColorOf(null), '');
});

test('依個性挑風格：關鍵字多的贏、沒有就溫柔', () => {
    assert.equal(pickStyle('溫柔體貼，很會照顧人').id, 'gentle');
    assert.equal(pickStyle('冷靜理性、沉穩，說話很冷').id, 'cool');
    assert.equal(pickStyle('活潑開朗又愛玩').id, 'lively');
    assert.equal(pickStyle('神秘而成熟，有點腹黑').id, 'mystic');
    assert.equal(pickStyle('').id, 'gentle');
    assert.equal(pickStyle('隨便').id, 'gentle');
});

test('沒有 AI 時角色替你挑：同一天固定、無名指放主題裝飾、台詞依關係階段', () => {
    const base = { charId: 'c1', personality: '浪漫又深情', charName: '小夜', userName: '阿明', day: '2026-01-01', stageId: 'lover' };
    const a = fallbackDesign(base), b = fallbackDesign(base);
    assert.deepEqual(a, b);
    assert.deepEqual(sanitizeDesign(a.design), a.design);
    assert.equal(a.design.by, 'char');
    assert.ok(a.design.fingers[3].decor > 0, '無名指是戒指指');
    assert.ok(a.design.name.includes('小夜') && a.design.name.includes('阿明'));
    assert.ok(a.line.includes('無名指留給我'), '浪漫風格的情人台詞');
    assert.ok(fallbackDesign({ ...base, stageId: 'stranger' }).line.includes('我隨便挑的'));
    assert.notEqual(fallbackDesign({ ...base, stageId: 'close' }).line, a.line);
    const lines = new Set(['stranger', 'friend', 'close', 'lover', 'engaged', 'married'].map(id => fallbackDesign({ ...base, stageId: id }).line));
    assert.equal(lines.size, 4, '訂婚、已婚和交往中一樣親密');
    for (const p of ['溫柔', '冷靜', '活潑', '浪漫', '神秘', '文藝']) assert.ok(fallbackDesign({ ...base, personality: p }).design.fingers.every(f => f.base.startsWith('#')), p);
});

test('請角色設計：提示詞有可用選項與 JSON 格式；解析模型回的 JSON，名字、色名、色碼都接受', () => {
    const p = buildNailPrompt({ charName: '小夜', userName: '阿明', personality: '浪漫', stage: STAGES[2], affection: 55, userLook: '粉紫長髮', season: '秋天' });
    for (const w of ['小夜', '阿明', '浪漫', '好感度 55/100', '粉紫長髮', '秋天', SHAPES[0], PATTERNS[11], FINISHES[5], DECORS[5], PALETTE[0].name, '"fingers"']) assert.ok(p.includes(w), w);

    const raw = '```json\n' + JSON.stringify({
        name: '櫻花の約定', shape: '杏仁', length: '長', note: '你上次說喜歡櫻花', line: '（遞出設計圖）「給你。」',
        fingers: [
            { base: '櫻花粉', accent: '#ffffff', pattern: '法式', finish: '光澤', decor: '無' },
            { base: '#f7a8c4', accent: '酒紅', pattern: '愛心', finish: '珠光', decor: '水鑽' },
            { base: '裸粉', accent: '純白', pattern: '純色', finish: '光澤', decor: '無' },
            { base: '#fbf7f0', accent: '#f7a8c4', pattern: '花朵', finish: '光澤', decor: '珍珠' },
            { base: '裸粉', accent: '純白', pattern: '大理石', finish: '貓眼', decor: '無' }]
    }) + '\n```';
    const r = parseNailDesign(raw);
    assert.equal(r.design.name, '櫻花の約定');
    assert.deepEqual([r.design.shape, r.design.length], [3, 2]);
    assert.equal(r.design.by, 'char');
    assert.equal(r.design.fingers[0].base, '#f7a8c4');
    assert.equal(r.design.fingers[0].pattern, 1);
    assert.equal(r.design.fingers[1].accent, '#8f2f3f');
    assert.equal(r.design.fingers[1].decor, 1);
    assert.equal(r.design.fingers[3].decor, 2);
    assert.equal(r.design.fingers[4].finish, 2);
    assert.equal(r.note, '你上次說喜歡櫻花');
    assert.equal(r.line, '（遞出設計圖）「給你。」');
    assert.equal(parseNailDesign('不是 JSON'), null);
    assert.equal(parseNailDesign('{"fingers":[{"base":"#fff"}]}'), null);
    assert.equal(parseNailDesign('{ 壞掉的'), null);
});

test('問角色的意見：提示詞帶設計的文字；解析分數、好感增減、台詞；沒有 AI 的備用', () => {
    const p = buildOpinionPrompt({ charName: '小夜', userName: '阿明', designText: '杏仁形中甲；拇指：光澤裸粉底', stage: STAGES[1], affection: 30 });
    assert.ok(p.includes('杏仁形中甲；拇指：光澤裸粉底') && p.includes('<score>') && p.includes('<affection>') && p.includes('好感度 30/100'));
    const r = parseOpinion('（湊近看）「很適合你。」\n<score>5</score>\n<affection>2</affection>');
    assert.deepEqual([r.score, r.delta, r.line], [5, 2, '（湊近看）「很適合你。」']);
    assert.equal(parseOpinion('<score>9</score><affection>-5</affection>好').score, 5);
    assert.equal(parseOpinion('<score>9</score><affection>-5</affection>好').delta, -1);
    assert.equal(parseOpinion('<score>0</score>').score, 1);
    assert.equal(parseOpinion('沒有標籤').score, null);
    assert.equal(parseOpinion('「好」<score>4').line, '「好」', '被截斷的標籤連數字一起清掉');

    const d = defaultDesign();
    const fb = fallbackOpinion({ personality: '溫柔', design: d, charName: '小夜', stageId: 'friend' });
    assert.ok(fb.score >= 2 && fb.score <= 5 && fb.line.includes('小夜'));
    assert.deepEqual(fb, fallbackOpinion({ personality: '溫柔', design: d, charName: '小夜', stageId: 'friend' }));
    const cool = { ...d, fingers: d.fingers.map(f => ({ ...f, base: '#2b2830' })) };
    assert.ok(fallbackOpinion({ personality: '冷靜理性', design: cool, charName: '小夜', stageId: 'lover' }).score >= 4, '顏色合角色的風格就高分');
    assert.ok(fallbackOpinion({ personality: '冷靜理性', design: { ...d, fingers: d.fingers.map(f => ({ ...f, base: '#f6e08a' })) }, charName: '小夜', stageId: 'lover' }).score < 4);
});

test('亂數：同樣的種子產生同樣的序列', () => {
    const a = seeded(7), b = seeded(7);
    assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
    assert.notEqual(seeded(7)(), seeded(8)());
});

test('約會提示詞：有「對方今天的外貌與打扮」才多一句', () => {
    const base = { charName: '小夜', userName: '阿明', scene: SCENES[0], slot: timeSlot(new Date(2026, 0, 1, 10)), affection: 30 };
    assert.ok(!buildDatePrompt(base).includes('外貌與打扮'));
    const p = buildDatePrompt({ ...base, appearance: '粉紫長髮；美甲：杏仁形中甲' });
    assert.ok(p.includes('對方今天的外貌與打扮：粉紫長髮；美甲：杏仁形中甲'));
});
