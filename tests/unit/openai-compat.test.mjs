import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adaptingFetch } from '../../js/core/openai-compat.js';
import { postChat } from '../../js/core/penalty.js';

// 假的 OpenAI 推理模型：一次只抱怨一個參數（錯誤訊息照官方的寫法）
function reasoningModel(calls) {
    return async (url, init) => {
        const body = JSON.parse(init.body);
        calls.push(body);
        const fail = message => new Response(JSON.stringify({ error: { message } }), { status: 400 });
        if ('max_tokens' in body) return fail("Unsupported parameter: 'max_tokens' is not supported with this model. Use 'max_completion_tokens' instead.");
        if ('temperature' in body && body.temperature !== 1) return fail("Unsupported value: 'temperature' does not support 0.7 with this model. Only the default (1) value is supported.");
        if ('top_p' in body) return fail("Unsupported parameter: 'top_p' is not supported with this model.");
        return new Response('{"ok":true}', { status: 200 });
    };
}
const post = (fetchImpl, url, body) => fetchImpl(url, { method: 'POST', body: JSON.stringify(body) });
const chat = { model: 'r', messages: [], temperature: 0.7, top_p: 1, max_tokens: 50 };

test('新版模型不收 max_tokens／temperature／top_p：改好重送，之後第一次就送對', async () => {
    const calls = [];
    const f = adaptingFetch(reasoningModel(calls));
    assert.equal((await post(f, 'https://a.test/v1/chat/completions', chat)).status, 200);
    assert.deepEqual(calls.at(-1), { model: 'r', messages: [], max_completion_tokens: 2048 });
    const before = calls.length;
    await post(f, 'https://a.test/v1/chat/completions', { ...chat, max_tokens: 4000 });
    assert.equal(calls.length, before + 1);
    assert.equal(calls.at(-1).max_completion_tokens, 4000); // 原本就比下限大的照用
});

test('其他錯誤原樣交回，錯誤內容還讀得到，不重送也不改請求', async () => {
    let n = 0;
    const f = adaptingFetch(async () => { n++; return new Response('{"error":{"message":"max_tokens is too large"}}', { status: 400 }); });
    const res = await post(f, 'https://b.test/v1/chat/completions', chat);
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error.message, 'max_tokens is too large');
    assert.equal(n, 1);
});

test('不是聊天的請求不碰', async () => {
    const seen = [];
    const f = adaptingFetch(async (...args) => { seen.push(args); return new Response('', { status: 400 }); });
    const init = { method: 'POST', body: 'not json' };
    await f('https://c.test/v1/embeddings', init);
    await f('https://c.test/page');
    assert.deepEqual(seen, [['https://c.test/v1/embeddings', init], ['https://c.test/page', undefined]]);
});

test('聊天帶著 penalty 時一起用也行：兩邊各拿掉自己的，最後成功', async () => {
    const real = globalThis.fetch;
    const calls = [];
    const model = reasoningModel(calls);
    globalThis.fetch = adaptingFetch(async (url, init) => 'frequency_penalty' in JSON.parse(init.body)
        ? new Response('{"error":{"message":"Unsupported parameter: \'frequency_penalty\'"}}', { status: 400 })
        : model(url, init));
    try {
        assert.equal((await postChat('https://d.test/v1/chat/completions', {}, { ...chat, frequency_penalty: 0.1 })).status, 200);
    } finally { globalThis.fetch = real; }
});
