import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, DEFAULT_KINDS, GUIDE, buildWorldbookMessages, cleanAiOutput, maxTokensFor, messagesToPrompt } from '../../js/core/worldbook-ai.js';
import { parseWorldbookText } from '../../js/core/worldbook-parser.js';

test('提示詞：系統訊息講清楚格式與寫法，使用者訊息帶簡介、類型、數量、補充', () => {
    const [sys, user] = buildWorldbookMessages({ brief: '  現代都市，異能者要登記。 ', kinds: ['rule', 'place'], count: 8, extra: '氣氛溫柔' });
    assert.equal(sys.role, 'system'); assert.equal(user.role, 'user');
    assert.match(sys.content, /# 條目標題\n關鍵字：詞1, 詞2, 詞3\n條目內容/);
    assert.match(sys.content, /繁體中文/);
    assert.match(user.content, /請寫 8 個條目/);
    assert.match(user.content, /世界簡介：現代都市，異能者要登記。/); // 前後空白去掉
    assert.match(user.content, /想要的條目類型：世界規則、地點/);
    assert.match(user.content, /補充：氣氛溫柔/);
});

test('提示詞：「一直帶入」的條目數有上限（花 token）；沒勾世界規則就一條都沒有', () => {
    const always = n => Number(buildWorldbookMessages({ brief: 'x', kinds: ['rule'], count: n })[0].content.match(/寫 (\d) 條/)?.[1]);
    assert.equal(always(5), 1); assert.equal(always(8), 2); assert.equal(always(12), 3); assert.equal(always(40), 3);
    const none = buildWorldbookMessages({ brief: 'x', kinds: ['place', 'person'], count: 8 })[0].content;
    assert.doesNotMatch(none, /一直生效/);
    assert.match(none, /所有條目都要有「關鍵字：」/);
});

test('提示詞：已有的條目名稱要避開；沒選類型、沒補充時不放那幾行；過長的簡介截斷', () => {
    const user = buildWorldbookMessages({ brief: 'x', kinds: [], count: 5, existing: ['星辰學院', '院長'] })[1].content;
    assert.match(user, /已經有這些條目了，請寫不同的：星辰學院、院長/);
    assert.doesNotMatch(user, /想要的條目類型|補充/);
    const long = buildWorldbookMessages({ brief: '字'.repeat(5000), count: 5 })[1].content;
    assert.ok(long.length < 2300);
});

test('輸出上限依條目數增加，但有上限', () => {
    assert.ok(maxTokensFor(5) < maxTokensFor(12));
    assert.equal(maxTokensFor(1000), 6000);
});

test('cleanAiOutput：去掉程式碼區塊與第一個標題之前的客套話', () => {
    assert.equal(cleanAiOutput('```markdown\n# 甲\n內容\n```'), '# 甲\n內容');
    assert.equal(cleanAiOutput('好的，以下是世界書：\n\n# 甲\n內容'), '# 甲\n內容');
    assert.equal(cleanAiOutput('# 甲\r\n內容\r\n'), '# 甲\n內容');
    assert.equal(cleanAiOutput('這段沒有標題'), '這段沒有標題'); // 找不到標題就原樣交給解析器
    assert.equal(cleanAiOutput(undefined), '');
});

test('AI 的回覆照格式寫，直接就能解析：沒有關鍵字＝全域、有關鍵字＝關鍵字條目', () => {
    const reply = '```\n# 世界規則\n異能者必須向管理局登記。\n\n# 管理局\n關鍵字：管理局, 登記處\n管理局負責登記異能者，總部在舊港區。\n\n# 舊港區\n關鍵字：舊港區, 港區\n舊港區是異能者聚集的地方。\n```';
    const r = parseWorldbookText(cleanAiOutput(reply), { fileName: 'AI 撰寫' });
    assert.deepEqual(r.entries.map(e => [e.name, e.target]), [['世界規則', 'global'], ['管理局', 'keyword'], ['舊港區', 'keyword']]);
    assert.deepEqual(r.entries[1].keywords, ['管理局', '登記處']);
});

test('教學與類型清單：有內容、類型 id 不重複、預設類型都存在', () => {
    assert.ok(GUIDE.length >= 5 && GUIDE.every(s => s.title && s.lines.length));
    assert.equal(new Set(KINDS.map(k => k.id)).size, KINDS.length);
    assert.ok(DEFAULT_KINDS.every(id => KINDS.some(k => k.id === id)));
});

test('複製指令：同一份提示詞合成一段，系統規則與使用者要求都在', () => {
    const msgs = buildWorldbookMessages({ brief: '現代都市', count: 5 });
    const prompt = messagesToPrompt(msgs);
    assert.ok(prompt.includes(msgs[0].content) && prompt.includes(msgs[1].content));
    assert.ok(prompt.indexOf(msgs[0].content) < prompt.indexOf(msgs[1].content));
});
