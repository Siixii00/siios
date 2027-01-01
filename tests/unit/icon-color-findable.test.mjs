import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 使用者回報「外觀裡沒有可以改圖示顏色的地方」：功能有，但看不出來
const read = p => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');

test('外觀：圖示那一區的標題寫得出「顏色」，說明在圖示格子上面（不用捲過去才看到）', () => {
    const src = read('js/apps/appearance/index.js');
    const heading = src.indexOf('App 圖示和顏色</h2>');
    const hint = src.indexOf('點一個 App 換圖示、底色和圖示顏色。');
    const grid = src.indexOf('class="ap-icons');
    assert.ok(heading > 0 && hint > heading && grid > hint, `標題 ${heading}、說明 ${hint}、格子 ${grid}`);
});

test('換圖示面板：「套到全部 App」緊接在兩排顏色下面，不是埋在一大片圖案底下', () => {
    const src = read('js/core/app-icon-editor.js');
    assert.match(src, /'圖示顏色' \}\), inks,\s*all,/);
});

test('新標題有各語言翻譯', () => {
    for (const lang of ['en', 'ja', 'ko', 'vi']) assert.match(read(`js/i18n/${lang}/settings.js`), /['"]App 圖示和顏色['"]\s*:/, lang);
});
