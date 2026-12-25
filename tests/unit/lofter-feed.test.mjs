import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterPosts, togglePost, hasPost, likeState, sortLatest, coverTone, pairCharacterName } from '../../js/apps/lofter/feed.js';

const P = (id, extra = {}) => ({ id, title: '雨夜', author: '夜貓子', text: '他把傘往這邊偏了一點。', tags: ['小夜 × 我', '#告白'], generatedAt: Number(id), ...extra });

test('搜尋：標題、作者、CP 標籤、內文都找得到，空字串給全部', () => {
    const list = [P('1'), P('2', { title: '重逢', author: '路人甲', fullContent: '車站的月台', tags: ['蒼 × 我'] })];
    assert.deepEqual(filterPosts(list, '').map(p => p.id), ['1', '2']);
    assert.deepEqual(filterPosts(list, ' 雨夜 ').map(p => p.id), ['1']);
    assert.deepEqual(filterPosts(list, '路人').map(p => p.id), ['2']);
    assert.deepEqual(filterPosts(list, '蒼').map(p => p.id), ['2']);
    assert.deepEqual(filterPosts(list, '月台').map(p => p.id), ['2']);
    assert.deepEqual(filterPosts(list, '沒有這個'), []);
    assert.deepEqual(filterPosts(null, 'x'), []);
});

test('追蹤／收藏：按一次加、再按一次拿掉，不會重複', () => {
    const once = togglePost([], P('1'));
    assert.equal(once.length, 1);
    assert.ok(hasPost(once, P('1')));
    assert.deepEqual(togglePost(once, P('1')), []);
    assert.deepEqual(togglePost([P('1'), P('1')], P('1')), [], '舊資料裡重複的一起拿掉');
    assert.equal(togglePost(null, P('2')).length, 1);
});

test('愛心：切換狀態與數字，不會變負的', () => {
    assert.deepEqual(likeState({ likes: 0 }), { liked: true, likes: 1 });
    assert.deepEqual(likeState({ liked: true, likes: 1 }), { liked: false, likes: 0 });
    assert.deepEqual(likeState({ liked: true, likes: 0 }), { liked: false, likes: 0 });
});

test('最新：依生成時間由新到舊，不動原陣列', () => {
    const list = [P('1'), P('3'), P('2')];
    assert.deepEqual(sortLatest(list).map(p => p.id), ['3', '2', '1']);
    assert.deepEqual(list.map(p => p.id), ['1', '3', '2']);
});

test('封面底色：同一篇固定、在色盤內', () => {
    assert.equal(coverTone(P('1')), coverTone(P('1')));
    for (const id of ['1', '22', '333', 'abc']) assert.ok(coverTone(P(id)) >= 0 && coverTone(P(id)) < 5);
});

test('從文章認出是哪個角色：有存 characterId 之前的舊文章靠 CP 名字', () => {
    assert.equal(pairCharacterName(P('1')), '小夜');
    assert.equal(pairCharacterName(P('1', { tags: ['阿一 × 阿二', '#同人文'] })), '阿一');
    assert.equal(pairCharacterName(P('1', { tags: [] })), '');
});
