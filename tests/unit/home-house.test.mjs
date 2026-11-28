import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    SLOTS, ALL_ITEMS, ROOMS, BOARD_ROOMS, WALLS, VEHICLES, itemById, slotsOf, itemsOfRoom, sanitizeRoom, sanitizeCharRoom, buildRoomPrompt, parseRoom, fallbackRoom,
    describeRoom, sanitizeGarage, vehicleById, homeFacts, homeFactsFor
} from '../../js/apps/home/house.js';
import { ART, COLS, ROWS, canPlace } from '../../js/apps/home/room.js';
import { STAGES } from '../../js/apps/dating/dating-data.js';

const STYLES = ['溫柔', '冷靜', '活潑', '浪漫', '神秘', '文藝'];

test('家具：id 不重複、每件都有圖，格子的家具真的屬於那個格子', () => {
    assert.equal(new Set(ALL_ITEMS.map(i => i.id)).size, ALL_ITEMS.length);
    for (const i of ALL_ITEMS) { assert.ok(ART[i.id], `${i.id} 沒有圖`); assert.ok(i.name && i.icon && i.price >= 0 && i.comfort > 0); }
    for (const s of SLOTS) for (const i of s.items) assert.equal(itemById(i.id).slot, s.id);
    assert.equal(itemById('nope'), null);
});

test('房間：客廳不能放床和書桌；小孩的房間要蓋；角色的房間什麼都能放', () => {
    assert.ok(!slotsOf('shared').includes('bed') && !slotsOf('shared').includes('desk') && slotsOf('shared').includes('sofa'));
    assert.deepEqual(slotsOf('mine'), SLOTS.map(s => s.id));
    assert.deepEqual(slotsOf('char'), SLOTS.map(s => s.id));
    assert.ok(ROOMS.find(r => r.id === 'kids').build > 0);
    assert.ok(itemsOfRoom('shared').every(i => slotsOf('shared').includes(i.slot)));
    assert.deepEqual(BOARD_ROOMS, ['mine', 'shared', 'kids']);
});

test('房間存檔：壞掉的值丟掉、這間房不能放的丟掉、位置重新排好、牆色在範圍內', () => {
    const r = sanitizeRoom({ placed: { bed: 'bed2', sofa: 'desk1', desk: 'nope', tv: 'tv1' }, wall: 99, pos: { bed: { x: 99, y: 99 } } }, 'shared');
    assert.deepEqual(Object.keys(r.placed), ['tv'], '客廳放不了床；沙發格子放了書桌 → 丟掉');
    assert.equal(r.wall, 0);
    const m = sanitizeRoom({ placed: { bed: 'bed2', desk: 'desk1' }, wall: 3 }, 'mine');
    assert.equal(m.wall, 3);
    for (const slot of Object.keys(m.placed)) assert.ok(canPlace(m.placed, m.pos, slot, m.pos[slot].x, m.pos[slot].y), '位置合法且不疊在一起');
    assert.deepEqual(sanitizeRoom(undefined, 'mine').placed, {});
    const c = sanitizeCharRoom({ name: 'x'.repeat(40), desc: 'y'.repeat(900), placed: { bed: 'bed3' } });
    assert.equal(c.name.length, 14);
    assert.equal(c.desc.length, 400);
});

test('請角色佈置自己的房間：提示詞有家具與牆色；解析 JSON、沒有床補一張、壞的回傳 null', () => {
    const p = buildRoomPrompt({ charName: '小夜', userName: '阿明', personality: '溫柔', stage: STAGES[2], affection: 55 });
    for (const w of ['小夜', '阿明', 'bed（床）', 'bed2 雙人床', WALLS[0].name, '"items"', '好感度 55/100']) assert.ok(p.includes(w), w);
    const r = parseRoom('```json\n' + JSON.stringify({ name: '月光閣樓', wall: '霧藍', desc: '窗邊有一盞小夜燈。', items: { bed: 'bed3', desk: 'desk1', sofa: 'desk1', tv: 'nope', lamp: 'lamp2' } }) + '\n```');
    assert.equal(r.name, '月光閣樓');
    assert.equal(r.wall, 3);
    assert.deepEqual(r.placed, { bed: 'bed3', desk: 'desk1', lamp: 'lamp2' }, '放錯格子、不存在的家具都丟掉');
    assert.equal(r.desc, '窗邊有一盞小夜燈。');
    assert.ok(r.at > 0);
    assert.equal(parseRoom('{"items":{"desk":"desk1"}}').placed.bed, 'bed1');
    assert.equal(parseRoom('不是 JSON'), null);
    assert.equal(parseRoom('{"name":"x"}'), null);
    assert.equal(parseRoom('{ 壞掉'), null);
});

test('沒有 AI 時依個性佈置：每種風格都合法、一定有床、同一天固定、描述帶角色名', () => {
    for (const personality of STYLES) {
        const a = fallbackRoom({ charId: 'c1', personality, charName: '小夜', day: '2026-01-01' });
        assert.deepEqual(a, { ...fallbackRoom({ charId: 'c1', personality, charName: '小夜', day: '2026-01-01' }), at: a.at });
        assert.ok(a.placed.bed && a.desc.includes('小夜') && a.name === '小夜的房間', personality);
        assert.deepEqual(sanitizeCharRoom(a).placed, a.placed);
    }
    assert.notEqual(fallbackRoom({ personality: '浪漫', charName: 'a' }).desc, fallbackRoom({ personality: '冷靜', charName: 'a' }).desc);
});

test('房間寫成一句話：有哪些家具、牆什麼色', () => {
    assert.equal(describeRoom({ placed: { bed: 'bed2', lamp: 'lamp1' }, wall: 2 }), '雙人床、檯燈（牆是櫻粉色）');
    assert.equal(describeRoom({}), '還沒有家具（牆是米白色）');
});

test('車庫：只認得有的車；現在開的車一定是擁有的', () => {
    assert.deepEqual(sanitizeGarage(undefined), { owned: [], current: '' });
    assert.deepEqual(sanitizeGarage({ owned: ['bike', 'nope', 'bike', 'car'], current: 'scooter' }), { owned: ['bike', 'car'], current: 'car' });
    assert.deepEqual(sanitizeGarage({ owned: ['bike', 'car'], current: 'bike' }), { owned: ['bike', 'car'], current: 'bike' });
    assert.ok(VEHICLES.every(v => v.price > 0 && vehicleById(v.id)));
});

test('給角色看的家：客廳、對方的房間、角色自己的房間、小孩的房間、車庫', async () => {
    const state = { rooms: { shared: { placed: { sofa: 'sofa2', tv: 'tv1' } }, mine: { placed: { bed: 'bed1', desk: 'desk1' } }, kids: { placed: { bed: 'bed1', rug: 'rug1' } } }, built: { kids: true }, garage: { owned: ['car'], current: 'car' } };
    const rooms = { c1: { name: '月光閣樓', desc: '窗邊有一盞小夜燈。', placed: { bed: 'bed3' }, wall: 3 } };
    const text = homeFacts(state, rooms, 'c1', '小夜');
    for (const w of ['客廳：小沙發、小電視', '對方的房間：單人床、木書桌', '小夜自己的房間（月光閣樓）：軟墊大床（牆是霧藍色）。窗邊有一盞小夜燈。', '小孩的房間：單人床、小地毯', '車庫裡停著一台小客車']) assert.ok(text.includes(w), w);
    const bare = homeFacts({}, {}, 'c1', '小夜');
    assert.ok(bare.startsWith('客廳：還沒有家具') && !bare.includes('車庫') && !bare.includes('小孩'));
    assert.ok(homeFacts({ placed: { bed: 'bed2' } }, {}, 'c1', '小夜').includes('雙人床'), '舊存檔（沒有 rooms）也看得到我的房間');
    assert.equal(await homeFactsFor({ get: async k => (k === 'home_state' ? state : rooms) }, 'c1', '小夜'), text);
    assert.equal(await homeFactsFor({ get: async () => { throw new Error('壞了'); } }, 'c1', '小夜'), '');
    void COLS; void ROWS;
});
