import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { characterSheet, worldTriggerText } from '../../js/core/character-sheet.js';

const src = f => readFileSync(fileURLToPath(new URL('../../' + f, import.meta.url)), 'utf8');

const CHAR = { name: '小夜', nicknames: ['夜夜'], gender: 'female', occupation: '插畫家', mbti: 'INFP', description: '銀色短髮，住在海邊的小鎮', personality: '安靜、細心', scenario: '海邊的畫室', speech_style: '輕聲' };

test('角色設定填的欄位都要讓 AI 知道（介紹、暱稱、性別、職業、MBTI）', () => {
    const s = characterSheet(CHAR);
    for (const x of ['夜夜', '女', '插畫家', 'INFP', '銀色短髮，住在海邊的小鎮']) assert.ok(s.includes(x), x);
    assert.equal(characterSheet(null), '');
    assert.equal(characterSheet({ name: 'A' }), '');
});

test('介紹和性格一樣（聊天聯絡人建立的角色）時不重複', () => {
    assert.ok(!characterSheet({ personality: '安靜', description: '安靜' }).includes('安靜'));
});

test('沒有使用者訊息的 App 也能觸發世界書關鍵字（用角色名與場景比對）', () => {
    const t = worldTriggerText({ character: CHAR, userMessage: '看影片', keywordText: '貓咪合輯' });
    for (const x of ['看影片', '貓咪合輯', '小夜', '海邊的畫室']) assert.ok(t.includes(x), x);
    assert.equal(worldTriggerText({}), '');
});

test('聊天室與各 App 都帶角色基本資料', () => {
    assert.match(src('js/api.js'), /characterSheet\(characterData\)/);
    const builder = src('js/core/app-context-builder.js');
    assert.match(builder, /characterSheet\(context\.character\)/);
    assert.match(builder, /worldTriggerText\(/);
});

test('使用者在社群 App 做的事會寫進記憶', () => {
    assert.match(src('js/apps/twitter/index.js'), /sourceApp: 'twitter'/);
    assert.match(src('js/apps/instagram/index.js'), /sourceApp: 'instagram'/);
    assert.match(src('js/apps/bilibili/index.js'), /sourceApp: 'bilibili'/);
});

test('交換日記代筆讀角色設定與世界書', () => {
    assert.match(src('js/apps/exchange-diary/index.js'), /buildAppContext\(\{ characterId: char\?\.id/);
});

test('推特角色自動發文與音樂建議也讀角色脈絡（設定、世界書、記憶）', () => {
    assert.equal(src('js/apps/twitter/index.js').match(/await characterSystem\(character\)/g)?.length, 2);
    assert.match(src('js/apps/music/studio.js'), /buildAppContext\(\{ characterId: c\.id, keywordText: mood \}\)/);
});
