// three.js 與 JSZip 自架（原本用到時才從 jsDelivr 下載）：程式裡不能再從外部網站載入程式碼，
// 自架的檔案要在、版本與授權文字要和說明一致、而且要放進離線快取清單。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const root = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const read = p => readFileSync(join(root, p), 'utf8');
const THREE = 'js/vendor/three.module.min.js';
const JSZIP = 'js/vendor/jszip.min.js';

test('自架的 three.js 0.160.0 與 JSZip 3.10.2 都在，檔頭有版本與授權', () => {
    const three = read(THREE);
    // Windows 取出時 Git 會把換行轉成 CRLF（網站上與 npm 原檔都是 LF），所以先統一再比
    assert.ok(three.replace(/\r\n/g, '\n').startsWith('/**\n * @license\n * Copyright 2010-2023 Three.js Authors\n * SPDX-License-Identifier: MIT'));
    assert.ok(/const t="160",/.test(three), 'three.js 的 REVISION 應該是 160');
    assert.ok(!/^\s*import[\s{]/m.test(three) && !/import\(/.test(three), 'three.js 應該是自給自足的單一檔案，不再去載入別的模組');
    const jszip = read(JSZIP);
    assert.ok(jszip.includes('JSZip v3.10.2') && jszip.includes('Dual licenced under the MIT license or GPLv3'));
});

test('自架的 JSZip 真的能打包、再讀回來（跟 MCP 市集下載用的是同一份檔案）', async () => {
    const JSZip = createRequire(import.meta.url)(join(root, JSZIP));
    const zip = new JSZip();
    zip.file('wrangler.toml', 'name = "x"\n');
    zip.file('src/index.js', 'export default {};\n');
    const buf = await zip.generateAsync({ type: 'nodebuffer' });
    const back = await JSZip.loadAsync(buf);
    assert.deepEqual(Object.keys(back.files).sort(), ['src/', 'src/index.js', 'wrangler.toml']);
    assert.equal(await back.file('src/index.js').async('string'), 'export default {};\n');
});

test('程式碼不再從外部網站載入（js/ 底下沒有 import("https://…") 或 from "https://…"）', () => {
    const hits = [];
    const walk = dir => {
        for (const name of readdirSync(join(root, dir))) {
            const rel = `${dir}/${name}`;
            if (statSync(join(root, rel)).isDirectory()) walk(rel);
            else if (/\.m?js$/.test(name)) {
                const s = read(rel);
                if (/\bimport\s*\(\s*['"`]https?:/.test(s) || /^\s*(import|export)\b[^\n]*\bfrom\s+['"]https?:/m.test(s) || /\bimportScripts\s*\(\s*['"`]https?:/.test(s)) hits.push(rel);
            }
        }
    };
    walk('js');
    assert.deepEqual(hits, []);
    for (const f of ['js/apps/dating/three-stage.js', 'js/apps/mcp-market/index.js', 'sw.js']) assert.ok(!/jsdelivr/i.test(read(f)), `${f} 不該再提到 jsdelivr`);
});

test('three.js 與 JSZip 從自己的網站載入，而且在離線快取清單裡', () => {
    assert.ok(read('js/apps/dating/three-stage.js').includes("../../vendor/three.module.min.js"));
    assert.ok(read('js/apps/mcp-market/index.js').includes("../../vendor/jszip.min.js"));
    const sw = read('sw.js');
    for (const f of ['/siios/' + THREE, '/siios/' + JSZIP]) assert.ok(sw.includes(`'${f}'`), `離線快取清單要有 ${f}`);
});

test('授權與來源：授權文字放在 assets/vendor/licenses，說明與致謝頁的版本一致', () => {
    assert.ok(/The MIT License[\s\S]*three\.js authors/i.test(read('assets/vendor/licenses/three.js-MIT-LICENSE.txt')));
    assert.ok(/dual licensed[\s\S]*MIT license \*or\* the GPLv3/i.test(read('assets/vendor/licenses/JSZip-LICENSE.markdown')));
    const readme = read('assets/vendor/README.md');
    assert.ok(readme.includes('three.js 0.160.0') && readme.includes('JSZip 3.10.2'));
    assert.ok(!/仍從網路載入|還從.*jsDelivr/.test(readme), 'assets/vendor/README.md 不該再說還有程式庫從網路載入');
    const legal = read('js/core/legal-text.js');
    assert.ok(legal.includes('three.js 0.160.0') && legal.includes('JSZip 3.10.2'));
    assert.ok(!/jsDelivr/i.test(legal), '隱私權政策與致謝頁不該再提到 jsDelivr（已經不連線了）');
    for (const f of ['credits.html', 'legal-site/public/index.html', 'legal-site/public/legal-sc.html']) assert.ok(!/jsDelivr/i.test(read(f)), `${f} 要重新產生（node scripts/build-legal-pages.mjs）`);
    assert.ok(existsSync(join(root, 'assets/vendor/licenses/three.js-MIT-LICENSE.txt')));
});

test('簡體轉換用的 opencc-js：檔案、授權文字、致謝頁都在', () => {
    assert.ok(existsSync(join(root, 'js/vendor/opencc-t2cn.js')));
    assert.ok(/MIT License[\s\S]*nk2028/.test(read('assets/vendor/licenses/opencc-js-MIT-LICENSE.txt')));
    assert.ok(/Apache License/.test(read('assets/vendor/licenses/opencc-data-Apache-2.0.md')));
    assert.ok(read('credits.html').includes('opencc-js 1.4.2'));
});
