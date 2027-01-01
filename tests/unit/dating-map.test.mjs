import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LOOK, sanitizeLook, randomLook, lookFromSeed, spriteSvg, spriteUrl, spriteHtml, LOOK_GROUPS } from '../../js/apps/dating/pixel.js';
import { BUILDINGS, START, SIGN, COLS, ROWS, walkable, tileTarget, findPath, entranceOf, standNear, buildingAt } from '../../js/apps/dating/town.js';
import { SCENES, partnerSpot, chatDigest, buildDatePrompt, timeSlot, emptyRelation, checkUnlock } from '../../js/apps/dating/dating-data.js';

test('小人：壞掉的存檔會回到預設，超出範圍的欄位只重設那一格', () => {
    assert.deepEqual(sanitizeLook(undefined), DEFAULT_LOOK);
    assert.deepEqual(sanitizeLook('abc'), DEFAULT_LOOK);
    const l = sanitizeLook({ skin: 99, hair: 2.9, hairColor: -1, top: '3', headgear: NaN, eyes: 1, nailColor: 'red' });
    assert.deepEqual(l, { ...DEFAULT_LOOK, hair: 2, top: 3, eyes: 1 });
    assert.equal(sanitizeLook({ nailColor: '#E86A8A' }).nailColor, '#e86a8a');
});

test('小人：舊版（16×22）的存檔會轉成新版的選項', () => {
    const l = sanitizeLook({ skin: 2, hair: 3, hairColor: 4, outfit: 4, outfitColor: 2, accessory: 3, face: 1, nails: 2, hairpin: 1, charm: 0 });
    assert.equal(l.skin, 2);
    assert.equal(l.hair, 5, '舊的雙馬尾 → 新的雙馬尾');
    assert.equal(l.top, 6, '舊的洋裝 → 新的洋裝');
    assert.equal(l.topColor, 2);
    assert.equal(l.eyes, 1);
    assert.equal(l.headgear, 7, '舊的小花 → 新的小花');
    assert.equal(l.hairpin, 1);
});

test('小人：兩格動畫、同樣的外觀畫出同樣的圖、不同外觀畫出不同的圖', () => {
    const a = spriteSvg(DEFAULT_LOOK);
    assert.match(a, /^<svg [^>]*viewBox="0 0 64 44"/);
    assert.equal(a, spriteSvg({ ...DEFAULT_LOOK }));
    assert.notEqual(a, spriteSvg({ ...DEFAULT_LOOK, hair: 2 }));
    assert.notEqual(a, spriteSvg({ ...DEFAULT_LOOK, top: 4 }));
    assert.notEqual(a, spriteSvg({ ...DEFAULT_LOOK, nailColor: '#e86a8a' }));
});

test('小人：每個部位的每個選項都畫得出來，顏色都是合法的色碼', () => {
    const check = look => {
        const svg = spriteSvg(look);
        assert.ok(svg.endsWith('</svg>') && !/undefined|NaN/.test(svg));
        for (const [, c] of svg.matchAll(/fill="([^"]*)"/g)) assert.match(c, /^#[0-9a-f]{6}$/);
    };
    for (const g of LOOK_GROUPS) for (const [key, , list] of g.fields) for (let i = 0; i < list.length; i++) check({ ...DEFAULT_LOOK, [key]: i });
    let seed = 1;
    const rng = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 200; i++) check(randomLook(rng));
});

test('小人：編輯器的欄位都有名稱與選項；顏色類有名稱', () => {
    const keys = new Set();
    for (const g of LOOK_GROUPS) for (const [key, label, list, names] of g.fields) {
        assert.ok(label && list.length >= 2, key);
        assert.ok(!keys.has(key), '欄位不重複');
        keys.add(key);
        if (list.some(v => v.startsWith('#'))) assert.equal(names.length, list.length, key + ' 的顏色要有名稱');
    }
    assert.ok(keys.size >= 20);
});

test('小人：放進 style 的網址不含會切斷屬性的字元', () => {
    const url = spriteUrl(randomLook());
    assert.match(url, /^url\(data:image\/svg\+xml,[^"'() ]+\)$/);
    const html = spriteHtml(DEFAULT_LOOK, { scale: 2, flip: true });
    assert.match(html, /class="dt-sprite flip"/);
    assert.equal((html.match(/"/g) || []).length % 2, 0);
});

test('小人：對方的外觀由名字決定，永遠一樣', () => {
    assert.deepEqual(lookFromSeed('小夜'), lookFromSeed('小夜'));
    assert.deepEqual(lookFromSeed('小夜'), sanitizeLook(lookFromSeed('小夜')));
    assert.notDeepEqual(lookFromSeed('小夜'), lookFromSeed('阿明'));
});

test('小人：加了新款式，既有角色的預設外觀不能跟著變', () => {
    const keys = ["top","topColor","bottom","bottomColor","shoes","shoeColor","socks","hair","hairColor","eyes"];
    for (const [name, want] of [["小夜",[5,4,1,0,4,9,0,1,3,3]],["阿明",[6,5,0,1,0,3,0,7,5,1]],["c1",[4,8,3,6,1,1,3,5,0,5]],["char-1700000000000",[4,4,2,1,2,1,2,3,3,5]]]) assert.deepEqual(keys.map(k => lookFromSeed(name)[k]), want, name);
});

test('小人：衣服的每個款式畫出來都不一樣，外搭可以疊在任何上衣外面', () => {
    const fields = LOOK_GROUPS.flatMap(g => g.fields), list = key => fields.find(f => f[0] === key)?.[2] || [];
    for (const [key, least] of [['top', 11], ['bottom', 8], ['shoes', 7], ['headgear', 10], ['neckwear', 5], ['outer', 6]]) {
        assert.ok(list(key).length >= least, key + ' 只有 ' + list(key).length + ' 種');
        assert.equal(new Set(list(key).map((_, i) => spriteSvg({ ...DEFAULT_LOOK, [key]: i }))).size, list(key).length, key);
    }
    for (let top = 0; top < list('top').length; top++) {
        const base = { ...DEFAULT_LOOK, top };
        assert.notEqual(spriteSvg({ ...base, outer: 1, outerColor: 0 }), spriteSvg(base), '上衣 ' + top + ' 疊不上外搭');
    }
});

test('地圖：12 棟建築剛好對應 12 個約會地點，彼此不重疊，門口走得到', () => {
    assert.deepEqual(BUILDINGS.map(b => b.id).sort(), SCENES.map(s => s.id).sort());
    const used = new Set();
    for (const b of BUILDINGS) {
        for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) {
            const key = `${b.x + dx},${b.y + dy}`;
            assert.ok(!used.has(key), `重疊：${key}`);
            used.add(key);
            assert.ok(!walkable(b.x + dx, b.y + dy), '建築本身不能走進去');
        }
        assert.ok(walkable(entranceOf(b).x, entranceOf(b).y), `${b.id} 的門口走得到`);
        assert.ok(walkable(standNear(b).x, standNear(b).y), `${b.id} 旁邊有位置讓對方站`);
    }
});

test('地圖：從起點走得到每一個門口和路牌，路徑每一步都相鄰且走得動', () => {
    const goals = [...BUILDINGS.map(entranceOf), SIGN];
    for (const goal of goals) {
        const path = findPath(START, goal);
        assert.ok(path && path.length > 0, `走不到 ${goal.x},${goal.y}`);
        let prev = START;
        for (const p of path) {
            assert.equal(Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y), 1);
            assert.ok(walkable(p.x, p.y));
            prev = p;
        }
        assert.deepEqual(prev, goal);
    }
    assert.deepEqual(findPath(START, START), []);
    assert.equal(findPath(START, { x: 0, y: 0 }), null); // 角落是樹
});

test('地圖：點到建築走去門口、點路牌是自訂地點、點草地沒反應', () => {
    const b = BUILDINGS[0];
    assert.deepEqual(tileTarget(b.x + 1, b.y + 1), { ...entranceOf(b), spot: b.id });
    assert.equal(buildingAt(b.x, b.y), b);
    assert.deepEqual(tileTarget(SIGN.x, SIGN.y), { ...SIGN, spot: 'custom' });
    assert.deepEqual(tileTarget(3, 6), { x: 3, y: 6, spot: null });
    assert.equal(tileTarget(0, 0), null);
    assert.equal(tileTarget(COLS, ROWS), null);
});

test('對方的位置：只會在已解鎖的地點，同一天同一時段固定', () => {
    const rel = { ...emptyRelation(), dates: 2 };
    const day = new Date(2026, 5, 1, 9);
    const slot = timeSlot(day);
    const spot = partnerSpot('c1', rel, slot, day);
    assert.ok(checkUnlock(spot.unlock, rel).ok);
    assert.equal(partnerSpot('c1', rel, slot, day).id, spot.id);
    assert.ok(spot.best.includes(slot.id), '有適合這個時段的地點就挑它');
    for (let i = 0; i < 30; i++) assert.ok(checkUnlock(partnerSpot('c' + i, rel, timeSlot(new Date(2026, 5, 1 + i, i % 24)), new Date(2026, 5, 1 + i)).unlock, rel).ok);
});

test('聊天室摘要：依時間排序、只取最近幾則文字、去標籤、截長', () => {
    const msgs = [
        { role: 'assistant', content: '第三句', timestamp: 3 },
        { role: 'user', content: '第一句<b>粗體</b>', timestamp: 1 },
        { role: 'user', content: '圖片', type: 'image', timestamp: 2 },
        { role: 'system', content: '系統訊息', timestamp: 2 },
        { role: 'user', content: '短', timestamp: 2 },
        { role: 'user', content: 'x'.repeat(300), timestamp: 4 }
    ];
    const lines = chatDigest({ messages: msgs, userName: '阿明', charName: '小夜', perMsg: 20 }).split('\n');
    assert.equal(lines[0], '阿明：第一句 粗體');
    assert.equal(lines[1], '小夜：第三句');
    assert.equal(lines[2], '阿明：' + 'x'.repeat(20) + '…');
    assert.equal(lines.length, 3);
    assert.equal(chatDigest({ messages: msgs, max: 1 }).split('\n').length, 1);
    assert.equal(chatDigest({}), '');
});

test('約會提示詞：有匯入聊天內容才多一段，並要求自然承接', () => {
    const base = { charName: '小夜', userName: '阿明', scene: SCENES[0], slot: timeSlot(new Date(2026, 0, 1, 10)), dates: 2 };
    assert.ok(!buildDatePrompt(base).includes('聊天室聊過'));
    const p = buildDatePrompt({ ...base, chatHistory: '阿明：昨天的電影好看嗎' });
    assert.ok(p.includes('你們最近在聊天室聊過的事') && p.includes('阿明：昨天的電影好看嗎') && p.includes('不要逐字複述'));
});

test('關係紀錄：多了匯入用的使用者身分與聊天室欄位', () => {
    const r = emptyRelation();
    assert.equal(r.personaId, '');
    assert.equal(r.historyChatId, '');
});
