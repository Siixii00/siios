import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STAGES, stageFor, timeSlot, SCENES, INTERACTIONS, customScene, buildDatePrompt, parseReply, renderNarration,
    emptyRelation, finishDate, localSummary, MIN_DATE_TURNS, stageProgress, milestoneOf,
    detectRelationHint, formatWorldFacts, relationStage, effDates, checkUnlock, unlockReq, interactionUnlock, setRelationship } from '../../js/apps/dating/dating-data.js';

test('關係階段由約會次數決定，邊界正確', () => {
    assert.equal(stageFor(0).id, 'stranger');
    assert.equal(stageFor(1).id, 'stranger');
    assert.equal(stageFor(2).id, 'friend');
    assert.equal(stageFor(5).id, 'close');
    assert.equal(stageFor(100).id, 'lover');
    assert.equal(stageFor(undefined).id, 'stranger');
    assert.deepEqual(STAGES.map(s => s.min), [...STAGES.map(s => s.min)].sort((a, b) => a - b));
});

test('時段：涵蓋 24 小時，深夜跨過午夜', () => {
    const at = h => timeSlot(new Date(2026, 0, 1, h, 30)).id;
    assert.deepEqual([0, 4, 5, 9, 10, 13, 14, 16, 17, 18, 19, 22, 23].map(at),
        ['late', 'late', 'morning', 'morning', 'noon', 'noon', 'afternoon', 'afternoon', 'evening', 'evening', 'night', 'night', 'late']);
});

test('場景資料完整：每個場景有活動、小插曲、氛圍，id 不重複，適合時段是合法值', () => {
    const slots = ['morning', 'noon', 'afternoon', 'evening', 'night', 'late'];
    assert.equal(new Set(SCENES.map(s => s.id)).size, SCENES.length);
    for (const s of SCENES) {
        assert.ok(s.atmosphere && s.desc && s.icon.startsWith('fa-'), s.id);
        assert.ok(s.activities.length >= 3 && s.events.length >= 3, s.id);
        assert.equal(new Set(s.activities.map(a => a.id)).size, s.activities.length, s.id + ' 活動 id');
        for (const a of s.activities) assert.ok(a.name && a.text, s.id + '/' + a.id);
        for (const b of s.best) assert.ok(slots.includes(b), s.id + ' 時段 ' + b);
        assert.ok(unlockReq(s.unlock).dates >= 0 && s.cost >= 0);
        assert.ok(!/[A-Za-z]{6,}/.test(s.atmosphere), s.id + ' 氛圍混入英文：' + s.atmosphere);
    }
    assert.ok(SCENES.some(s => unlockReq(s.unlock).dates === 0 && !unlockReq(s.unlock).stage), '一開始要有能去的場景');
    assert.ok(SCENES.some(s => unlockReq(s.unlock).dates >= 3), '要有需要多約會幾次才能去的場景');
});

test('互動依約會次數解鎖，由低到高；有些要關係階段才能做', () => {
    const need = INTERACTIONS.filter(i => !i.stage).map(i => i.dates);
    assert.deepEqual(need, [...need].sort((a, b) => a - b));
    assert.equal(need[0], 0, '一開始就有能做的互動');
    assert.ok(INTERACTIONS.some(i => i.stage), '要有靠關係階段才能做的互動');
    assert.deepEqual(interactionUnlock({ dates: 3 }), { dates: 3 });
    assert.deepEqual(interactionUnlock({ stage: 'lover' }), { dates: 0, stage: 'lover' });
});

test('自訂場景：名稱與描述有長度上限，空白給預設值', () => {
    const c = customScene('  ' + 'x'.repeat(50), 'y'.repeat(500));
    assert.equal(c.name.length, 20);
    assert.equal(c.desc.length, 200);
    assert.equal(customScene('', '').name, '特別的地方');
    assert.ok(c.activities.length >= 3 && c.custom);
});

test('提示詞：場景、時段、關係階段、心情、禮物、規則與結尾標籤都在；開場才有開場指示', () => {
    const scene = SCENES.find(s => s.id === 'beach');
    const p = buildDatePrompt({ charName: '小雪', userName: '阿明', scene, slot: timeSlot(new Date(2026, 0, 1, 18)), dates: 5, milestone: '剛進展的里程碑', mood: '害羞', turns: 0, gift: { name: '玫瑰花', price: 50 } });
    for (const need of ['小雪', '阿明', '海邊', '傍晚', '曖昧', '你們約會過 5 次', '剛進展的里程碑', '心情：害羞', '開場', '玫瑰花', '<mood>', '不要提到 AI']) assert.ok(p.includes(need), need);
    const later = buildDatePrompt({ charName: '小雪', userName: '', scene, slot: timeSlot(new Date(2026, 0, 1, 18)), dates: 0, milestone: '剛進展的里程碑', turns: 3 });
    assert.ok(!later.includes('開場'));
    assert.ok(!later.includes('剛進展的里程碑'), '里程碑只在開場');
    assert.ok(!p.includes('<affection>'), '不再要求好感度標籤');
    assert.ok(!later.includes('剛送了你禮物'));
    assert.ok(later.includes('初識'));
});

test('parseReply：取出心情、去掉標籤；缺漏時為 null；被截斷的標籤也清掉', () => {
    const r = parseReply('（輕輕笑了）「好啊。」\n<mood>開心</mood>');
    assert.deepEqual(r, { text: '（輕輕笑了）「好啊。」', mood: '開心' });
    const none = parseReply('只有文字');
    assert.deepEqual([none.mood, none.text], [null, '只有文字']);
    assert.ok(!/<\/?mood/.test(parseReply('好\n<mood>').text));
    assert.ok(!/<\/?mood/.test(parseReply('好\n<mood>開心</mo').text));
});

test('renderNarration：跳脫 HTML（模型與使用者的文字都不可信），動作標成旁白', () => {
    const html = renderNarration('（微笑）「你好」<img src=x onerror=alert(1)> *揮手*\n第二行');
    assert.ok(!html.includes('<img'));
    assert.ok(html.includes('&lt;img'));
    assert.ok(html.includes('<span class="dt-act">（微笑）</span>'));
    assert.ok(html.includes('<span class="dt-act">*揮手*</span>'));
    assert.ok(html.includes('<br>第二行'));
});

test('約會紀錄：聊滿 MIN_DATE_TURNS 輪才算一次，累計次數、最近一次、只留 30 筆、新的在前', () => {
    let rel = emptyRelation();
    for (let i = 0; i < 35; i++) rel = finishDate(rel, { id: 'd' + i, endedAt: 1000 + i, summary: 's', turns: MIN_DATE_TURNS });
    assert.equal(rel.dates, 35);
    assert.equal(rel.history.length, 30);
    assert.equal(rel.history[0].id, 'd34');
    assert.equal(rel.lastDate, 1034);
});

test('太短的約會（不到 MIN_DATE_TURNS 輪）不算進次數，但仍留下紀錄與去過的地點', () => {
    const short = finishDate(emptyRelation(), { id: 'a', endedAt: 1, sceneId: 'cafe', turns: MIN_DATE_TURNS - 1, summary: 's' });
    assert.equal(short.dates, 0);
    assert.equal(short.history.length, 1);
    assert.equal(short.visits.cafe, 1);
    assert.equal(finishDate(short, { id: 'b', endedAt: 2, sceneId: 'cafe', turns: MIN_DATE_TURNS, summary: 's' }).dates, 1);
});

test('本地摘要：寫出時段、地點與輪數', () => {
    const scene = SCENES[0], slot = timeSlot(new Date(2026, 0, 1, 10));
    assert.match(localSummary({ scene, slot, turns: 5 }), /咖啡廳約會，聊了 5 輪/);
});

test('離下一階段還差幾次與進度；最高的自動階段沒有下一個；手動階段不算下一個', () => {
    assert.deepEqual(stageProgress(emptyRelation()), { next: STAGES[1], left: 2, pct: 0 });
    const mid = stageProgress({ ...emptyRelation(), dates: 3 });
    assert.deepEqual([mid.next.id, mid.left, mid.pct], ['close', 2, 33]);
    const top = stageProgress({ ...emptyRelation(), dates: 20 });
    assert.deepEqual([top.next, top.left, top.pct], [null, 0, 100]);
    assert.equal(stageProgress({ ...emptyRelation(), stageFloor: 'married' }).next, null);
});

test('里程碑：第一次約會、剛進入新階段的那一次有提示；其他次沒有；手動階段不算', () => {
    assert.match(milestoneOf(emptyRelation()), /第一次約會/);
    assert.match(milestoneOf({ ...emptyRelation(), dates: 2 }), /朋友/);
    assert.match(milestoneOf({ ...emptyRelation(), dates: 5 }), /曖昧/);
    assert.equal(milestoneOf({ ...emptyRelation(), dates: 3 }), '');
    assert.equal(milestoneOf({ ...emptyRelation(), dates: 5, stageFloor: 'married' }), '', '已經是更高的關係，不是剛進入這個階段');
});

// ───── 關係階段與手動指定 ─────
test('訂婚、已婚不會因為約會次數多就自動發生；手動指定後成為最低階段，次數少也不會消失', () => {
    assert.equal(stageFor(100).id, 'lover');
    const married = { ...emptyRelation(), dates: 1, stageFloor: 'married' };
    assert.equal(relationStage(married).id, 'married');
    assert.equal(relationStage({ ...emptyRelation(), dates: 100, stageFloor: 'friend' }).id, 'lover', '約會次數算出的階段更高時用較高的');
    assert.equal(effDates(married), 15, '解鎖用的次數至少是該階段的門檻');
    assert.equal(effDates({ dates: 7 }), 7);
});

test('解鎖條件可以同時要求約會次數與關係階段，並說明還缺什麼', () => {
    const rel = { ...emptyRelation(), dates: 4 };
    const r = checkUnlock({ dates: 5, stage: 'close' }, rel);
    assert.equal(r.ok, false);
    assert.deepEqual(r.missing, ['約會 5 次', '關係達到「曖昧」']);
    assert.equal(checkUnlock({ dates: 5, stage: 'close' }, { ...rel, dates: 5 }).ok, true);
    assert.deepEqual(checkUnlock({ dates: 9, stage: 'lover' }, { ...emptyRelation(), dates: 2 }).missing, ['約會 9 次', '關係達到「交往中」']);
    assert.equal(checkUnlock(2, { dates: 2 }).ok, true, '數字寫法＝約會次數');
    assert.equal(checkUnlock(undefined, emptyRelation()).ok, true);
});

test('手動指定的關係可以直接解鎖該階段的場景與互動（例如已婚的家、訂婚的戒指）', () => {
    const home = SCENES.find(s => s.id === 'newhome'), bridal = SCENES.find(s => s.id === 'bridal');
    const fresh = emptyRelation();
    assert.equal(checkUnlock(home.unlock, fresh).ok, false);
    const married = setRelationship(fresh, { stageId: 'married' });
    assert.equal(checkUnlock(home.unlock, married).ok, true);
    assert.equal(checkUnlock(bridal.unlock, married).ok, true, '手動指定的關係視為已經約會過那麼多次');
    const auto = { ...emptyRelation(), dates: 3 };
    assert.ok(checkUnlock(bridal.unlock, auto).missing.includes('約會 9 次'), '自動判斷的關係仍要累積約會次數');
    assert.equal(checkUnlock(bridal.unlock, setRelationship(fresh, { stageId: 'friend' })).ok, false, '只指定到朋友不會豁免');
    const ring = INTERACTIONS.find(i => i.id === 'ring'), forehead = INTERACTIONS.find(i => i.id === 'forehead');
    assert.equal(checkUnlock(interactionUnlock(ring), setRelationship(fresh, { stageId: 'engaged' })).ok, true);
    assert.equal(checkUnlock(interactionUnlock(ring), setRelationship(fresh, { stageId: 'lover' })).ok, false);
    assert.equal(checkUnlock(interactionUnlock(forehead), setRelationship(fresh, { stageId: 'lover' })).ok, true);
});

test('setRelationship：指定階段會設最低階段並關閉自動；auto 清除指定；不動真實的約會次數；說明文字限制長度', () => {
    const r = setRelationship({ ...emptyRelation(), dates: 3 }, { stageId: 'married', note: '從小一起長大，婚後同居'.repeat(50) });
    assert.equal(r.stageFloor, 'married');
    assert.equal(r.autoChat, false);
    assert.equal(r.dates, 3, '不會動到真實的約會次數');
    assert.ok(r.note.length <= 300);
    assert.equal(setRelationship({ ...emptyRelation(), dates: 3 }, { stageId: 'stranger' }).stageFloor, null);
    const back = setRelationship(r, { stageId: 'auto' });
    assert.equal(back.stageFloor, null);
    assert.equal(back.autoChat, true);
    assert.equal(back.dates, 3);
});

test('提示詞：使用者指定的階段與補充說明會帶進去（以補充說明為準）', () => {
    const scene = SCENES[0], slot = timeSlot(new Date(2026, 0, 1, 10));
    const married = STAGES.find(s => s.id === 'married');
    const p = buildDatePrompt({ charName: '小雪', userName: '阿明', scene, slot, dates: 3, stage: married, note: '從小一起長大，婚後同居', turns: 2 });
    assert.ok(p.includes('已婚') && p.includes('夫妻') && p.includes('從小一起長大，婚後同居') && p.includes('以此為準'));
    assert.ok(!buildDatePrompt({ charName: '小雪', scene, slot, dates: 3, turns: 2 }).includes('補充說明'));
});

// ───── 世界書 ─────
const world = (name, text) => ({ kind: 'world', name, text });
const card = text => ({ kind: 'card', name: '角色設定', text });

test('從世界書判斷關係：提到這個角色的句子才算；{{char}} 也算；取最高的階段', () => {
    const h = detectRelationHint({ charName: '小雪', sources: [world('關係', '小雪與使用者已經結婚三年，住在同一個家。\n另一個角色阿明是使用者的朋友。')] });
    assert.deepEqual([h.stageId, h.source], ['married', '關係']);
    assert.equal(detectRelationHint({ charName: '小雪', sources: [world('設定', '{{char}}是{{user}}的男朋友，兩人交往中。')] }).stageId, 'lover');
    assert.equal(detectRelationHint({ charName: '小雪', sources: [world('設定', '小雪和使用者訂婚了。小雪也有曖昧的過去。')] }).stageId, 'engaged');
    assert.equal(detectRelationHint({ charName: '小雪', sources: [world('設定', '兩人互有好感，阿明很在意對方。')] }), null, '沒提到角色名的句子不算（可能是別的角色）');
});

test('世界書判斷：別的角色的關係、前任、離婚、過世、假設與願望都不算', () => {
    const none = text => detectRelationHint({ charName: '小雪', sources: [world('設定', text)] });
    assert.equal(none('阿明和他的老婆住在隔壁。'), null);
    assert.equal(none('小雪是使用者的前女友。'), null);
    assert.equal(none('小雪的丈夫三年前過世了。'), null);
    assert.equal(none('小雪已經離婚，現在一個人住。'), null);
    assert.equal(none('小雪希望有一天能和使用者結婚。'), null);
    assert.equal(none('如果小雪和使用者交往中，她會很害羞。'), null);
    assert.equal(none('小雪不是使用者的女朋友。'), null);
});

test('角色卡自己的句子不必提到名字；條目名稱含角色名時整條都算', () => {
    assert.equal(detectRelationHint({ charName: '小雪', sources: [card('與使用者是夫妻關係，個性溫柔。')] }).stageId, 'married');
    assert.equal(detectRelationHint({ charName: '小雪', sources: [world('小雪的設定', '與使用者正在交往中。')] }).stageId, 'lover');
    assert.equal(detectRelationHint({ charName: '小雪', sources: [world('世界觀', '與使用者正在交往中。')] }), null);
});

test('世界書判斷的階段是自動模式的最低階段；手動指定後就不採用；取手動與世界書中較高者', () => {
    const rel = { ...emptyRelation(), dates: 1, hint: { stageId: 'married', source: '關係', snippet: 'x' } };
    assert.equal(relationStage(rel).id, 'married');
    assert.equal(effDates(rel), 15);
    assert.equal(checkUnlock({ dates: 5 }, rel).ok, true, '世界書寫已婚時，不必再補約會次數');
    const manual = { ...rel, autoChat: false, stageFloor: 'friend' };
    assert.equal(relationStage(manual).id, 'friend', '手動指定了，世界書不再算');
    assert.equal(relationStage({ ...rel, stageFloor: 'engaged' }).id, 'married', '自動模式下取較高的');
});

test('世界設定整理：有名稱、有長度上限、略過空的', () => {
    const txt = formatWorldFacts([{ name: '關係', content: '小雪與使用者已婚' }, { name: '空', content: '  ' }, { content: '沒有名稱的設定' }]);
    assert.equal(txt, '[關係] 小雪與使用者已婚\n沒有名稱的設定');
    const long = formatWorldFacts([{ name: 'a', content: 'x'.repeat(2000) }, { name: 'b', content: 'y'.repeat(2000) }], 2500);
    assert.ok(long.length <= 2600 && long.includes('…'));
    assert.equal(formatWorldFacts(null), '');
});

test('提示詞：世界書與角色設定會重申，並說明以世界書為準；沒有就不出現', () => {
    const scene = SCENES[0], slot = timeSlot(new Date(2026, 0, 1, 10));
    const p = buildDatePrompt({ charName: '小雪', scene, slot, dates: 4, turns: 2, worldFacts: '[關係] 小雪與使用者已婚', cardFacts: '性格：傲嬌' });
    for (const need of ['必須遵守的世界設定', '[關係] 小雪與使用者已婚', '以它為準', '你的角色設定（重申）', '性格：傲嬌']) assert.ok(p.includes(need), need);
    const bare = buildDatePrompt({ charName: '小雪', scene, slot, dates: 4, turns: 2 });
    assert.ok(!bare.includes('世界書') && !bare.includes('重申'));
});

test('提示詞：角色今天的日常（dayFacts）有就帶進去，沒有就不出現', () => {
    const scene = SCENES[0], slot = timeSlot(new Date(2026, 0, 1, 10));
    const p = buildDatePrompt({ charName: '小雪', scene, slot, dates: 4, turns: 2, dayFacts: '# 小雪今天的日常（背景資訊）\n- 工作：花店店員，週一至週五 09:00–18:00' });
    assert.ok(p.includes('小雪今天的日常') && p.includes('花店店員'));
    assert.ok(!buildDatePrompt({ charName: '小雪', scene, slot, dates: 4, turns: 2 }).includes('今天的日常'));
});

test('提示詞：立繪的外貌敘述帶進「你的長相」；沒有的時候和以前一模一樣', () => {
    const scene = SCENES[0], slot = timeSlot(new Date(2026, 0, 1, 10));
    const base = { charName: '小雪', userName: '阿明', scene, slot, dates: 3, turns: 2 };
    const p = buildDatePrompt({ ...base, charLook: '銀色短髮、紅色眼睛、穿水手服的女生' });
    assert.ok(p.includes('你的長相') && p.includes('銀色短髮、紅色眼睛、穿水手服的女生'));
    assert.ok(p.includes('不要每次都提'));
    assert.equal(buildDatePrompt({ ...base, charLook: '' }), buildDatePrompt(base));
    assert.ok(!buildDatePrompt(base).includes('你的長相'));
});
