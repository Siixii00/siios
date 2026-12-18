import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareLink, shareMessage, isDirectVideoFile } from '../../js/core/share-link.js';

const abort = () => Object.assign(new Error('x'), { name: 'AbortError' });

test('有系統分享就用它，不複製', async () => {
    let shared = null, copied = null;
    const nav = { share: async d => { shared = d; }, clipboard: { writeText: async t => { copied = t; } } };
    assert.equal(await shareLink({ title: 'T', url: 'https://a.test/v' }, nav), 'shared');
    assert.deepEqual(shared, { title: 'T', url: 'https://a.test/v' });
    assert.equal(copied, null);
});

test('沒有系統分享就複製到剪貼簿', async () => {
    let copied = null;
    const nav = { clipboard: { writeText: async t => { copied = t; } } };
    assert.equal(await shareLink({ url: 'https://a.test/v' }, nav), 'copied');
    assert.equal(copied, 'https://a.test/v');
});

test('使用者關掉分享面板＝取消，不會偷偷複製', async () => {
    let copied = false;
    const nav = { share: async () => { throw abort(); }, clipboard: { writeText: async () => { copied = true; } } };
    assert.equal(await shareLink({ url: 'https://a.test/v' }, nav), 'cancelled');
    assert.equal(copied, false);
});

test('系統分享壞了（不是取消）就退回複製；剪貼簿也不行才算失敗', async () => {
    const broken = () => { throw new Error('NotAllowedError'); };
    let copied = null;
    assert.equal(await shareLink({ url: 'u' }, { share: async () => broken(), clipboard: { writeText: async t => { copied = t; } } }), 'copied');
    assert.equal(copied, 'u');
    assert.equal(await shareLink({ url: 'u' }, { share: async () => broken(), clipboard: { writeText: async () => broken() } }), 'failed');
    assert.equal(await shareLink({ url: 'u' }, {}), 'failed');
});

test('沒有網址就是失敗', async () => {
    assert.equal(await shareLink({ title: 'T' }, { share: async () => {} }), 'failed');
    assert.equal(await shareLink(undefined, {}), 'failed');
});

test('提示文字：複製與失敗才要提示', () => {
    assert.equal(shareMessage('copied'), '已複製連結');
    assert.equal(shareMessage('failed'), '無法分享，請稍後再試');
    assert.equal(shareMessage('shared'), '');
    assert.equal(shareMessage('cancelled'), '');
});

test('直接的影片檔網址才能下載', () => {
    for (const u of ['https://a.test/x.mp4', 'https://a.test/x.MP4?token=1', 'https://a.test/x.webm#t=3', '/media/a.mov']) assert.equal(isDirectVideoFile(u), true, u);
    for (const u of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://www.bilibili.com/video/BV1xx411c7mD', 'https://a.test/x.mp4.html', '', null, undefined]) assert.equal(isDirectVideoFile(u), false, String(u));
});
