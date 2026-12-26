// 五個新 App 的純邏輯：盼日子、痛櫃、小樹時光、棉花窩／碎碎念
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, dayDiff, describeEvent, milestones, sortEvents, pickForWidget } from '../../js/core/countdown.js';
import { shelfStats, filterGoods, yearSummary } from '../../js/core/shelf.js';
import { SPECIES, unlocked, stageOf, resolveSession, forestStats } from '../../js/core/grove.js';
import { buildThreads, removeWithReplies, commentMessages, postMessages, parseSpeakers, pickSpeakers } from '../../js/core/social-ai.js';

test('日期：本機日期字串、天數差不受跨月跨年影響', () => {
    assert.equal(dayKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
    assert.equal(dayDiff('2026-12-27', '2027-01-01'), 5);
    assert.equal(dayDiff('2026-03-01', '2026-02-28'), -1);
});

test('倒數：未來 D-n、當天 D-Day、過去 D+n', () => {
    const ev = { kind: 'countdown', date: '2027-01-01', repeat: 'none' };
    assert.equal(describeEvent(ev, '2026-12-27').label, 'D-5');
    assert.equal(describeEvent(ev, '2027-01-01').label, 'D-Day');
    assert.equal(describeEvent(ev, '2027-01-04').label, 'D+3');
});

test('每年重複：過了就算下一次，並記第幾年；2/29 在平年算 2/28', () => {
    const birthday = { kind: 'countdown', date: '2000-05-10', repeat: 'yearly' };
    const next = describeEvent(birthday, '2026-12-27');
    assert.equal(next.target, '2027-05-10');
    assert.equal(next.nth, 27);
    assert.equal(describeEvent(birthday, '2027-05-10').label, 'D-Day');
    assert.equal(describeEvent({ kind: 'countdown', date: '2024-02-29', repeat: 'yearly' }, '2026-01-01').target, '2026-02-28');
    // 第一次還沒到：不是「下一年」
    assert.equal(describeEvent({ kind: 'countdown', date: '2027-08-01', repeat: 'yearly' }, '2026-12-27').target, '2027-08-01');
});

test('紀念日：起始日算第 1 天；里程碑是整百天與週年，只列還沒到的', () => {
    const ev = { kind: 'anniversary', date: '2026-12-27' };
    assert.equal(describeEvent(ev, '2026-12-27').label, '第 1 天');
    assert.equal(describeEvent(ev, '2027-01-05').label, '第 10 天');
    const list = milestones(ev, '2027-04-10', 3); // 第 105 天
    assert.deepEqual(list.map(m => m.name), ['200 天', '300 天', '1 週年']);
    assert.equal(list[0].date, '2027-07-14'); // 第 200 天＝起始日 + 199
    assert.equal(list[2].date, '2027-12-27');
    // 還沒開始的紀念日用倒數顯示
    assert.equal(describeEvent(ev, '2026-12-25').label, 'D-2');
});

test('排序與小工具：置頂優先，其次最近要到的，過去的排最後', () => {
    const today = '2026-12-27';
    const events = [
        { id: 'past', kind: 'countdown', date: '2026-01-01', repeat: 'none' },
        { id: 'far', kind: 'countdown', date: '2027-03-01', repeat: 'none' },
        { id: 'near', kind: 'countdown', date: '2026-12-31', repeat: 'none' },
        { id: 'pin', kind: 'anniversary', date: '2020-01-01', pinned: true }
    ];
    assert.deepEqual(sortEvents(events, today).map(e => e.id), ['pin', 'near', 'far', 'past']);
    assert.equal(pickForWidget(events, today).id, 'pin');
    assert.equal(pickForWidget([], today), null);
});

test('痛櫃：件數乘數量、花費只算持有、想要另外算；篩選與年度整理', () => {
    const goods = [
        { id: 'a', oshi: 'x', name: '小熊徽章', price: 100, qty: 3, date: '2026-03-01', status: 'own' },
        { id: 'b', oshi: 'x', name: '立牌', price: 350, qty: 1, date: '2025-11-02', status: 'own' },
        { id: 'c', oshi: 'y', name: '吊飾', price: 200, qty: 1, date: '', status: 'want' }
    ];
    assert.deepEqual(shelfStats(goods), { kinds: 2, pieces: 4, spent: 650, wanted: 1, wantedCost: 200 });
    assert.deepEqual(filterGoods(goods, { oshi: 'x', status: 'own', query: '立' }).map(g => g.id), ['b']);
    assert.deepEqual(filterGoods(goods, { oshi: 'all', status: 'want' }).map(g => g.id), ['c']);
    const y = yearSummary(goods, 2026);
    assert.equal(y.pieces, 3);
    assert.equal(y.spent, 300);
    assert.deepEqual(y.goods.map(g => g.id), ['a']);
});

test('小樹：依累積分鐘解鎖樹種、進度分四個階段', () => {
    assert.ok(SPECIES[0].unlock === 0 && SPECIES.length >= 5);
    assert.equal(unlocked(0).length, 1);
    assert.equal(unlocked(SPECIES.at(-1).unlock).length, SPECIES.length);
    assert.deepEqual([0, 0.3, 0.6, 0.99, 1].map(stageOf), [0, 1, 2, 2, 3]);
});

test('小樹：離開太久才會枯；快結束時短暫離開、回來時時間已到仍算成功', () => {
    const s = { startAt: 0, minutes: 10 };
    const end = 600000;
    assert.equal(resolveSession(s, 1000), 'running');
    assert.equal(resolveSession(s, end), 'done');
    assert.equal(resolveSession({ ...s, leftAt: 1000 }, 10000), 'running');
    assert.equal(resolveSession({ ...s, leftAt: 1000 }, 17000), 'withered');
    assert.equal(resolveSession({ ...s, leftAt: end - 5000 }, end + 600000), 'done');
    assert.equal(resolveSession({ ...s, leftAt: end + 1 }, end + 600000), 'done');
    assert.equal(resolveSession({ ...s, leftAt: 1000 }, end + 600000), 'withered');
});

test('小樹：統計只算種成的，分今天與全部', () => {
    const now = new Date(2026, 11, 27, 12).getTime();
    const trees = [
        { minutes: 25, done: true, at: now },
        { minutes: 50, done: true, at: now - 3 * 86400000 },
        { minutes: 25, done: false, at: now }
    ];
    assert.deepEqual(forestStats(trees, now), { total: 75, trees: 2, withered: 1, today: 25 });
});

test('串文：回覆掛在原文底下（舊到新），主文新到舊；刪除連同回覆', () => {
    const posts = [
        { id: '1', at: 1 }, { id: '2', at: 2 },
        { id: '3', at: 3, parentId: '1' }, { id: '4', at: 4, parentId: '3' }, { id: '5', at: 5, parentId: '1' },
        { id: '6', at: 6, parentId: 'gone' }
    ];
    const tree = buildThreads(posts);
    assert.deepEqual(tree.map(n => n.id), ['2', '1']);
    assert.deepEqual(tree[1].replies.map(n => n.id), ['3', '5']);
    assert.deepEqual(tree[1].replies[0].replies.map(n => n.id), ['4']);
    assert.deepEqual(removeWithReplies(posts, '1').map(p => p.id), ['2', '6']);
});

test('角色留言：提示詞帶人設與貼文；看不到照片時要明說', () => {
    const characters = [{ id: 'c1', name: '小夜', personality: '嘴硬心軟', userName: '阿澄' }];
    const [system, user] = commentMessages({ characters, text: '今天帶娃出門', kind: 'plush', dollName: '糰子' });
    assert.match(system.content, /小夜/);
    assert.match(system.content, /嘴硬心軟/);
    assert.match(system.content, /阿澄/);
    assert.match(user.content, /今天帶娃出門/);
    assert.match(user.content, /糰子/);
    assert.match(user.content, /看不到照片/);
    assert.match(commentMessages({ characters, text: 'x', kind: 'plush', photoText: '一隻戴紅帽的熊娃' })[1].content, /戴紅帽的熊娃/);
    const posts = postMessages({ characters, kind: 'murmur' });
    assert.match(posts[0].content, /小夜/);
});

test('角色留言：回覆解析只收名單裡的角色、內容截短；格式不對回空陣列', () => {
    const characters = [{ id: 'c1', name: '小夜' }, { id: 'c2', name: '阿晴' }];
    const reply = '```json\n[{"name":"小夜","text":"好可愛"},{"name":"路人","text":"哈"},{"name":"阿晴","text":""},{"name":"阿晴","text":"帶我一起","doll":"豆豆"}]\n```';
    assert.deepEqual(parseSpeakers(reply, characters), [
        { charId: 'c1', name: '小夜', text: '好可愛', doll: '' },
        { charId: 'c2', name: '阿晴', text: '帶我一起', doll: '豆豆' }
    ]);
    assert.deepEqual(parseSpeakers('我覺得很可愛', characters), []);
    assert.equal(parseSpeakers(JSON.stringify([{ name: '小夜', text: '長'.repeat(999) }]), characters)[0].text.length, 300);
});

test('挑角色：最多 n 個、不重複', () => {
    const list = [1, 2, 3, 4, 5].map(i => ({ id: String(i) }));
    const picked = pickSpeakers(list, 3, () => 0.5);
    assert.equal(picked.length, 3);
    assert.equal(new Set(picked.map(c => c.id)).size, 3);
    assert.equal(pickSpeakers(list.slice(0, 2), 3).length, 2);
});
