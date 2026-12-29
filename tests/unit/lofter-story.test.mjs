import test from 'node:test';
import assert from 'node:assert/strict';
import { STORY_FORMAT, storyFrom, pickedSettings } from '../../js/apps/lofter/story.js';

test('只留正文：思考過程、ECoT 註解、開場白都拿掉', () => {
    const reply = '<thinking>先分析使用者的設定……</thinking>\n<!-- Start the ECoT -->自我檢查<!-- End -->\n好的，以下是文章：\n<story>\n雨下了一整夜。\n</story>\n希望你喜歡！';
    assert.equal(storyFrom(reply), '雨下了一整夜。');
});

test('沒包標籤的回覆照原樣；只有思考過程回傳空字串', () => {
    assert.equal(storyFrom('雨下了一整夜。\n他沒有走。'), '雨下了一整夜。\n他沒有走。');
    assert.equal(storyFrom('<think>要怎麼寫呢'), '');
    assert.equal(storyFrom(''), '');
});

test('被長度上限截斷（沒有結尾標籤）仍拿得到寫到一半的正文', () => {
    assert.equal(storyFrom('我會照設定寫。\n<story>雨下了一整夜，他'), '雨下了一整夜，他');
});

test('前言提到標籤名字不會被當成正文；分成兩段的正文都留著', () => {
    assert.equal(storyFrom('正文放在 <story> 和 </story> 之間。\n<story>第一章：雨下了一整夜，他站在門口。</story>\n<story>第二章：天亮的時候雨停了。</story>'),
        '第一章：雨下了一整夜，他站在門口。\n\n第二章：天亮的時候雨停了。');
});

test('世界書預設用 <content> 包正文時也認得', () => {
    assert.equal(storyFrom('思路如下\n<content>雨下了一整夜，他站在門口等你。</content>'), '雨下了一整夜，他站在門口等你。');
});

test('選的世界觀與互動梗：每一項都列出來、要求一定寫進去、衝突時以它為準', () => {
    const text = pickedSettings([{ title: '哨兵嚮導', desc: '感官敏銳的哨兵。' }], [{ title: '身體互換', desc: '交換身體。' }]);
    assert.match(text, /世界觀「哨兵嚮導」：感官敏銳的哨兵。/);
    assert.match(text, /互動梗「身體互換」：交換身體。/);
    assert.match(text, /一定要寫進劇情/);
    assert.match(text, /以這裡指定的為準/);
    assert.equal(pickedSettings([], []), '');
});

test('輸出格式要求用 <story> 包正文、不要寫思考過程', () => {
    assert.match(STORY_FORMAT, /<story>.*<\/story>/);
    assert.match(STORY_FORMAT, /思考過程/);
});

test('AO3：選了幾個設定就送幾個，不會默默只取前幾個', async () => {
    const source = (await import('node:fs')).readFileSync(new URL('../../js/apps/ao3/index.js', import.meta.url), 'utf8');
    assert.doesNotMatch(source, /selected(Tropes|WorldSettings)\.slice\(/);
});
