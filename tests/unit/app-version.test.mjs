import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP_VERSION } from '../../js/core/app-version.js';

const src = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');

test('版本號：格式正確，設定頁與備份檔都讀同一個常數、沒有寫死', () => {
    assert.match(APP_VERSION, /^\d+\.\d+\.\d+$/);
    for (const f of ['js/apps/settings/index.js', 'js/core/backup-manager.js']) {
        const s = src(f);
        assert.ok(s.includes('app-version.js'), f + ' 沒有引用 app-version.js');
        assert.ok(!/v1\.0\.0|appVersion: '/.test(s), f + ' 還寫死著版本號');
    }
});

test('自動更新：切回前景時檢查、安裝時繞過瀏覽器快取、打字時不重新載入', () => {
    const app = src('js/app.js'), sw = src('sw.js');
    assert.ok(app.includes("visibilitychange") && app.includes('checkUpdate()'), '切回前景要檢查更新');
    assert.ok(/reloadWhenSafe/.test(app) && /isContentEditable/.test(app), '正在打字時先不重新載入');
    assert.ok(sw.includes("{ cache: 'reload' }") && sw.includes('STATIC_ASSETS.map(fresh)') && sw.includes('APP_ASSETS.map((u) => cache.add(fresh(u)))'), '安裝時預快取要繞過 HTTP 快取');
});
