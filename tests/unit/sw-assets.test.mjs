import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listAppAssets } from '../../scripts/update-sw-assets.mjs';

const root = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const sw = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');

test('sw.js 的離線快取清單包含所有 js/、css/ 檔案（新增檔案後請執行 node scripts/update-sw-assets.mjs）', () => {
    const block = /\/\/ <<app-assets[\s\S]*?\/\/ app-assets>>/.exec(sw)?.[0] || '';
    const listed = new Set([...block.matchAll(/'(\/siios\/[^']+)'/g)].map(m => m[1]));
    const missing = listAppAssets(root).filter(f => !listed.has(f));
    assert.deepEqual(missing, []);
});

test('sw.js：外部 CDN 會被快取（idb 函式庫、圖示字型）', () => {
    assert.match(sw, /cdn\.jsdelivr\.net/);
    assert.match(sw, /fonts\.gstatic\.com/);
    assert.match(sw, /idb@8/);
});

// ───── 模擬 Service Worker 執行環境，確認安裝與 CDN 快取行為 ─────
function loadSw({ offline = false } = {}) {
    const handlers = {};
    const store = new Map();
    const added = [];
    // 快取比對：忽略網站來源；ignoreSearch 時也忽略 ?v=… 之類的查詢字串
    const norm = (u, ignoreSearch) => { const s = String(u).replace('http://localhost:8091', ''); return ignoreSearch ? s.replace(/\?.*$/, '') : s; };
    const cache = {
        addAll: async urls => { urls.forEach(u => added.push(String(u))); },
        add: async req => { added.push(typeof req === 'string' ? req : req.url); },
        put: async (req, res) => { store.set(typeof req === 'string' ? req : req.url, res); },
        match: async (req, opts) => { const want = norm(typeof req === 'string' ? req : req.url, opts?.ignoreSearch); const key = [...store.keys()].find(k => norm(k, opts?.ignoreSearch) === want); return key === undefined ? undefined : store.get(key); }
    };
    const fetched = [];
    const env = {
        self: { addEventListener: (type, fn) => { handlers[type] = fn; }, skipWaiting: () => {}, clients: { claim: async () => {} } },
        location: { origin: 'http://localhost:8091' },
        caches: { open: async () => cache, keys: async () => [], delete: async () => true, match: async (req, opts) => cache.match(req, opts) },
        fetch: async req => { fetched.push(req.url); if (offline) throw new TypeError('Failed to fetch'); return { ok: true, status: 200, type: 'cors', clone() { return this; } }; },
        Request: class { constructor(url, init) { this.url = url; Object.assign(this, init); } },
        Response: class { constructor(body, init) { this.body = body; Object.assign(this, init); } }, URL, console: { log() {}, error() {} }, Promise
    };
    // eslint-disable-next-line no-new-func
    new Function(...Object.keys(env), sw)(...Object.values(env));
    return { handlers, store, added, fetched };
}

test('安裝時快取：核心檔案、CDN（idb、圖示字型）與全部 App 程式碼', async () => {
    const { handlers, added } = loadSw();
    let done; handlers.install({ waitUntil: p => { done = p; } });
    await done;
    assert.ok(added.includes('/siios/index.html'));
    assert.ok(added.includes('https://cdn.jsdelivr.net/npm/idb@8/+esm'));
    assert.ok(added.some(u => u.includes('Material+Symbols+Outlined')));
    assert.ok(added.includes('/siios/js/apps/farm/index.js'));
    assert.ok(added.includes('/siios/js/core/discord-memory-sync.js'));
});

test('外部 CDN 請求：快取優先，沒有才上網並存起來；其他網站不攔截', async () => {
    const { handlers, store, fetched } = loadSw();
    const run = url => {
        let p = null;
        handlers.fetch({ request: { url, method: 'GET', mode: 'cors' }, respondWith: x => { p = x; } });
        return p;
    };
    const first = run('https://fonts.gstatic.com/s/materialsymbols/v1/font.woff2');
    assert.ok(first, '應該攔截 CDN 請求');
    await first;
    assert.equal(fetched.length, 1);
    await new Promise(r => setTimeout(r, 0));
    assert.ok(store.has('https://fonts.gstatic.com/s/materialsymbols/v1/font.woff2'));
    await run('https://fonts.gstatic.com/s/materialsymbols/v1/font.woff2'); // 第二次走快取
    assert.equal(fetched.length, 1);
    assert.equal(run('https://example.com/x.js'), null, '非白名單的外部網站不攔截');
});

// ───── 離線啟動（iPhone 主畫面 App 沒網路時要打得開）─────
test('index.html 載入的本地 CSS 都在離線快取清單裡（不看 ?v= 參數）', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const css = [...html.matchAll(/href="(\/siios\/css\/[^"?]+\.css)(?:\?[^"]*)?"/g)].map(m => m[1]);
    assert.ok(css.length >= 5, '應該讀得到 index.html 裡的 CSS 連結');
    const listed = new Set([...sw.matchAll(/'(\/siios\/[^']+)'/g)].map(m => m[1]));
    assert.deepEqual(css.filter(f => !listed.has(f)), []);
});

test('Tailwind CDN 也會被快取（index.html 用它，離線時沒有它版面會亂掉）', async () => {
    assert.match(sw, /'cdn\.tailwindcss\.com'/);
    const { handlers, added } = loadSw();
    let done; handlers.install({ waitUntil: p => { done = p; } });
    await done;
    assert.ok(added.some(u => u.startsWith('https://cdn.tailwindcss.com/')));
});

test('離線：帶版本參數的子資源（js/app.js?v=…）用不帶參數的快取補上；真的沒有快取才回 503', async () => {
    const { handlers, store } = loadSw({ offline: true });
    store.set('/siios/js/app.js', { status: 200, body: 'cached app' });
    const run = (path, destination = 'script') => { let p = null; handlers.fetch({ request: { url: 'http://localhost:8091' + path, method: 'GET', mode: 'cors', destination }, respondWith: x => { p = x; } }); return p; };
    assert.equal((await run('/siios/js/app.js?v=202608111134')).body, 'cached app');
    assert.equal((await run('/siios/js/not-cached.js?v=1')).status, 503);
    store.set('/siios/index.html', { status: 200, body: 'shell' });
    assert.equal((await run('/siios/some/page', 'document')).body, 'shell', '文件類型找不到時回 index.html');
});

test('index.html 的 Google 字型 CSS 都在預先快取清單裡（離線第一次載入才不會缺字型 CSS）', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const urls = [...html.matchAll(/href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)"/g)].map(m => m[1]);
    assert.ok(urls.length >= 6, '應該讀得到 index.html 裡的字型連結');
    assert.deepEqual(urls.filter(u => !sw.includes(`'${u}'`)), []);
});
