import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../../books-site/worker/index.js';
import { d1Store } from '../../books-site/worker/d1-store.js';
import { fakeD1 } from './_fake-d1.mjs';
import { FORMAT, generateKey, lookupId, newPackageId, encryptPackage, contentFingerprint, validatePackage, generateManageToken, manageHash, manageSecret, envelopeToText } from '../../js/core/siiosbook.js';

// ───── 測試環境：D1（Node 的 SQLite）、假 Turnstile、假寄信服務，時間可以撥 ─────
const T0 = 1_760_000_000_000, DAY = 86_400_000;
let now, env, calls, realFetch, realNow, turnstileOk, mailOk;
beforeEach(() => {
    now = T0; realNow = Date.now; Date.now = () => now;
    calls = { turnstile: [], mail: [] }; turnstileOk = true; mailOk = true;
    realFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
        if (String(url).includes('turnstile.test')) { calls.turnstile.push(String(init.body)); return Response.json({ success: turnstileOk }); }
        if (String(url).includes('mail.test')) { calls.mail.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) }); return mailOk ? Response.json({ id: 'm1' }) : new Response('no', { status: 500 }); }
        throw new Error('測試不該連到外面：' + url);
    };
    env = { DB: fakeD1(), SALT_SECRET: 'salt-for-tests', TURNSTILE_SECRET: 'ts-secret', TURNSTILE_VERIFY_URL: 'https://turnstile.test/verify', MAIL_API_URL: 'https://mail.test/send', MAIL_API_KEY: 'mail-key', CONTACT_EMAIL: 'owner-secret@example.invalid', ADMIN_TOKEN: 'admin-token', CLAIM_WINDOW_MS: String(7 * DAY) };
});
afterEach(() => { Date.now = realNow; globalThis.fetch = realFetch; });

const call = async (method, path, { headers = {}, body, ip = '203.0.113.7', json } = {}) => {
    const init = { method, headers: { 'cf-connecting-ip': ip, ...headers } };
    if (json !== undefined) { init.body = JSON.stringify(json); init.headers['content-type'] = 'application/json'; }
    else if (body !== undefined) init.body = body;
    const res = await worker.fetch(new Request('https://books.test' + path, init), env);
    const text = await res.text();
    let data = null; try { data = JSON.parse(text); } catch { /* 密文本身也是 JSON；不是就留 null */ }
    return { status: res.status, data, text, headers: res.headers };
};
const pkgOf = (over = {}) => ({ format: FORMAT, version: 1, id: newPackageId(), revision: 1, name: '星辰學院', author: '阿月', license: 'CC BY', worldbook: { entries: [{ name: '校規', content: '學生要準時上課。' + Math.random(), target: 'global' }] }, ...over });

// 一個「作者」：金鑰、查詢碼、管理碼、加密好的包與指紋
async function author(over = {}) {
    const key = await generateKey(), p = pkgOf(over), token = generateManageToken();
    const clean = validatePackage(p).package;
    const env_ = await encryptPackage(p, key);
    return { key, id: await lookupId(key), pkg: p, clean, token, secret: manageSecret(token), hash: await manageHash(token), fp: await contentFingerprint(clean), text: envelopeToText(env_),
        async next(extra = {}) { const p2 = { ...p, revision: p.revision + 1, worldbook: { entries: [{ name: '校規', content: '新版的校規。' + Math.random(), target: 'global' }] }, ...extra }; const c = validatePackage(p2).package; return { text: envelopeToText(await encryptPackage(p2, key)), fp: await contentFingerprint(c) }; } };
}
const upload = (a, { ip, ts = 'ok', hash = a.hash, fp = a.fp, text = a.text } = {}) => call('PUT', `/api/v1/packages/${a.id}`, { ip, body: text, headers: { 'x-fingerprint': fp, 'x-manage-hash': hash, 'x-turnstile-token': ts } });
const update = (a, text, fp, { secret = a.secret } = {}) => call('PUT', `/api/v1/packages/${a.id}`, { body: text, headers: { 'x-fingerprint': fp, 'x-manage-secret': secret } });
const claim = (a, over = {}, opts = {}) => call('POST', `/api/v1/packages/${a.id}/claim`, { ...opts, json: { statement: true, source_url: 'https://example.invalid/my-work', note: '這是我的作品', fingerprint: a.fp, turnstile_token: 'ok', ...over } });
const get = a => call('GET', `/api/v1/packages/${a.id}`);
const admin = (method, path, json) => call(method, `/api/v1/admin/packages/${path}`, { headers: { authorization: 'Bearer admin-token' }, json });
const stored = () => env.DB.objects(); // 鍵 → { body }
// 走 Worker 真正的排程入口
const sweep = async () => { let done; await worker.scheduled({}, env, { waitUntil: p => { done = p; } }); await done; };
const blocklist = async () => (await call('GET', '/api/v1/blocklist')).data.fingerprints;

// ───── 基本 ─────
test('健康檢查與 CORS：預檢直接回 204，所有回應都帶 CORS 與 nosniff／no-store', async () => {
    assert.deepEqual((await call('GET', '/api/v1/health')).data, { ok: true });
    const pre = await worker.fetch(new Request('https://books.test/api/v1/packages/x', { method: 'OPTIONS' }), env);
    assert.equal(pre.status, 204); assert.equal(pre.headers.get('access-control-allow-origin'), '*');
    assert.match(pre.headers.get('access-control-allow-headers'), /x-manage-secret/);
    const r = await call('GET', '/api/v1/health');
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.equal((await call('GET', '/nope')).status, 404);
});

test('上傳與取用：建立 201、同一個金鑰不能重複建立 409、GET 拿到一模一樣的密文、不存在 404', async () => {
    const a = await author();
    const r = await upload(a);
    assert.equal(r.status, 201); assert.equal(r.data.id, a.id);
    assert.equal((await upload(a)).status, 409);
    const g = await get(a);
    assert.equal(g.status, 200); assert.equal(g.text, a.text, '取回的密文要和上傳的一模一樣');
    assert.equal((await get(await author())).status, 404);
    assert.equal((await call('GET', '/api/v1/packages/NOT-AN-ID')).status, 404);
});

test('上傳的檢查：缺指紋／缺管理碼雜湊／不是資源包的格式／太大／Turnstile 沒過／Turnstile 沒設定', async () => {
    const a = await author();
    const h = { 'x-fingerprint': a.fp, 'x-manage-hash': a.hash, 'x-turnstile-token': 'ok' };
    assert.equal((await call('PUT', `/api/v1/packages/${a.id}`, { body: a.text, headers: { ...h, 'x-fingerprint': 'zz' } })).data.error, 'bad-fingerprint');
    assert.equal((await call('PUT', `/api/v1/packages/${a.id}`, { body: a.text, headers: { ...h, 'x-manage-hash': 'zz' } })).data.error, 'bad-manage-hash');
    assert.equal((await call('PUT', `/api/v1/packages/${a.id}`, { body: '{"hello":1}', headers: h })).data.error, 'bad-envelope');
    assert.equal((await call('PUT', `/api/v1/packages/${a.id}`, { body: 'not json', headers: h })).data.error, 'bad-envelope');
    const env2 = JSON.parse(a.text); env2.data = 'A'.repeat(7_100_000);
    assert.equal((await call('PUT', `/api/v1/packages/${a.id}`, { body: JSON.stringify(env2), headers: h })).status, 413);
    assert.equal((await call('PUT', `/api/v1/packages/${a.id}`, { body: a.text, headers: { ...h, 'content-length': '9000000' } })).status, 413);
    turnstileOk = false;
    const ts = await upload(a); assert.equal(ts.status, 403); assert.equal(ts.data.error, 'turnstile-failed');
    assert.equal((await upload(a, { ts: '' })).data.error, 'turnstile-failed');
    delete env.TURNSTILE_SECRET; turnstileOk = true;
    assert.equal((await upload(a)).data.error, 'server-misconfigured');
    assert.equal(stored().has(`pkg/${a.id}/meta`), false, '失敗的上傳不能留下任何東西');
});

test('Turnstile 只在「建立」時要求；更新靠管理碼', async () => {
    const a = await author(); await upload(a);
    calls.turnstile.length = 0;
    const n = await a.next(); const r = await update(a, n.text, n.fp);
    assert.equal(r.status, 200); assert.equal(r.data.updated, true); assert.equal(calls.turnstile.length, 0);
});

test('更新：沒帶管理碼 409、錯的管理碼 403、對的 200 且密文換掉；管理碼只存雜湊', async () => {
    const a = await author(); await upload(a);
    const n = await a.next();
    assert.equal((await call('PUT', `/api/v1/packages/${a.id}`, { body: n.text, headers: { 'x-fingerprint': n.fp } })).status, 409);
    const wrong = manageSecret(generateManageToken());
    assert.equal((await update(a, n.text, n.fp, { secret: wrong })).data.error, 'bad-manage-secret');
    assert.equal((await get(a)).text, a.text, '失敗的更新不能動到原本的內容');
    assert.equal((await update(a, n.text, n.fp)).status, 200);
    assert.equal((await get(a)).text, n.text);
    const meta = JSON.parse(stored().get(`pkg/${a.id}/meta`).body);
    assert.equal(meta.manage_hash, a.hash); assert.ok(!JSON.stringify(meta).includes(a.secret) && !JSON.stringify(meta).includes(a.token), '不能存管理碼本身');
});

test('管理資訊：要管理碼；看得到狀態與大小，看不到雜湊與指紋', async () => {
    const a = await author(); await upload(a);
    assert.equal((await call('GET', `/api/v1/packages/${a.id}/manage`)).status, 403);
    const r = await call('GET', `/api/v1/packages/${a.id}/manage`, { headers: { 'x-manage-secret': a.secret } });
    assert.equal(r.status, 200); assert.equal(r.data.status, 'active'); assert.ok(r.data.size > 100);
    assert.ok(!('manage_hash' in r.data) && !('fp' in r.data));
});

test('刪除：要管理碼；刪完 404；同一個金鑰之後還能重新上傳（沒有墓碑）', async () => {
    const a = await author(); await upload(a);
    assert.equal((await call('DELETE', `/api/v1/packages/${a.id}`, { headers: { 'x-manage-secret': manageSecret(generateManageToken()) } })).status, 403);
    assert.equal((await get(a)).status, 200);
    const d = await call('DELETE', `/api/v1/packages/${a.id}`, { headers: { 'x-manage-secret': a.secret } });
    assert.equal(d.status, 200); assert.equal(d.data.deleted, true);
    assert.equal((await get(a)).status, 404);
    assert.equal([...stored().keys()].filter(k => k.includes(a.id)).length, 0, '雲端不能留下任何東西');
    assert.equal((await upload(a)).status, 201);
});

// ───── 限流與隱私 ─────
test('每個 IP 每天上傳次數有上限；不同 IP 各算各的；隔天重算；計數裡沒有原始 IP', async () => {
    env.UPLOADS_PER_IP_PER_DAY = '2';
    const ips = ['198.51.100.1', '198.51.100.2'];
    for (let i = 0; i < 2; i++) assert.equal((await upload(await author(), { ip: ips[0] })).status, 201);
    const third = await upload(await author(), { ip: ips[0] });
    assert.equal(third.status, 429); assert.equal(third.data.error, 'rate-limited');
    assert.equal((await upload(await author(), { ip: ips[1] })).status, 201, '別的 IP 不受影響');
    now += DAY;
    assert.equal((await upload(await author(), { ip: ips[0] })).status, 201, '隔天重算');
    const all = [...stored().entries()].map(([k, v]) => k + v.body).join('\n');
    for (const ip of ips) assert.ok(!all.includes(ip), `儲存裡不能出現原始 IP ${ip}`);
    const rlKeys = [...stored().keys()].filter(k => k.startsWith('rl/'));
    assert.ok(rlKeys.length >= 3 && rlKeys.every(k => /^rl\/\d+\/upload\/[0-9a-f]{32}$/.test(k)));
    // 隔天的雜湊和前一天不同（每天換鹽），所以不能跨天串起同一個人
    assert.equal(new Set(rlKeys.map(k => k.split('/')[3])).size, rlKeys.length);
});

test('沒設 SALT_SECRET 就不接受上傳（寧可擋下也不要沒有限流）', async () => {
    delete env.SALT_SECRET;
    assert.equal((await upload(await author())).data.error, 'server-misconfigured');
});

test('排程會清掉兩天前的次數計數，不清今天與昨天的', async () => {
    await upload(await author());
    await d1Store(env.DB).put(`rl/${Math.floor(now / DAY) - 3}/upload/old`, '{"n":1}');
    await d1Store(env.DB).put(`rl/${Math.floor(now / DAY) - 1}/upload/yesterday`, '{"n":1}');
    await sweep();
    const keys = [...stored().keys()].filter(k => k.startsWith('rl/'));
    assert.ok(!keys.some(k => k.endsWith('/old')) && keys.some(k => k.endsWith('/yesterday')) && keys.length >= 2);
});

// ───── 原作者主張 → 停止下載 → 異議／撤下 ─────
test('主張的檢查：要勾「我是原作者」、附出處網址、指紋、Turnstile；成功後立刻停止下載（423）並回傳撤下期限', async () => {
    const a = await author(); await upload(a);
    assert.equal((await claim(a, { statement: false })).data.error, 'bad-request');
    assert.equal((await claim(a, { source_url: 'javascript:alert(1)' })).data.error, 'bad-request');
    assert.equal((await claim(a, { source_url: 'not a url' })).data.error, 'bad-request');
    assert.equal((await claim(a, { fingerprint: 'abc' })).data.error, 'bad-request');
    turnstileOk = false; assert.equal((await claim(a)).data.error, 'turnstile-failed'); turnstileOk = true;
    assert.equal((await get(a)).status, 200, '主張沒成立之前還是能下載');
    const r = await claim(a);
    assert.equal(r.status, 200); assert.equal(r.data.status, 'held'); assert.equal(r.data.removes_at, now + 7 * DAY); assert.equal(r.data.contact, true);
    const g = await get(a);
    assert.equal(g.status, 423); assert.equal(g.data.error, 'held'); assert.equal(g.data.removes_at, now + 7 * DAY);
    assert.equal((await claim(a)).status, 409, '已經有人主張了');
    assert.equal(stored().has(`held/${a.id}`), true);
});

test('被主張的期間：上傳者不能更新（423）；管理資訊看得到主張與期限；密文還在（還沒撤下）', async () => {
    const a = await author(); await upload(a); await claim(a);
    const n = await a.next();
    assert.equal((await update(a, n.text, n.fp)).status, 423);
    const info = await call('GET', `/api/v1/packages/${a.id}/manage`, { headers: { 'x-manage-secret': a.secret } });
    assert.equal(info.data.status, 'held'); assert.equal(info.data.claim.source_url, 'https://example.invalid/my-work'); assert.equal(info.data.claim.removes_at, now + 7 * DAY);
    assert.ok(!('fp' in info.data.claim), '不回傳指紋');
    assert.equal(stored().has(`pkg/${a.id}/data`), true);
});

test('上傳者 7 天內用管理碼異議 → 爭議中（仍停止下載、永久不會自動撤下）、通知管理員；錯的管理碼 403；沒有主張時 409', async () => {
    const a = await author(); await upload(a);
    assert.equal((await call('POST', `/api/v1/packages/${a.id}/objection`, { headers: { 'x-manage-secret': a.secret }, json: {} })).data.error, 'not-held');
    await claim(a);
    assert.equal((await call('POST', `/api/v1/packages/${a.id}/objection`, { headers: { 'x-manage-secret': manageSecret(generateManageToken()) }, json: {} })).status, 403);
    now += 3 * DAY;
    const r = await call('POST', `/api/v1/packages/${a.id}/objection`, { headers: { 'x-manage-secret': a.secret }, json: { note: '這是我寫的，出處那個網站才是轉載我的' } });
    assert.equal(r.status, 200); assert.equal(r.data.status, 'disputed');
    assert.equal((await get(a)).data.error, 'disputed');
    assert.equal(stored().has(`held/${a.id}`), false);
    assert.equal(calls.mail.length, 1);
    assert.equal(calls.mail[0].body.to[0], 'owner-secret@example.invalid');
    assert.match(calls.mail[0].body.text, new RegExp(a.id)); assert.match(calls.mail[0].body.text, /這是我寫的/);
    now += 30 * DAY; // 再久都不會自動撤下
    assert.equal((await get(a)).status, 423); assert.equal(stored().has(`pkg/${a.id}/data`), true);
    assert.deepEqual(await blocklist(), []);
});

test('7 天沒有異議 → 永久撤下：密文刪除、留墓碑（410）、內容指紋進封鎖名單；之後換金鑰原封不動再上傳會被擋；上傳者晚了也不能異議、不能更新', async () => {
    const a = await author(); await upload(a); await claim(a);
    now += 7 * DAY - 1;
    assert.equal((await get(a)).status, 423, '還沒滿 7 天');
    now += 2;
    const g = await get(a);
    assert.equal(g.status, 410); assert.equal(g.data.error, 'removed');
    assert.equal(stored().has(`pkg/${a.id}/data`), false, '密文要真的刪掉');
    assert.equal(stored().has(`held/${a.id}`), false);
    assert.deepEqual(await blocklist(), [a.fp]);
    assert.equal((await call('POST', `/api/v1/packages/${a.id}/objection`, { headers: { 'x-manage-secret': a.secret }, json: {} })).status, 410);
    const n = await a.next(); assert.equal((await update(a, n.text, n.fp)).status, 410);
    assert.equal((await upload(a)).status, 410, '墓碑：同一個查詢碼不能再用');
    // 換一把金鑰、內容原封不動（指紋相同）再上傳：擋下
    const again = await author({ worldbook: a.pkg.worldbook });
    assert.equal(again.fp, a.fp);
    const b = await upload(again);
    assert.equal(b.status, 403); assert.equal(b.data.error, 'content-blocked');
    assert.equal(stored().has(`pkg/${again.id}/meta`), false);
    // 只差一個字就是不同內容，不擋
    const tweaked = await author({ worldbook: { entries: [{ name: '校規', content: a.pkg.worldbook.entries[0].content + '！', target: 'global' }] } });
    assert.equal((await upload(tweaked)).status, 201);
});

test('不靠排程也行：到期後第一次有人讀、改、問，就即時處理；排程（sweep）則處理沒人碰的', async () => {
    const a = await author(), b = await author(); await upload(a); await upload(b); await claim(a); await claim(b);
    now += 8 * DAY;
    await sweep();
    assert.equal(stored().has(`pkg/${a.id}/data`), false); assert.equal(stored().has(`pkg/${b.id}/data`), false);
    assert.deepEqual((await blocklist()).sort(), [a.fp, b.fp].sort());
    assert.equal((await call('GET', `/api/v1/packages/${a.id}/manage`, { headers: { 'x-manage-secret': a.secret } })).data.status, 'removed');
});

test('原作者算的指紋和上傳者宣告的對不上：7 天後不自動撤下，改成爭議中、通知管理員，封鎖名單不被亂填的指紋污染', async () => {
    const a = await author(), other = await author();
    await upload(a);
    await claim(a, { fingerprint: other.fp });
    now += 8 * DAY;
    const g = await get(a);
    assert.equal(g.status, 423); assert.equal(g.data.error, 'disputed');
    assert.deepEqual(await blocklist(), []);
    assert.equal(stored().has(`pkg/${a.id}/data`), true);
    assert.equal(calls.mail.length, 1); assert.match(calls.mail[0].body.text, /對不上/);
});

test('被主張時上傳者自己刪除：當作認了，照撤下處理並記指紋（指紋一致時）；指紋對不上就只刪不記', async () => {
    const a = await author(), b = await author(), other = await author();
    await upload(a); await claim(a);
    const d = await call('DELETE', `/api/v1/packages/${a.id}`, { headers: { 'x-manage-secret': a.secret } });
    assert.equal(d.data.removed, true); assert.equal((await get(a)).status, 410);
    assert.deepEqual(await blocklist(), [a.fp]);
    await upload(b); await claim(b, { fingerprint: other.fp });
    await call('DELETE', `/api/v1/packages/${b.id}`, { headers: { 'x-manage-secret': b.secret } });
    assert.equal((await get(b)).status, 410);
    assert.deepEqual(await blocklist(), [a.fp], 'b 的指紋對不上，不能記');
});

test('同時有三個人主張：只有一個成功，其他 409（讀—改—寫用 etag 比較再寫入）', async () => {
    const a = await author(); await upload(a);
    const rs = await Promise.all([1, 2, 3].map(i => claim(a, { note: 'n' + i }, { ip: `198.51.100.${i}` })));
    assert.deepEqual(rs.map(r => r.status).sort(), [200, 409, 409]);
});

// ───── 聯絡表單與寄信 ─────
test('聯絡表單：信寄到設定的信箱、信裡有查詢碼與主張的出處、沒有金鑰與管理碼；回信信箱是選填；信箱地址不會出現在任何回應裡', async () => {
    const a = await author(); await upload(a); await claim(a);
    const r = await call('POST', `/api/v1/packages/${a.id}/contact`, { json: { message: '我是原作者，請刪除', reply_to: 'me@example.invalid', turnstile_token: 'ok' } });
    assert.equal(r.status, 200); assert.equal(r.data.sent, true);
    assert.equal(calls.mail.length, 1);
    const m = calls.mail[0];
    assert.equal(m.url, 'https://mail.test/send'); assert.equal(m.headers.authorization, 'Bearer mail-key');
    assert.deepEqual(m.body.to, ['owner-secret@example.invalid']); assert.equal(m.body.reply_to, 'me@example.invalid');
    assert.ok(m.body.text.includes(a.id) && m.body.text.includes('https://example.invalid/my-work') && m.body.text.includes('我是原作者，請刪除'));
    assert.ok(!m.body.text.includes(a.key) && !m.body.text.includes(a.token) && !m.body.text.includes('203.0.113.7'), '信裡不能有金鑰、管理碼、IP');
    for (const res of [r, await get(a), await call('GET', '/api/v1/blocklist'), await call('GET', `/api/v1/packages/${a.id}/manage`, { headers: { 'x-manage-secret': a.secret } })]) assert.ok(!res.text.includes('owner-secret'), '收件信箱不能出現在回應裡');
    const noReply = await call('POST', `/api/v1/packages/${a.id}/contact`, { json: { message: 'hi', turnstile_token: 'ok' } });
    assert.equal(noReply.status, 200); assert.equal('reply_to' in calls.mail[1].body, false);
});

test('聯絡表單的檢查：訊息 1~2000 字、信箱格式、Turnstile、每 IP 每天次數、找不到的包 404', async () => {
    const a = await author(); await upload(a);
    const send = (json, ip) => call('POST', `/api/v1/packages/${a.id}/contact`, { json: { turnstile_token: 'ok', ...json }, ip });
    assert.equal((await send({ message: '' })).data.error, 'bad-request');
    assert.equal((await send({ message: 'x'.repeat(2001) })).data.error, 'bad-request');
    assert.equal((await send({ message: 'hi', reply_to: 'not an email' })).data.error, 'bad-request');
    turnstileOk = false; assert.equal((await send({ message: 'hi' })).data.error, 'turnstile-failed'); turnstileOk = true;
    env.CONTACT_PER_IP_PER_DAY = '2';
    assert.equal((await send({ message: '1' }, '198.51.100.9')).status, 200); assert.equal((await send({ message: '2' }, '198.51.100.9')).status, 200);
    assert.equal((await send({ message: '3' }, '198.51.100.9')).status, 429);
    assert.equal((await call('POST', `/api/v1/packages/${(await author()).id}/contact`, { json: { message: 'hi', turnstile_token: 'ok' } })).status, 404);
});

test('寄信沒設定好（沒有收件信箱或沒有寄信金鑰）：聯絡表單回 503，主張照常可以用，通知信靜靜略過；寄信服務壞了回 502', async () => {
    const a = await author(); await upload(a);
    delete env.CONTACT_EMAIL;
    assert.equal((await call('POST', `/api/v1/packages/${a.id}/contact`, { json: { message: 'hi', turnstile_token: 'ok' } })).data.error, 'contact-not-configured');
    const c = await claim(a); assert.equal(c.status, 200); assert.equal(c.data.contact, false, '告訴網頁不要顯示聯絡表單');
    await call('POST', `/api/v1/packages/${a.id}/objection`, { headers: { 'x-manage-secret': a.secret }, json: {} });
    assert.equal(calls.mail.length, 0);
    env.CONTACT_EMAIL = 'owner-secret@example.invalid'; mailOk = false;
    assert.equal((await call('POST', `/api/v1/packages/${a.id}/contact`, { json: { message: 'hi', turnstile_token: 'ok' } })).data.error, 'mail-failed');
});

// ───── 管理員 ─────
test('管理員端點：沒設 ADMIN_TOKEN 就當不存在、錯的 token 403；remove 永久撤下並記指紋；restore 恢復；已撤下不能恢復', async () => {
    const a = await author(), b = await author(); await upload(a); await upload(b);
    await claim(a);
    delete env.ADMIN_TOKEN;
    assert.equal((await admin('GET', a.id)).status, 404);
    env.ADMIN_TOKEN = 'admin-token';
    assert.equal((await call('GET', `/api/v1/admin/packages/${a.id}`, { headers: { authorization: 'Bearer wrong' } })).status, 403);
    assert.equal((await call('GET', `/api/v1/admin/packages/${a.id}`)).status, 403);
    assert.equal((await admin('GET', a.id)).data.status, 'held');
    assert.equal((await admin('POST', `${a.id}/restore`)).data.status, 'active');
    assert.equal((await get(a)).status, 200); assert.equal(stored().has(`held/${a.id}`), false);
    const rm = await admin('POST', `${b.id}/remove`, {});
    assert.equal(rm.data.status, 'removed'); assert.equal((await get(b)).status, 410); assert.ok((await blocklist()).includes(b.fp));
    assert.equal((await admin('POST', `${b.id}/restore`)).status, 409);
    const c = await author(); await upload(c);
    const explicit = 'f'.repeat(64);
    await admin('POST', `${c.id}/remove`, { fingerprint: explicit });
    assert.ok((await blocklist()).includes(explicit));
});

test('封鎖名單：公開、可快取、只有指紋（看不出內容）；沒有任何撤下時是空的', async () => {
    const r = await call('GET', '/api/v1/blocklist');
    assert.deepEqual(r.data.fingerprints, []); assert.match(r.headers.get('cache-control'), /max-age=300/);
    const a = await author(); await upload(a); await claim(a); now += 8 * DAY; await get(a);
    const r2 = await call('GET', '/api/v1/blocklist');
    assert.deepEqual(r2.data.fingerprints, [a.fp]); assert.equal(r2.data.version, 1);
    assert.ok(!r2.text.includes(a.id), '名單裡不能有查詢碼');
});

test('隱私：整個流程跑完，儲存裡找不到金鑰、管理碼、IP、收件信箱、也沒有人的讀取紀錄', async () => {
    const a = await author(); await upload(a); await get(a); await get(a); await claim(a);
    await call('POST', `/api/v1/packages/${a.id}/contact`, { json: { message: 'hi', turnstile_token: 'ok' } });
    const all = [...stored().entries()].map(([k, v]) => k + '\n' + v.body).join('\n');
    for (const secret of [a.key, a.token, a.secret, '203.0.113.7', 'owner-secret']) assert.ok(!all.includes(secret), `不能出現：${secret}`);
    const meta = JSON.parse(stored().get(`pkg/${a.id}/meta`).body);
    assert.deepEqual(Object.keys(meta).sort(), ['claim', 'created_at', 'fp', 'id', 'manage_hash', 'size', 'status', 'updated_at'], '只有這些欄位：沒有讀取次數、沒有時間序列');
});

test('管理員撤下有爭議的包（原作者填的指紋和上傳者宣告的對不上）：預設記上傳者宣告的指紋，不記原作者填的（可能是亂填的）；管理員可以自己指定', async () => {
    const a = await author(), poison = await author(), b = await author();
    await upload(a); await claim(a, { fingerprint: poison.fp });
    await admin('POST', `${a.id}/remove`, {});
    assert.deepEqual(await blocklist(), [a.fp], '預設是這個包自己的指紋');
    assert.ok(!(await blocklist()).includes(poison.fp));
    await upload(b); await claim(b, { fingerprint: poison.fp });
    await admin('POST', `${b.id}/remove`, { fingerprint: poison.fp });
    assert.ok((await blocklist()).includes(poison.fp), '管理員明確指定的就記');
});

test('網頁同網址的 /api 轉送：函式把請求原封不動交給 Worker（服務綁定），連線 IP 的標頭也帶過去', async () => {
    const { onRequest } = await import('../../books-site/pages/functions/api/[[path]].js');
    let seen;
    const binding = { fetch: r => { seen = r; return worker.fetch(r, env); } };
    const request = new Request('https://site.test/api/v1/health', { headers: { 'cf-connecting-ip': '198.51.100.3' } });
    const res = await onRequest({ request, env: { API: binding } });
    assert.deepEqual(await res.json(), { ok: true });
    assert.equal(seen.headers.get('cf-connecting-ip'), '198.51.100.3');
});

// ───── 後台登入（信箱登入碼）與站方匯入 ─────
const sendCode = (over = {}, opts = {}) => call('POST', '/api/v1/admin/code', { ...opts, json: { turnstile_token: 'ok', ...over } });
const mailedCode = () => calls.mail.at(-1).body.text.match(/登入碼：(\d{8})/)[1];
const tryLogin = (code, opts = {}) => call('POST', '/api/v1/admin/login', { ...opts, json: { code } });
const login = async () => { await sendCode(); return (await tryLogin(mailedCode())).data.session; };
const staffPut = (a, session, { text = a.text, fp = a.fp, secret } = {}) => call('PUT', `/api/v1/packages/${a.id}`, { body: text, headers: { 'x-fingerprint': fp, 'x-admin-session': session, ...(secret ? { 'x-manage-secret': secret } : { 'x-manage-hash': a.hash }) } });
const staffHeader = async a => (await get(a)).headers.get('x-siios-staff');

test('後台登入碼只寄到設定的收信信箱（請求裡指定別的信箱沒有用），8 位數字、只能用一次', async () => {
    assert.equal((await sendCode({ email: 'attacker@example.invalid', reply_to: 'attacker@example.invalid' })).status, 200);
    assert.deepEqual(calls.mail.at(-1).body.to, ['owner-secret@example.invalid']);
    const code = mailedCode();
    assert.ok(!JSON.stringify([...stored()]).includes(code), '存的是雜湊，不是登入碼');
    const ok = await tryLogin(code);
    assert.equal(ok.status, 200); assert.match(ok.data.session, /^[0-9a-f]{64}$/); assert.equal(ok.data.expires_at, T0 + 12 * 3600000);
    assert.ok(!JSON.stringify([...stored()]).includes(ok.data.session), '存的是雜湊，不是登入憑證');
    assert.equal((await tryLogin(code)).data.error, 'bad-code');
});

test('登入碼：要過人機驗證、10 分鐘過期、猜錯 5 次就作廢、每天寄送與嘗試都有上限', async () => {
    turnstileOk = false; assert.equal((await sendCode()).data.error, 'turnstile-failed'); turnstileOk = true; assert.equal(calls.mail.length, 0);
    await sendCode(); const first = mailedCode();
    now += 10 * 60000; assert.equal((await tryLogin(first)).data.error, 'bad-code');
    await sendCode(); const second = mailedCode(), wrong = second === '00000000' ? '00000001' : '00000000';
    for (let i = 0; i < 5; i++) assert.equal((await tryLogin(wrong)).status, 403);
    assert.equal((await tryLogin(second)).status, 403, '猜錯 5 次後，對的也不收');
    env.ADMIN_LOGINS_PER_IP_PER_DAY = '7'; assert.equal((await tryLogin(wrong)).status, 429);
    env.ADMIN_CODES_PER_DAY = '3'; assert.equal((await sendCode({}, { ip: '198.51.100.1' })).status, 200);
    assert.equal((await sendCode({}, { ip: '198.51.100.2' })).status, 429, '換 IP 也受每天總次數限制');
    env.ADMIN_CODES_PER_DAY = '99'; env.ADMIN_CODES_PER_IP_PER_DAY = '1';
    assert.equal((await sendCode({}, { ip: '198.51.100.3' })).status, 200);
    assert.equal((await sendCode({}, { ip: '198.51.100.3' })).status, 429);
});

test('同時送很多個猜測也繞不過 5 次：真的拿去比對的最多 5 個', async () => {
    await sendCode(); const code = mailedCode();
    const wrongs = Array.from({ length: 15 }, (_, i) => String((Number(code) + i + 1) % 100000000).padStart(8, '0'));
    const results = await Promise.all(wrongs.map(c => tryLogin(c)));
    const compared = results.filter(r => r.data.message === '登入碼不對').length;
    assert.ok(compared >= 1 && compared <= 5, String(compared));
    assert.ok(JSON.parse(stored().get('admin/code').body).tries <= 5);
});

test('沒設定寄信服務就不能登入；假的或過期的登入憑證一律 401，不會被當成一般人放行', async () => {
    delete env.MAIL_API_KEY; assert.equal((await sendCode()).data.error, 'contact-not-configured'); env.MAIL_API_KEY = 'mail-key';
    const a = await author();
    assert.equal((await staffPut(a, 'f'.repeat(64))).data.error, 'admin-session');
    const s = await login(); now += 12 * 3600000;
    assert.equal((await staffPut(a, s)).status, 401);
    assert.equal((await get(a)).status, 404);
});

test('登出後憑證失效；排程清掉過期的憑證', async () => {
    const s = await login();
    assert.equal((await call('DELETE', '/api/v1/admin/session', { headers: { 'x-admin-session': s } })).status, 200);
    assert.equal((await staffPut(await author(), s)).status, 401);
    await login(); now += 12 * 3600000; await sweep();
    assert.ok(![...stored().keys()].some(k => k.startsWith('admin/session/')));
});

test('站方匯入：不用人機驗證、不算每日次數，下載帶 x-siios-staff；一般上傳沒有', async () => {
    const s = await login(); calls.turnstile.length = 0; env.UPLOADS_PER_IP_PER_DAY = '0';
    const a = await author();
    assert.equal((await staffPut(a, s)).status, 201);
    assert.equal(calls.turnstile.length, 0);
    assert.equal(await staffHeader(a), '1');
    assert.equal((await get(a)).headers.get('access-control-expose-headers'), 'x-siios-staff', '別的網域的 App 要讀得到');
    env.UPLOADS_PER_IP_PER_DAY = '20';
    const b = await author(); await upload(b);
    assert.equal(await staffHeader(b), null);
    assert.equal((await call('PUT', `/api/v1/packages/${b.id}`, { body: b.text, headers: { 'x-fingerprint': b.fp, 'x-manage-hash': b.hash, 'x-siios-staff': '1' } })).status, 409, '自己帶標頭沒有用');
});

test('站方匯入的包被沒登入的人（只有管理碼）更新，記號就拿掉；登入後更新才會再有', async () => {
    const s = await login(), a = await author(); await staffPut(a, s);
    const v2 = await a.next(); assert.equal((await update(a, v2.text, v2.fp)).status, 200);
    assert.equal(await staffHeader(a), null);
    const v3 = await a.next(); assert.equal((await staffPut(a, s, { ...v3, secret: a.secret })).status, 200);
    assert.equal(await staffHeader(a), '1');
    const v4 = await a.next(); assert.equal((await staffPut(a, s, { ...v4, secret: 'A'.repeat(43) + '=' })).status, 403, '登入不能代替管理碼');
});

test('撤下名單對站方匯入一樣有效', async () => {
    const s = await login(), a = await author(); await upload(a); await claim(a); now += 7 * DAY; await get(a);
    const s2 = await login(); const again = await author({ worldbook: a.pkg.worldbook, name: a.pkg.name });
    assert.equal((await staffPut(again, s2, { fp: a.fp })).data.error, 'content-blocked');
    assert.ok(s !== s2);
});

// ───── 原作者請管理者代為匯入的聯絡表單 ─────
const askImport = (json, opts = {}) => call('POST', '/api/v1/contact', { ...opts, json: { turnstile_token: 'ok', message: '我是原作者，請幫我匯入', reply_to: 'writer@example.invalid', ...json } });

test('聯絡表單（代為匯入）：寄到管理者、可以直接回信；回應裡沒有管理者信箱', async () => {
    const r = await askImport({});
    assert.equal(r.status, 200); assert.ok(!r.text.includes('owner-secret'));
    const mail = calls.mail.at(-1).body;
    assert.deepEqual(mail.to, ['owner-secret@example.invalid']); assert.equal(mail.reply_to, 'writer@example.invalid'); assert.match(mail.text, /請幫我匯入/);
});

test('聯絡表單（代為匯入）：信箱必填且要像信箱、訊息 1～2000 字、要過人機驗證、每天有上限', async () => {
    for (const bad of [{ reply_to: '' }, { reply_to: 'not-mail' }, { message: '' }, { message: 'x'.repeat(2001) }]) assert.equal((await askImport(bad)).status, 400, JSON.stringify(bad).slice(0, 40));
    turnstileOk = false; assert.equal((await askImport({})).data.error, 'turnstile-failed'); turnstileOk = true;
    assert.equal(calls.mail.length, 0);
    env.CONTACT_PER_IP_PER_DAY = '2';
    assert.equal((await askImport({})).status, 200); // 上面那次沒過驗證也算一次
    assert.equal((await askImport({})).status, 429);
});
