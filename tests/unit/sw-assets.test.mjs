import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { listAppAssets } from '../../scripts/update-sw-assets.mjs';

const root = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const sw = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');

test('sw.js 的離線快取清單包含所有 js/、css/ 檔案（新增檔案後請執行 node scripts/update-sw-assets.mjs）', () => {
    const block = /\/\/ <<app-assets[\s\S]*?\/\/ app-assets>>/.exec(sw)?.[0] || '';
    const listed = new Set([...block.matchAll(/'(\/siios\/[^']+)'/g)].map(m => m[1]));
    const missing = listAppAssets(root).filter(f => !listed.has(f));
    assert.deepEqual(missing, []);
});

test('sw.js：所有第三方程式庫、字型、圖示都已自架，不再提到任何外部網站，也沒有 CDN 攔截', () => {
    assert.ok(!sw.includes('CDN_HOSTS'));
    for (const gone of ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdnjs.cloudflare.com', 'cdn.tailwindcss.com', 'idb@8', 'jsdelivr']) assert.ok(!sw.includes(gone), `sw.js 不該再提到 ${gone}`);
});

// ───── 模擬 Service Worker 執行環境，確認安裝與 CDN 快取行為 ─────
function loadSw({ offline = false, names = [] } = {}) {
    const handlers = {};
    const store = new Map();
    const added = [], modes = [], deleted = [];
    // 快取比對：忽略網站來源；ignoreSearch 時也忽略 ?v=… 之類的查詢字串
    const norm = (u, ignoreSearch) => { const s = String(u).replace('http://localhost:8091', ''); return ignoreSearch ? s.replace(/\?.*$/, '') : s; };
    const cache = {
        addAll: async urls => { urls.forEach(u => { added.push(typeof u === 'string' ? u : u.url); modes.push(u.cache); }); },
        add: async req => { added.push(typeof req === 'string' ? req : req.url); modes.push(req.cache); },
        put: async (req, res) => { store.set(typeof req === 'string' ? req : req.url, res); },
        match: async (req, opts) => { const want = norm(typeof req === 'string' ? req : req.url, opts?.ignoreSearch); const key = [...store.keys()].find(k => norm(k, opts?.ignoreSearch) === want); return key === undefined ? undefined : store.get(key); }
    };
    const fetched = [];
    const env = {
        self: { addEventListener: (type, fn) => { handlers[type] = fn; }, skipWaiting: () => {}, clients: { claim: async () => {} } },
        location: { origin: 'http://localhost:8091' },
        caches: { open: async () => cache, keys: async () => names, delete: async n => { deleted.push(n); return true; }, match: async (req, opts) => cache.match(req, opts) },
        fetch: async req => { fetched.push(req.url); if (offline) throw new TypeError('Failed to fetch'); return { ok: true, status: 200, type: 'cors', clone() { return this; } }; },
        Request: class { constructor(url, init) { this.url = url; Object.assign(this, init); } },
        Response: class { constructor(body, init) { this.body = body; Object.assign(this, init); } }, URL, console: { log() {}, error() {} }, Promise
    };
    // eslint-disable-next-line no-new-func
    new Function(...Object.keys(env), sw)(...Object.values(env));
    return { handlers, store, added, modes, fetched, deleted };
}

test('安裝時快取：核心檔案、自架的 idb／Tailwind／字型與全部 App 程式碼，而且一個外部網址都不抓', async () => {
    const { handlers, added, modes } = loadSw();
    let done; handlers.install({ waitUntil: p => { done = p; } });
    await done;
    assert.ok(added.includes('/siios/index.html'));
    assert.ok(modes.length === added.length && modes.every(m => m === 'reload'), '安裝時每個檔案都要繞過瀏覽器的 HTTP 快取（cache: reload），不然新版快取可能放進舊檔');
    for (const f of ['/siios/js/vendor/idb.js', '/siios/js/vendor/three.module.min.js', '/siios/js/vendor/jszip.min.js', '/siios/css/tailwind.css', '/siios/css/fonts.css', '/siios/assets/vendor/fonts/material-symbols-outlined.woff2', '/siios/assets/vendor/fontawesome/css/all.min.css', '/siios/assets/vendor/fontawesome/webfonts/fa-solid-900.woff2'])
        assert.ok(added.includes(f), `安裝時要快取 ${f}`);
    assert.ok(added.includes('/siios/js/apps/farm/index.js'));
    assert.ok(added.includes('/siios/js/core/discord-memory-sync.js'));
    assert.deepEqual(added.filter(u => /^https?:/.test(u)), [], '安裝時不該去抓任何外部網址（第一次安裝完就要能離線）');
});

test('外部網站的請求一律不攔截（three.js、JSZip、字型都已自架，不再有 CDN 快取）', () => {
    const { handlers, fetched } = loadSw();
    const run = url => {
        let p = null;
        handlers.fetch({ request: { url, method: 'GET', mode: 'cors' }, respondWith: x => { p = x; } });
        return p;
    };
    assert.equal(run('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js'), null);
    assert.equal(run('https://example.com/x.js'), null);
    assert.equal(run('https://fonts.gstatic.com/s/x.woff2'), null);
    assert.equal(fetched.length, 0);
});

// ───── 離線啟動（iPhone 主畫面 App 沒網路時要打得開）─────
test('index.html 載入的本地 CSS 都在離線快取清單裡（不看 ?v= 參數）', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const css = [...html.matchAll(/href="(\/siios\/(?:css|assets\/vendor)\/[^"?]+\.css)(?:\?[^"]*)?"/g)].map(m => m[1]);
    assert.ok(css.length >= 5, '應該讀得到 index.html 裡的 CSS 連結');
    const listed = new Set([...sw.matchAll(/'(\/siios\/[^']+)'/g)].map(m => m[1]));
    assert.deepEqual(css.filter(f => !listed.has(f)), []);
});

test('index.html 不連任何外部網站：Tailwind、Google 字型、Font Awesome 都是自己的檔案', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    assert.deepEqual([...html.matchAll(/(?:href|src)="(https?:[^"]+)"/g)].map(m => m[1]), []);
    assert.ok(!/tailwind\.config/.test(html), '設定已搬到 tailwind.config.js');
    assert.match(html, /href="\/siios\/css\/tailwind\.css\?v=/);
    assert.ok(html.indexOf('/css/tailwind.css') > html.indexOf('/css/motion.css'), 'tailwind.css 要放在其他 CSS 後面（和以前 Play CDN 的 <style> 同位置，層疊順序才不變）');
});

test('自架的字型：css/fonts.css 與 Font Awesome 的 CSS 引用的每個字型檔都存在，而且在離線快取清單裡', () => {
    const listed = new Set([...sw.matchAll(/'(\/siios\/[^']+)'/g)].map(m => m[1]));
    for (const [cssPath, dir] of [['css/fonts.css', 'css'], ['assets/vendor/fontawesome/css/all.min.css', 'assets/vendor/fontawesome/css']]) {
        const text = readFileSync(new URL('../../' + cssPath, import.meta.url), 'utf8');
        const woff2 = [...text.matchAll(/url\(([^)]+\.woff2)\)/g)].map(m => m[1].replace(/['"]/g, ''));
        assert.ok(woff2.length >= 4, `${cssPath} 應該讀得到字型檔`);
        for (const rel of new Set(woff2)) {
            const fromRoot = posix.normalize(dir + '/' + rel); // 例如 css/../assets/vendor/fonts/x.woff2 → assets/vendor/fonts/x.woff2
            assert.ok(existsSync(join(root, fromRoot)), `${cssPath} 引用的 ${rel} 不存在`);
            assert.ok(listed.has('/siios/' + fromRoot), `${fromRoot} 不在離線快取清單`);
        }
    }
});

test('建置好的 Tailwind CSS：帶有 tailwind.config.js 的自訂顏色、預設樣式（preflight）與 forms 外掛', () => {
    const css = readFileSync(new URL('../../css/tailwind.css', import.meta.url), 'utf8');
    assert.ok(css.includes('.bg-ios-bg{'), '自訂顏色 ios-bg（body 用的）');
    assert.ok(css.includes('.bg-kakao-yellow{'), '自訂顏色 kakao-yellow');
    assert.ok(css.includes('box-sizing:border-box'), 'preflight');
    assert.ok(css.includes('[type=text]'), 'forms 外掛的基礎樣式');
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

test('css/tailwind.css 是最新的：重新建置的結果要和 repo 裡的一樣（沒裝 node_modules 時略過）', { skip: !existsSync(new URL('../../node_modules/tailwindcss/package.json', import.meta.url)) && '沒有 node_modules（先 npm install）' }, () => {
    const out = join(tmpdir(), `tw-check-${process.pid}.css`);
    execFileSync(process.execPath, [join(root, 'node_modules/tailwindcss/lib/cli.js'), '-c', 'tailwind.config.js', '-i', 'scripts/tailwind-input.css', '-o', out, '--minify'], { cwd: root, stdio: 'pipe' });
    const lf = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n'); // Windows 的 git 可能把換行換成 CRLF，內容一樣就好
    assert.equal(lf(out), lf(join(root, 'css/tailwind.css')), '程式裡用到了新的 Tailwind class？請執行 npm run build:css');
});

test('啟用新版時清掉舊版快取，但不碰訂製版的（my: 開頭，同一個網址共用快取）', async () => {
    const current = /const CACHE_NAME = '([^']+)'/.exec(sw)[1];
    const { handlers, deleted } = loadSw({ names: ['sxios-v1', current, 'my:sxios-v202612281622'] });
    let done; handlers.activate({ waitUntil: p => { done = p; } });
    await done;
    assert.deepEqual(deleted, ['sxios-v1']);
});
