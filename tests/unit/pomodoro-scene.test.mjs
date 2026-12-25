import { test } from 'node:test';
import assert from 'node:assert/strict';
import { companionArt, sceneHtml, tapLine, TAP_LINES, sceneState } from '../../js/apps/pomodoro/scene.js';

const URL1 = 'https://files.example.invalid/a.png', URL2 = 'https://files.example.invalid/b.png';

test('陪伴的圖：番茄鐘自己設的立繪優先，其次約會的預設立繪，都沒有就用像素小人', () => {
    const base = { charId: 'c1', name: '小夜' };
    assert.deepEqual(companionArt({ ...base, config: { portraits: { c1: URL1 } }, datingPortraits: { c1: { default: URL2 } } }), { kind: 'portrait', url: URL1 });
    assert.deepEqual(companionArt({ ...base, config: {}, datingPortraits: { c1: { default: URL2 } } }), { kind: 'portrait', url: URL2 });
    const chibi = companionArt({ ...base, config: { portraits: { c1: 'javascript:alert(1)' } }, datingPortraits: null });
    assert.equal(chibi.kind, 'chibi');
    assert.ok(Number.isInteger(chibi.look.hair));
    assert.deepEqual(companionArt(base).look, companionArt(base).look, '同一個角色每次長一樣');
});

test('約會裡替角色挑過的外型會沿用', () => {
    const art = companionArt({ charId: 'c1', name: '小夜', datingRelations: { c1: { look: { hair: 3, top: 1 } } } });
    assert.equal(art.look.hair, 3);
    assert.equal(art.look.top, 1);
});

test('場景：小人畫兩張（睜眼／眨眼），立繪用 img；網址裡不能夾帶屬性', () => {
    const chibi = sceneHtml(companionArt({ charId: 'c1', name: 'x' }), 'focus');
    assert.match(chibi, /state-focus/);
    assert.equal((chibi.match(/pm-sprite /g) || []).length, 2);
    assert.ok(!chibi.includes('<img'));
    const portrait = sceneHtml({ kind: 'portrait', url: URL1 }, 'break');
    assert.match(portrait, /<img class="pm-portrait" src="https:\/\/files\.example\.invalid\/a\.png"/);
    assert.match(portrait, /state-break/);
});

test('狀態：專注中、休息、還沒開始', () => {
    assert.equal(sceneState(true, 'focus'), 'focus');
    assert.equal(sceneState(true, 'short'), 'break');
    assert.equal(sceneState(false, 'long'), 'break');
    assert.equal(sceneState(false, 'focus'), 'idle');
});

test('點一下小人說的話：依狀態挑、不呼叫 AI', () => {
    for (const s of ['focus', 'break', 'idle']) assert.ok(TAP_LINES[s].includes(tapLine(s, () => 0)));
    assert.equal(tapLine('沒有這種', () => 0), TAP_LINES.idle[0]);
});
