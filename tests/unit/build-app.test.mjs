// 打包成手機 App 的腳本：版本開關有沒有寫進去、網頁版有沒有維持原樣
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildWww } from '../../scripts/build-app.mjs';
import { EDITION, STORE_REMOVED } from '../../js/core/edition.js';

const root = new URL('../../', import.meta.url);

test('網頁版（原始碼）是完整版', () => {
    assert.equal(EDITION, 'web');
});

test('上架版拿掉的是 18 歲以上的功能和抽卡模擬', () => {
    assert.deepEqual(STORE_REMOVED, ['pub', 'ao3', 'lofter', 'dating', 'gacha']);
});

for (const edition of ['store', 'web']) {
    test(`打包 ${edition} 版`, () => {
        const out = mkdtempSync(join(tmpdir(), 'siios-www-'));
        try {
            buildWww({ edition, out });
            const read = p => readFileSync(join(out, p), 'utf8');
            assert.match(read('siios/js/core/edition.js'), new RegExp(`export const EDITION = '${edition}';`));
            assert.match(read('index.html'), /location\.replace\('\/siios\/index\.html'\)/);
            const html = read('siios/index.html');
            assert.ok(html.indexOf('native-bridge.js') > -1 && html.indexOf('native-bridge.js') < html.indexOf('/siios/js/app.js'), '橋接要在 app.js 之前');
            assert.ok(existsSync(join(out, 'siios/js/native-bridge.js')));
            assert.ok(existsSync(join(out, 'siios/js/app.js')));
            assert.ok(existsSync(join(out, 'siios/css/tailwind.css')));
            assert.ok(!existsSync(join(out, 'siios/sw.js')), 'App 內的檔案本來就在手機裡，不需要 service worker');
            assert.ok(!existsSync(join(out, 'siios/node_modules')) && !existsSync(join(out, 'siios/tests')) && !existsSync(join(out, 'siios/push-worker')));
        } finally {
            rmSync(out, { recursive: true, force: true });
        }
        assert.match(readFileSync(new URL('js/core/edition.js', root), 'utf8'), /export const EDITION = 'web';/, '打包不能改到原始碼');
    });
}
