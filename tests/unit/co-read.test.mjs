import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isReading, readingExcerpt, coWatchLabels, buildCoWatchMessages } from '../../js/core/co-watch-prompt.js';

const TEXT = '開頭那段。'.repeat(20) + '中間的轉折。' + '後面的結局。'.repeat(20);

test('readingExcerpt：只給使用者已經讀到的部分，不知道讀到哪就只給開頭', () => {
    assert.equal(readingExcerpt(TEXT, 0), '');
    assert.equal(readingExcerpt(TEXT, 1), TEXT);
    const part = readingExcerpt(TEXT, 0.4); // 全文 226 字，40% 約在第 91 字，還在開頭那段裡
    assert.ok(part.length > 0 && part.length < TEXT.length);
    assert.ok(TEXT.startsWith(part));
    assert.ok(!part.includes('結局') && !part.includes('轉折'));
    assert.equal(readingExcerpt(TEXT, 5), TEXT, '超過 1 當成讀完');
    assert.equal(readingExcerpt(TEXT, -1), '', '小於 0 當成還沒開始');
    for (const unknown of [null, undefined, NaN]) assert.equal(readingExcerpt(TEXT, unknown), TEXT);
    assert.equal(readingExcerpt('字'.repeat(5000), null, 100), '字'.repeat(100) + '…（後面省略）');
});

test('readingExcerpt：讀到的部分太長，只留最近的、前面註明省略', () => {
    const long = '甲'.repeat(4000) + '乙'.repeat(4000);
    const out = readingExcerpt(long, 0.75, 1000); // 讀到 6000 字處：甲 4000 + 乙 2000
    assert.ok(out.startsWith('（前面還有內容，已省略）'));
    assert.equal(out.slice('（前面還有內容，已省略）'.length), '乙'.repeat(1000));
});

test('陪讀的提示詞：角色只知道讀到的部分、說明讀到幾 %，沒有影片用語', () => {
    const [sys, user] = buildCoWatchMessages({ platform: 'lofter', title: '雨夜', author: '某人', notes: TEXT, progress: 0.4, clockSec: 90, clockIsPlayer: false });
    assert.match(sys.content, /LOFTER 上一起讀一篇同人文/);
    assert.match(sys.content, /一起讀的人/);
    assert.match(sys.content, /不要.*預測用戶還沒讀到的後續/);
    assert.doesNotMatch(sys.content + user.content, /影片|字幕|播放|畫面與聲音/);
    assert.match(user.content, /標題：雨夜/);
    assert.match(user.content, /作者：某人/);
    assert.match(user.content, /用戶目前讀到全文約 40%/);
    assert.ok(user.content.includes('開頭那段。'));
    assert.ok(!user.content.includes('結局'), '還沒讀到的結局不能出現在提示詞裡');
});

test('陪讀的提示詞：還沒讀到、不知道讀到哪、用戶說話都處理得到', () => {
    const base = { platform: 'ao3', title: 't', notes: TEXT, clockSec: 125, clockIsPlayer: false };
    const none = buildCoWatchMessages({ ...base, progress: 0 })[1].content;
    assert.match(none, /還沒有讀到文章的內容/);
    assert.match(none, /約 0%/);
    const unknown = buildCoWatchMessages({ ...base, progress: null })[1].content;
    assert.match(unknown, /你們已經一起讀了約 2:05/);
    assert.match(buildCoWatchMessages({ ...base, progress: 1 })[0].content, /AO3 上一起讀/);
    const said = buildCoWatchMessages({ ...base, progress: 1, userSaid: '這裡好虐' })[1].content;
    assert.match(said, /【用戶剛剛對你說】這裡好虐/);
});

test('陪讀：單條／多條的規則照舊', () => {
    const multi = buildCoWatchMessages({ platform: 'lofter', notes: TEXT, progress: 1, mode: 'multi' })[0].content;
    assert.match(multi, /2～4 條/);
    assert.match(buildCoWatchMessages({ platform: 'lofter', notes: TEXT, progress: 1 })[0].content, /只回一條訊息，不超過 60 字/);
});

test('影片的一起看沒有變：用語、字幕欄位、播放時間都照舊，progress 不影響', () => {
    assert.equal(isReading('youtube'), false);
    assert.equal(isReading('bilibili'), false);
    assert.equal(isReading('lofter'), true);
    assert.equal(isReading('ao3'), true);
    assert.equal(isReading('constructor'), false);
    const [sys, user] = buildCoWatchMessages({ platform: 'youtube', title: 'T', author: 'A', notes: '字幕內容', clockSec: 75, clockIsPlayer: true, progress: 0.5 });
    assert.match(sys.content, /在 YouTube 上一起看影片/);
    assert.match(sys.content, /一起看的人/);
    assert.match(user.content, /頻道／作者：A/);
    assert.match(user.content, /使用者提供的影片內容（字幕／簡介／重點）：\n字幕內容/);
    assert.match(user.content, /目前播放到 1:15/);
    assert.doesNotMatch(user.content, /讀到全文/);
});

test('面板文字：影片叫一起看，文章叫一起讀，影片的字一個都沒變', () => {
    const v = coWatchLabels('youtube');
    assert.deepEqual([v.name, v.pick, v.start, v.end, v.need, v.hasNotes], ['一起看', '選擇一起看的角色', '開始一起看', '結束一起看', '請先選擇要一起看的角色', true]);
    assert.equal(v.hint, '角色看不到畫面與聲音，只根據標題、你貼的內容、播放時間和你說的話來回應；留言頻率可以隨時調整。');
    assert.deepEqual(coWatchLabels('bilibili'), v);
    for (const p of ['lofter', 'ao3']) {
        const r = coWatchLabels(p);
        assert.deepEqual([r.name, r.start, r.end, r.hasNotes], ['一起讀', '開始一起讀', '結束一起讀', false]);
        assert.match(r.hint, /不會預先知道後面的劇情/);
    }
});
