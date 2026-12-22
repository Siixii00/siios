import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createNotionPage, getDriveToken, searchDriveFiles, readDriveFile } from '../../js/apps/mcp-market/tool-helpers.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const realFetch = globalThis.fetch;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const text = (body, status = 200) => new Response(body, { status });

// 用一個假的 fetch 記錄所有對外請求；handler(url, init) 回傳 Response
async function withFetch(handler, fn) {
    const calls = [];
    globalThis.fetch = async (url, init = {}) => { calls.push({ url: String(url), init }); return handler(String(url), init); };
    try { return await fn(calls); } finally { globalThis.fetch = realFetch; }
}

// 真的 RSA 金鑰：產生服務帳戶金鑰檔，之後用公開金鑰驗證 Worker 簽出來的 JWT
async function makeServiceAccount() {
    const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
    const der = Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64');
    const pem = '-----BEGIN PRIVATE KEY-----\n' + der.match(/.{1,64}/g).join('\n') + '\n-----END PRIVATE KEY-----\n';
    return { publicKey: pair.publicKey, json: JSON.stringify({ type: 'service_account', client_email: 'bot@siios-test.iam.gserviceaccount.com', private_key: pem }) };
}

// ───── Notion ─────
const notionDb = (props) => ({ object: 'database', properties: props });
const NOTION_ENV = { NOTION_API_KEY: ' secret_abc ', NOTION_DATABASE_ID: 'https://www.notion.so/ws/0123456789abcdef0123456789abcdef?v=1' };

test('Notion：標題欄位叫「名稱」也寫得進去，有多選欄位才寫標籤，內容切成段落區塊', async () => {
    await withFetch((url, init) => url.includes('/databases/') ? json(notionDb({ 名稱: { type: 'title' }, 標籤: { type: 'multi_select' } })) : json({ id: 'p1', url: 'https://notion.so/p1' }), async (calls) => {
        const r = await createNotionPage(NOTION_ENV, { title: '今天的事', content: '第一段\n\n第二段', tags: ['日記'] });
        assert.deepEqual(r, { success: true, pageId: 'p1', url: 'https://notion.so/p1' });
        assert.equal(calls[0].url, 'https://api.notion.com/v1/databases/0123456789abcdef0123456789abcdef'); // 從貼上的整個網址取出 ID
        assert.equal(calls[0].init.headers.Authorization, 'Bearer secret_abc'); // 金鑰前後空白去掉
        const body = JSON.parse(calls[1].init.body);
        assert.equal(body.parent.database_id, '0123456789abcdef0123456789abcdef');
        assert.equal(body.properties['名稱'].title[0].text.content, '今天的事');
        assert.deepEqual(body.properties['標籤'].multi_select, [{ name: '日記' }]);
        assert.equal(body.children.length, 2);
        assert.equal(body.children[1].paragraph.rich_text[0].text.content, '第二段');
    });
});

test('Notion：資料庫沒有多選欄位時不寫標籤並說明；長段落依 2000 字切開', async () => {
    await withFetch((url) => url.includes('/databases/') ? json(notionDb({ Name: { type: 'title' } })) : json({ id: 'p2', url: 'u' }), async (calls) => {
        const r = await createNotionPage(NOTION_ENV, { title: 't', content: 'a'.repeat(4500), tags: ['x'] });
        assert.equal(r.success, true);
        assert.match(r.note, /標籤沒有寫入/);
        const body = JSON.parse(calls[1].init.body);
        assert.equal('Tags' in body.properties, false);
        assert.deepEqual(body.children.map(c => c.paragraph.rich_text[0].text.content.length), [2000, 2000, 500]);
    });
});

test('Notion：沒設定金鑰、金鑰無效、資料庫沒連結給整合，都回傳看得懂的錯誤', async () => {
    assert.match((await createNotionPage({}, { title: 't' })).error, /NOTION_API_KEY/);
    await withFetch(() => json({ code: 'unauthorized', message: 'API token is invalid.' }, 401), async () => {
        assert.match((await createNotionPage(NOTION_ENV, { title: 't' })).error, /金鑰無效/);
    });
    await withFetch(() => json({ code: 'object_not_found', message: 'Could not find database' }, 404), async () => {
        assert.match((await createNotionPage(NOTION_ENV, { title: 't' })).error, /連結.*給你的整合/);
    });
});

// ───── Google Drive ─────
const b64urlToBytes = s => Uint8Array.from(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64'));

test('Drive：用服務帳戶金鑰簽出正確的 JWT（RS256、唯讀範圍、一小時），換到權杖', async () => {
    const sa = await makeServiceAccount();
    await withFetch(() => json({ access_token: 'tok123' }), async (calls) => {
        const token = await getDriveToken({ GOOGLE_SERVICE_ACCOUNT_JSON: sa.json });
        assert.equal(token, 'tok123');
        assert.equal(calls[0].url, 'https://oauth2.googleapis.com/token');
        const form = new URLSearchParams(calls[0].init.body);
        assert.equal(form.get('grant_type'), 'urn:ietf:params:oauth:grant-type:jwt-bearer');
        const [h, p, sig] = form.get('assertion').split('.');
        assert.deepEqual(JSON.parse(Buffer.from(h, 'base64url')), { alg: 'RS256', typ: 'JWT' });
        const claims = JSON.parse(Buffer.from(p, 'base64url'));
        assert.equal(claims.iss, 'bot@siios-test.iam.gserviceaccount.com');
        assert.equal(claims.scope, 'https://www.googleapis.com/auth/drive.readonly');
        assert.equal(claims.exp - claims.iat, 3600);
        assert.equal(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', sa.publicKey, b64urlToBytes(sig), new TextEncoder().encode(h + '.' + p)), true);
    });
});

test('Drive：金鑰貼錯（不是 JSON／少欄位／Google 拒絕）時說明原因', async () => {
    await assert.rejects(getDriveToken({ GOOGLE_SERVICE_ACCOUNT_JSON: 'not json' }), /不是有效的 JSON/);
    await assert.rejects(getDriveToken({ GOOGLE_SERVICE_ACCOUNT_JSON: '{"client_email":"a"}' }), /private_key/);
    const sa = await makeServiceAccount();
    await withFetch(() => json({ error: 'invalid_grant', error_description: 'Invalid JWT Signature.' }, 400), async () => {
        const r = await searchDriveFiles({ GOOGLE_SERVICE_ACCOUNT_JSON: sa.json }, { query: 'x' });
        assert.equal(r.success, false);
        assert.match(r.error, /Google 拒絕了服務帳戶金鑰：Invalid JWT Signature/);
    });
});

test('Drive：搜尋檔名（單引號會跳脫）、數量限制 1～20、找不到時提示要共用給服務帳戶', async () => {
    const sa = await makeServiceAccount();
    const env = { GOOGLE_SERVICE_ACCOUNT_JSON: sa.json };
    await withFetch((url) => url.includes('oauth2') ? json({ access_token: 't' }) : json({ files: [{ id: 'f1', name: "Tom's 日記", mimeType: 'application/vnd.google-apps.document' }] }), async (calls) => {
        const r = await searchDriveFiles(env, { query: "Tom's", limit: 99 });
        assert.equal(r.files[0].id, 'f1');
        const q = new URL(calls[1].url).searchParams;
        assert.equal(q.get('q'), "name contains 'Tom\\'s' and trashed = false");
        assert.equal(q.get('pageSize'), '20');
        assert.equal(calls[1].init.headers.Authorization, 'Bearer t');
    });
    await withFetch((url) => url.includes('oauth2') ? json({ access_token: 't' }) : json({ files: [] }), async () => {
        assert.match((await searchDriveFiles(env, { query: 'zzz' })).note, /共用.*服務帳戶/);
    });
    assert.match((await searchDriveFiles(env, { query: '  ' })).error, /關鍵字/);
});

test('Drive：Google 文件匯出成純文字、試算表匯出 CSV、純文字直接讀、其他類型說明不支援；超過 12000 字截斷', async () => {
    const sa = await makeServiceAccount();
    const env = { GOOGLE_SERVICE_ACCOUNT_JSON: sa.json };
    const meta = { id: 'abcdefghij1', name: '日記', mimeType: 'application/vnd.google-apps.document' };
    const serve = (m, body) => (url) => url.includes('oauth2') ? json({ access_token: 't' }) : url.includes('/export') || url.includes('alt=media') ? text(body) : json(m);
    await withFetch(serve(meta, 'x'.repeat(13000)), async (calls) => {
        const r = await readDriveFile(env, { file_id: 'abcdefghij1' });
        assert.equal(r.success, true);
        assert.equal(r.truncated, true);
        assert.equal(r.content.length, 12000);
        assert.match(calls[2].url, /\/export\?mimeType=text%2Fplain$/);
    });
    await withFetch(serve({ ...meta, mimeType: 'application/vnd.google-apps.spreadsheet' }, 'a,b'), async (calls) => {
        const r = await readDriveFile(env, { file_id: 'abcdefghij1' });
        assert.equal(r.content, 'a,b');
        assert.match(calls[2].url, /mimeType=text%2Fcsv$/);
    });
    await withFetch(serve({ ...meta, mimeType: 'text/markdown' }, '# 標題'), async (calls) => {
        assert.equal((await readDriveFile(env, { file_id: 'abcdefghij1' })).content, '# 標題');
        assert.match(calls[2].url, /alt=media/);
    });
    await withFetch(serve({ ...meta, mimeType: 'image/png' }, ''), async () => {
        assert.match((await readDriveFile(env, { file_id: 'abcdefghij1' })).error, /不支援這種檔案（image\/png）/);
    });
    assert.match((await readDriveFile(env, { file_id: '../x' })).error, /file_id/);
});

// ───── 神秘門產生的 Worker ─────
// code-templates.js 會 import db.js（瀏覽器專用），測試時換成假的
async function loadGenerated(toolIds) {
    const dir = mkdtempSync(join(tmpdir(), 'siios-mcp-'));
    const href = p => JSON.stringify(pathToFileURL(join(root, p)).href);
    let src = readFileSync(join(root, 'js/apps/mcp-market/code-templates.js'), 'utf8')
        .replace("import { initDB } from '../../db.js';", 'const initDB = async () => ({ objectStoreNames: { contains: () => false } });')
        .replace("'./tools-catalog.js'", href('js/apps/mcp-market/tools-catalog.js'))
        .replace("'./ziwei-engine-template.js'", href('js/apps/mcp-market/ziwei-engine-template.js'))
        .replace("'./tool-helpers.js'", href('js/apps/mcp-market/tool-helpers.js'));
    writeFileSync(join(dir, 'code-templates.mjs'), src);
    const mod = await import(pathToFileURL(join(dir, 'code-templates.mjs')).href);
    const files = await mod.generateZipContent(toolIds);
    writeFileSync(join(dir, 'worker.mjs'), files['src/index.js']);
    return { dir, files, worker: (await import(pathToFileURL(join(dir, 'worker.mjs')).href)).default };
}

test('神秘門：勾 Notion＋兩個 Drive 工具，產生的 Worker 有一份（不重複的）輔助函式，列得出三個工具，Notion 真的寫得進去', async () => {
    const { dir, files, worker } = await loadGenerated(['work_notion', 'work_drive_search', 'work_drive_read']);
    try {
        const code = files['src/index.js'];
        assert.equal(code.split('async function getDriveToken').length - 1, 1);
        assert.equal(code.split('async function createNotionPage').length - 1, 1);
        const env = { MCP_API_KEY: 'k', ...NOTION_ENV };
        const call = (path, init = {}) => worker.fetch(new Request('https://w.test' + path, { ...init, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer k' } }), env, {});
        const tools = await (await call('/tools')).json();
        assert.deepEqual(tools.map(t => t.name), ['create_notion_page', 'search_drive_files', 'read_drive_file']);
        await withFetch((url) => url.includes('/databases/') ? json(notionDb({ Name: { type: 'title' } })) : json({ id: 'p9', url: 'u9' }), async () => {
            const res = await call('/tools/call', { method: 'POST', body: JSON.stringify({ name: 'create_notion_page', arguments: { title: '測試' } }) });
            assert.deepEqual((await res.json()).result, { success: true, pageId: 'p9', url: 'u9' });
        });
        assert.match(files['README.md'], /GOOGLE_SERVICE_ACCOUNT_JSON/);
        assert.match(files['README.md'], /NOTION_API_KEY/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('神秘門：只勾 Notion 時不會放進 Drive 的程式，反之亦然', async () => {
    const a = await loadGenerated(['work_notion']);
    const b = await loadGenerated(['work_drive_read']);
    try {
        assert.ok(!a.files['src/index.js'].includes('getDriveToken'));
        assert.ok(!b.files['src/index.js'].includes('createNotionPage'));
    } finally { rmSync(a.dir, { recursive: true, force: true }); rmSync(b.dir, { recursive: true, force: true }); }
});
