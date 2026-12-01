import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MEMORY_SOURCE_IDS, SPEND_CATEGORY_TO_SOURCE } from '../../js/core/memory-sources.js';

test('消費分類對應的記憶來源都存在於來源清單', () => {
    for (const [cat, src] of Object.entries(SPEND_CATEGORY_TO_SOURCE)) assert.ok(MEMORY_SOURCE_IDS.includes(src), `${cat} → ${src}`);
});

test('錢包扣款的各個 category 要嘛有對應的記憶來源，要嘛該 App 自己會記憶', () => {
    // 這些 category 的 App 自己有 saveInteractionMemory（農場、宅家、酒館、投資）或是聊天室轉帳（走聊天記憶）
    const selfRemembering = new Set(['farm', 'home', 'pub', 'invest', 'transfer', 'adjust']);
    const used = new Set();
    const files = ['arcade/index.js', 'chats/chat.js', 'chats/shop.js', 'delivery/index.js', 'emoji-shop/index.js', 'farm/index.js', 'gift-shop/index.js', 'home/index.js', 'instagram/index.js', 'invest/index.js', 'pub/index.js', 'taobao/index.js', 'theme-shop/index.js'];
    for (const f of files) {
        const text = readFileSync(new URL('../../js/apps/' + f, import.meta.url), 'utf8');
        for (const m of text.matchAll(/charge\([^;]*category:\s*'([a-z]+)'/g)) used.add(m[1]);
    }
    const unhandled = [...used].filter(c => !(c in SPEND_CATEGORY_TO_SOURCE) && !selfRemembering.has(c));
    assert.deepEqual(unhandled, [], '有消費分類既沒有對應的記憶來源，也沒有自己記憶：' + unhandled.join(', '));
});

test('打工與零用錢領錢時要寫進角色記憶：用已登記的來源呼叫 rememberActivity，零用錢只記在給錢的那個角色', () => {
    const work = readFileSync(new URL('../../js/apps/work/index.js', import.meta.url), 'utf8');
    const allow = readFileSync(new URL('../../js/core/allowance-store.js', import.meta.url), 'utf8');
    const used = [...(work + allow).matchAll(/rememberActivity\(\{[^}]*sourceApp:\s*'([a-z-]+)'/g)].map(m => m[1]);
    assert.deepEqual(used.sort(), ['allowance', 'work']);
    for (const id of used) assert.ok(MEMORY_SOURCE_IDS.includes(id), id);
    assert.match(allow, /rememberActivity\(\{ sourceApp: 'allowance', characterId: item\.charId/);
    assert.doesNotMatch(work, /characterId/);
});
