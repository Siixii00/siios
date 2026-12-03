import test from 'node:test';
import assert from 'node:assert/strict';
import {
    normalizeBoard, addComment, togglePin, ratingOf, orderBoard, recentOf, starsText, MAX_BOARD, MAX_COMMENT
} from '../../js/apps/guzi-guide/shop-board.js';
import { replyNote, markHeard, heardBy, removeNote } from '../../js/apps/guzi-guide/shop-keeper.js';

const add = (list, over = {}, now = 1000) => addComment(list, { charId: 'c1', itemId: 101, itemName: '月白茶會', stars: 4, text: '色調很舒服', ...over }, now);

test('starsText：幾顆星就幾顆實心，其餘空心', () => {
    assert.equal(starsText(4), '★★★★☆');
    assert.equal(starsText(1), '★☆☆☆☆');
    assert.equal(starsText(5), '★★★★★');
});

test('addComment：留一則；星等四捨五入、內容整理後夾在上限內；不改傳入的陣列', () => {
    const base = [];
    const r = add(base, { stars: 3.6, text: `  ${'很'.repeat(100)}  ` }, 5000);
    assert.ok(r.ok);
    assert.equal(base.length, 0);
    const c = r.comments[0];
    assert.equal(c.stars, 4);
    assert.equal(c.text.length, MAX_COMMENT);
    assert.deepEqual([c.charId, c.itemId, c.itemName, c.at], ['c1', 101, '月白茶會', 5000]);
    assert.ok(typeof c.id === 'string' && c.id);
    assert.ok(!('pinned' in c) && !('reply' in c));
    const shop = add([], { itemId: undefined, itemName: '' });
    assert.equal(shop.comments[0].itemId, null, '沒指定設計就是對整間店留言');
    assert.notEqual(add([], {}, 1).comments[0].id, add([], {}, 2).comments[0].id);
});

test('addComment：星等不在 1～5 或沒有內容就不收，並說明原因', () => {
    for (const stars of [0, 6, -1, NaN, 'x', undefined, 0.4]) assert.match(add([], { stars }).reason, /1～5/, String(stars));
    assert.match(add([], { text: '   ' }).reason, /沒有留言內容/);
    assert.match(add([], { text: undefined }).reason, /沒有留言內容/);
    assert.equal(add([], { stars: 5.4 }).comments[0].stars, 5);
});

test('留言可以回覆（她下次逛店才知道）、被刪除；用的是櫃檯留言同一套', () => {
    let list = add([], {}, 1000).comments;
    list = add(list, { charId: 'c2', itemId: null, itemName: '', stars: 2, text: '風格不太合' }, 2000).comments;
    const r = replyNote(list, list[0].id, '謝謝你！', 3000);
    assert.ok(r.ok);
    assert.deepEqual(heardBy(r.notes, 'c1').map(c => c.reply), ['謝謝你！']);
    assert.deepEqual(heardBy(r.notes, 'c2'), []);
    assert.deepEqual(heardBy(markHeard(r.notes, [list[0].id]), 'c1'), []);
    assert.equal(r.notes[0].stars, 4, '回覆不動星等與內容');
    assert.deepEqual(removeNote(list, list[0].id).map(c => c.text), ['風格不太合']);
});

test('togglePin：釘選與取消；找不到回傳原因', () => {
    let list = add([], {}, 1).comments;
    const pinned = togglePin(list, list[0].id);
    assert.ok(pinned.ok);
    assert.equal(pinned.comments[0].pinned, true);
    assert.ok(!('pinned' in list[0]), '不改傳入的陣列');
    assert.ok(!('pinned' in togglePin(pinned.comments, list[0].id).comments[0]), '再點一次取消');
    assert.match(togglePin(list, 'zzz').reason, /找不到/);
});

test('ratingOf：只算這件設計的留言，平均到小數一位；沒有留言是 null；對整間店的不算在任何一件上', () => {
    let list = [];
    list = add(list, { stars: 5 }, 1).comments;
    list = add(list, { stars: 4, charId: 'c2' }, 2).comments;
    list = add(list, { stars: 4 }, 3).comments;
    list = add(list, { itemId: 102, itemName: '雲朵郵局', stars: 1 }, 4).comments;
    list = add(list, { itemId: null, itemName: '', stars: 2 }, 5).comments;
    assert.deepEqual(ratingOf(list, 101), { avg: 4.3, count: 3 });
    assert.deepEqual(ratingOf(list, 102), { avg: 1, count: 1 });
    assert.equal(ratingOf(list, 103), null);
    assert.deepEqual(ratingOf(list, '101'), { avg: 4.3, count: 3 }, 'id 是字串或數字都對得上');
    assert.equal(ratingOf([], 101), null);
});

test('orderBoard：釘選的在前，其餘新的在前；recentOf：只取這個角色最近幾則', () => {
    let list = [];
    for (let i = 1; i <= 4; i++) list = add(list, { charId: i % 2 ? 'c1' : 'c2', text: `第 ${i} 則` }, i).comments;
    list = togglePin(list, list[0].id).comments; // 釘第 1 則
    assert.deepEqual(orderBoard(list).map(c => c.text), ['第 1 則', '第 4 則', '第 3 則', '第 2 則']);
    assert.deepEqual(recentOf(list, 'c1').map(c => c.text), ['第 1 則', '第 3 則']);
    assert.deepEqual(recentOf(list, 'c1', 1).map(c => c.text), ['第 3 則']);
    assert.deepEqual(recentOf(list, 'zzz'), []);
    assert.equal(list.length, 4, '排序不動原本的陣列');
});

test('留言太多時先丟最舊的、沒釘選的；釘選的不丟', () => {
    let list = add([], { text: '釘選的老留言' }, 1).comments;
    list = togglePin(list, list[0].id).comments;
    for (let i = 0; i < MAX_BOARD + 5; i++) list = add(list, { text: `留言 ${i}` }, 10 + i).comments;
    assert.equal(list.length, MAX_BOARD);
    assert.equal(list[0].text, '釘選的老留言');
    assert.equal(list[1].text, '留言 6', '最舊的沒釘選留言先丟（1 + 105 則，丟 6 則）');
    assert.equal(list.at(-1).text, `留言 ${MAX_BOARD + 4}`);
});

test('normalizeBoard：壞資料丟掉、欄位夾住；回覆與釘選保留', () => {
    assert.deepEqual(normalizeBoard(undefined), []);
    assert.deepEqual(normalizeBoard('壞'), []);
    const clean = normalizeBoard([
        null, 1, { id: 'a' },
        { id: 'b', charId: 'c', stars: 9, text: '星等太高' },
        { id: 'c', charId: 'c', stars: 3, text: '   ' },
        { id: 'd', charId: 'c', stars: 3.5, text: '小數星等' },
        { id: 7, charId: 'c1', stars: 5, text: '好', at: '5', itemId: 101, itemName: '月白茶會', pinned: true, reply: '嗯', repliedAt: 9 },
        { id: 8, charId: 'c1', stars: 2, text: 'x'.repeat(200), itemName: 'y'.repeat(50) }
    ]);
    assert.deepEqual(clean.map(c => c.id), ['7', '8']);
    assert.deepEqual(clean[0], { id: '7', charId: 'c1', at: 5, itemId: 101, itemName: '月白茶會', stars: 5, text: '好', pinned: true, reply: '嗯', repliedAt: 9, heard: false });
    assert.equal(clean[1].text.length, MAX_COMMENT);
    assert.equal(clean[1].itemName.length, 14);
    assert.equal(clean[1].itemId, null);
    assert.ok(!('pinned' in clean[1]) && !('reply' in clean[1]));
});
