import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import relay from '../../gemini-relay/upload/_worker.js';

const SITE = 'https://app.example';
const env = { ALLOWED_ORIGINS: `${SITE}, https://other.example` };
const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta/openai';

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
    for (const [path, method] of [['/v1beta/openai/chat/completions', 'POST'], ['/v1/chat/completions', 'GET'], ['/v1/models', 'DELETE'], ['/other', 'GET']]) {
        const { res, calls } = await call(path, { method });
        assert.equal(res.status, 404, `${method} ${path}`);
        assert.equal(calls.length, 0);
    }
});

test('聊天：把 SIIOS 的 /v1/chat/completions 換成 Google 的路徑，只轉金鑰與內容，錯誤原樣回來', async () => {
    const { res, calls } = await call('/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: 'Bearer k', 'Content-Type': 'application/json', Cookie: 'a=1', Referer: SITE },
        body: '{"model":"gemini-2.5-flash"}'
    }, () => new Response('{"error":{"message":"API key not valid"}}', { status: 400, headers: { 'Content-Type': 'application/json' } }));
    assert.equal(calls[0].url, `${GOOGLE}/chat/completions`);
    assert.equal(calls[0].init.method, 'POST');
    assert.deepEqual(calls[0].init.headers, { Authorization: 'Bearer k', 'Content-Type': 'application/json' });
    assert.equal(new TextDecoder().decode(calls[0].init.body), '{"model":"gemini-2.5-flash"}');
    assert.equal(res.status, 400);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), SITE);
    assert.deepEqual(await res.json(), { error: { message: 'API key not valid' } });
});

test('聊天錯誤：Google 把錯誤包在陣列裡（真實格式），拆成 SIIOS 讀得懂的 { error: { message } }', async () => {
    // 2026-12-19 用假金鑰打真的 Google 網址得到的格式
    const real = '[{\n  "error": {\n    "code": 400,\n    "message": "Please pass a valid API key",\n    "status": "INVALID_ARGUMENT"\n  }\n}\n]';
    const { res } = await call('/v1/chat/completions', { method: 'POST', body: '{}' }, () => new Response(real, { status: 400, headers: { 'Content-Type': 'application/json; charset=UTF-8' } }));
    assert.equal(res.status, 400);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), SITE);
    assert.deepEqual(await res.json(), { error: { code: 400, message: 'Please pass a valid API key', status: 'INVALID_ARGUMENT' } });
});

test('聊天錯誤：不是「陣列裡有 error」的格式就原樣回去', async () => {
    for (const text of ['upstream exploded', '[]', '[{"foo":1}]', '{"error":{"message":"x"}}']) {
        const { res } = await call('/v1/chat/completions', { method: 'POST', body: '{}' }, () => new Response(text, { status: 500 }));
        assert.equal(res.status, 500);
        assert.equal(await res.text(), text);
    }
});

test('聊天：回應內容（含串流）原樣回去，不被改動', async () => {
    const stream = 'data: {"choices":[{"delta":{"content":"嗨"}}]}\n\ndata: [DONE]\n\n';
    const { res } = await call('/v1/chat/completions', { method: 'POST', body: '{}' }, () => new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } }));
    assert.equal(res.headers.get('Content-Type'), 'text/event-stream');
    assert.equal(await res.text(), stream);
});

test('模型清單：換成 Google 的 /models，並去掉 id 前面的 models/', async () => {
    const list = { object: 'list', data: [{ id: 'models/gemini-2.5-flash', object: 'model', owned_by: 'google' }, { id: 'gemini-2.5-pro', object: 'model' }] };
    const { res, calls } = await call('/v1/models', { headers: { Authorization: 'Bearer k' } }, () => new Response(JSON.stringify(list), { headers: { 'Content-Type': 'application/json' } }));
    assert.equal(calls[0].url, `${GOOGLE}/models`);
    assert.equal(calls[0].init.method, 'GET');
    assert.equal(calls[0].init.body, undefined);
    const body = await res.json();
    assert.deepEqual(body.data.map(m => m.id), ['gemini-2.5-flash', 'gemini-2.5-pro']);
    assert.equal(body.data[0].owned_by, 'google', '其他欄位照舊');
    assert.equal(body.object, 'list');
});

test('模型清單：不是預期的格式就原樣回去；金鑰錯誤的訊息也原樣回去', async () => {
    const odd = await call('/v1/models', {}, () => new Response('not json', { headers: { 'Content-Type': 'text/plain' } }));
    assert.equal(await odd.res.text(), 'not json');
    const noData = await call('/v1/models', {}, () => new Response('{"models":[1]}'));
    assert.equal(await noData.res.text(), '{"models":[1]}');
    const bad = await call('/v1/models', {}, () => new Response('{"error":{"message":"bad key"}}', { status: 403, headers: { 'Content-Type': 'application/json' } }));
    assert.equal(bad.res.status, 403);
    assert.deepEqual(await bad.res.json(), { error: { message: 'bad key' } });
});

test('沒設定任何變數時，只讓 SIIOS 的網頁用', async () => {
    const siios = 'https://siixii00.github.io';
    const ok = await call('/v1/models', { origin: siios, env: {} });
    assert.equal(ok.res.status, 200);
    assert.equal(ok.res.headers.get('Access-Control-Allow-Origin'), siios);
    const other = await call('/v1/models', { origin: SITE, env: {} });
    assert.equal(other.res.status, 403);
    assert.equal(other.calls.length, 0);
});

test('用瀏覽器直接打開網址，看得到「運作中」', async () => {
    const { res, calls } = await call('/', { origin: '' });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /Gemini relay OK/);
    assert.equal(calls.length, 0);
});

test('懶人包的 zip 裡就是現在的 _worker.js（改了程式要重新執行 build-zip.mjs）', () => {
    const zip = fs.readFileSync(new URL('../../gemini-relay/siios-gemini-relay.zip', import.meta.url));
    assert.equal(zip.readUInt32LE(0), 0x04034b50);
    assert.equal(zip.readUInt16LE(8), 0, '不壓縮');
    const size = zip.readUInt32LE(22), nameLength = zip.readUInt16LE(26), extraLength = zip.readUInt16LE(28);
    assert.equal(zip.subarray(30, 30 + nameLength).toString(), '_worker.js');
    const data = zip.subarray(30 + nameLength + extraLength, 30 + nameLength + extraLength + size);
    assert.equal(zlib.crc32(data), zip.readUInt32LE(14));
    const source = fs.readFileSync(new URL('../../gemini-relay/upload/_worker.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(data.toString('utf8'), source);
    assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50, '結尾記錄');
});
