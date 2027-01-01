import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../js/apps/chats/chat.js', import.meta.url), 'utf8');

test('角色回覆換上正式氣泡時，停在最底下的人要跟著捲（不然沒有逐字輸出時，回覆會躲在輸入列後面）', () => {
    for (const mark of ['streamingBubble.replaceWith(...bubbles)', 'placeholder.replaceWith(...bubbles)']) {
        assert.ok(src.includes(`followIfAtBottom(() => ${mark});`), mark);
    }
});

test('單聊的等待泡泡「…」接上去之後要捲到最底（不然會躲在輸入列後面）', () => {
    const at = src.indexOf('main.appendChild(streamingBubble);');
    assert.ok(at > 0);
    assert.match(src.slice(at, src.indexOf('await APIClient.stream(', at)), /main\.scrollTop = main\.scrollHeight;/);
});

test('使用者往上翻舊訊息時不拉回去：只有本來就在最底下才跟著捲', () => {
    const body = src.match(/function followIfAtBottom\(change\) \{[\s\S]*?\n    \}/);
    assert.ok(body, 'followIfAtBottom');
    const main = { scrollHeight: 2000, clientHeight: 800, scrollTop: 0 };
    const followIfAtBottom = new Function('main', `${body[0]}; return followIfAtBottom;`)(main);
    const grow = () => { main.scrollHeight += 130; };

    for (const [from, to] of [[1200, 1330], [1170, 1330], [1150, 1150], [600, 600]]) {
        main.scrollHeight = 2000;
        main.scrollTop = from;
        followIfAtBottom(grow);
        // 瀏覽器會把 scrollTop 夾在 scrollHeight - clientHeight 以內
        assert.equal(Math.min(main.scrollTop, main.scrollHeight - main.clientHeight), to, `從 ${from}`);
    }
});
