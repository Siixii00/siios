// 角色 Wiki 的 Notion 設定：貼整個資料庫網址（或只貼 ID）都要能取出 Database ID。
// extractDatabaseId 是 index.js 裡的私有函式，這裡把原始碼裡的那一段抓出來執行，確保測的就是真的程式。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../js/apps/personal-wiki/index.js', import.meta.url), 'utf8');
const m = src.match(/function extractDatabaseId\(input\) \{[\s\S]*?\r?\n\}\r?\n/);
assert.ok(m, '找不到 extractDatabaseId');
const extractDatabaseId = new Function(`${m[0]}; return extractDatabaseId;`)();

const DASHED = '43e9b1b3-8886-8163-9bf6-c3dbe1aab8cb';

test('Notion 網址（ID 沒有橫線）→ 取出 ID 並補上橫線', () => {
    assert.equal(extractDatabaseId('https://www.notion.so/43e9b1b3888681639bf6c3dbe1aab8cb'), DASHED);
    assert.equal(extractDatabaseId('https://www.notion.so/workspace/My-DB-43e9b1b3888681639bf6c3dbe1aab8cb?v=1234567890abcdef1234567890abcdef'), DASHED);
});

test('只貼 ID（有或沒有橫線）', () => {
    assert.equal(extractDatabaseId('43e9b1b3888681639bf6c3dbe1aab8cb'), DASHED);
    assert.equal(extractDatabaseId(DASHED), DASHED);
});

test('空字串回空字串；認不出來就原樣回傳', () => {
    assert.equal(extractDatabaseId(''), '');
    assert.equal(extractDatabaseId('不是網址'), '不是網址');
});
