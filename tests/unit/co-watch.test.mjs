import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseVideoUrl, formatClock, buildCoWatchMessages, COWATCH_INTERVALS, COWATCH_MODES, MAX_MULTI, normalizeMode, splitReplies } from '../../js/core/co-watch-prompt.js';

test('parseVideoUrl：YouTube 各種網址都轉成可嵌入的連結（含 enablejsapi 才讀得到播放時間）', () => {
    const id = 'dQw4w9WgXcQ';
    for (const u of [`https://www.youtube.com/watch?v=${id}&t=10`, `https://youtu.be/${id}`, `https://m.youtube.com/watch?v=${id}`, `https://www.youtube.com/shorts/${id}`, `https://www.youtube.com/embed/${id}`, `youtube.com/watch?v=${id}`]) {
        const p = parseVideoUrl(u);
        assert.equal(p?.platform, 'youtube', u);
        assert.equal(p.id, id);
        assert.match(p.embedUrl, /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?.*enablejsapi=1/);
    }
});

test('parseVideoUrl：Bilibili 只用 BV 號做嵌入播放器，不需要登入或 Worker', () => {
    const p = parseVideoUrl('https://www.bilibili.com/video/BV1xx411c7mD?p=1');
    assert.equal(p.platform, 'bilibili');
    assert.equal(p.id, 'BV1xx411c7mD');
    assert.match(p.embedUrl, /^https:\/\/player\.bilibili\.com\/player\.html\?bvid=BV1xx411c7mD/);
    assert.equal(parseVideoUrl('https://b23.tv/BV1xx411c7mD').id, 'BV1xx411c7mD');
});

test('parseVideoUrl：不認得的網址回 null（不會把任意網址塞進 iframe）', () => {
    for (const u of ['', null, 'hello', 'https://example.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=short', 'https://evil.test/https://youtube.com/watch?v=dQw4w9WgXcQ']) {
        assert.equal(parseVideoUrl(u), null, String(u));
    }
});

test('formatClock', () => {
    assert.equal(formatClock(0), '0:00');
    assert.equal(formatClock(65), '1:05');
    assert.equal(formatClock(3725), '1:02:05');
    assert.equal(formatClock(-3), '0:00');
    assert.equal(formatClock(undefined), '0:00');
});

test('頻率選項：有「只在我說話時」與固定秒數，數值遞增', () => {
    assert.equal(COWATCH_INTERVALS[0].sec, 0);
    const secs = COWATCH_INTERVALS.map(i => i.sec);
    assert.deepEqual(secs, [...secs].sort((a, b) => a - b));
    assert.ok(secs.includes(60));
});

test('提示詞：有角色設定、標題、使用者貼的內容、播放時間、剛說過的話，並要求不編造', () => {
    const msgs = buildCoWatchMessages({
        systemPrompt: '你是小雪，個性傲嬌。', platform: 'youtube', title: '貓咪的一天', author: '貓頻道',
        notes: '0:30 貓跳上桌子', clockSec: 95, clockIsPlayer: true, recent: ['哼，才不是在意', '這貓好蠢']
    });
    assert.equal(msgs[0].role, 'system');
    assert.match(msgs[0].content, /你是小雪/);
    assert.match(msgs[0].content, /不要編造/);
    assert.match(msgs[0].content, /YouTube/);
    const u = msgs[1].content;
    for (const need of ['貓咪的一天', '貓頻道', '0:30 貓跳上桌子', '1:35', '這貓好蠢']) assert.ok(u.includes(need), need);
    assert.match(u, /目前播放到/);
});

test('提示詞：沒貼內容時明講只知道標題；Bilibili 沒有播放時間，用「一起看了多久」；使用者說話時要回應他', () => {
    const msgs = buildCoWatchMessages({ platform: 'bilibili', title: '某影片', notes: '', clockSec: 125, clockIsPlayer: false, userSaid: '你覺得好看嗎？' });
    assert.match(msgs[0].content, /Bilibili/);
    assert.match(msgs[1].content, /沒有提供影片的字幕或內容/);
    assert.match(msgs[1].content, /一起看了約 2:05/);
    assert.match(msgs[1].content, /用戶剛剛對你說】你覺得好看嗎？/);
    assert.ok(!/目前播放到/.test(msgs[1].content));
});

test('提示詞：過長的內容會截斷，不會把整份字幕塞滿上下文', () => {
    const msgs = buildCoWatchMessages({ platform: 'youtube', title: 't', notes: 'x'.repeat(50000), clockSec: 0 });
    assert.ok(msgs[1].content.length < 4000);
});

test('回應模式只有兩種：單條、多條；認不得的值一律當單條', () => {
    assert.deepEqual(COWATCH_MODES.map(m => m.id), ['single', 'multi']);
    assert.equal(normalizeMode('multi'), 'multi');
    for (const m of ['single', '', undefined, null, 'full', 'MULTI']) assert.equal(normalizeMode(m), 'single', String(m));
});

test('提示詞：單條要求只回一則；多條要求 2～4 則很短的訊息；兩種都是「旁邊的人單純聊天」，不寫動作旁白', () => {
    const single = buildCoWatchMessages({ platform: 'youtube', title: 't', clockSec: 0, mode: 'single' })[0].content;
    const multi = buildCoWatchMessages({ platform: 'youtube', title: 't', clockSec: 0, mode: 'multi' })[0].content;
    const dflt = buildCoWatchMessages({ platform: 'youtube', title: 't', clockSec: 0 })[0].content;
    assert.match(single, /只回一條訊息/);
    assert.ok(!/連續傳訊息/.test(single));
    assert.match(multi, new RegExp(`2～${MAX_MULTI} 條`));
    assert.match(multi, /連續傳訊息/);
    assert.ok(!/只回一條訊息/.test(multi));
    assert.equal(dflt, single, '沒指定時就是單條');
    for (const p of [single, multi]) { assert.match(p, /坐在用戶旁邊/); assert.match(p, /不要動作、旁白、括號/); assert.match(p, /不要編造/); }
});

test('拆訊息：單條永遠只有一則（模型回了多行就合成一行）', () => {
    assert.deepEqual(splitReplies('好大一隻兔子', 'single'), ['好大一隻兔子']);
    assert.deepEqual(splitReplies('好大一隻兔子\n牠在睡覺嗎？', 'single'), ['好大一隻兔子 牠在睡覺嗎？']);
    assert.deepEqual(splitReplies('  \n ', 'single'), []);
    assert.deepEqual(splitReplies('', 'multi'), []);
});

test('拆訊息：多條依換行拆開，去掉編號與項目符號，最多 4 則', () => {
    assert.deepEqual(splitReplies('哇，這兔子好大\n牠是不是在睡覺？\n看起來好溫柔', 'multi'), ['哇，這兔子好大', '牠是不是在睡覺？', '看起來好溫柔']);
    assert.deepEqual(splitReplies('1. 第一句\n2、第二句\n- 第三句\n• 第四句', 'multi'), ['第一句', '第二句', '第三句', '第四句']);
    assert.equal(splitReplies('a\nb\nc\nd\ne\nf', 'multi').length, MAX_MULTI);
    assert.deepEqual(splitReplies('好\n\n\n嗯', 'multi'), ['好', '嗯'], '空行不算一則');
});

test('拆訊息：多條時模型整段回在一起，就依句尾標點拆開；只有一句就維持一則', () => {
    assert.deepEqual(splitReplies('哇，這兔子好大！牠是不是在睡覺？看起來好溫柔。', 'multi'), ['哇，這兔子好大！', '牠是不是在睡覺？', '看起來好溫柔。']);
    assert.deepEqual(splitReplies('我也覺得牠很溫柔', 'multi'), ['我也覺得牠很溫柔']);
});
