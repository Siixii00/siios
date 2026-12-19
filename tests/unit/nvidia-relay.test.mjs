import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import relay from '../../nvidia-relay/upload/_worker.js';

const SITE = 'https://app.example';
const env = { ALLOWED_ORIGINS: `${SITE}, https://other.example` };
const NVIDIA = 'https://integrate.api.nvidia.com';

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
const json = (obj, status) => () => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
const chat = (upstream) => call('/v1/chat/completions', { method: 'POST', body: '{}' }, upstream);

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
    for (const [path, method] of [['/v1/embeddings', 'POST'], ['/v1/chat/completions', 'GET'], ['/v1/models', 'DELETE'], ['/v1/models', 'POST'], ['/other', 'GET'], ['/v1/chat/completions/x', 'POST']]) {
        const { res, calls } = await call(path, { method, body: method === 'POST' ? '{}' : undefined });
        assert.equal(res.status, 404, `${method} ${path}`);
        assert.equal(calls.length, 0);
    }
});

test('聊天：路徑與內容原封不動轉給 NVIDIA，只轉金鑰與內容類型', async () => {
    const reply = '{"choices":[{"message":{"content":"嗨"}}]}';
    const { res, calls } = await call('/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: 'Bearer nvapi-k', 'Content-Type': 'application/json', Cookie: 'a=1', Referer: SITE },
        body: '{"model":"qwen/qwen4-35b-a3b","presence_penalty":0}'
    }, () => new Response(reply, { headers: { 'Content-Type': 'application/json' } }));
    assert.equal(calls[0].url, `${NVIDIA}/v1/chat/completions`);
    assert.equal(calls[0].init.method, 'POST');
    assert.deepEqual(calls[0].init.headers, { Authorization: 'Bearer nvapi-k', 'Content-Type': 'application/json' });
    assert.equal(new TextDecoder().decode(calls[0].init.body), '{"model":"qwen/qwen4-35b-a3b","presence_penalty":0}', '請求內容不改（不猜著刪參數）');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), SITE);
    assert.equal(await res.text(), reply);
});

test('聊天：回應內容（含串流）原樣回去，不被改動', async () => {
    const stream = 'data: {"choices":[{"delta":{"content":"嗨"}}]}\n\ndata: [DONE]\n\n';
    const { res } = await chat(() => new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } }));
    assert.equal(res.headers.get('Content-Type'), 'text/event-stream');
    assert.equal(await res.text(), stream);
});

test('模型清單：路徑照轉，內容原樣', async () => {
    const list = { object: 'list', data: [{ id: 'qwen/qwen4-35b-a3b', object: 'model' }] };
    const { res, calls } = await call('/v1/models', { headers: { Authorization: 'Bearer nvapi-k' } }, json(list, 200));
    assert.equal(calls[0].url, `${NVIDIA}/v1/models`);
    assert.equal(calls[0].init.method, 'GET');
    assert.equal(calls[0].init.body, undefined);
    assert.deepEqual(await res.json(), list);
});

test('錯誤：NVIDIA 的 { status, title, detail } 換成 error.message，狀態碼照舊', async () => {
    const { res } = await chat(json({ status: 403, title: 'Forbidden', detail: 'Authorization failed' }, 403));
    assert.equal(res.status, 403);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), SITE);
    assert.deepEqual(await res.json(), { error: { message: 'Authorization failed', type: 'Forbidden', code: 403 } });
});

test('錯誤：400 的各種原因都看得到（detail 是字串、驗證錯誤陣列、只有 message／title）', async () => {
    const a = await chat(json({ status: 400, title: 'Bad Request', detail: "presence_penalty is not supported for this model" }, 400));
    assert.equal((await a.res.json()).error.message, 'presence_penalty is not supported for this model');
    const b = await chat(json({ detail: [{ type: 'extra_forbidden', loc: ['body', 'tool_choice'], msg: 'Extra inputs are not permitted' }, { loc: ['body', 'top_p'], msg: 'bad' }] }, 400));
    assert.equal((await b.res.json()).error.message, 'body.tool_choice：Extra inputs are not permitted；body.top_p：bad');
    const c = await chat(json({ message: 'model not found' }, 404));
    assert.equal((await c.res.json()).error.message, 'model not found');
    const d = await chat(json({ title: 'Gone' }, 410));
    assert.equal((await d.res.json()).error.message, 'Gone');
});

test('錯誤：純文字（例如沒帶金鑰時的 Unauthorized access）與沒有任何說明的，也換成 error.message', async () => {
    const plain = await chat(() => new Response('Unauthorized access', { status: 401, headers: { 'Content-Type': 'text/plain' } }));
    assert.equal(plain.res.status, 401);
    assert.equal(plain.res.headers.get('Content-Type'), 'application/json');
    assert.equal((await plain.res.json()).error.message, 'Unauthorized access');
    const empty = await chat(() => new Response('', { status: 502 }));
    assert.equal(empty.res.status, 502);
    assert.match((await empty.res.json()).error.message, /HTTP 502/);
    const longText = await chat(() => new Response('x'.repeat(2000), { status: 500 }));
    assert.equal((await longText.res.json()).error.message.length, 500, '過長的內容截短');
});

test('錯誤：本來就是 error.message 的格式，原樣回去', async () => {
    const body = { error: { message: 'model field is required', type: 'invalid_request_error', param: null, code: 'missing_required_field' } };
    const { res } = await chat(json(body, 400));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), body);
});

test('模型清單失敗也一樣換成 error.message', async () => {
    const { res } = await call('/v1/models', {}, json({ status: 500, title: 'Internal Server Error', detail: 'boom' }, 500));
    assert.equal(res.status, 500);
    assert.equal((await res.json()).error.message, 'boom');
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
    assert.match(await res.text(), /NVIDIA relay OK/);
    assert.equal(calls.length, 0);
});

test('懶人包的 zip 裡就是現在的 _worker.js（改了程式要重新執行 build-zip.mjs）', () => {
    const zip = fs.readFileSync(new URL('../../nvidia-relay/siios-nvidia-relay.zip', import.meta.url));
    assert.equal(zip.readUInt32LE(0), 0x04034b50);
    assert.equal(zip.readUInt16LE(8), 0, '不壓縮');
    const size = zip.readUInt32LE(22), nameLength = zip.readUInt16LE(26), extraLength = zip.readUInt16LE(28);
    assert.equal(zip.subarray(30, 30 + nameLength).toString(), '_worker.js');
    const data = zip.subarray(30 + nameLength + extraLength, 30 + nameLength + extraLength + size);
    assert.equal(zlib.crc32(data), zip.readUInt32LE(14));
    const source = fs.readFileSync(new URL('../../nvidia-relay/upload/_worker.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(data.toString('utf8'), source);
    assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50, '結尾記錄');
});
