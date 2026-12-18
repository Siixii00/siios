import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import relay from '../../ollama-relay/upload/_worker.js';

const SITE = 'https://app.example';
const env = { ALLOWED_ORIGINS: `${SITE}, https://other.example` };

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
    for (const [path, method] of [['/api/pull', 'POST'], ['/v1/chat/completions', 'GET'], ['/v1/models', 'DELETE'], ['/other', 'GET']]) {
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
    assert.match(await res.text(), /relay OK/);
    assert.equal(calls.length, 0);
});

test('懶人包的 zip 裡就是現在的 _worker.js（改了程式要重新執行 build-zip.mjs）', () => {
    const zip = fs.readFileSync(new URL('../../ollama-relay/siios-ollama-relay.zip', import.meta.url));
    assert.equal(zip.readUInt32LE(0), 0x04034b50);
    assert.equal(zip.readUInt16LE(8), 0, '不壓縮');
    const size = zip.readUInt32LE(22), nameLength = zip.readUInt16LE(26), extraLength = zip.readUInt16LE(28);
    assert.equal(zip.subarray(30, 30 + nameLength).toString(), '_worker.js');
    const data = zip.subarray(30 + nameLength + extraLength, 30 + nameLength + extraLength + size);
    assert.equal(zlib.crc32(data), zip.readUInt32LE(14));
    const source = fs.readFileSync(new URL('../../ollama-relay/upload/_worker.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(data.toString('utf8'), source);
    assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50, '結尾記錄');
});
