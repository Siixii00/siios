import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { fetchPackage, fetchBlocklist, clearBlocklistCache } from '../../js/core/library-client.js';
import { normalizeLibraryUrl, DEFAULT_LIBRARY_URL } from '../../js/core/library-config.js';
import { generateKey, lookupId, encryptPackage, envelopeToText, newPackageId, FORMAT, SiiosBookError } from '../../js/core/siiosbook.js';

beforeEach(() => clearBlocklistCache());
const BASE = 'https://books.example.invalid';
const pkg = () => ({ format: FORMAT, version: 1, id: newPackageId(), revision: 1, name: 'x', worldbook: { entries: [{ name: 'A', content: 'x', target: 'global' }] } });
const reply = (status, body) => async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
const code = async p => { try { await p; } catch (e) { assert.ok(e instanceof SiiosBookError); return e; } assert.fail('應該要失敗'); };

test('書庫網址：只接受 http(s)、去掉結尾斜線與多餘部分；預設是已部署的書庫', () => {
    assert.equal(normalizeLibraryUrl(' https://a.workers.dev/ '), 'https://a.workers.dev');
    assert.equal(normalizeLibraryUrl('http://localhost:8787'), 'http://localhost:8787');
    assert.equal(normalizeLibraryUrl('https://a.dev/books//'), 'https://a.dev/books');
    for (const bad of ['', 'ftp://x', 'javascript:alert(1)', 'not a url', null, undefined]) assert.equal(normalizeLibraryUrl(bad), '', String(bad));
    assert.equal(DEFAULT_LIBRARY_URL, 'https://siios-books.pages.dev');
    assert.equal(normalizeLibraryUrl(DEFAULT_LIBRARY_URL), DEFAULT_LIBRARY_URL);
});

test('用金鑰取包：請求的是「查詢碼」不是金鑰；回來的密文能解析', async () => {
    const key = await generateKey(), env = await encryptPackage(pkg(), key), id = await lookupId(key);
    let seen;
    const out = await fetchPackage(BASE + '/', key, { fetchImpl: async (u, init) => { seen = { u, init }; return new Response(envelopeToText(env), { status: 200 }); } });
    assert.equal(seen.u, `${BASE}/api/v1/packages/${id}`); assert.equal(seen.init.cache, 'no-store');
    assert.ok(!seen.u.toLowerCase().includes(key.slice(4, 14).toLowerCase()), '網址裡不能有金鑰');
    assert.equal(out.format, 'siios-package-enc'); assert.equal(out.data, env.data);
});

test('取包的各種失敗：找不到、已撤下、暫停下載（含期限）、爭議中、書庫壞了、連不上、沒設書庫網址、金鑰打錯（不會送出請求）、回來的不是資源包', async () => {
    const key = await generateKey();
    assert.equal((await code(fetchPackage(BASE, key, { fetchImpl: reply(404, { error: 'not-found' }) }))).code, 'not-found');
    assert.equal((await code(fetchPackage(BASE, key, { fetchImpl: reply(410, { error: 'removed' }) }))).code, 'removed');
    const held = await code(fetchPackage(BASE, key, { fetchImpl: reply(423, { error: 'held', removes_at: Date.UTC(2026, 11, 20) }) }));
    assert.equal(held.code, 'held'); assert.match(held.message, /原作者對這個包提出了主張，暫停下載（2026-12-2\d 之前作者沒有異議就會撤下）/);
    assert.equal((await code(fetchPackage(BASE, key, { fetchImpl: reply(423, { error: 'disputed' }) }))).code, 'disputed');
    assert.equal((await code(fetchPackage(BASE, key, { fetchImpl: reply(500, 'oops') }))).code, 'server');
    assert.equal((await code(fetchPackage(BASE, key, { fetchImpl: async () => { throw new TypeError('fetch failed'); } }))).code, 'network');
    assert.equal((await code(fetchPackage('', key, { fetchImpl: reply(200, '{}') }))).code, 'no-library');
    let called = false;
    assert.equal((await code(fetchPackage(BASE, 'SC1-壞的', { fetchImpl: async () => { called = true; return new Response('{}'); } }))).code, 'bad-key'); assert.equal(called, false);
    assert.equal((await code(fetchPackage(BASE, key, { fetchImpl: reply(200, '{"hello":1}') }))).code, 'bad-envelope');
});

test('撤下名單：只收 64 位 hex 的指紋、在本機比對；1 分鐘內用快取（不重複連線），過期再抓；各書庫網址分開快取', async () => {
    let n = 0, t = 1000;
    const good = 'a'.repeat(64);
    const impl = async () => { n++; return Response.json({ version: 1, fingerprints: [good, 'bad', 123, null, 'B'.repeat(64)] }); };
    const s1 = await fetchBlocklist(BASE, { fetchImpl: impl, now: () => t });
    assert.deepEqual([...s1], [good]); assert.equal(n, 1);
    t += 50 * 1000; await fetchBlocklist(BASE, { fetchImpl: impl, now: () => t }); assert.equal(n, 1, '還在快取期間');
    t += 20 * 1000; await fetchBlocklist(BASE, { fetchImpl: impl, now: () => t }); assert.equal(n, 2, '過期要重抓');
    await fetchBlocklist('https://other.example.invalid', { fetchImpl: impl, now: () => t }); assert.equal(n, 3);
    clearBlocklistCache();
    assert.equal((await code(fetchBlocklist(BASE, { fetchImpl: reply(503, {}) }))).code, 'server');
    assert.equal((await code(fetchBlocklist(BASE, { fetchImpl: async () => { throw new Error('x'); } }))).code, 'network');
    assert.equal((await code(fetchBlocklist('', {}))).code, 'no-library');
    assert.deepEqual([...await fetchBlocklist(BASE, { fetchImpl: async () => Response.json({}) })], []);
});

test('站方匯入的記號只認書庫回應的標頭，內容裡自己寫 staff 不算', async () => {
    const key = await generateKey(), env = await encryptPackage(pkg(), key);
    const serve = (body, headers) => async () => new Response(JSON.stringify(body), { status: 200, headers });
    assert.equal((await fetchPackage(BASE, key, { fetchImpl: serve(env, { 'x-siios-staff': '1' }) })).staff, true);
    assert.equal((await fetchPackage(BASE, key, { fetchImpl: serve({ ...env, staff: true }, {}) })).staff, undefined);
});
