import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describeMessageForAI } from '../../js/api.js';

const src = f => fs.readFileSync(new URL('../../js/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('外觀商店：重畫時不把分頁歸零（不然「貼圖」分頁永遠按不過去）', () => {
    const body = src('apps/chats/shop.js').split('async function renderShop()')[1];
    assert.doesNotMatch(body, /activeTab = 0;/);
});

test('上傳的貼圖：聊天室的「表情」列得出來、氣泡畫得出圖、角色看到名字', () => {
    assert.match(src('apps/chats/chat.js'), /loadCustomStickers\(\)/);
    assert.match(src('components.js'), /if \(type === 'sticker'\) \{\s*if \(meta\.src\)/);
    assert.equal(describeMessageForAI({ type: 'sticker', content: '貓貓', meta: { name: '貓貓', src: 'data:image/png;base64,AA' } }), '[貼圖：貓貓]');
});
