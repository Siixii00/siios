import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plainReply, historyItems, interestItems } from '../../js/core/browser-content.js';

test('整段包在 ``` 裡時拿掉外框，內文裡的 ``` 不動', () => {
    assert.equal(plainReply('```\n夜市指南\n```'), '夜市指南');
    assert.equal(plainReply('```markdown\n夜市指南\n```'), '夜市指南');
    assert.equal(plainReply('看這段：\n```\nabc\n```\n以上'), '看這段：\n```\nabc\n```\n以上');
    assert.equal(plainReply(undefined), '');
});

test('瀏覽紀錄：乾淨、包 ```、夾說明和括號、帶思考標籤都讀得到', () => {
    const json = '[{"query":"星座圖鑑","title":"圖鑑","summary":"想看","site":"dreams","time":"昨天"}]';
    for (const reply of [json, '```json\n' + json + '\n```', `以下是[清單]：\n${json}\n（完）`, `<think>[草稿]</think>${json}`, `{"items":${json}}`]) {
        assert.deepEqual(historyItems(reply), [{ query: '星座圖鑑', title: '圖鑑', summary: '想看', site: 'dreams', time: '昨天' }], reply);
    }
});

test('瀏覽紀錄：被截斷、只有文字 → 空陣列', () => {
    assert.deepEqual(historyItems('[{"query":"a","title":"b"},{"query":'), []);
    assert.deepEqual(historyItems('我沒辦法生成這個。'), []);
});

test('瀏覽紀錄：不是物件的、沒有關鍵字也沒有標題的丟掉；只有標題就拿標題當關鍵字', () => {
    const items = historyItems('["字串", null, {"summary":"沒有關鍵字"}, {"title":"只有標題"}, {"query":2027}]');
    assert.deepEqual(items.map(i => i.query), ['只有標題', '2027']);
    assert.equal(items[0].site, '');
});

test('推薦內容：沒有標題的丟掉，缺的欄位是空字串', () => {
    assert.deepEqual(interestItems('[{"title":"冬季星空"},{"description":"沒標題"},"字串"]'),
        [{ title: '冬季星空', description: '', category: '' }]);
});

test('角色生成瀏覽紀錄不蓋掉使用者自己的搜尋：只換掉角色的那幾筆', async () => {
    const { withCharHistory, shownHistory } = await import('../../js/core/browser-content.js');
    const mine = [{ id: 'u1', query: '拉麵' }, { id: 'u2', query: '天氣' }];
    const first = withCharHistory(mine, [{ id: 'a1', charName: '阿一' }]);
    assert.deepEqual(first.map(e => e.id), ['a1', 'u1', 'u2']);
    // 換一個角色生成：前一個角色的換掉，自己的還在
    const second = withCharHistory(first, [{ id: 'b1', charName: '阿二' }]);
    assert.deepEqual(second.map(e => e.id), ['b1', 'u1', 'u2']);
    // 一般模式只看自己的，無痕模式只看角色的
    assert.deepEqual(shownHistory(second, false).map(e => e.id), ['u1', 'u2']);
    assert.deepEqual(shownHistory(second, true).map(e => e.id), ['b1']);
});

test('Chrome App 兩個生成入口（AI 與沒有 API 時的備用內容）都不直接換掉整份紀錄', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../../js/apps/chrome/index.js', import.meta.url), 'utf8');
    assert.equal(src.match(/historyEntries = withCharHistory\(/g)?.length, 2);
    assert.ok(!/historyEntries = (items|topics)\b/.test(src));
});
