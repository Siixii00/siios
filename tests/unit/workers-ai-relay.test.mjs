import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import relay from '../../workers-ai-relay/upload/_worker.js';

const SITE = 'https://app.example';
const env = { ALLOWED_ORIGINS: `${SITE}, https://other.example` };
const ACCOUNT = '023e105f4ecef8ad9ca31a8372d0c353';
const CF = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/ai`;

async function call(path, { method = 'GET', origin = SITE, headers = {}, body, env: e = env } = {}, upstream = () => new Response('{}')) {
    const calls = [];
    const original = globalThis.fetch;
    globalThis.fetch = async (url, init) => { calls.push({ url, init }); return upstream(); };
    try {
        const res = await relay.fetch(new Request(`https://relay.example${path}`, { method, headers: { ...(origin && { Origin: origin }), ...headers }, body }), e);
        return { res, calls };
    } finally {
        globalThis.fetch = original;
    }
}

test('別的網頁或沒帶來源一律拒絕，不往外送', async () => {
    for (const origin of ['https://evil.example', '']) {
        const { res, calls } = await call(`/${ACCOUNT}/v1/models`, { origin });
        assert.equal(res.status, 403);
        assert.equal(calls.length, 0);
        assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);
    }
});

test('預檢回跨網域許可，不往外送', async () => {
    const { res, calls } = await call(`/${ACCOUNT}/v1/chat/completions`, { method: 'OPTIONS' });
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), SITE);
    assert.match(res.headers.get('Access-Control-Allow-Headers'), /Authorization/);
    assert.equal(calls.length, 0);
});

test('只轉「帳號ID + /v1/聊天或模型」：沒帶帳號、帳號格式不對、別的路徑、方法不對都 404，不往外送', async () => {
    const cases = [
        ['/v1/chat/completions', 'POST'], ['/v1/models', 'GET'],
        ['/abc/v1/models', 'GET'], [`/${ACCOUNT}x/v1/models`, 'GET'], [`/${ACCOUNT.slice(1)}/v1/models`, 'GET'],
        [`/${ACCOUNT}/v1/embeddings`, 'POST'], [`/${ACCOUNT}/ai/v1/chat/completions`, 'POST'], [`/${ACCOUNT}/v1/models/extra`, 'GET'],
        [`/${ACCOUNT}/v1/chat/completions`, 'GET'], [`/${ACCOUNT}/v1/models`, 'POST'], [`/${ACCOUNT}/v1/models`, 'DELETE']
    ];
    for (const [path, method] of cases) {
        const { res, calls } = await call(path, { method, body: method === 'POST' ? '{}' : undefined });
        assert.equal(res.status, 404, `${method} ${path}`);
        assert.equal(calls.length, 0, `${method} ${path}`);
    }
});

test('聊天：換成 Cloudflare 帳號底下的 /ai/v1/chat/completions，只轉權杖與內容', async () => {
    const reply = '{"choices":[{"message":{"content":"嗨"}}]}';
    const { res, calls } = await call(`/${ACCOUNT}/v1/chat/completions`, {
        method: 'POST',
        headers: { Authorization: 'Bearer tok', 'Content-Type': 'application/json', Cookie: 'a=1', Referer: SITE },
        body: '{"model":"@cf/meta/llama-3.1-8b-instruct"}'
    }, () => new Response(reply, { headers: { 'Content-Type': 'application/json' } }));
    assert.equal(calls[0].url, `${CF}/v1/chat/completions`);
    assert.equal(calls[0].init.method, 'POST');
    assert.deepEqual(calls[0].init.headers, { Authorization: 'Bearer tok', 'Content-Type': 'application/json' });
    assert.equal(new TextDecoder().decode(calls[0].init.body), '{"model":"@cf/meta/llama-3.1-8b-instruct"}');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), SITE);
    assert.equal(await res.text(), reply);
});

test('聊天：回應內容（含串流）原樣回去，不被改動', async () => {
    const stream = 'data: {"choices":[{"delta":{"content":"嗨"}}]}\n\ndata: [DONE]\n\n';
    const { res } = await call(`/${ACCOUNT}/v1/chat/completions`, { method: 'POST', body: '{}' }, () => new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } }));
    assert.equal(res.headers.get('Content-Type'), 'text/event-stream');
    assert.equal(await res.text(), stream);
});

test('帳號 ID 大小寫都收，轉出去照原樣', async () => {
    const upper = ACCOUNT.toUpperCase();
    const { res, calls } = await call(`/${upper}/v1/chat/completions`, { method: 'POST', body: '{}' });
    assert.equal(res.status, 200);
    assert.equal(calls[0].url, `https://api.cloudflare.com/client/v4/accounts/${upper}/ai/v1/chat/completions`);
});

test('錯誤：Cloudflare 的 errors 格式換成 SIIOS 讀的 error.message，狀態碼照舊', async () => {
    const cfError = '{"result":null,"success":false,"errors":[{"code":10000,"message":"Authentication error"}],"messages":[]}';
    const { res } = await call(`/${ACCOUNT}/v1/chat/completions`, { method: 'POST', body: '{}' }, () => new Response(cfError, { status: 401, headers: { 'Content-Type': 'application/json' } }));
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), SITE);
    assert.deepEqual(await res.json(), { error: { message: 'Authentication error', code: 10000 } });
});

test('錯誤：本來就是 error 格式、或不是 JSON，原樣回去', async () => {
    const openai = '{"error":{"message":"model not found"}}';
    const a = await call(`/${ACCOUNT}/v1/chat/completions`, { method: 'POST', body: '{}' }, () => new Response(openai, { status: 404, headers: { 'Content-Type': 'application/json' } }));
    assert.equal(a.res.status, 404);
    assert.equal(await a.res.text(), openai);
    const b = await call(`/${ACCOUNT}/v1/chat/completions`, { method: 'POST', body: '{}' }, () => new Response('upstream boom', { status: 502, headers: { 'Content-Type': 'text/plain' } }));
    assert.equal(b.res.status, 502);
    assert.equal(await b.res.text(), 'upstream boom');
});

test('模型清單：改去 /ai/models/search（只要文字生成的模型），換成 OpenAI 的清單格式', async () => {
    const cf = { success: true, errors: [], messages: [], result: [
        { id: 'uuid-1', name: '@cf/meta/llama-3.1-8b-instruct', task: { name: 'Text Generation' } },
        { id: 'uuid-2', name: '@hf/thebloke/mistral-7b-instruct-v0.1-awq' },
        { id: 'uuid-3' }, null
    ] };
    const { res, calls } = await call(`/${ACCOUNT}/v1/models`, { headers: { Authorization: 'Bearer tok' } }, () => new Response(JSON.stringify(cf), { headers: { 'Content-Type': 'application/json' } }));
    assert.equal(calls[0].url, `${CF}/models/search?task=Text%20Generation&per_page=100`);
    assert.equal(calls[0].init.method, 'GET');
    assert.equal(calls[0].init.body, undefined);
    assert.deepEqual(calls[0].init.headers, { Authorization: 'Bearer tok' });
    const body = await res.json();
    assert.equal(body.object, 'list');
    assert.deepEqual(body.data.map(m => m.id), ['@cf/meta/llama-3.1-8b-instruct', '@hf/thebloke/mistral-7b-instruct-v0.1-awq'], '沒有名稱的不列');
    assert.equal(body.data[0].object, 'model');
});

test('模型清單：不是預期的格式就原樣回去；權杖錯誤的訊息換成 error.message', async () => {
    const odd = await call(`/${ACCOUNT}/v1/models`, {}, () => new Response('not json', { headers: { 'Content-Type': 'text/plain' } }));
    assert.equal(await odd.res.text(), 'not json');
    const noResult = await call(`/${ACCOUNT}/v1/models`, {}, () => new Response('{"models":[1]}'));
    assert.equal(await noResult.res.text(), '{"models":[1]}');
    const bad = await call(`/${ACCOUNT}/v1/models`, {}, () => new Response('{"success":false,"errors":[{"code":9106,"message":"Authentication failed (status: 400)"}]}', { status: 400, headers: { 'Content-Type': 'application/json' } }));
    assert.equal(bad.res.status, 400);
    assert.equal((await bad.res.json()).error.message, 'Authentication failed (status: 400)');
});

test('沒設定任何變數時，只讓 SIIOS 的網頁用', async () => {
    const siios = 'https://siixii00.github.io';
    const ok = await call(`/${ACCOUNT}/v1/models`, { origin: siios, env: {} });
    assert.equal(ok.res.status, 200);
    assert.equal(ok.res.headers.get('Access-Control-Allow-Origin'), siios);
    const other = await call(`/${ACCOUNT}/v1/models`, { origin: SITE, env: {} });
    assert.equal(other.res.status, 403);
    assert.equal(other.calls.length, 0);
});

test('用瀏覽器直接打開網址，看得到「運作中」', async () => {
    const { res, calls } = await call('/', { origin: '' });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /Workers AI relay OK/);
    assert.equal(calls.length, 0);
});

test('懶人包的 zip 裡就是現在的 _worker.js（改了程式要重新執行 build-zip.mjs）', () => {
    const zip = fs.readFileSync(new URL('../../workers-ai-relay/siios-workers-ai-relay.zip', import.meta.url));
    assert.equal(zip.readUInt32LE(0), 0x04034b50);
    assert.equal(zip.readUInt16LE(8), 0, '不壓縮');
    const size = zip.readUInt32LE(22), nameLength = zip.readUInt16LE(26), extraLength = zip.readUInt16LE(28);
    assert.equal(zip.subarray(30, 30 + nameLength).toString(), '_worker.js');
    const data = zip.subarray(30 + nameLength + extraLength, 30 + nameLength + extraLength + size);
    assert.equal(zlib.crc32(data), zip.readUInt32LE(14));
    const source = fs.readFileSync(new URL('../../workers-ai-relay/upload/_worker.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(data.toString('utf8'), source);
    assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50, '結尾記錄');
});
