// 查手機（雙向）：整理「TA 看得到什麼」與解析 AI 回覆的純函式。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { myPhoneScreens, parseCheckScript, parseCharPhone, charPhoneDigest } from '../../js/core/phone-check.js';

const describe = m => m.content;
const base = {
    characterId: 'a', describe,
    chats: [
        { id: 'c1', character_id: 'a', character_name: '小夜', last_updated: 3 },
        { id: 'c2', character_id: 'b', character_name: '蒼', last_updated: 2 },
        { id: 'g1', is_group: true, member_ids: ['a', 'b'], last_updated: 4 }
    ],
    messagesByChat: {
        c1: [{ role: 'user', content: '跟小夜說的話', timestamp: 1 }],
        c2: [{ role: 'user', content: '週末一起吃飯嗎', timestamp: 1 }, { role: 'assistant', content: '好啊', timestamp: 2 }],
        g1: [{ role: 'user', content: '群裡的話', timestamp: 1 }]
    }
};

test('TA 看得到別人的聊天，看不到跟 TA 自己的（含有 TA 的群組）', () => {
    const chats = myPhoneScreens(base).find(s => s.key === 'chats');
    assert.match(chats.lines.join('\n'), /蒼.*我：週末一起吃飯嗎.*蒼：好啊/);
    assert.doesNotMatch(chats.lines.join('\n'), /跟小夜說的話|群裡的話/);
});

test('瀏覽紀錄只給使用者自己搜的，角色的無痕紀錄不算', () => {
    const screens = myPhoneScreens({ ...base, history: [
        { query: '拉麵推薦', incognito: false },
        { query: '角色的無痕搜尋', incognito: true, charName: '蒼' }
    ] });
    const text = screens.find(s => s.key === 'browser').lines.join('\n');
    assert.match(text, /拉麵推薦/);
    assert.doesNotMatch(text, /無痕/);
});

test('沒有內容的畫面不列出來', () => {
    assert.deepEqual(myPhoneScreens({ characterId: 'a', describe }).map(s => s.key), []);
    const keys = myPhoneScreens({ characterId: 'a', describe, photoCount: 3, diary: [{ writerId: 'w', content: '<p>今天<b>很累</b></p>', createdAt: 1 }], diaryProfiles: [{ id: 'w', name: '我' }] });
    assert.deepEqual(keys.map(s => s.key), ['diary', 'album']);
    assert.deepEqual(keys[0].lines, ['我：今天很累']);
});

test('AI 的翻手機腳本：只留認得的畫面，一個畫面一次', () => {
    const screens = [{ key: 'chats', name: '聊天', route: '#/chats' }, { key: 'album', name: '相簿', route: '#/album' }];
    const script = parseCheckScript('```json\n{"screens":[{"key":"album","comment":"照片好多"},{"key":"bank","comment":"x"},{"key":"album","comment":"再一次"},{"key":"chats","comment":"蒼是誰？"}],"verdict":"以後週末留給我","taken_back":"這麼緊張？"}\n```', screens);
    assert.deepEqual(script.steps.map(s => [s.key, s.route, s.comment]), [['album', '#/album', '照片好多'], ['chats', '#/chats', '蒼是誰？']]);
    assert.equal(script.verdict, '以後週末留給我');
    assert.equal(script.takenBack, '這麼緊張？');
    assert.equal(parseCheckScript('我不想看', screens), null);
});

test('角色的手機：整理成固定格式，缺的欄位當空的', () => {
    const phone = parseCharPhone('{"lock":"記得喝水","chats":[{"with":"阿凱","lines":["阿凱：打球嗎","我：不去"]},{"with":""}],"notes":["買番茄苗"],"draft":"其實想你了"}');
    assert.deepEqual(phone.chats, [{ with: '阿凱', lines: ['阿凱：打球嗎', '我：不去'] }]);
    assert.deepEqual(phone.notes, ['買番茄苗']);
    assert.deepEqual(phone.songs, []);
    assert.equal(phone.draft, '其實想你了');
    assert.equal(parseCharPhone('{"lock":"只有這句"}'), null);
});

test('「告訴 TA 我看到了」只帶看過的部分', () => {
    const phone = parseCharPhone('{"chats":[{"with":"阿凱","lines":["阿凱：打球嗎"]}],"notes":["買番茄苗"],"draft":"想你"}');
    const digest = charPhoneDigest(phone, ['notes']);
    assert.match(digest, /買番茄苗/);
    assert.match(digest, /想你/);
    assert.doesNotMatch(digest, /阿凱/);
});

test('聊天室 + 號選單有「查手機」，群組聊天沒有', () => {
    const chat = fs.readFileSync(new URL('../../js/apps/chats/chat.js', import.meta.url), 'utf8');
    assert.match(chat, /is_group \? \[\] : \[\{ icon: '[a-z_]+', label: '查手機'/);
});
