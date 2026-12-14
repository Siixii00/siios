// SIIOS 書庫的 API（Cloudflare Worker＋D1）。只存密文：伺服器看不到內容、也推不出金鑰。
// 設計重點（細節與部署步驟見 books-site/README.md）：
//   · 查詢碼＝金鑰單向算出來的 26 個字元（用戶端算）；沒有「列出全部」的端點，不能瀏覽書庫。
//   · 作者用「管理碼」更新／刪除；伺服器只存管理碼的雜湊。沒有帳號、沒有 cookie、不存 IP、不記誰讀了什麼。
//   · 違規處理是原作者自助：原作者主張 → 該包立刻停止下載 → 上傳者 7 天內可用管理碼異議 → 沒異議就永久撤下並記「內容指紋」，
//     有爭議（異議、或指紋對不上）才由管理員處理（ADMIN_TOKEN 保護的端點）。
//   · 後台匯入：管理者用寄到 CONTACT_EMAIL 的一次性登入碼登入；帶著這個登入上傳的包記成「站方匯入」（meta.staff），
//     下載時回 x-siios-staff 標頭，App 才不會用酒館字眼／標記把它擋掉。沒帶登入的更新會拿掉這個記號。
//   · 防機器人：Turnstile（建立、主張、聯絡表單）＋每個 IP 每天的次數上限。IP 只用「每天換鹽的雜湊」記次數，兩天後清掉。
// 儲存的鍵（D1，見 d1-store.js）：pkg/<id>/meta、pkg/<id>/data（密文）、admin/（登入碼與登入憑證的雜湊）、held/<id>（主張中的標記，排程清掃用）、blocklist.json、rl/<日>/<種類>/<雜湊>（次數）
// 設定值（環境變數／secret）：見 README。收件信箱 CONTACT_EMAIL 是 secret，不在程式碼裡，也不會出現在任何頁面。
import { d1Store } from './d1-store.js';

const MAX_ENVELOPE_CHARS = Math.ceil(5 * 1024 * 1024 * 4 / 3) + 4096; // 和用戶端（js/core/siiosbook.js）的上限一致
const DAY_MS = 86400000;
const DEFAULTS = { UPLOADS_PER_IP_PER_DAY: 20, CLAIMS_PER_IP_PER_DAY: 10, CONTACT_PER_IP_PER_DAY: 5, CLAIM_WINDOW_MS: 7 * DAY_MS, BLOCKLIST_MAX: 50000, ADMIN_CODES_PER_IP_PER_DAY: 5, ADMIN_CODES_PER_DAY: 15, ADMIN_LOGINS_PER_IP_PER_DAY: 20 };
const ADMIN_CODE_MS = 10 * 60000, ADMIN_SESSION_MS = 12 * 3600000, ADMIN_CODE_TRIES = 5;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}$/;
const HEX64 = /^[0-9a-f]{64}$/;

const num = (env, k) => (Number.isFinite(Number(env[k])) && env[k] !== '' && env[k] != null ? Number(env[k]) : DEFAULTS[k]);
const CORS = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, PUT, POST, DELETE, OPTIONS',
    'access-control-allow-headers': 'content-type, x-manage-hash, x-manage-secret, x-fingerprint, x-turnstile-token, x-admin-session, authorization',
    'access-control-expose-headers': 'x-siios-staff',
    'access-control-max-age': '86400'
};
const BASE_HEADERS = { ...CORS, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };

class HttpError extends Error { constructor(status, code, message, extra = {}) { super(message); this.status = status; this.code = code; this.extra = extra; } }
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { ...BASE_HEADERS, 'content-type': 'application/json; charset=utf-8', ...headers } });
const fail = (status, code, message, extra) => { throw new HttpError(status, code, message, extra); };

// ───── 雜湊 ─────
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
async function sha256(...parts) {
    const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
    return crypto.subtle.digest('SHA-256', all);
}
const b64ToBytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
function safeEqual(a, b) { // 等時間比對兩個字串
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
    let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
}
// 管理碼：用戶端送來原始 32 位元組（Base64），算法和用戶端的 manageHash 一樣
async function manageHashOfSecret(secretB64) {
    let raw;
    try { raw = b64ToBytes(String(secretB64 || '')); } catch { return ''; }
    if (raw.length !== 32) return '';
    return hex(await sha256(enc.encode('siios-manage:'), raw));
}
async function ipHash(env, request, now) {
    const ip = request.headers.get('cf-connecting-ip') || 'local';
    const day = Math.floor(now / DAY_MS);
    const key = await crypto.subtle.importKey('raw', enc.encode(`${env.SALT_SECRET}:${day}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return hex(await crypto.subtle.sign('HMAC', key, enc.encode(ip))).slice(0, 32);
}

// ───── 儲存：meta、封鎖名單、次數 ─────
const metaKey = id => `pkg/${id}/meta`, dataKey = id => `pkg/${id}/data`, heldKey = id => `held/${id}`;
async function readMeta(env, id) {
    const o = await env.BOOKS.get(metaKey(id));
    return o ? JSON.parse(await o.text()) : null;
}
// 讀—改—寫，用 etag 做比較再寫入，撞到別人同時改就重試（主張、異議、更新可能同時發生）
async function updateMeta(env, id, fn) {
    for (let i = 0; i < 6; i++) {
        const o = await env.BOOKS.get(metaKey(id));
        if (!o) return null;
        const next = fn(JSON.parse(await o.text()));
        if (!next) return null;
        const ok = await env.BOOKS.put(metaKey(id), JSON.stringify(next), { onlyIf: { etagMatches: o.etag }, httpMetadata: { contentType: 'application/json' } });
        if (ok) return next;
    }
    fail(503, 'busy', '現在比較忙，請稍後再試一次');
}
async function readBlocklist(env) {
    const o = await env.BOOKS.get('blocklist.json');
    return o ? JSON.parse(await o.text()) : { version: 0, updated_at: 0, fingerprints: [] };
}
async function addToBlocklist(env, fps, now) {
    const add = [...new Set(fps.filter(f => HEX64.test(f || '')))];
    if (!add.length) return;
    for (let i = 0; i < 6; i++) {
        const o = await env.BOOKS.get('blocklist.json');
        const cur = o ? JSON.parse(await o.text()) : { version: 0, updated_at: 0, fingerprints: [] };
        const set = new Set(cur.fingerprints);
        add.forEach(f => set.add(f));
        const list = [...set].slice(-num(env, 'BLOCKLIST_MAX'));
        const body = JSON.stringify({ version: cur.version + 1, updated_at: now, fingerprints: list });
        if (await env.BOOKS.put('blocklist.json', body, { onlyIf: o ? { etagMatches: o.etag } : { etagDoesNotMatch: '*' }, httpMetadata: { contentType: 'application/json' } })) return;
    }
    fail(503, 'busy', '現在比較忙，請稍後再試一次');
}
// 每個 IP 每天某一種動作的次數上限（用 etag 做原子加一）
async function allow(env, request, kind, limit, now) {
    if (!env.SALT_SECRET) fail(503, 'server-misconfigured', '書庫還沒有設定完成');
    await bump(env, `rl/${Math.floor(now / DAY_MS)}/${kind}/${await ipHash(env, request, now)}`, limit);
}
// 某個計數加一，超過上限就拒絕
async function bump(env, key, limit) {
    for (let i = 0; i < 6; i++) {
        const o = await env.BOOKS.get(key);
        const n = o ? JSON.parse(await o.text()).n : 0;
        if (n >= limit) fail(429, 'rate-limited', '今天的次數用完了，請明天再試');
        if (await env.BOOKS.put(key, JSON.stringify({ n: n + 1 }), { onlyIf: o ? { etagMatches: o.etag } : { etagDoesNotMatch: '*' } })) return;
    }
    fail(429, 'rate-limited', '現在比較忙，請稍後再試一次');
}

// ───── Turnstile 與寄信 ─────
async function checkTurnstile(env, token) {
    if (!env.TURNSTILE_SECRET) fail(503, 'server-misconfigured', '書庫還沒有設定完成');
    if (!token || typeof token !== 'string' || token.length > 4096) fail(403, 'turnstile-failed', '人機驗證沒有通過，請重新整理頁面再試');
    let ok = false;
    try {
        const res = await fetch(env.TURNSTILE_VERIFY_URL || 'https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token }) });
        ok = (await res.json()).success === true;
    } catch { ok = false; }
    if (!ok) fail(403, 'turnstile-failed', '人機驗證沒有通過，請重新整理頁面再試');
}
const mailReady = env => !!(env.CONTACT_EMAIL && env.MAIL_API_KEY);
async function sendMail(env, { subject, text, replyTo }) {
    if (!mailReady(env)) fail(503, 'contact-not-configured', '聯絡表單還沒有開通');
    let res;
    try {
        res = await fetch(env.MAIL_API_URL || 'https://api.resend.com/emails', {
            method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.MAIL_API_KEY}` },
            body: JSON.stringify({ from: env.MAIL_FROM || 'SIIOS 書庫 <onboarding@resend.dev>', to: [env.CONTACT_EMAIL], subject, text, ...(replyTo ? { reply_to: replyTo } : {}) })
        });
    } catch { fail(502, 'mail-failed', '寄信失敗，請稍後再試'); }
    if (!res.ok) fail(502, 'mail-failed', '寄信失敗，請稍後再試');
}
const notifyOwner = (env, subject, text) => (mailReady(env) ? sendMail(env, { subject, text }).catch(() => {}) : Promise.resolve()); // 通知不能讓主流程失敗

// ───── 狀態轉換 ─────
const iso = ms => new Date(ms).toISOString();
// 永久撤下：刪掉密文、留一個墓碑（不能再用同一個查詢碼上傳）、把 fps（內容指紋）記進封鎖名單
// 指紋由呼叫的人決定：原作者算的和上傳者宣告的一致才記；管理員處理時由管理員決定（避免有人亂填指紋污染封鎖名單）
async function finalizeRemoval(env, id, by, now, fps = []) {
    const done = await updateMeta(env, id, m => (m.status === 'removed' ? null : { ...m, status: 'removed', removed_at: now, removed_by: by, updated_at: now }));
    if (done) { await env.BOOKS.delete(dataKey(id)); await env.BOOKS.delete(heldKey(id)); }
    await addToBlocklist(env, fps, now);
    return done || (await readMeta(env, id));
}
const agreedFingerprints = meta => (meta.claim && meta.claim.fp === meta.fp ? [meta.fp] : []);
// 主張的 7 天到了：沒有異議就撤下；原作者算的指紋和上傳者宣告的對不上，就交給管理員
async function settle(env, id, meta, now) {
    if (!meta || meta.status !== 'held' || now < meta.claim.removes_at) return meta;
    if (meta.claim.fp === meta.fp) return finalizeRemoval(env, id, 'claim-timeout', now, agreedFingerprints(meta));
    const next = await updateMeta(env, id, m => (m.status === 'held' ? { ...m, status: 'disputed', dispute_reason: 'fp-mismatch', updated_at: now } : null));
    await env.BOOKS.delete(heldKey(id));
    if (next) await notifyOwner(env, `[SIIOS 書庫] 需要處理：${id}`, `原作者的主張超過 7 天沒有異議，但內容指紋和上傳者宣告的對不上，已暫停下載，需要你處理。\n查詢碼：${id}\n出處：${next.claim.source_url}\n時間：${iso(now)}`);
    return next || (await readMeta(env, id));
}
const loadSettled = async (env, id, now) => settle(env, id, await readMeta(env, id), now);

// ───── 請求處理 ─────
async function readJson(request, max = 20000) {
    const text = await request.text();
    if (text.length > max) fail(413, 'too-large', '送出的內容太大');
    try { const v = JSON.parse(text || '{}'); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch { /* 下面丟錯 */ }
    return fail(400, 'bad-json', '送出的內容格式不對');
}
const isEnvelope = o => o && o.format === 'siios-package-enc' && o.version === 1 && o.alg === 'AES-256-GCM' && typeof o.iv === 'string' && typeof o.data === 'string' && /^[A-Za-z0-9+/=]+$/.test(o.iv) && /^[A-Za-z0-9+/=]+$/.test(o.data);
const requireManage = async (request, meta) => {
    const h = await manageHashOfSecret(request.headers.get('x-manage-secret'));
    if (!h || !safeEqual(h, meta.manage_hash)) fail(403, 'bad-manage-secret', '管理碼不對');
};
const requireAdmin = (request, env) => {
    if (!env.ADMIN_TOKEN) fail(404, 'not-found', '找不到');
    const given = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    if (!safeEqual(given, env.ADMIN_TOKEN)) fail(403, 'forbidden', '不允許');
};

function statusError(meta) {
    if (meta.status === 'removed') fail(410, 'removed', '這個資源已被原作者要求撤下');
    if (meta.status === 'held') fail(423, 'held', '原作者提出了主張，暫停下載', { removes_at: meta.claim.removes_at });
    if (meta.status === 'disputed') fail(423, 'disputed', '正在處理爭議，暫停下載');
}

async function getPackage(env, id, now) {
    const meta = await loadSettled(env, id, now);
    if (!meta) fail(404, 'not-found', '找不到');
    statusError(meta);
    const o = await env.BOOKS.get(dataKey(id));
    if (!o) fail(404, 'not-found', '找不到');
    return new Response(o.body, { status: 200, headers: { ...BASE_HEADERS, 'content-type': 'application/json; charset=utf-8', ...(meta.staff ? { 'x-siios-staff': '1' } : {}) } });
}

async function putPackage(request, env, id, now) {
    const fp = request.headers.get('x-fingerprint') || '';
    if (!HEX64.test(fp)) fail(400, 'bad-fingerprint', '缺少內容指紋');
    const len = Number(request.headers.get('content-length') || 0);
    if (len > MAX_ENVELOPE_CHARS + 1024) fail(413, 'too-large', '內容太大（上限 5 MB）');
    const text = await request.text();
    if (text.length > MAX_ENVELOPE_CHARS) fail(413, 'too-large', '內容太大（上限 5 MB）');
    let envelope;
    try { envelope = JSON.parse(text); } catch { fail(400, 'bad-envelope', '不是 SIIOS 資源包的格式'); }
    if (!isEnvelope(envelope)) fail(400, 'bad-envelope', '不是 SIIOS 資源包的格式');
    let meta = await loadSettled(env, id, now);
    if (meta) statusError(meta);
    if ((await readBlocklist(env)).fingerprints.includes(fp)) fail(403, 'content-blocked', '這份內容已被原作者要求撤下，不能上傳');
    const staff = !!(await staffSession(request, env, now)); // 後台登入的人：不用人機驗證、不算每日次數
    if (!staff) await allow(env, request, 'upload', num(env, 'UPLOADS_PER_IP_PER_DAY'), now);
    if (meta) { // 更新：要出示管理碼
        if (!request.headers.get('x-manage-secret')) fail(409, 'exists', '這個金鑰已經上傳過了（要更新請帶管理碼）');
        await requireManage(request, meta);
        if (meta.staff && !staff) await updateMeta(env, id, ({ staff: _, ...m }) => m); // 先拿掉記號再換內容
        await env.BOOKS.put(dataKey(id), text, { httpMetadata: { contentType: 'application/json' } });
        meta = await updateMeta(env, id, ({ staff: _, ...m }) => ({ ...m, updated_at: now, size: text.length, fp, ...(staff ? { staff: true } : {}) }));
        return json({ id, status: meta.status, size: text.length, updated: true });
    }
    const manageHash = request.headers.get('x-manage-hash') || '';
    if (!HEX64.test(manageHash)) fail(400, 'bad-manage-hash', '缺少管理碼的雜湊');
    if (!staff) await checkTurnstile(env, request.headers.get('x-turnstile-token'));
    const created = { id, status: 'active', created_at: now, updated_at: now, size: text.length, manage_hash: manageHash, fp, ...(staff ? { staff: true } : {}) };
    const ok = await env.BOOKS.put(metaKey(id), JSON.stringify(created), { onlyIf: { etagDoesNotMatch: '*' }, httpMetadata: { contentType: 'application/json' } });
    if (!ok) fail(409, 'exists', '這個金鑰已經上傳過了（要更新請帶管理碼）');
    try { await env.BOOKS.put(dataKey(id), text, { httpMetadata: { contentType: 'application/json' } }); }
    catch { await env.BOOKS.delete(metaKey(id)); fail(500, 'storage-failed', '儲存失敗，請再試一次'); }
    return json({ id, status: 'active', size: text.length }, 201);
}

async function deletePackage(request, env, id, now) {
    const meta = await loadSettled(env, id, now);
    if (!meta) fail(404, 'not-found', '找不到');
    if (meta.status === 'removed') fail(410, 'removed', '這個資源已被撤下');
    await requireManage(request, meta);
    if (meta.status === 'held' || meta.status === 'disputed') { // 被主張時刪除＝當作認了：照撤下處理，內容指紋一樣記起來，不能換個金鑰原封不動再傳
        await finalizeRemoval(env, id, 'uploader-delete', now, agreedFingerprints(meta));
        return json({ deleted: true, removed: true });
    }
    await env.BOOKS.delete(dataKey(id));
    await env.BOOKS.delete(metaKey(id));
    return json({ deleted: true });
}

async function manageInfo(request, env, id, now) {
    const meta = await loadSettled(env, id, now);
    if (!meta) fail(404, 'not-found', '找不到');
    await requireManage(request, meta);
    const { manage_hash, fp, ...pub } = meta;
    if (pub.claim) pub.claim = { at: pub.claim.at, removes_at: pub.claim.removes_at, source_url: pub.claim.source_url, note: pub.claim.note };
    return json(pub);
}

async function claim(request, env, id, now) {
    const body = await readJson(request);
    const url = typeof body.source_url === 'string' ? body.source_url.trim() : '';
    let okUrl = false;
    try { okUrl = url.length <= 500 && /^https?:$/.test(new URL(url).protocol); } catch { okUrl = false; }
    if (body.statement !== true) fail(400, 'bad-request', '要勾選「我是原作者」');
    if (!okUrl) fail(400, 'bad-request', '請附上原作的出處網址（http:// 或 https:// 開頭）');
    if (!HEX64.test(body.fingerprint || '')) fail(400, 'bad-request', '缺少內容指紋（請在網頁上用金鑰看過內容再送出）');
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : '';
    await allow(env, request, 'claim', num(env, 'CLAIMS_PER_IP_PER_DAY'), now);
    await checkTurnstile(env, body.turnstile_token);
    const meta = await loadSettled(env, id, now);
    if (!meta) fail(404, 'not-found', '找不到');
    if (meta.status === 'removed') fail(410, 'removed', '這個資源已被撤下');
    if (meta.status !== 'active') fail(409, 'already-claimed', '已經有人提出主張了');
    const removesAt = now + num(env, 'CLAIM_WINDOW_MS');
    const next = await updateMeta(env, id, m => (m.status === 'active' ? { ...m, status: 'held', updated_at: now, claim: { at: now, removes_at: removesAt, source_url: url, note, fp: body.fingerprint } } : null));
    if (!next) fail(409, 'already-claimed', '已經有人提出主張了');
    await env.BOOKS.put(heldKey(id), JSON.stringify({ removes_at: removesAt }));
    return json({ status: 'held', removes_at: removesAt, contact: mailReady(env) });
}

async function objection(request, env, id, now) {
    const body = await readJson(request);
    const meta = await loadSettled(env, id, now);
    if (!meta) fail(404, 'not-found', '找不到');
    if (meta.status === 'removed') fail(410, 'removed', '已經過了異議期限，這個資源已被撤下');
    await requireManage(request, meta);
    if (meta.status !== 'held') fail(409, 'not-held', '現在沒有需要異議的主張');
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 1000) : '';
    const next = await updateMeta(env, id, m => (m.status === 'held' ? { ...m, status: 'disputed', dispute_reason: 'objection', updated_at: now, objection: { at: now, note } } : null));
    if (!next) fail(409, 'not-held', '現在沒有需要異議的主張');
    await env.BOOKS.delete(heldKey(id));
    await notifyOwner(env, `[SIIOS 書庫] 上傳者提出異議：${id}`, `查詢碼：${id}\n原作者主張的出處：${next.claim.source_url}\n原作者備註：${next.claim.note || '（沒有）'}\n上傳者的異議：${note || '（沒有備註）'}\n時間：${iso(now)}\n\n這個包已暫停下載，需要你處理（管理員端點：remove／restore）。`);
    return json({ status: 'disputed' });
}

async function contact(request, env, id, now) {
    const body = await readJson(request);
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message || message.length > 2000) fail(400, 'bad-request', '訊息要寫 1 到 2000 字');
    const replyTo = typeof body.reply_to === 'string' ? body.reply_to.trim() : '';
    if (replyTo && !EMAIL.test(replyTo)) fail(400, 'bad-request', '回信的信箱格式不對（可以不填）');
    if (!mailReady(env)) fail(503, 'contact-not-configured', '聯絡表單還沒有開通');
    await allow(env, request, 'contact', num(env, 'CONTACT_PER_IP_PER_DAY'), now);
    await checkTurnstile(env, body.turnstile_token);
    const meta = await loadSettled(env, id, now);
    if (!meta) fail(404, 'not-found', '找不到');
    const c = meta.claim;
    await sendMail(env, {
        subject: `[SIIOS 書庫] 聯絡：${id}`, replyTo: replyTo || undefined,
        text: `查詢碼：${id}\n目前狀態：${meta.status}${c ? `\n原作者主張的出處：${c.source_url}\n主張時間：${iso(c.at)}\n備註：${c.note || '（沒有）'}` : ''}\n回信的信箱：${replyTo || '（沒有留）'}\n時間：${iso(now)}\n\n${message}`
    });
    return json({ sent: true });
}

// 酒館（SillyTavern）作品的原作者請管理者代為匯入。不綁任何包；要回得了信，所以信箱必填
async function authorContact(request, env, now) {
    const body = await readJson(request);
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const replyTo = typeof body.reply_to === 'string' ? body.reply_to.trim() : '';
    if (!message || message.length > 2000) fail(400, 'bad-request', '訊息要寫 1 到 2000 字');
    if (!EMAIL.test(replyTo)) fail(400, 'bad-request', '請留可以回信的信箱');
    if (!mailReady(env)) fail(503, 'contact-not-configured', '聯絡表單還沒有開通');
    await allow(env, request, 'contact', num(env, 'CONTACT_PER_IP_PER_DAY'), now);
    await checkTurnstile(env, body.turnstile_token);
    await sendMail(env, { subject: '[SIIOS 書庫] 原作者請你代為匯入', replyTo, text: `回信的信箱：${replyTo}\n時間：${iso(now)}\n\n${message}` });
    return json({ sent: true });
}

// ───── 後台登入：一次性登入碼只寄到 CONTACT_EMAIL，沒有地方可以填別的信箱 ─────
const adminHash = async (env, value) => hex(await sha256(enc.encode(`siios-admin:${env.SALT_SECRET}:${value}`)));
const sessionKey = async (env, token) => `admin/session/${await adminHash(env, token)}`;
function loginCode() { // 8 位數字，不偏某些數字
    const n = new Uint32Array(1);
    do crypto.getRandomValues(n); while (n[0] >= 4200000000);
    return String(n[0] % 100000000).padStart(8, '0');
}
// 帶了登入標頭就一定要有效；沒帶＝一般人（回傳 null）
async function staffSession(request, env, now) {
    const token = request.headers.get('x-admin-session');
    if (!token) return null;
    const key = await sessionKey(env, token);
    const o = await env.BOOKS.get(key);
    if (!o || now >= JSON.parse(await o.text()).expires_at) fail(401, 'admin-session', '後台登入過期了，請重新登入');
    return key;
}
async function adminSendCode(request, env, now) {
    const body = await readJson(request);
    if (!mailReady(env)) fail(503, 'contact-not-configured', '還沒有設定收信信箱與寄信服務');
    await allow(env, request, 'admin-code', num(env, 'ADMIN_CODES_PER_IP_PER_DAY'), now);
    await checkTurnstile(env, body.turnstile_token);
    await bump(env, `rl/${Math.floor(now / DAY_MS)}/admin-code/all`, num(env, 'ADMIN_CODES_PER_DAY'));
    const code = loginCode();
    await env.BOOKS.put('admin/code', JSON.stringify({ hash: await adminHash(env, code), expires_at: now + ADMIN_CODE_MS, tries: 0 }));
    await sendMail(env, { subject: '[SIIOS 書庫] 後台登入碼', text: `登入碼：${code}\n10 分鐘內有效，只能用一次。\n如果不是你要登入，不用理會這封信。` });
    return json({ sent: true });
}
async function adminLogin(request, env, now) {
    const body = await readJson(request);
    const code = String(body.code || '').replace(/\s+/g, '');
    await allow(env, request, 'admin-login', num(env, 'ADMIN_LOGINS_PER_IP_PER_DAY'), now);
    const o = await env.BOOKS.get('admin/code');
    const cur = o ? JSON.parse(await o.text()) : null;
    if (!cur || now >= cur.expires_at || cur.tries >= ADMIN_CODE_TRIES) fail(403, 'bad-code', '登入碼過期了，請重新寄一次');
    // 先記一次嘗試再比對：同時送很多個，也只有寫得進去的那一個能比
    if (!await env.BOOKS.put('admin/code', JSON.stringify({ ...cur, tries: cur.tries + 1 }), { onlyIf: { etagMatches: o.etag } })) fail(429, 'busy', '請再試一次');
    if (!safeEqual(await adminHash(env, code), cur.hash)) fail(403, 'bad-code', '登入碼不對');
    await env.BOOKS.delete('admin/code');
    const session = hex(crypto.getRandomValues(new Uint8Array(32)));
    const expires_at = now + ADMIN_SESSION_MS;
    await env.BOOKS.put(await sessionKey(env, session), JSON.stringify({ expires_at }));
    return json({ session, expires_at });
}
async function adminLogout(request, env, now) {
    const key = await staffSession(request, env, now);
    if (key) await env.BOOKS.delete(key);
    return json({ ok: true });
}

async function admin(request, env, id, action, now) {
    requireAdmin(request, env);
    const meta = await readMeta(env, id);
    if (!meta) fail(404, 'not-found', '找不到');
    if (request.method === 'GET') return json(meta);
    if (action === 'remove') {
        const body = await readJson(request);
        // 預設記這個包上傳時宣告的指紋；原作者主張時填的那個只有「兩邊一致」才可信，有爭議時不拿來用。要記別的，管理員自己帶 fingerprint（解密看過內容之後算的）
        const fp = HEX64.test(body.fingerprint || '') ? [body.fingerprint] : [meta.fp];
        const done = await finalizeRemoval(env, id, 'admin', now, fp);
        return json({ status: done?.status || 'removed' });
    }
    if (action === 'restore') {
        if (meta.status === 'removed') fail(409, 'cannot-restore', '已經永久撤下，密文已刪除，不能恢復');
        await updateMeta(env, id, m => { const { claim: _c, objection: _o, dispute_reason: _d, ...rest } = m; return { ...rest, status: 'active', updated_at: now }; });
        await env.BOOKS.delete(heldKey(id));
        return json({ status: 'active' });
    }
    return fail(404, 'not-found', '找不到');
}

// 排程（每天跑一次就夠）：處理到期的主張、清掉兩天前的次數計數。就算排程沒跑，讀取時也會即時處理到期的主張
async function sweep(env, now) {
    let cursor;
    do {
        const page = await env.BOOKS.list({ prefix: 'held/', cursor, limit: 500 });
        for (const o of page.objects) { const id = o.key.slice(5); await loadSettled(env, id, now); }
        cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    cursor = undefined;
    do {
        const page = await env.BOOKS.list({ prefix: 'admin/session/', cursor, limit: 500 });
        for (const o of page.objects) { const s = await env.BOOKS.get(o.key); if (s && now >= JSON.parse(await s.text()).expires_at) await env.BOOKS.delete(o.key); }
        cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
    const today = Math.floor(now / DAY_MS);
    cursor = undefined;
    do {
        const page = await env.BOOKS.list({ prefix: 'rl/', cursor, limit: 500 });
        for (const o of page.objects) if (Number(o.key.split('/')[1]) < today - 1) await env.BOOKS.delete(o.key);
        cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
}

async function route(request, env) {
    const now = Date.now();
    const url = new URL(request.url);
    const path = url.pathname;
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (path === '/api/v1/health') return json({ ok: true });
    if (path === '/api/v1/blocklist' && request.method === 'GET') {
        const list = await readBlocklist(env);
        return json(list, 200, { 'cache-control': 'public, max-age=300' });
    }
    if (request.method === 'POST' && path === '/api/v1/contact') return authorContact(request, env, now);
    if (request.method === 'POST' && path === '/api/v1/admin/code') return adminSendCode(request, env, now);
    if (request.method === 'POST' && path === '/api/v1/admin/login') return adminLogin(request, env, now);
    if (request.method === 'DELETE' && path === '/api/v1/admin/session') return adminLogout(request, env, now);
    let m = path.match(/^\/api\/v1\/packages\/([a-z0-9]{26})(?:\/(manage|claim|objection|contact))?$/);
    if (m) {
        const [, id, sub] = m;
        if (!sub) {
            if (request.method === 'GET') return getPackage(env, id, now);
            if (request.method === 'PUT') return putPackage(request, env, id, now);
            if (request.method === 'DELETE') return deletePackage(request, env, id, now);
        } else if (sub === 'manage' && request.method === 'GET') return manageInfo(request, env, id, now);
        else if (request.method === 'POST') return { claim, objection, contact }[sub](request, env, id, now);
        fail(405, 'method-not-allowed', '不支援這個方法');
    }
    m = path.match(/^\/api\/v1\/admin\/packages\/([a-z0-9]{26})(?:\/(remove|restore))?$/);
    if (m) return admin(request, env, m[1], m[2], now);
    return fail(404, 'not-found', '找不到');
}

const withStore = env => ({ ...env, BOOKS: d1Store(env.DB) }); // DB 是 D1 綁定（wrangler.toml）

export default {
    async fetch(request, env) {
        try { return await route(request, withStore(env)); }
        catch (e) {
            if (e instanceof HttpError) return json({ error: e.code, message: e.message, ...e.extra }, e.status);
            return json({ error: 'server-error', message: '書庫發生了意外，請稍後再試' }, 500); // 不記錄請求內容與 IP
        }
    },
    async scheduled(event, env, ctx) { ctx.waitUntil(sweep(withStore(env), Date.now())); }
};
