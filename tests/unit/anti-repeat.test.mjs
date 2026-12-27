import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateRPPrompt } from '../../js/constants/rp-system-prompt.js';

// 模型容易照抄自己前幾則的句子和場景描寫（使用者花了額度卻看到一樣的東西），兩邊的系統提示詞都要講
test('PWA：系統提示詞要求不要重複前幾則回覆用過的句子與場景描寫', () => {
    assert.match(generateRPPrompt('阿澈'), /不要重複你前幾則回覆用過的句子、比喻、用詞和場景描寫/);
    assert.match(generateRPPrompt('阿澈'), /角色固定的口頭禪和稱呼除外/);
});

test('Discord 機器人：系統提示詞也有同一條要求', () => {
    const source = readFileSync(new URL('../../scripts/discord-bot-worker.js', import.meta.url), 'utf8');
    const template = /const RP_SYSTEM_PROMPT_TEMPLATE = `([\s\S]*?)`;/.exec(source);
    assert.ok(template, '找不到 RP_SYSTEM_PROMPT_TEMPLATE');
    assert.match(template[1], /Do NOT reuse sentences, metaphors, wording or scene descriptions from your previous replies/);
    assert.match(template[1], /signature catchphrases and terms of address are exceptions/);
});
