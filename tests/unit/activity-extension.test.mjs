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
test('外掛只要求用得到的權限：網站只有 GitHub 與有偵測器的四個平台，API 權限只有 storage 與 alarms', () => {
    const detected = new Set(manifest.content_scripts.flatMap(c => c.matches));
    for (const h of manifest.host_permissions) assert.ok(h === 'https://api.github.com/*' || detected.has(h), `${h} 沒有偵測器也不是 GitHub，不該要求`);
    assert.deepEqual([...manifest.permissions].sort(), ['alarms', 'storage']);
});

test('外掛程式沒有呼叫 chrome.tabs／chrome.scripting（用了就得先把對應權限加回 manifest）', () => {
    for (const f of [...classic, ...modules]) assert.ok(!/chrome\.(tabs|scripting)\b/.test(read(f)), f);
});
