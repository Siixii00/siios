import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeState, splitVars, applyUpdates, tick, advanceDays, promptFor, snapshot, restore, exampleState } from '../../js/core/world-vars.js';

const base = () => normalizeState({
    enabled: true,
    vars: [
        { id: 'money', name: '金錢', type: 'number', value: 300, min: 0, step: 100, daily: -10 },
        { id: 'hp', name: '體力', type: 'number', value: 80, min: 0, max: 100 },
        { id: 'mood', name: '心情', type: 'text', value: '平靜' }
    ],
    events: [
        { id: 'poor', varId: 'money', op: '<=', value: 50, text: '房東開始催房租', once: true },
        { id: 'tired', varId: 'hp', op: '<=', value: 20, text: '累到走路都在晃', once: false }
    ]
});
const valueOf = (s, id) => s.vars.find(v => v.id === id).value;

test('沒設定過的聊天室：預設關閉、第 1 天、沒有變量', () => {
    const s = normalizeState(undefined);
    assert.equal(s.enabled, false);
    assert.equal(s.day, 1);
    assert.deepEqual(s.vars, []);
    assert.equal(s.clock, 'story');
});

test('回覆裡的 <vars> 區塊拿掉，剩下的才是給人看的話', () => {
    const r = splitVars('我買了晚餐回來。\n<vars>\n金錢 -30｜晚餐\n心情 = 開心\n</vars>');
    assert.equal(r.text, '我買了晚餐回來。');
    assert.deepEqual(r.lines, ['金錢 -30｜晚餐', '心情 = 開心']);
});

test('區塊沒寫結尾、外面包了 ``` 也拿得掉', () => {
    assert.equal(splitVars('好。\n<vars>\n金錢 -1').text, '好。');
    assert.equal(splitVars('好。\n```\n<vars>\n金錢 -1\n</vars>\n```').text, '好。');
    assert.equal(splitVars('沒有變化的回覆').text, '沒有變化的回覆');
});

test('加減由程式算；超過一次最多變動量、上下限時夾住', () => {
    const r = applyUpdates(base(), ['金錢 -30｜晚餐', '體力 +50', '心情 = 開心']);
    assert.equal(valueOf(r.state, 'money'), 270);
    assert.equal(valueOf(r.state, 'hp'), 100);
    assert.equal(valueOf(r.state, 'mood'), '開心');
    assert.deepEqual(r.changes.map(c => [c.name, c.from, c.to, c.reason]), [['金錢', 300, 270, '晚餐'], ['體力', 80, 100, ''], ['心情', '平靜', '開心', '']]);
    assert.equal(valueOf(applyUpdates(base(), ['金錢 -9999']).state, 'money'), 200); // step 100
    assert.equal(valueOf(applyUpdates(base(), ['金錢 = 0']).state, 'money'), 200); // 直接指定也受一次最多變動量限制
});

test('全形符號、清單符號、冒號都看得懂；不認得的名稱和不是數字的值略過', () => {
    const r = applyUpdates(base(), ['- 金錢：－２０', '* 體力: -5（走很遠）', '好感度 +3', '金錢 很多']);
    assert.equal(valueOf(r.state, 'money'), 280);
    assert.equal(valueOf(r.state, 'hp'), 75);
    assert.equal(r.changes[1].reason, '走很遠');
    assert.equal(r.changes.length, 2);
});

test('名稱互相包含時，取最長的那個', () => {
    const s = normalizeState({ vars: [{ id: 'a', name: '錢', type: 'number', value: 1 }, { id: 'b', name: '錢包裡的鈔票', type: 'number', value: 5 }] });
    const r = applyUpdates(s, ['錢包裡的鈔票 +1']);
    assert.equal(valueOf(r.state, 'a'), 1);
    assert.equal(valueOf(r.state, 'b'), 6);
});

test('劇情時間：回報天數 +2 就過兩天，每天的自動變化跟著算', () => {
    const r = applyUpdates(base(), ['天數 +2｜出門兩天']);
    assert.equal(r.state.day, 3);
    assert.equal(valueOf(r.state, 'money'), 280);
    assert.ok(r.changes.some(c => c.name === '天數' && c.to === 3));
});

test('跟現實日期：回覆裡的天數不算，看日期差', () => {
    const s = { ...base(), clock: 'real', lastDate: '2026-03-01' };
    assert.equal(applyUpdates(s, ['天數 +5']).state.day, 1);
    const r = tick(s, '2026-03-04');
    assert.equal(r.state.day, 4);
    assert.equal(valueOf(r.state, 'money'), 270);
    assert.equal(r.state.lastDate, '2026-03-04');
    assert.equal(tick(r.state, '2026-03-04').state.day, 4); // 同一天不重算
    assert.equal(tick({ ...base(), clock: 'real' }, '2026-03-04').state.day, 1); // 第一次只記下日期
    assert.equal(valueOf(tick({ ...s }, '2027-03-01').state, 'money'), 0); // 很久沒開：最多補 30 天
    assert.equal(tick({ ...s }, '2027-03-01').state.day, 31);
});

test('條件到了觸發事件：只發生一次的記下來，不會重複', () => {
    const s = base();
    s.vars[0].value = 80;
    const r = applyUpdates(s, ['金錢 -40']);
    assert.deepEqual(r.fired, ['房東開始催房租']);
    assert.equal(r.state.events[0].done, true);
    assert.deepEqual(applyUpdates(r.state, ['金錢 -1']).fired, []);
    const rich = applyUpdates(r.state, ['金錢 +100']).state;
    assert.match(promptFor(rich), /已經發生[\s\S]*房東開始催房租/); // 之後一直記得
});

test('階段事件：條件成立時才寫進提示，不成立就拿掉', () => {
    const s = base();
    assert.doesNotMatch(promptFor(s), /累到走路都在晃/);
    s.vars[1].value = 10;
    assert.match(promptFor(s), /累到走路都在晃/);
});

test('提示詞帶目前數值、規則和回報格式；沒開或沒有變量就是空字串', () => {
    const s = base();
    s.vars[0].rule = '花錢或賺錢時';
    const p = promptFor(s);
    assert.match(p, /第 1 天/);
    assert.match(p, /金錢：300/);
    assert.match(p, /花錢或賺錢時/);
    assert.match(p, /<vars>[\s\S]*<\/vars>/);
    assert.match(p, /天數 \+1/);
    assert.doesNotMatch(promptFor({ ...s, clock: 'real' }), /天數 \+1/);
    assert.equal(promptFor({ ...s, enabled: false }), '');
    assert.equal(promptFor(normalizeState({ enabled: true })), '');
});

test('重新生成：還原到那則回覆之前的數值、天數、事件和紀錄', () => {
    const s = base();
    s.vars[0].value = 80;
    const before = snapshot(s);
    const after = applyUpdates(s, ['金錢 -40', '天數 +1']).state;
    after.vars.push({ id: 'new', name: '新的', type: 'number', value: 7 });
    const back = restore(after, before);
    assert.equal(back.day, 1);
    assert.equal(valueOf(back, 'money'), 80);
    assert.equal(back.events[0].done, false);
    assert.equal(back.log.length, 0);
    assert.equal(valueOf(back, 'new'), 7); // 中間新增的變量留著
});

test('手動過一天、紀錄只留最近 50 筆、範例可以直接用', () => {
    let s = base();
    for (let i = 0; i < 40; i++) s = advanceDays(s, 1).state;
    assert.equal(s.day, 41);
    assert.ok(s.log.length <= 50);
    const ex = exampleState(normalizeState({}));
    assert.ok(ex.vars.length >= 3 && ex.events.length >= 1);
    assert.ok(promptFor({ ...ex, enabled: true }).length > 0);
});
