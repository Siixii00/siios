import { test } from 'node:test';
import assert from 'node:assert/strict';
import relay from '../../ollama-relay/src/index.js';

const SITE = 'https://app.example';
const env = { ALLOWED_ORIGINS: `${SITE}, https://other.example` };

async function call(path, { method = 'GET', origin = SITE, headers = {}, body } = {}, upstream = () => new Response('{}')) {
    const calls = [];
    const original = globalThis.fetch;
    globalThis.fetch = async (url, init) => { calls.push({ url, init }); return upstream(); };
    try {
        const res = await relay.fetch(new Request(`https://relay.example${path}`, { method, headers: { ...(origin && { Origin: origin }), ...headers }, body }), env);
        return { res, calls };
    } finally {
        globalThis.fetch = original;
    }
}

test('別的網頁或沒帶來源一律拒絕，不往外送', async () => {
    for (const origin of ['https://evil.example', '']) {
        const { res, calls } = await call('/v1/models', { origin });
        assert.equal(res.status, 403);
        assert.equal(calls.length, 0);
        assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);
    }
});

test('預檢回跨網域許可，不往外送', async () => {
    const { res, calls } = await call('/v1/chat/completions', { method: 'OPTIONS' });
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), SITE);
    assert.match(res.headers.get('Access-Control-Allow-Headers'), /Authorization/);
    assert.equal(calls.length, 0);
});

test('只轉指定的路徑與方法', async () => {
    for (const [path, method] of [['/api/pull', 'POST'], ['/v1/chat/completions', 'GET'], ['/v1/models', 'DELETE'], ['/', 'GET']]) {
        const { res, calls } = await call(path, { method });
        assert.equal(res.status, 404, `${method} ${path}`);
        assert.equal(calls.length, 0);
    }
});

test('轉送內容與金鑰，不帶其他標頭，錯誤原樣回來', async () => {
    const { res, calls } = await call('/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: 'Bearer k', 'Content-Type': 'application/json', Cookie: 'a=1', Referer: SITE },
        body: '{"model":"m"}'
    }, () => new Response('{"error":"unauthorized"}', { status: 401, headers: { 'Content-Type': 'application/json' } }));
    assert.equal(calls[0].url, 'https://ollama.com/v1/chat/completions');
    assert.deepEqual(calls[0].init.headers, { Authorization: 'Bearer k', 'Content-Type': 'application/json' });
    assert.equal(new TextDecoder().decode(calls[0].init.body), '{"model":"m"}');
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), SITE);
    assert.deepEqual(await res.json(), { error: 'unauthorized' });
});
