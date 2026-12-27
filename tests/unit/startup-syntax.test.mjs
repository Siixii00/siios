import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// 啟動一定會載入的模組裡，只要有一行舊版 iOS 看不懂的寫法，整個 App 就是一片白（2026-12-27 實際發生）
const root = new URL('../../', import.meta.url);
const STATIC_IMPORT = /^[ \t]*(?:import|export)\s+(?:[\w*{}\s,$]+?\s+from\s+)?['"](\.[^'"]+)['"]/gm;

function startupModules(url, seen = new Map()) {
    if (seen.has(url.href)) return seen;
    const code = readFileSync(url, 'utf8');
    seen.set(url.href, code);
    for (const m of code.matchAll(STATIC_IMPORT)) startupModules(new URL(m[1].split('?')[0], url), seen);
    return seen;
}

test('啟動就載入的模組不用 iOS 16.4 以前不支援的寫法（regex lookbehind、static 區塊）', () => {
    const modules = startupModules(new URL('js/app.js', root));
    assert.ok(modules.size > 20, '應該走得到啟動的模組');
    const bad = [];
    for (const [href, code] of modules) {
        if (href.includes('/js/vendor/')) continue;
        code.split('\n').forEach((line, i) => {
            if (line.trim().startsWith('//')) return;
            if (/\(\?<[=!]/.test(line) || /^\s*static\s*\{/.test(line)) bad.push(`${fileURLToPath(href)}:${i + 1}`);
        });
    }
    assert.deepEqual(bad, []);
});
