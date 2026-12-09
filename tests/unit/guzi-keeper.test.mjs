import test from 'node:test';
import assert from 'node:assert/strict';
import {
    normalizeShop, setHours, setKeeper, setFans, isOpen, nextOpen, statusText, keeperGreeting, advanceKeeper, linesOf, PERSONAS,
    normalizeNotes, leaveNote, replyNote, pendingNotes, canLeaveNote, waitingOf, heardBy, markHeard, removeNote,
    MAX_PENDING_NOTES, MAX_NOTES_KEPT, MAX_LINES, MAX_LINE, MAX_NOTE, MAX_REPLY
} from '../../js/apps/guzi-guide/shop-keeper.js';

// 2026-12-04 是星期五（getDay() = 5）
const at = (day, h = 0, m = 0) => new Date(2026, 11, day, h, m).getTime();
const timed = (hours = {}) => normalizeShop({ hours: { on: true, open: '10:00', close: '22:00', ...hours } });

test('normalizeShop：什麼都沒有時是全天營業、NPC「店員」溫柔個性；壞資料被整理掉', () => {
    const d = normalizeShop(undefined);
    assert.deepEqual(d.hours, { on: false, open: '10:00', close: '22:00', off: [] });
    assert.deepEqual(d.keeper, { mode: 'npc', name: '店員', persona: 'gentle', lines: null, cursor: 0 });
    assert.deepEqual(normalizeShop(null), d);
    assert.deepEqual(normalizeShop('壞掉的'), d);

    const s = normalizeShop({
        hours: { on: 'yes', open: '25:00', close: 'abc', off: [6, '0', 6, 9, -1, 'x', 1.5] },
        keeper: { mode: 'robot', name: '   ', persona: 'constructor', lines: '不是陣列', cursor: -3 }
    });
    assert.equal(s.hours.on, false, 'on 只認 true');
    assert.deepEqual([s.hours.open, s.hours.close], ['10:00', '22:00'], '時間格式不對就回預設');
    assert.deepEqual(s.hours.off, [0, 6], '休息日去重、排序、只留 0～6 的整數');
    assert.deepEqual(s.keeper, { mode: 'npc', name: '店員', persona: 'gentle', lines: null, cursor: 0 }, 'constructor 這種名字不能當個性');
});

test('normalizeShop：開店與關店不能是同一時間，不然兩個都回預設（開店比關店晚＝跨午夜，可以）；名字與台詞夾在上限內', () => {
    const night = normalizeShop({ hours: { on: true, open: '20:00', close: '02:00' } });
    assert.deepEqual([night.hours.open, night.hours.close], ['20:00', '02:00'], '跨午夜');
    assert.deepEqual([normalizeShop({ hours: { open: '12:30', close: '12:30' } }).hours.open], ['10:00']);
    const ok = normalizeShop({ hours: { on: true, open: '09:30', close: '18:45' } });
    assert.deepEqual([ok.hours.open, ok.hours.close], ['09:30', '18:45']);

    const k = normalizeShop({ keeper: { mode: 'self', name: '一二三四五六七八九十', lines: ['  好  ', '', 'x'.repeat(99), ...Array(20).fill('啊')], cursor: 7 } }).keeper;
    assert.equal(k.mode, 'self');
    assert.equal(k.name, '一二三四五六七八');
    assert.equal(k.lines.length, MAX_LINES);
    assert.equal(k.lines[0], '好');
    assert.equal(k.lines[1].length, MAX_LINE, '空的台詞丟掉、太長的截斷');
    assert.equal(k.cursor, 7);
    assert.equal(normalizeShop({ keeper: { lines: ['', '  '] } }).keeper.lines, null, '都是空的就用個性預設');
});

test('setHours：改營業時間；填錯回傳原因而且不動設定', () => {
    const base = normalizeShop(null);
    const r = setHours(base, { on: true, open: '09:00', close: '20:00', off: [0] });
    assert.ok(r.ok);
    assert.deepEqual(r.shop.hours, { on: true, open: '09:00', close: '20:00', off: [0] });
    assert.deepEqual(base.hours.off, [], '不改傳入的設定');
    assert.match(setHours(base, { open: '' }).reason, /開店與關店/);
    assert.ok(setHours(base, { on: true, open: '20:00', close: '02:00' }).ok, '跨午夜');
    assert.match(setHours(base, { open: '10:00', close: '10:00' }).reason, /不能是同一個時間/);
    assert.match(setHours(base, { off: [0, 1, 2, 3, 4, 5, 6] }).reason, /至少要有一天營業/);
    assert.ok(setHours(base, { off: [0, 1, 2, 3, 4, 5] }).ok);
});

test('setKeeper：改名字、個性、台詞、看店的人；整理後才存', () => {
    const base = normalizeShop(null);
    assert.equal(setKeeper(base, { mode: 'self' }).shop.keeper.mode, 'self');
    assert.equal(setKeeper(base, { name: '小雪' }).shop.keeper.name, '小雪');
    assert.equal(setKeeper(base, { name: '' }).shop.keeper.name, '店員');
    const r = setKeeper(base, { persona: 'shy', lines: null });
    assert.equal(r.shop.keeper.persona, 'shy');
    assert.deepEqual(linesOf(r.shop.keeper), PERSONAS.shy.lines);
    assert.deepEqual(linesOf(setKeeper(base, { lines: ['一', '二'] }).shop.keeper), ['一', '二'], '自己改的台詞優先');
    assert.equal(base.keeper.mode, 'npc');
});

test('isOpen：沒開限定時段就是全天營業；開店那一分鐘算營業、關店那一分鐘就不算；休息日整天不營業', () => {
    assert.ok(isOpen(normalizeShop(null), at(4, 3, 0)));
    assert.ok(isOpen(normalizeShop({ hours: { on: false, open: '10:00', close: '11:00', off: [5] } }), at(4, 23, 0)), '沒開限定時段，什麼設定都不管');
    const s = timed();
    assert.equal(new Date(at(4)).getDay(), 5);
    assert.ok(!isOpen(s, at(4, 9, 59)));
    assert.ok(isOpen(s, at(4, 10, 0)));
    assert.ok(isOpen(s, at(4, 21, 59)));
    assert.ok(!isOpen(s, at(4, 22, 0)));
    assert.ok(!isOpen(s, at(4, 0, 0)));
    const rest = timed({ off: [5] });
    assert.ok(!isOpen(rest, at(4, 12, 0)), '星期五休息');
    assert.ok(isOpen(rest, at(5, 12, 0)), '星期六照常');
});

test('nextOpen：今天還沒開就是今天；關店後是明天；明天休息就往後找；一週都休息是 null', () => {
    assert.equal(nextOpen(normalizeShop(null), at(4, 12, 0)), at(4, 12, 0), '全天營業：現在就是');
    const s = timed();
    assert.equal(nextOpen(s, at(4, 8, 0)), at(4, 10, 0));
    assert.equal(nextOpen(s, at(4, 22, 30)), at(5, 10, 0));
    assert.equal(nextOpen(s, at(4, 10, 0)), at(5, 10, 0), '剛好開店那一刻，「下一次」是明天');
    assert.equal(nextOpen(timed({ off: [6] }), at(4, 23, 0)), at(6, 10, 0), '明天（週六）休息，下一次是週日');
    assert.equal(nextOpen(timed({ off: [5] }), at(4, 8, 0)), at(5, 10, 0), '今天（週五）休息，就算還沒到開店時間也要等明天');
    assert.equal(nextOpen(timed({ off: [0, 1, 2, 3, 4, 5, 6] }), at(4, 8, 0)), null);
    assert.equal(nextOpen(timed({ off: [5, 6, 0, 1, 2, 3] }), at(4, 8, 0)), at(10, 10, 0), '一週只剩週四營業（12/4 是週五，下個週四是 12/10）');
});

test('跨午夜（20:00–02:00）：凌晨還是前一晚那一班；休息日指開店那一天', () => {
    const s = timed({ open: '20:00', close: '02:00' });
    assert.ok(!isOpen(s, at(4, 19, 59)));
    assert.ok(isOpen(s, at(4, 20, 0)), '開店那一分鐘');
    assert.ok(isOpen(s, at(4, 23, 59)));
    assert.ok(isOpen(s, at(5, 0, 0)), '過了午夜還在營業');
    assert.ok(isOpen(s, at(5, 1, 59)));
    assert.ok(!isOpen(s, at(5, 2, 0)), '關店那一分鐘就不算');
    assert.ok(!isOpen(s, at(5, 12, 0)));
    // 週五休息：週五晚上到週六凌晨不開；週四晚上那一班照常開到週五凌晨
    const rest = timed({ open: '20:00', close: '02:00', off: [5] });
    assert.ok(isOpen(rest, at(4, 1, 0)), '週五凌晨是週四那一班');
    assert.ok(!isOpen(rest, at(4, 21, 0)), '週五晚上休息');
    assert.ok(!isOpen(rest, at(5, 1, 0)), '週六凌晨是週五那一班，也休息');
    assert.ok(isOpen(rest, at(5, 21, 0)), '週六晚上照常');
    assert.ok(!isOpen(timed(), at(5, 1, 0)), '一般時段不受影響：凌晨不會因為前一天有開就算營業');

    assert.equal(nextOpen(s, at(4, 12, 0)), at(4, 20, 0));
    assert.equal(nextOpen(s, at(5, 1, 0)), at(5, 20, 0), '營業中（還在前一晚那一班）：下一次是今晚');
    assert.equal(nextOpen(rest, at(4, 12, 0)), at(5, 20, 0), '週五休息：下一次是週六晚上');
    assert.equal(statusText(s, at(5, 1, 0)), '營業中・20:00–02:00');
    assert.equal(statusText(s, at(5, 12, 0)), '店休中・下次營業 今天 20:00');
});

test('statusText：全天營業／營業中／店休中與下次營業的日子', () => {
    assert.equal(statusText(normalizeShop(null), at(4, 12)), '全天營業');
    const s = timed();
    assert.equal(statusText(s, at(4, 12)), '營業中・10:00–22:00');
    assert.equal(statusText(s, at(4, 8)), '店休中・下次營業 今天 10:00');
    assert.equal(statusText(s, at(4, 23)), '店休中・下次營業 明天 10:00');
    assert.equal(statusText(timed({ off: [6] }), at(4, 23)), '店休中・下次營業 週日 10:00');
    assert.equal(statusText(timed({ off: [0, 1, 2, 3, 4, 5, 6] }), at(4, 8)), '店休中');
});

test('keeperGreeting：NPC 看店時輪流說台詞，說到最後一句回到第一句；本人看店時沒有', () => {
    let shop = normalizeShop({ keeper: { mode: 'npc', name: '小雪', persona: 'cool' } });
    const said = [];
    for (let i = 0; i < PERSONAS.cool.lines.length + 2; i++) { said.push(keeperGreeting(shop).line); shop = advanceKeeper(shop); }
    assert.deepEqual(said.slice(0, 5), PERSONAS.cool.lines);
    assert.deepEqual(said.slice(5), PERSONAS.cool.lines.slice(0, 2), '輪回來');
    assert.deepEqual(keeperGreeting(normalizeShop({ keeper: { name: '小雪', persona: 'cool' } })), { name: '小雪', persona: '冷淡', line: '歡迎光臨。' });
    const custom = normalizeShop({ keeper: { lines: ['甲', '乙'], cursor: 3 } });
    assert.equal(keeperGreeting(custom).line, '乙', '自己改的台詞也輪流；游標超過句數就取餘數');
    assert.equal(keeperGreeting(normalizeShop({ keeper: { mode: 'self' } })), null);
    for (const p of Object.values(PERSONAS)) { assert.equal(p.lines.length, 5); p.lines.forEach(l => assert.ok(l.length <= MAX_LINE, l)); }
});

test('櫃檯留言：角色留話、你回覆、她下次才知道；還沒回的最多 10 則', () => {
    let list = [];
    const r1 = leaveNote(list, 'c1', '  這個掛件有現貨嗎？  ', 1000);
    assert.ok(r1.ok);
    list = r1.notes;
    assert.equal(list.length, 1);
    assert.equal(list[0].text, '這個掛件有現貨嗎？');
    assert.equal(list[0].charId, 'c1');
    assert.equal(list[0].at, 1000);
    assert.ok(typeof list[0].id === 'string' && list[0].id);
    assert.match(leaveNote(list, 'c1', '   ').reason, /沒有留言內容/);
    assert.equal(leaveNote(list, 'c1', 'x'.repeat(200)).notes.at(-1).text.length, MAX_NOTE);

    assert.deepEqual(waitingOf(list, 'c1').map(n => n.text), ['這個掛件有現貨嗎？']);
    assert.deepEqual(waitingOf(list, 'c2'), []);
    const rep = replyNote(list, list[0].id, '有喔，剛補貨！', 2000);
    assert.ok(rep.ok);
    assert.equal(rep.notes[0].reply, '有喔，剛補貨！');
    assert.equal(rep.notes[0].repliedAt, 2000);
    assert.equal(list[0].reply, undefined, '不改傳入的陣列');
    assert.deepEqual(heardBy(rep.notes, 'c1').map(n => n.reply), ['有喔，剛補貨！']);
    assert.deepEqual(heardBy(rep.notes, 'c2'), []);
    assert.deepEqual(waitingOf(rep.notes, 'c1'), [], '回了就不再是「等你回」');
    const heard = markHeard(rep.notes, [rep.notes[0].id]);
    assert.deepEqual(heardBy(heard, 'c1'), [], '她知道了就不再提');
    assert.equal(heard[0].reply, '有喔，剛補貨！', '回覆還留著給你看');

    assert.match(replyNote(rep.notes, rep.notes[0].id, '再回').reason, /已經回過/);
    assert.match(replyNote(list, 'zzz', '回').reason, /找不到/);
    assert.match(replyNote(list, list[0].id, '  ').reason, /請寫下回覆/);
    assert.equal(replyNote(list, list[0].id, 'y'.repeat(300)).notes[0].reply.length, MAX_REPLY);
});

test('櫃檯留言：還沒回的滿 10 則就不能再留；留言太多時先丟最舊的已回覆留言，沒回的不丟', () => {
    let list = [];
    for (let i = 0; i < MAX_PENDING_NOTES; i++) list = leaveNote(list, 'c1', `問題 ${i}`, 1000 + i).notes;
    assert.equal(pendingNotes(list).length, MAX_PENDING_NOTES);
    assert.ok(!canLeaveNote(list));
    assert.match(leaveNote(list, 'c1', '再一則').reason, /10 則/);
    list = replyNote(list, list[0].id, '回了').notes;
    assert.ok(canLeaveNote(list), '回了一則就又能留');

    let many = [];
    for (let i = 0; i < MAX_NOTES_KEPT + 5; i++) {
        many = leaveNote(many, 'c1', `留言 ${i}`, 1000 + i).notes;
        many = replyNote(many, many.at(-1).id, `回 ${i}`, 2000 + i).notes;
    }
    assert.equal(many.length, MAX_NOTES_KEPT);
    assert.equal(many[0].text, '留言 5', '最舊的先丟');
    assert.equal(many.at(-1).text, `留言 ${MAX_NOTES_KEPT + 4}`);
    let pend = [];
    for (let i = 0; i < 3; i++) pend = leaveNote(pend, 'c1', `沒回 ${i}`, i).notes;
    for (let i = 0; i < MAX_NOTES_KEPT; i++) { pend = leaveNote(pend, 'c2', `x${i}`, 100 + i).notes; pend = replyNote(pend, pend.at(-1).id, 'ok').notes; }
    assert.deepEqual(pendingNotes(pend).map(n => n.text), ['沒回 0', '沒回 1', '沒回 2'], '沒回的一則都不丟');
});

test('櫃檯留言：刪除；讀進來的資料壞了也不會炸', () => {
    let list = leaveNote([], 'c1', '一', 1).notes;
    list = leaveNote(list, 'c1', '二', 2).notes;
    assert.deepEqual(removeNote(list, list[0].id).map(n => n.text), ['二']);
    assert.equal(removeNote(list, 'zzz').length, 2);
    assert.deepEqual(normalizeNotes(undefined), []);
    assert.deepEqual(normalizeNotes('壞'), []);
    const clean = normalizeNotes([null, 1, { id: 'a' }, { id: 'b', charId: 'c', text: '   ' }, { id: 7, charId: 'c1', text: '好', at: '5', reply: '嗯', repliedAt: 9 }]);
    assert.deepEqual(clean, [{ id: '7', charId: 'c1', at: 5, text: '好', reply: '嗯', repliedAt: 9, heard: false }]);
    // 角色 id 可能是數字：比對不挑型別
    const n = leaveNote([], 12, '數字 id', 1).notes;
    assert.equal(waitingOf(n, '12').length, 1);
});

test('同擔模式：預設關；只認 true；開關不動別的設定', () => {
    assert.deepEqual(normalizeShop(null).fans, { on: false });
    assert.deepEqual(normalizeShop({ fans: { on: 'yes' } }).fans, { on: false });
    assert.deepEqual(normalizeShop({ fans: { on: true } }).fans, { on: true });
    const base = normalizeShop({ hours: { on: true, open: '09:00', close: '18:00' }, keeper: { mode: 'self' } });
    const on = setFans(base, true);
    assert.ok(on.ok);
    assert.equal(on.shop.fans.on, true);
    assert.deepEqual([on.shop.hours, on.shop.keeper], [base.hours, base.keeper]);
    assert.equal(base.fans.on, false, '不改傳入的設定');
    assert.equal(setFans(on.shop, false).shop.fans.on, false);
});
