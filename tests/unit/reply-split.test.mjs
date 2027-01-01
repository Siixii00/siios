import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitChatReply, mergeReplyParts, getResponseMode } from '../../js/constants/rp-system-prompt.js';

const squash = s => s.replace(/\s+/g, '');

test('多句回應：提示詞要模型每則一行（單句、完整模式不變）', () => {
    for (const key of ['prompt', 'reminder']) assert.match(getResponseMode('dialogue_multi')[key], /每則一行/);
    assert.doesNotMatch(getResponseMode('dialogue_single').prompt, /每則一行/);
});

test('有換行就照行拆', () => {
    assert.deepEqual(splitChatReply('我剛下課\n你吃飯了嗎？\n\n沒吃的話一起去'), ['我剛下課', '你吃飯了嗎？', '沒吃的話一起去']);
});

test('模型整段回在一起：照句尾標點拆', () => {
    assert.deepEqual(splitChatReply('我剛下課。你吃飯了嗎？沒吃的話一起去！'), ['我剛下課。', '你吃飯了嗎？', '沒吃的話一起去！']);
    assert.deepEqual(splitChatReply('I just got home. Did you eat? Let’s go!'), ['I just got home.', 'Did you eat?', 'Let’s go!']);
});

test('引號、括號、星號動作裡面不拆；結巴的刪節號不拆', () => {
    for (const text of ['他剛剛說「別等我。先睡」就掛了', '（放下書。抬頭看你）怎麼了', '*歪頭。眨眼*嗯', '我…我不知道', 'Mr. Wang is 3.5 years older']) {
        assert.deepEqual(splitChatReply(text), [text], text);
    }
});

test('句子後面的表情跟著那一句', () => {
    assert.deepEqual(splitChatReply('好喔！😊那明天見。'), ['好喔！😊', '那明天見。']);
});

test('落單的括號（顏文字）不會讓整段拆不開', () => {
    assert.deepEqual(splitChatReply('不要啦 :(\n陪我'), ['不要啦 :(', '陪我']);
});

test('程式碼、表格整段保留', () => {
    const code = '給你看\n```js\nconst a = 1;\n```';
    assert.deepEqual(splitChatReply(code), [code]);
    const table = '| 甲 | 乙 |\n| - | - |';
    assert.deepEqual(splitChatReply(table), [table]);
});

test('最多 6 則，多的併進最後一則，一個字都不丟', () => {
    const text = Array.from({ length: 10 }, (_, i) => `第${i}句。`).join('\n');
    const parts = splitChatReply(text);
    assert.equal(parts.length, 6);
    assert.equal(squash(parts.join('')), squash(text));
});

test('空的回覆維持一則', () => {
    assert.deepEqual(splitChatReply('  '), ['']);
});

test('拆開的回覆送給模型前接回一則；別人的訊息不併', () => {
    const msgs = [
        { role: 'user', content: '嗨' },
        { role: 'assistant', content: '嗨嗨', speaker_character_id: 'a' },
        { role: 'assistant', content: '在幹嘛', speaker_character_id: 'a', meta: { part: true } },
        { role: 'assistant', content: '我是另一個人', speaker_character_id: 'b', meta: { part: true } },
        { role: 'assistant', content: '主動找你的另一則', speaker_character_id: 'b' }
    ];
    assert.deepEqual(mergeReplyParts(msgs).map(m => m.content), ['嗨', '嗨嗨\n在幹嘛', '我是另一個人', '主動找你的另一則']);
    assert.equal(msgs[1].content, '嗨嗨'); // 原本的資料不動
});
