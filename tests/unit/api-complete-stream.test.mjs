import { test } from 'node:test';
import assert from 'node:assert/strict';
import APIClient from '../../js/api.js';

// 輔助功能（劇場、日記、總結…）用 complete() 取得完整文字。它要用串流接收，
// 否則慢模型寫長內容時，整段生成完才回第一個位元組，連線閒置太久會被手機或代理切斷。
APIClient.getSettings = async () => ({ api_url: 'https://example.test', api_key: 'k', model: 'm' });

async function withFetch(reply, run) {
    const real = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, init) => {
        calls.push({ url, body: JSON.parse(init.body) });
        return { ok: true, text: async () => reply };
    };
    try { return await run(calls); } finally { globalThis.fetch = real; }
}

const sse = (...deltas) => deltas.map(d => `data: ${JSON.stringify({ choices: [{ delta: d }] })}\n\n`).join('') + 'data: [DONE]\n\n';

test('complete() 要求串流，並把串流片段接成完整文字', async () => {
    await withFetch(sse({ content: '標題：雨夜\n' }, { content: '簡介：x' }), async calls => {
        const text = await APIClient.complete([{ role: 'user', content: 'hi' }], { maxTokens: 4000 });
        assert.equal(text, '標題：雨夜\n簡介：x');
        assert.equal(calls.length, 1);
        assert.equal(calls[0].url, 'https://example.test/v1/chat/completions');
        assert.equal(calls[0].body.stream, true);
        assert.equal(calls[0].body.max_tokens, 4000);
    });
});

test('complete()：服務忽略串流、回整包 JSON 時照樣可用', async () => {
    const json = JSON.stringify({ choices: [{ message: { content: '整包回覆' }, finish_reason: 'stop' }] });
    await withFetch(json, async () => {
        assert.equal(await APIClient.complete([{ role: 'user', content: 'hi' }]), '整包回覆');
    });
});

test('complete()：思考內容不會混進結果，只有思考沒有答案時會丟出說明', async () => {
    await withFetch(sse({ reasoning_content: '先想想' }, { content: '答案' }), async () => {
        assert.equal(await APIClient.complete([{ role: 'user', content: 'hi' }]), '答案');
    });
    await withFetch(sse({ reasoning_content: '想到一半' }), async () => {
        await assert.rejects(() => APIClient.complete([{ role: 'user', content: 'hi' }]), /思考/);
    });
});

// 金鑰被拒絕（401）時，錯誤訊息要有白話提示，不是只丟服務的英文原話
async function with401(message, run) {
    const real = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: false, status: 401, json: async () => ({ error: { message } }) });
    try { return await run(); } finally { globalThis.fetch = real; }
}

test('complete()：金鑰被拒絕（401）時，訊息先說金鑰被拒絕，再附服務原話', async () => {
    await with401('Missing Authentication header', async () => {
        await assert.rejects(() => APIClient.complete([{ role: 'user', content: 'hi' }]), err => /^金鑰被拒絕了/.test(err.message) && /服務回覆：Missing Authentication header/.test(err.message));
    });
});

test('complete()：其他錯誤維持服務原話', async () => {
    const real = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: false, status: 429, json: async () => ({ error: { message: 'Rate limit exceeded' } }) });
    try { await assert.rejects(() => APIClient.complete([{ role: 'user', content: 'hi' }]), /^Error: Rate limit exceeded$/); } finally { globalThis.fetch = real; }
});

test('complete()：供應商出錯（502）時，訊息帶出狀態碼、供應商與原因，不是只有一句 Provider returned error', async () => {
    const real = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: false, status: 502, json: async () => ({ error: { code: 502, message: 'Provider returned error', metadata: { provider_name: 'Venice', raw: 'upstream overloaded' } } }) });
    try {
        await assert.rejects(() => APIClient.complete([{ role: 'user', content: 'hi' }]), err => /^Provider returned error（/.test(err.message) && err.message.includes('HTTP 502') && err.message.includes('Venice') && err.message.includes('upstream overloaded'));
    } finally { globalThis.fetch = real; }
});
