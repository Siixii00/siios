// 立體場景的資料：宅家的家具與房間、約會地點、小鎮。畫面本身在瀏覽器看，這裡守住「擺得對」。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boundsOf, roundTable, chair, tree, lampPost } from '../../js/core/props3d.js';
import { ART } from '../../js/apps/home/room.js';
import { furnitureParts, roomSpec, cellAt } from '../../js/apps/home/room3d.js';
import { SCENES } from '../../js/apps/dating/dating-data.js';
import { BUILDINGS, ROWS } from '../../js/apps/dating/town.js';
import { sceneSpec, townSpec, lightFor, STAGE, STAND } from '../../js/apps/dating/scene3d.js';

const EPS = 0.001;

test('宅家：每件家具都有立體造型，待在自己佔的格子裡，地毯貼地，彼此長得不一樣', () => {
    for (const [id, a] of Object.entries(ART)) {
        const parts = furnitureParts(id);
        assert.ok(parts.length, `${id} 沒有造型`);
        for (const q of parts) {
            const b = boundsOf(q);
            assert.ok(b.min[0] >= -EPS && b.max[0] <= a.w + EPS, `${id} 超出左右 ${JSON.stringify(q)}`);
            assert.ok(b.min[2] >= -EPS && b.max[2] <= a.h + EPS, `${id} 超出前後 ${JSON.stringify(q)}`);
            assert.ok(b.min[1] >= -EPS && b.max[1] <= 2.2 + EPS, `${id} 高度不對 ${JSON.stringify(q)}`);
        }
        if (a.flat) assert.ok(Math.max(...parts.map(q => boundsOf(q).max[1])) <= 0.1, `${id} 地毯要貼地`);
    }
    const looks = Object.keys(ART).map(id => JSON.stringify(furnitureParts(id)));
    assert.equal(new Set(looks).size, looks.length);
});

test('宅家：房間照存檔擺，牆色跟著換', () => {
    const r = { placed: { bed: 'bed1', rug: 'rug1' }, pos: { bed: { x: 2, y: 0 }, rug: { x: 3, y: 4 } } };
    const s = roomSpec(r, '#d6e8da');
    assert.deepEqual(s.items.map(i => [i.key, i.x, i.z]), [['bed', 2, 0], ['rug', 3, 4]]);
    assert.deepEqual(s.items[0].parts, furnitureParts('bed1'));
    assert.ok(s.shell.some(q => q.c === '#d6e8da'), '牆要是選的顏色');
    assert.deepEqual(cellAt(0.2, 5.9), [0, 5]);
    assert.equal(cellAt(7.1, 2), null);
    assert.equal(cellAt(2, -0.1), null);
});

test('約會：每個地點（含自訂）都有自己的場景，都在舞台裡，兩個人站的地方沒有東西擋著', () => {
    const seen = new Set();
    for (const s of [...SCENES, { id: 'custom-123' }]) {
        const spec = sceneSpec(s.id);
        assert.ok(spec.parts.length >= 6, `${s.id} 太空`);
        assert.match(spec.ground, /^#[0-9a-f]{6}$/);
        seen.add(JSON.stringify(spec));
        for (const q of spec.parts) {
            const b = boundsOf(q), where = `${s.id} ${JSON.stringify(q)}`;
            assert.ok(b.min[0] >= -STAGE.w / 2 - EPS && b.max[0] <= STAGE.w / 2 + EPS, `左右超出：${where}`);
            assert.ok(b.min[2] >= STAGE.back - EPS && b.max[2] <= STAGE.front + EPS, `前後超出：${where}`);
            // 鏡頭在前面：人站的地方和人前面，只能有貼地的東西或高高掛在頭上的東西
            const inTheWay = b.max[0] > -STAND.half && b.min[0] < STAND.half && b.max[2] > STAND.z - 0.4;
            if (inTheWay && b.min[1] < STAND.over) assert.ok(b.max[1] <= 0.25, `擋到人：${where}`);
        }
    }
    assert.equal(seen.size, SCENES.length + 1);
});

test('時段：晚上比白天暗，傍晚之後點燈', () => {
    assert.ok(lightFor('noon').sun > lightFor('night').sun);
    for (const id of ['evening', 'night', 'late']) assert.equal(lightFor(id).lamps, true, id);
    for (const id of ['morning', 'noon', 'afternoon']) assert.equal(lightFor(id).lamps, false, id);
    assert.ok(lightFor('不認識的時段').sun > 0);
});

test('小鎮：每棟建築在自己的 2×2 格上、屋頂顏色照舊，還不能去的變灰', () => {
    const spec = townSpec({ locked: new Set(['beach']) });
    for (const b of BUILDINGS) {
        const h = spec.houses.find(x => x.key === b.id);
        assert.deepEqual([h.x, h.z], [b.x, b.y], b.id);
        assert.equal(h.roof, b.id === 'beach' ? '#9a9a9a' : b.roof, b.id);
        for (const q of h.parts) {
            const bb = boundsOf(q);
            assert.ok(bb.min[0] >= -EPS && bb.max[0] <= 2 + EPS && bb.min[2] >= -EPS && bb.max[2] <= 2 + EPS, `${b.id} 超出自己的格子 ${JSON.stringify(q)}`);
        }
    }
    assert.ok(spec.ground.length > 100, '街道和草地');
});

test('比例：小鎮的房子和樹比人大、門走得進去；約會場景裡桌子到腰、樹和路燈比人高', () => {
    const top = parts => Math.max(...parts.map(q => boundsOf(q).max[1]));
    const { houses, ground } = townSpec();
    assert.ok(top(houses[0].parts) >= STAND.town * 2.2, '房子要兩個人多高');
    assert.ok(top(houses[0].parts.filter(q => q.door)) >= STAND.town, '門要比人高');
    assert.ok(top(ground) >= STAND.town * 1.4, '樹要比人高');
    assert.ok(ground.every(q => boundsOf(q).min[2] < ROWS || boundsOf(q).max[1] <= 0.5), '鏡頭和人中間不能有高的東西');
    assert.ok(top(tree(1)) >= STAND.height * 1.4 && top(lampPost(2)) >= STAND.height * 1.4, '約會場景的樹、路燈');
    assert.ok(top(roundTable(0.55, 0.66)) <= STAND.height * 0.55, '桌面到腰');
    assert.ok(top(chair('#ffffff')) <= STAND.height * 0.7, '椅背不過胸');
});

test('畫面模組載得起來（語法錯會讓整個約會 App 打不開）', async () => {
    const stage = await import('../../js/apps/dating/date-stage.js');
    assert.equal(typeof stage.createDateStage, 'function');
});
