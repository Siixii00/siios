import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildThread, tweetIdOf } from '../../js/apps/twitter/thread.js';

const tw = (id, timestamp, replyTo, extra = {}) => ({ id, author: 'a', content: `c${id}`, timestamp, ...(replyTo ? { replyTo: { id: replyTo } } : {}), ...extra });

test('對話串：往上找到整串原推文，由最早的排到最近的', () => {
    const tweets = [tw('1', 100), tw('2', 200, '1'), tw('3', 300, '2'), tw('9', 50)];
    const { focus, ancestors, missingParent } = buildThread('3', tweets);
    assert.equal(focus.id, '3');
    assert.deepEqual(ancestors.map(t => t.id), ['1', '2']);
    assert.equal(missingParent, null);
});

test('對話串：往下只列出直接回覆，依時間由舊到新；不是這則的回覆不會混進來', () => {
    const tweets = [tw('1', 100), tw('b', 300, '1'), tw('a', 200, '1'), tw('c', 400, 'a')];
    const { replies } = buildThread('1', tweets);
    assert.deepEqual(replies.map(t => t.id), ['a', 'b']);
});

test('對話串：原推文不在了，要標出缺的是誰，且不會把別的東西當成上層', () => {
    const tweets = [tw('2', 200, 'gone')];
    tweets[0].replyTo = { id: 'gone', author: 'NPC', handle: '@npc' };
    const { ancestors, missingParent } = buildThread('2', tweets);
    assert.deepEqual(ancestors, []);
    assert.equal(missingParent.handle, '@npc');
});

test('對話串：找不到這則推文時回傳空的串', () => {
    assert.deepEqual(buildThread('nope', [tw('1', 100)]), { focus: null, ancestors: [], missingParent: null, replies: [] });
});

test('對話串：id 是數字或字串都能對上（舊資料用 timestamp 當 id）', () => {
    const old = { author: 'a', content: 'x', timestamp: 555 };
    const reply = { id: 'r', author: 'b', content: 'y', timestamp: 600, replyTo: { id: 555 } };
    assert.equal(tweetIdOf(old), '555');
    const { focus, replies } = buildThread(555, [old, reply]);
    assert.equal(focus, old);
    assert.deepEqual(replies.map(t => t.id), ['r']);
});

test('對話串：資料繞成一圈（A 回覆 B、B 回覆 A）也不會卡住', () => {
    const tweets = [tw('A', 100, 'B'), tw('B', 200, 'A')];
    const { ancestors, replies } = buildThread('A', tweets);
    assert.deepEqual(ancestors.map(t => t.id), ['B']);
    assert.deepEqual(replies.map(t => t.id), ['B']);
});

test('對話串：書籤複本只在動態裡找不到時才用，同一則以動態裡的版本為準', () => {
    const live = tw('1', 100, null, { stats: { like: 5 } });
    const copy = tw('1', 100, null, { stats: { like: 1 } });
    const onlyBookmarked = tw('7', 70);
    const reply = tw('2', 200, '7');
    const { focus, ancestors } = buildThread('2', [live, reply], [copy, onlyBookmarked]);
    assert.deepEqual(ancestors.map(t => t.id), ['7']);
    assert.equal(buildThread('1', [live], [copy]).focus.stats.like, 5);
    assert.equal(focus.id, '2');
});
