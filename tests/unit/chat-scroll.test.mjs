import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../js/apps/chats/chat.js', import.meta.url), 'utf8');

test('角色回覆換上正式氣泡後要捲到最底（不然沒有逐字輸出時，回覆會躲在輸入列後面）', () => {
    for (const mark of ['streamingBubble.replaceWith(aiBubble);', 'placeholder.replaceWith(finalBubble);']) {
        const at = src.indexOf(mark);
        assert.ok(at > 0, mark);
        assert.match(src.slice(at, at + 200), /main\.scrollTop = main\.scrollHeight;/, mark);
    }
});
