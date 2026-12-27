import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import vm from 'node:vm';
import { PrivacyFilter } from '../../activity-extension/src/utils/privacy-filter.js';
import { activityTitle, formatActivityContext } from '../../js/core/activity-format.js';

const ROOT = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const EXT = join(ROOT, 'activity-extension');
const read = f => readFileSync(f, 'utf8').replace(/^﻿/, '');
const manifest = JSON.parse(read(join(EXT, 'manifest.json')));
const walk = (dir, ext) => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p, ext) : ext.test(n) ? [p] : []; });
const png = f => { const b = readFileSync(f); assert.equal(b.subarray(1, 4).toString(), 'PNG', f + ' 不是 PNG'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

// ───── 問題 1：manifest 引用的檔案都要存在（缺圖示時 Chrome／Edge 連載入都不給）─────
test('外掛 manifest 引用的每個檔案都存在：圖示、背景 service worker、content script、彈出視窗、設定頁', () => {
    const files = [manifest.background.service_worker, manifest.action.default_popup, manifest.options_page, ...Object.values(manifest.action.default_icon), ...Object.values(manifest.icons), ...manifest.content_scripts.flatMap(c => c.js)];
    for (const f of files) assert.ok(existsSync(join(EXT, f)), `manifest 引用了不存在的檔案：${f}`);
    assert.ok(Object.keys(manifest.icons).length >= 3);
});

test('外掛圖示：16／48／128 三個尺寸，實際像素大小和檔名宣告的一樣', () => {
    for (const [size, f] of Object.entries(manifest.icons)) assert.deepEqual(png(join(EXT, f)), [+size, +size], f);
    for (const [size, f] of Object.entries(manifest.action.default_icon)) assert.deepEqual(png(join(EXT, f)), [+size, +size], f);
});

// ───── 問題 2、3：偵測器原始碼要能解析（多出來的 "+"、壞掉的引號都會讓整個 content script 直接丟 SyntaxError）─────
const classic = [...walk(join(EXT, 'src/detectors'), /\.js$/), ...walk(join(EXT, 'src/popup'), /\.js$/), ...walk(join(EXT, 'src/options'), /\.js$/)];
const modules = [...walk(join(EXT, 'src/utils'), /\.js$/), ...walk(join(EXT, 'src/background'), /\.js$/)];

test('外掛的 content script、彈出視窗與設定頁的 script（一般 script）全都解析得過', () => {
    assert.ok(classic.length >= 6);
    for (const f of classic) assert.doesNotThrow(() => new vm.Script(read(f), { filename: f }), f);
});

test('外掛的背景與共用模組（ES module）全都解析得過', () => {
    assert.ok(modules.length >= 5);
    for (const f of modules) {
        const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: read(f), encoding: 'utf8' });
        assert.equal(r.status, 0, `${f}\n${r.stderr}`);
    }
});

test('外掛的原始碼沒有 diff 殘留：不能有以 "+" 開頭的行（Twitter／Instagram／Facebook 偵測器曾經各有 4 行）', () => {
    for (const f of [...classic, ...modules, ...walk(join(EXT, 'src'), /\.html$/)]) {
        const bad = read(f).split('\n').map((l, i) => [i + 1, l]).filter(([, l]) => /^\+/.test(l));
        assert.deepEqual(bad, [], `${f} 有以 + 開頭的行`);
    }
    // 四個平台的偵測器都真的存在，而且都被 manifest 掛上
    const mounted = manifest.content_scripts.flatMap(c => c.js);
    for (const p of ['twitter', 'instagram', 'facebook', 'youtube']) assert.ok(mounted.includes(`src/detectors/${p}.js`), p);
});

// ───── 問題 4：HTML 的 <script src> 是相對於 HTML 檔所在的資料夾，不是外掛根目錄 ─────
test('彈出視窗與設定頁的 <script src> 從 HTML 檔所在的資料夾算起指得到檔案（以前寫成 src/popup/popup.js，實際會 404，按鈕全是死的）', () => {
    for (const html of [manifest.action.default_popup, manifest.options_page]) {
        const page = join(EXT, html), text = read(page);
        const srcs = [...text.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map(m => m[1]);
        assert.ok(srcs.length >= 1, html + ' 沒有 script');
        for (const s of srcs) assert.ok(existsSync(resolve(dirname(page), s)), `${html} 的 <script src="${s}"> 解析後指不到檔案`);
    }
});

// ───── 問題 5：隱私等級實際送出去的欄位 ─────
const sample = { id: 'ext_1', platform: 'youtube', activity_type: 'watch', content_type: 'video', timestamp: 1234, source: 'extension', title: '深夜咖啡館的爵士樂 1 小時 '.repeat(5), content: '內容片段'.repeat(80), url: 'https://www.youtube.com/watch?v=abcDEF12345', page_title: 'YouTube 測試影片', metadata: { url: 'https://www.youtube.com/watch?v=abcDEF12345', video_id: 'abcDEF12345', duration: 90 } };

test('隱私等級 basic：只有平台、類型、時間與次數；沒有標題、沒有網址', () => {
    const out = JSON.stringify(PrivacyFilter.filter(sample, 'basic'));
    assert.ok(!out.includes('http') && !out.includes('abcDEF12345') && !out.includes('爵士') && !out.includes('內容片段'), out);
    assert.deepEqual(PrivacyFilter.filter(sample, 'basic').metadata, { count: 1 });
});

test('隱私等級 summary：有標題（最多 50 字）、次數與時長；但「摘要」不能帶網址或影片 ID（以前整包 metadata 都送出去）', () => {
    const f = PrivacyFilter.filter(sample, 'summary'), out = JSON.stringify(f);
    assert.ok(f.summary.title.length <= 50 && f.summary.title.includes('爵士') && f.summary.count === 1);
    assert.deepEqual(f.metadata, { duration: 90 });
    assert.ok(!out.includes('http') && !out.includes('abcDEF12345') && !out.includes('YouTube 測試影片') && !out.includes('內容片段'), out);
    assert.deepEqual(PrivacyFilter.filter({ ...sample, metadata: { url: 'https://x.com/a' } }, 'summary').metadata, {}, '沒有時長就是空的');
    assert.deepEqual(PrivacyFilter.filter({ ...sample, metadata: undefined }, 'summary').metadata, {});
});

test('隱私等級 detailed：依設計帶網址與內容片段（標題 100 字、內容 200 字）；沒有指定等級時當 basic', () => {
    const f = PrivacyFilter.filter(sample, 'detailed');
    assert.ok(f.url.includes('youtube.com') && f.title.length <= 100 && f.content.length <= 200);
    assert.deepEqual(PrivacyFilter.filter(sample, undefined), PrivacyFilter.filter(sample, 'basic'));
});

// ───── 問題 7：同步進 PWA 的標題不能被丟掉 ─────
test('activityTitle：標題在 title（詳細／手動記錄）或 summary.title（外掛的「摘要」等級）；都沒有就是空字串', () => {
    assert.equal(activityTitle({ title: 'A', summary: { title: 'B' } }), 'A');
    assert.equal(activityTitle({ summary: { title: 'B', count: 1 } }), 'B');
    assert.equal(activityTitle({ metadata: { count: 1 } }), '');
    assert.equal(activityTitle(null), '');
});

test('外掛「摘要」等級的紀錄經過 PWA 存進資料庫後仍然有標題，角色的活動摘要看得到（模擬 ActivityDB.create 的標題處理）', () => {
    const fromExtension = PrivacyFilter.filter({ ...sample, title: '貓咪鋼琴演奏' }, 'summary');           // 外掛在「摘要」等級送出去的
    const stored = { id: fromExtension.id, platform: fromExtension.platform, activity_type: fromExtension.activity_type, title: activityTitle(fromExtension), timestamp: Date.now() }; // ActivityDB.create 存下來的欄位
    assert.equal(stored.title, '貓咪鋼琴演奏');
    const ctx = formatActivityContext([stored], { level: 'summary' });
    assert.match(ctx, /YouTube：.*「貓咪鋼琴演奏」/);
});

test('db.js 的 ActivityDB.create／update 與同步合併都用 activityTitle（標題不丟；修好之前存進來的沒標題的舊紀錄，下次同步會補回）', () => {
    const db = read(join(ROOT, 'js/db.js')), sync = read(join(ROOT, 'js/core/cross-device/sync-manager.js'));
    assert.ok(db.includes("import { activityTitle } from './core/activity-format.js'"));
    assert.ok(/title: activityTitle\(data\)/.test(db), 'create 要用 activityTitle(data)');
    assert.ok(/title: activityTitle\(merged\)/.test(db), 'update 也要');
    assert.ok(!/title: data\.title \|\| ''/.test(db.slice(db.indexOf('const ActivityDB'), db.indexOf('const ActivityDB') + 2500)), 'ActivityDB 裡不能再有直接丟掉 summary.title 的寫法');
    assert.ok(sync.includes('!existing.title && activityTitle(activity)') && sync.includes('activityTitle(existing)'), '同步要補回舊紀錄的標題');
});

// ───── 只要求用得到的權限（裝的時候 Chrome 會把每一項列成警告：tabs 會寫「讀取瀏覽記錄」，網站權限會寫「讀取並變更這些網站的資料」）─────
test('外掛只要求用得到的權限：網站只有 GitHub 與有偵測器的平台，API 權限只有 storage 與 alarms', () => {
    const detected = new Set(manifest.content_scripts.flatMap(c => c.matches));
    for (const h of manifest.host_permissions) assert.ok(h === 'https://api.github.com/*' || detected.has(h), `${h} 沒有偵測器也不是 GitHub，不該要求`);
    assert.deepEqual([...manifest.permissions].sort(), ['alarms', 'storage']);
});

test('外掛程式沒有呼叫 chrome.tabs／chrome.scripting（用了就得先把對應權限加回 manifest）', () => {
    for (const f of [...classic, ...modules]) assert.ok(!/chrome\.(tabs|scripting)\b/.test(read(f)), f);
});

// ───── 大陸常用網站：B站、微博、小紅書、抖音（2026-12-26）─────
const CN = 'src/detectors/cn-sites.js';
// 把 content script 放進假的網頁環境跑：tick() ＝ 偵測器的下一次定時檢查
function runCn(href, title, { playing = false } = {}) {
    const sent = [], timers = [];
    const page = { href, title };
    const ctx = vm.createContext({
        URL,
        location: { get href() { return page.href; } },
        document: { get title() { return page.title; }, querySelectorAll: () => playing ? [{ paused: false }] : [] },
        chrome: { runtime: { sendMessage: m => { sent.push(JSON.parse(JSON.stringify(m))); return Promise.resolve(); } } },
        setInterval: fn => timers.push(fn)
    });
    vm.runInContext(read(join(EXT, CN)), ctx);
    return { sent, page, tick: (n = 1) => { for (let i = 0; i < n; i++) timers.forEach(fn => fn()); } };
}

test('B站影片頁：記一次「觀看」（標題去掉網站尾巴）；播滿 30 秒再記一次 watch，之後不重複', () => {
    const r = runCn('https://www.bilibili.com/video/BV1xx411c7mD/', '雨天書店_哔哩哔哩_bilibili', { playing: true });
    r.tick();
    assert.equal(r.sent.length, 0, '第一次先等標題換好');
    r.tick();
    assert.equal(r.sent.length, 1);
    assert.equal(r.sent[0].type, 'ACTIVITY_DETECTED');
    assert.deepEqual([r.sent[0].data.platform, r.sent[0].data.activity_type, r.sent[0].data.content_type, r.sent[0].data.title], ['bilibili', 'view', 'video', '雨天書店']);
    r.tick(20);
    assert.deepEqual(r.sent.map(m => m.data.activity_type), ['view', 'watch']);
    assert.equal(r.sent[1].data.metadata.duration, 30);
});

test('四個網站的內容頁都認得；首頁、搜尋、個人頁不記', () => {
    const hit = [
        ['https://www.bilibili.com/bangumi/play/ep123', 'bilibili'],
        ['https://weibo.com/1234567890/PaBcDeFg1', 'weibo'],
        ['https://m.weibo.cn/detail/5012345678901234', 'weibo'],
        ['https://www.xiaohongshu.com/explore/65a1b2c3d4e5f6', 'xiaohongshu'],
        ['https://www.douyin.com/video/7301234567890123456', 'douyin'],
        ['https://www.douyin.com/?modal_id=7301234567890123456', 'douyin']
    ];
    for (const [href, platform] of hit) { const r = runCn(href, '標題'); r.tick(3); assert.deepEqual(r.sent.map(m => m.data.platform), [platform], href); }
    for (const href of ['https://www.bilibili.com/', 'https://search.bilibili.com/all?keyword=a', 'https://weibo.com/u/1234567890', 'https://www.xiaohongshu.com/explore', 'https://www.douyin.com/user/abc']) {
        const r = runCn(href, '首頁'); r.tick(3); assert.equal(r.sent.length, 0, href);
    }
});

test('這些網站換頁不重新載入：網址換了要重新記一次', () => {
    const r = runCn('https://www.xiaohongshu.com/explore/aaa111', '貼文一 - 小红书');
    r.tick(3);
    r.page.href = 'https://www.xiaohongshu.com/explore/bbb222'; r.page.title = '貼文二 - 小红书';
    r.tick(3);
    assert.deepEqual(r.sent.map(m => m.data.title), ['貼文一', '貼文二']);
});

test('新網站有掛進 manifest、設定頁有開關、PWA 認得名稱', () => {
    const cn = manifest.content_scripts.find(c => c.js.includes(CN));
    for (const host of ['www.bilibili.com', 'weibo.com', 'm.weibo.cn', 'www.xiaohongshu.com', 'www.douyin.com']) {
        assert.ok(cn.matches.includes(`https://${host}/*`), host);
        assert.ok(manifest.host_permissions.includes(`https://${host}/*`), host);
    }
    const options = read(join(EXT, 'src/options/options.js')), page = read(join(ROOT, 'js/apps/activity/index.js'));
    for (const id of ['bilibili', 'weibo', 'xiaohongshu', 'douyin']) { assert.ok(options.includes(`id: '${id}'`), id); assert.ok(page.includes(`id: '${id}'`), id); }
    const ctx = formatActivityContext([{ platform: 'xiaohongshu', activity_type: 'view', title: '貓咪', timestamp: Date.now() }], { level: 'summary' });
    assert.match(ctx, /小紅書：/);
});

test('活動頁的類型名稱：擴充功能送的 watch／tweet 顯示成中文，不認得的照原樣', async () => {
    const { activityTypeLabel } = await import('../../js/core/activity-format.js');
    assert.equal(activityTypeLabel('watch'), '觀看');
    assert.equal(activityTypeLabel('tweet'), '發推');
    assert.equal(activityTypeLabel('something_new'), 'something_new');
    assert.match(read(join(ROOT, 'js/apps/activity/index.js')), /\|\| \{ name: activityTypeLabel\(activity\.activity_type\) \}/);
});

// ───── 同一個內容只記一次「觀看」（以前每多一批新元素就多記一筆，次數灌水）─────
// 把偵測器放進假的網頁環境：change(node) ＝ 隔 1.4 秒畫面多了一個元素；wait() ＝ 讓延後的記錄執行
// videos ＝ 頁面上的 video 元素；pass(sec) ＝ 過了幾秒（定時器照各自的間隔執行）
function runDetector(name, href) {
    const sent = [], timers = [], intervals = [], videos = [], elements = {};
    let notify, clock = 0, elapsed = 0;
    const page = { url: new URL(href) };
    const document = { body: {}, title: '', addEventListener() {}, querySelector: s => s === 'video' ? videos[0] || null : elements[s] || null, querySelectorAll: s => s === 'video' ? videos : [] };
    const ctx = vm.createContext({
        URL, URLSearchParams, console: { log() {}, warn() {}, error() {} },
        Node: { ELEMENT_NODE: 1 },
        Date: { now: () => clock },
        MutationObserver: class { constructor(fn) { notify = fn; } observe() {} },
        window: { get location() { return page.url; }, addEventListener() {} },
        document,
        chrome: { runtime: { sendMessage: m => { sent.push(JSON.parse(JSON.stringify(m.data))); return Promise.resolve(); } }, storage: { local: { get: async () => ({}), set: async () => {} } } },
        setInterval: (fn, ms) => intervals.push({ fn, every: ms / 1000 }),
        setTimeout: fn => timers.push(fn),
        clearTimeout: id => { if (id) timers[id - 1] = null; }
    });
    vm.runInContext(read(join(EXT, `src/detectors/${name}.js`)), ctx);
    const el = (selector = '', found = null) => ({ nodeType: 1, matches: () => false, closest: s => selector && s.includes(selector) ? found : null });
    return {
        sent, el, videos, elements, document,
        go: path => { page.url = new URL(path, page.url); },
        change: (node = el(), after = 1400) => { clock += after; notify([{ type: 'childList', addedNodes: [node] }]); },
        wait: () => timers.splice(0).forEach(fn => fn && fn()),
        pass: seconds => { for (let i = 0; i < seconds; i++) { elapsed++; clock += 1000; intervals.forEach(t => elapsed % t.every === 0 && t.fn()); } }
    };
}

// ───── watch 只算真的在播的時間（以前停在影片頁就每 30 秒記一筆，暫停也算）─────
test('YouTube：暫停中不記 watch（以前暫停 10 分鐘記 20 筆）', () => {
    const r = runDetector('youtube', 'https://www.youtube.com/watch?v=AAA');
    r.videos.push({ paused: true });
    r.pass(600);
    assert.equal(r.sent.length, 0);
});

test('YouTube：播放秒數累計滿 30 秒記一次 watch，暫停的時間不算，之後繼續播也不再記', () => {
    const r = runDetector('youtube', 'https://www.youtube.com/watch?v=AAA');
    const video = { paused: false };
    r.videos.push(video);
    r.pass(20);
    video.paused = true; r.pass(600);
    assert.equal(r.sent.length, 0, '只播了不到 30 秒');
    video.paused = false; r.pass(20);
    r.pass(600);
    assert.deepEqual(r.sent.map(a => [a.activity_type, a.metadata.video_id, a.metadata.duration]), [['watch', 'AAA', 30]]);
});

test('YouTube：watch 換影片重新算秒數；離開影片頁（小播放器還在播）不記', () => {
    const r = runDetector('youtube', 'https://www.youtube.com/watch?v=AAA');
    r.videos.push({ paused: false });
    r.pass(20);
    r.go('/watch?v=BBB'); r.pass(25);
    assert.equal(r.sent.length, 0, '前一支的秒數不能帶到下一支');
    r.pass(20);
    r.go('/'); r.pass(600);
    r.go('/watch?v=AAA'); r.pass(60);
    assert.deepEqual(r.sent.map(a => a.metadata.video_id), ['BBB', 'AAA']);
});

test('YouTube：同一支影片畫面一直在變也只記一次「觀看」；換影片才再記，Shorts 一樣', () => {
    const r = runDetector('youtube', 'https://www.youtube.com/watch?v=AAA');
    const seen = () => { r.wait(); return r.sent.map(a => `${a.content_type}:${a.metadata.url.split('youtube.com')[1]}`); };
    r.change(); r.change(); r.change();
    assert.deepEqual(seen(), ['video:/watch?v=AAA']);
    r.change();
    assert.equal(seen().length, 1);
    r.go('/watch?v=BBB'); r.change(); r.change();
    r.go('/watch?v=AAA'); r.change(); seen();
    r.go('/shorts/s1'); r.change(); r.change(); seen();
    r.go('/shorts/s2'); r.change(); r.change();
    // BBB 在延後的記錄執行前就換走了，不算
    assert.deepEqual(seen(), ['video:/watch?v=AAA', 'video:/watch?v=AAA', 'short:/shorts/s1', 'short:/shorts/s2']);
});

test('YouTube：延後記錄前就離開影片頁的不算；之後回來看同一支要記得到', () => {
    const r = runDetector('youtube', 'https://www.youtube.com/watch?v=AAA');
    r.change(); r.go('/'); r.change(); r.wait();
    assert.equal(r.sent.length, 0);
    r.go('/watch?v=AAA'); r.change(); r.wait();
    assert.equal(r.sent.length, 1);
});

test('YouTube：Shorts 的標題用分頁標題（以前抓到 watch 版面的 h1：看完影片再滑 Shorts 會記成那支影片的名字，直接打開是空白）', () => {
    const r = runDetector('youtube', 'https://www.youtube.com/shorts/s1');
    const titleOf = (tab, h1) => {
        r.elements['h1.ytd-watch-metadata yt-formatted-string'] = { textContent: h1 };
        r.document.title = tab;
        r.change(); r.wait();
        return r.sent.at(-1).title;
    };
    assert.equal(titleOf('第一支短片 - YouTube', '之前看過的影片'), '第一支短片');
    r.go('/shorts/s2');
    assert.equal(titleOf('(3) 第二支短片 - YouTube', ''), '第二支短片');
    r.go('/shorts/s3');
    assert.equal(titleOf('YouTube', ''), '', '分頁標題還沒換好時留空，不能記成「YouTube」');
    r.go('/watch?v=AAA');
    assert.equal(titleOf('分頁上的字 - YouTube', '影片頁的標題'), '影片頁的標題', '影片頁照舊');
});

test('YouTube：打開 /shorts 還沒跳到某一支之前不記（以前跳轉慢過 2 秒，同一支會多記一筆）', () => {
    const r = runDetector('youtube', 'https://www.youtube.com/shorts');
    r.change(); r.wait();
    assert.equal(r.sent.length, 0);
    r.go('/shorts/s1'); r.change(); r.wait();
    assert.equal(r.sent.length, 1);
});

test('Twitter／Facebook／Instagram：同一則貼文裡面一直在變也只記一次，新的一則才再記', () => {
    for (const [name, href, selector] of [
        ['twitter', 'https://x.com/home', 'article[data-testid="tweet"]'],
        ['facebook', 'https://www.facebook.com/', '[data-ad-preview="message"]'],
        ['instagram', 'https://www.instagram.com/', 'article[role="presentation"]']
    ]) {
        const r = runDetector(name, href);
        const post = () => ({ querySelector: () => null });
        const first = r.el(selector, post()), second = r.el(selector, post());
        r.change(first); r.change(first); r.change(first);
        assert.equal(r.sent.length, 1, name);
        r.change(second); r.change(first);
        assert.equal(r.sent.length, 2, name);
    }
});

test('Twitter：捲回去時 X 重新長出同一則推文（新元素、同一個連結）不再記；時間軸同一頁只記一次', () => {
    const r = runDetector('twitter', 'https://x.com/home');
    const tweet = () => ({ querySelector: () => ({ getAttribute: () => '/u/status/1' }) });
    r.change(r.el('article[data-testid="tweet"]', tweet()));
    r.change(r.el('article[data-testid="tweet"]', tweet()));
    assert.equal(r.sent.length, 1);
    const column = r.el('[data-testid="primaryColumn"]', {});
    r.change(column); r.change(column);
    r.go('/explore'); r.change(column);
    assert.deepEqual(r.sent.slice(1).map(a => a.content_type), ['timeline', 'timeline']);
});

test('Instagram：Reels 與限動每一個網址只記一次', () => {
    const r = runDetector('instagram', 'https://www.instagram.com/reels/r1/');
    r.change(); r.change();
    r.go('/reels/r2/'); r.change(); r.change();
    r.go('/stories/u/1/');
    const dialog = r.el('[role="dialog"]', {});
    r.change(dialog); r.change(dialog);
    assert.deepEqual(r.sent.map(a => a.content_type), ['reel', 'reel', 'story']);
});

test('同時送來的紀錄全部存得下來（以前各自讀出、改、寫回，互相蓋掉，5 筆只剩 1 筆）', async () => {
    const store = {};
    globalThis.chrome = { storage: { local: {
        get: async k => structuredClone({ [k]: store[k] }),
        set: async o => { Object.assign(store, structuredClone(o)); }
    } } };
    try {
        const { ActivityStorage } = await import('../../activity-extension/src/utils/storage.js');
        await Promise.all([1, 2, 3, 4, 5].map(i => ActivityStorage.addActivity({ title: 't' + i })));
        assert.deepEqual(store.siios_activities.map(a => a.title), ['t1', 't2', 't3', 't4', 't5']);
    } finally {
        delete globalThis.chrome;
    }
});

// ───── 同步只刪掉真的傳上去的紀錄（以前上傳完整包清空，上傳期間新增的沒傳就不見了）─────
const tick = () => new Promise(resolve => setTimeout(resolve, 2));
// 假的 chrome.storage（讀寫要花時間，和真的一樣）＋假的 GitHub Gist；真的跑 ActivitySync.sync()（含加解密）
// onUpload：上傳還沒回來時做的事；onUploaded：回應剛讀完、馬上要改本機紀錄時做的事
// overwrite：模擬別台裝置的 PWA 把 Gist 整包寫成它手上的內容；uploads：外掛寫了 Gist 幾次
async function withSync(run, { remote = [], onUpload, onUploaded } = {}) {
    const { ActivityStorage } = await import('../../activity-extension/src/utils/storage.js');
    const { ActivitySync } = await import('../../activity-extension/src/utils/sync.js');
    const { CloudSync } = await import('../../activity-extension/src/utils/cloud-sync.js');
    const key = Buffer.alloc(32, 7).toString('base64');
    const store = { siios_settings: { enabled: true, github_token: 't', gist_id: 'g', encryption_key: key, privacy_level: 'basic' } };
    let gist = JSON.stringify(await CloudSync.encrypt({ activities: remote }, key));
    const realFetch = globalThis.fetch;
    let uploads = 0;
    globalThis.chrome = { storage: { local: {
        get: async k => { const value = structuredClone(store[k]); await tick(); return { [k]: value }; },
        set: async o => { const copy = structuredClone(o); await tick(); Object.assign(store, copy); }
    } } };
    globalThis.fetch = async (url, options = {}) => {
        if (options.method !== 'PATCH') return { ok: true, json: async () => ({ files: { 'activities.json': { content: gist } } }) };
        await onUpload?.(ActivityStorage, ActivitySync);
        gist = JSON.parse(options.body).files['activities.json'].content;
        uploads++;
        return { ok: true, json: async () => { onUploaded?.(ActivityStorage); return {}; } };
    };
    try {
        await run({
            ActivityStorage, ActivitySync,
            local: () => (store.siios_activities || []).map(a => a.title),
            uploaded: async () => (await CloudSync.decrypt(JSON.parse(gist), key)).activities,
            overwrite: async activities => { gist = JSON.stringify(await CloudSync.encrypt({ activities }, key)); },
            uploads: () => uploads
        });
    } finally {
        delete globalThis.chrome;
        globalThis.fetch = realFetch;
    }
}

test('同步：上傳期間新增的紀錄不能跟著刪掉，下一次同步才送出去', async t => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
    let late = true;
    await withSync(async ({ ActivityStorage, ActivitySync, local, uploaded }) => {
        await ActivityStorage.addActivity({ title: '上傳前 1' });
        await ActivityStorage.addActivity({ title: '上傳前 2' });
        assert.deepEqual(await ActivitySync.sync(), { success: true, synced: 2, total: 2 });
        assert.deepEqual(local(), ['上傳前 1', '上傳前 2', '上傳期間']);
        t.mock.timers.tick(60_000);
        assert.deepEqual(await ActivitySync.sync(), { success: true, synced: 1, total: 3 });
        assert.deepEqual(local(), ['上傳期間']);
        t.mock.timers.tick(60_000);
        await ActivitySync.sync();
        assert.deepEqual(local(), []);
        assert.equal((await uploaded()).length, 3);
    }, { onUpload: async storage => { if (late) { late = false; await storage.addActivity({ title: '上傳期間' }); } } });
});

test('同步：傳完又被別台的 PWA 用舊內容蓋掉，下一次同步要補回去（PWA 開著跨裝置同步會自己寫同一個 Gist）', async () => {
    await withSync(async ({ ActivityStorage, ActivitySync, uploaded, overwrite }) => {
        await ActivityStorage.addActivity({ title: '外掛記的' });
        await ActivitySync.sync();
        await overwrite([{ id: 'pwa_1', timestamp: 1 }]); // PWA 在外掛上傳前下載、上傳後才寫回
        assert.deepEqual(await ActivitySync.sync(), { success: true, synced: 1, total: 2 });
        assert.equal((await uploaded()).length, 2);
    });
});

test('同步：傳出去滿 60 秒、雲端還在才刪本機的；雲端都有就不重寫', async t => {
    t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
    await withSync(async ({ ActivityStorage, ActivitySync, local, uploads }) => {
        await ActivityStorage.addActivity({ title: '一筆' });
        await ActivitySync.sync();
        t.mock.timers.tick(59_000);
        assert.deepEqual(await ActivitySync.sync(), { success: true, synced: 0, total: 1 });
        assert.deepEqual(local(), ['一筆'], '剛傳的先留著：PWA 可能正拿著舊內容要寫回來');
        t.mock.timers.tick(1_000);
        await ActivitySync.sync();
        assert.deepEqual(local(), []);
        assert.equal(uploads(), 1);
    });
});

test('同步：改紀錄和寫紀錄排同一條隊（上傳剛回來的那一刻進來的紀錄，不能和「記下已傳出」互相蓋掉）', async () => {
    let write;
    await withSync(async ({ ActivityStorage, ActivitySync, local }) => {
        await ActivityStorage.addActivity({ title: '上傳前' });
        await ActivitySync.sync();
        await write;
        assert.deepEqual(local(), ['上傳前', '剛回來']);
    }, { onUploaded: storage => { write = storage.addActivity({ title: '剛回來' }); } });
});

test('彈窗的「待同步」只算還沒傳出去的（傳了、還在等確認的不算）', async () => {
    const els = {};
    const el = id => els[id] ||= { textContent: '', classList: { add() {}, remove() {} }, addEventListener() {} };
    let ready;
    const now = Date.now();
    vm.runInContext(read(join(EXT, 'src/popup/popup.js')), vm.createContext({
        document: { getElementById: el, addEventListener: (_, fn) => { ready = fn; } },
        chrome: { storage: { local: { get: async () => ({ siios_activities: [{ timestamp: now, sent_at: now }, { timestamp: now }] }) } } }
    }));
    await ready();
    assert.equal(String(els['pending-count'].textContent), '1');
    assert.equal(String(els['today-count'].textContent), '2');
});

test('同步：被 1000 筆上限擠掉、沒有真的傳上去的紀錄留在本機', async () => {
    const newer = Array.from({ length: 1000 }, (_, i) => ({ id: `pwa_${i}`, timestamp: Date.now() + 3600000 + i }));
    await withSync(async ({ ActivityStorage, ActivitySync, local, uploaded }) => {
        await ActivityStorage.addActivity({ title: '擠不上去' });
        assert.deepEqual(await ActivitySync.sync(), { success: true, synced: 0, total: 1000 });
        assert.ok((await uploaded()).every(a => a.id.startsWith('pwa_')));
        assert.deepEqual(local(), ['擠不上去']);
    }, { remote: newer });
});

test('同步：兩次重疊不能掉紀錄（定時同步傳到一半又按「立即同步」，以前晚到的上傳會蓋掉另一次的）', async () => {
    let second;
    await withSync(async ({ ActivityStorage, ActivitySync, local, uploaded }) => {
        await ActivityStorage.addActivity({ title: '第一次' });
        assert.equal((await ActivitySync.sync()).success, true);
        assert.equal((await second).success, true);
        assert.deepEqual(local(), ['第一次', '第二次']); // 傳了，等確認
        assert.equal((await uploaded()).length, 2);
    }, { onUpload: async (storage, sync) => {
        if (second) return;
        await storage.addActivity({ title: '第二次' });
        second = sync.sync();
        // 第一次的上傳慢一點才到：沒有排隊的話，第二次會在這段時間裡整個跑完
        await new Promise(resolve => setTimeout(resolve, 100));
    } });
});

test('背景存好紀錄一定要回覆偵測器（以前宣告要回覆卻沒回，偵測器當成傳送失敗，每 30 秒重送一次，次數一直長）', async () => {
    const store = { siios_settings: { enabled: true, platforms: { youtube: { enabled: true } } } };
    const listeners = {}, on = name => ({ addListener: fn => { listeners[name] = fn; } });
    globalThis.chrome = {
        runtime: { onInstalled: on('installed'), onStartup: on('startup'), onMessage: on('message') },
        storage: { onChanged: on('changed'), local: {
            get: async k => structuredClone({ [k]: store[k] }),
            set: async o => { Object.assign(store, structuredClone(o)); },
            remove: async keys => { for (const k of keys) delete store[k]; }
        } },
        alarms: { onAlarm: on('alarm'), create() {}, clear() {} },
        action: { setBadgeText() {}, setBadgeBackgroundColor() {} }
    };
    try {
        await import('../../activity-extension/src/background/service-worker.js');
        const send = platform => new Promise((resolve, reject) => {
            const timer = setTimeout(() => reject(new Error('背景沒有回覆')), 500);
            const keep = listeners.message({ type: 'ACTIVITY_DETECTED', data: { platform, activity_type: 'view' } }, {}, reply => { clearTimeout(timer); resolve(reply); });
            assert.equal(keep, true);
        });
        assert.deepEqual(await send('youtube'), { ok: true });
        assert.equal(store.siios_activities.length, 1);
        assert.deepEqual(await send('facebook'), { ok: true }, '沒開的平台不記，但一樣要回覆');
        assert.equal(store.siios_activities.length, 1);

        store.youtube_activity_queue = [{ platform: 'youtube' }];
        await listeners.installed({ reason: 'update' });
        assert.ok(!('youtube_activity_queue' in store), '舊版堆下來的重送佇列要在更新時清掉');
    } finally {
        delete globalThis.chrome;
    }
});

test('YouTube：前一支剛記完 1 秒內就換片，新的那支也要記得到（不能被畫面變化的節流整批略過）', () => {
    const r = runDetector('youtube', 'https://www.youtube.com/watch?v=AAA');
    r.change(); r.wait();
    r.go('/watch?v=BBB'); r.change(r.el(), 300); r.wait();
    assert.deepEqual(r.sent.map(a => a.metadata.url.slice(-5)), ['v=AAA', 'v=BBB']);
});
