// 同一個角色的多間聊天室：從世界書挑了世界觀的房間自成一個世界
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isWorldRoom, roomTitle, inRoom, roomData, memoryScope, sharedChats, roomBooks } from '../../js/core/chat-rooms.js';
import { filterEntries } from '../../js/core/worldbooks.js';
import { makeFakeDb, loadMemorySystem } from './_memory-harness.mjs';

const CHAR = { id: 'c1', name: '阿澈', avatar: 'a.png', personality: '愛講冷笑話', description: '咖啡師', scenario: '下班後的咖啡店', first_message: '今天很累吧？', bound_user_id: 'u1', work: { enabled: true, start: '09:00' } };
const main = { id: 'main', character_id: 'c1', character_name: '阿澈', last_updated: 10 };
const magic = { id: 'magic', character_id: 'c1', character_name: '阿澈', is_room: true, room_name: '魔法學院', world_book_id: 'wb_magic', last_updated: 30 };
const side = { id: 'side', character_id: 'c1', character_name: '阿澈', is_room: true, room_name: '聊美食', world_book_id: '', last_updated: 20 };
const group = { id: 'g', character_id: 'c1', is_group: true, last_updated: 99 };

test('只有「開出來的房間、而且挑了世界書」才算另一個世界', () => {
    assert.equal(isWorldRoom(magic), true);
    for (const c of [main, side, group, null, { ...main, world_book_id: 'wb_magic' }, { ...magic, is_group: true }]) assert.equal(isWorldRoom(c), false);
});

test('房名接在角色名後面；原本的聊天室照舊', () => {
    assert.equal(roomTitle(magic), '阿澈｜魔法學院');
    assert.equal(roomTitle(main), '阿澈');
});

test('世界觀房：角色原本的場景換成「以世界觀為準」的提醒、不帶日常行程，角色本身不變', () => {
    const c = inRoom(CHAR, magic);
    assert.match(c.scenario, /以那份世界觀為準/);
    assert.ok(!c.scenario.includes('咖啡店'));
    assert.equal(c.work.enabled, false);
    assert.equal(c.personality, CHAR.personality);
    assert.equal(CHAR.scenario, '下班後的咖啡店', '不能改到原本的角色');
    assert.equal(CHAR.work.enabled, true);
});

test('原本的聊天室、沒挑世界書的房間、群聊、別的角色：角色原封不動', () => {
    for (const chat of [main, side, group, null]) assert.equal(inRoom(CHAR, chat), CHAR);
    const other = { ...CHAR, id: 'c2' };
    assert.equal(inRoom(other, magic), other);
    assert.equal(inRoom(null, magic), null);
});

test('開新房間：帶角色資料，房名空白時自動編號', () => {
    const d = roomData(CHAR, { name: '  ', bookId: 'wb_magic' }, [main, magic, group]);
    assert.equal(d.character_id, 'c1');
    assert.equal(d.character_name, '阿澈');
    assert.equal(d.bound_user_id, 'u1');
    assert.equal(d.is_room, true);
    assert.equal(d.room_name, '聊天室 3');
    assert.equal(d.world_book_id, 'wb_magic');
    assert.equal(roomData(CHAR, { name: '海邊' }, [main]).room_name, '海邊');
    assert.equal(roomData(CHAR, {}, [main]).world_book_id, '');
});

test('自動功能（主動找你、寫 Wiki）只用同一個世界的單人聊天室', () => {
    assert.deepEqual(sharedChats([main, magic, side, group], 'c1').map(c => c.id), ['main', 'side']);
});

test('記憶範圍：世界觀房只讀自己的；其他聊天室讀不到世界觀房的', () => {
    const chats = [main, magic, side, group];
    assert.deepEqual(memoryScope(chats, 'magic'), { only_chat_id: 'magic' });
    for (const id of ['main', 'side', 'g', null, undefined]) assert.deepEqual(memoryScope(chats, id), { exclude_chat_ids: ['magic'] });
    assert.deepEqual(memoryScope([main, side], 'main'), {});
});

test('記憶檢索照範圍過濾', async () => {
    const db = makeFakeDb();
    globalThis.__fakeMemoryDb = db;
    const { MemorySystem } = await loadMemorySystem('rooms');
    const ms = new MemorySystem({ embedding: null });
    const add = (content, chat_id, o = {}) => db.MemoryDB.create({ character_id: 'c1', source_app: 'chat', content, chat_id, ...o });
    await add('在咖啡店聊過拿鐵', 'main');
    await add('魔法學院的鍊金課', 'magic');
    await add('重要：魔藥櫃的密碼', 'magic', { character_id: '' });
    await add('看了電影', '', { source_app: 'youtube' });
    const read = async (chatId) => (await ms.retrieveMemories('', chatId, 10, { character_id: 'c1', ...memoryScope([main, magic], chatId) })).map(m => m.content).sort();
    assert.deepEqual(await read('magic'), ['重要：魔藥櫃的密碼', '魔法學院的鍊金課'].sort());
    assert.deepEqual(await read('main'), ['在咖啡店聊過拿鐵', '看了電影'].sort());
    assert.deepEqual(await read(null), ['在咖啡店聊過拿鐵', '看了電影'].sort());
});

const BOOKS = [
    { id: 'wb_general', character_ids: [] },
    { id: 'wb_magic', character_ids: [] },
    { id: 'wb_bound', character_ids: ['c2'] },
    { id: 'wb_off', character_ids: [], enabled: false }
];
const ENTRIES = [...BOOKS.map(b => ({ name: b.id.slice(3), book_id: b.id })), { name: 'loose' }];
const boundRoom = { ...magic, id: 'bound', world_book_id: 'wb_bound' };
const offRoom = { ...magic, id: 'off', world_book_id: 'wb_off' };
const seen = (chats, chat, characterId = 'c1') => filterEntries(ENTRIES, roomBooks(BOOKS, chats, { chat, characterId }), characterId).map(e => e.name).sort().join();

test('世界書：被房間挑走的書只有那間讀得到，原本的聊天室和各 App 不再帶', () => {
    const chats = [main, magic, side, boundRoom];
    assert.equal(seen(chats, magic), 'general,loose,magic');
    for (const chat of [main, side, group, null]) assert.equal(seen(chats, chat), 'general,loose');
});

test('世界書：挑了綁給別人的書，那間照樣用；停用的書挑了也不帶', () => {
    assert.equal(seen([main, magic, boundRoom], boundRoom), 'bound,general,loose');
    assert.equal(seen([main, offRoom], offRoom), 'general,loose,magic');
});

test('世界書：一個角色挑走的書，不影響別的角色；沒有房間時一切照舊', () => {
    assert.equal(seen([main, magic], null, 'c2'), 'bound,general,loose,magic');
    assert.equal(seen([main], main), 'general,loose,magic');
    assert.equal(seen([main, magic], null, null), 'general,loose,magic');
});
