import test from 'node:test';
import assert from 'node:assert/strict';
import { CARDS, cardReading, readingFromReply, userPromptFor } from '../../js/apps/drift-bottle/tarot.js';

test('22 張大阿爾克那，每張正位、逆位都有自己的牌義與建議（沒有 API 時不會每張都一樣）', () => {
    assert.equal(CARDS.length, 22);
    assert.equal(new Set(CARDS.map(c => c.name)).size, 22);
    const readings = CARDS.flatMap(c => [cardReading(c.name, true), cardReading(c.name, false)]);
    assert.equal(new Set(readings.map(r => r.meaning)).size, 44);
    assert.equal(new Set(readings.map(r => r.advice)).size, 44);
    assert.ok(readings.every(r => r.meaning && r.advice));
});

const read = content => readingFromReply(content, '愚者', true);
const builtin = cardReading('愚者', true);

test('AI 回覆：JSON、``` 包起來、前面有思考過程都讀得出來', () => {
    const want = { meaning: '新的開始', advice: '踏出第一步。' };
    const json = JSON.stringify(want);
    assert.deepEqual(read(json), want);
    assert.deepEqual(read('好的：\n```json\n' + json + '\n```'), want);
    assert.deepEqual(read('<think>想一下 {"a":1}</think>' + json), want);
});

test('AI 回覆不能用時回傳 null，不把原始 JSON 或思考過程秀出來', () => {
    for (const bad of [
        '{"meaning":"話說到一半","advice":"接下來你可以',
        '好的：\n```json\n{"meaning":"話說到一半"',
        '<think>The user drew a card, I should',
        '', '   ', null, undefined,
        '{"別的欄位":"x"}', '["a","b"]'
    ]) assert.equal(read(bad), null, JSON.stringify(bad));
});

test('AI 回覆是一般文字就當建議，牌義用這張牌的內建牌義；``` 會拿掉', () => {
    assert.deepEqual(read('這張牌提醒你放慢腳步。'), { meaning: builtin.meaning, advice: '這張牌提醒你放慢腳步。' });
    assert.deepEqual(read('```\n放慢腳步\n```'), { meaning: builtin.meaning, advice: '放慢腳步' });
});

test('缺欄位或型別不對時補上內建牌義，不會出現 [object Object]', () => {
    assert.deepEqual(read('{"advice":"只給建議"}'), { meaning: builtin.meaning, advice: '只給建議' });
    assert.deepEqual(read('{"meaning":{"a":1},"advice":["慢一點","看清楚"]}'), { meaning: builtin.meaning, advice: '慢一點、看清楚' });
});

test('提示詞：有角色寫角色名字；沒指定角色是幫抽牌的人解讀，不是「神秘人物」', () => {
    assert.match(userPromptFor('星星', false, '小夜'), /「星星」牌，逆位[\s\S]*小夜/);
    const none = userPromptFor('星星', true, '');
    assert.match(none, /抽牌的人/);
    assert.doesNotMatch(none, /神秘人物|角色名稱/);
});
