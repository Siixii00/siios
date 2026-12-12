import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRIVACY, TERMS, LEGAL_UPDATED, ISSUES_URL } from '../../js/core/legal-text.js';
import { renderLegalPage } from '../../scripts/build-legal-pages.mjs';

const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const text = doc => doc.sections.map(s => s.h + '\n' + s.blocks.flat().join('\n')).join('\n');

test('privacy.html、terms.html 是最新的（改了 js/core/legal-text.js 後請執行 node scripts/build-legal-pages.mjs）', () => {
    assert.equal(read('privacy.html'), renderLegalPage(PRIVACY, TERMS));
    assert.equal(read('terms.html'), renderLegalPage(TERMS, PRIVACY));
});

test('隱私權政策：講到資料存在哪、每一個會連到外部的服務、怎麼刪除', () => {
    const t = text(PRIVACY);
    for (const must of ['IndexedDB', 'API 金鑰', '出生日期', 'GitHub', 'Google Drive', 'Notion', 'Discord', 'Cloudflare', 'Open-Meteo', 'OpenStreetMap', 'catbox.moe', 'jsDelivr', 'Unsplash', 'Hacker News', '研究參與', '清除所有資料', '13 歲', ISSUES_URL])
        assert.ok(t.includes(must), `隱私權政策應該提到「${must}」`);
    assert.ok(!/analytics|Google Analytics|廣告商/.test(t) || /沒有廣告/.test(t), '不該憑空提到分析工具');
    assert.ok(/沒有廣告或分析追蹤程式/.test(t), '要明講沒有廣告與分析追蹤');
});

test('使用條款：年齡、AI 生成內容、虛擬貨幣、第三方商標、免責', () => {
    const t = text(TERMS);
    for (const must of ['18 歲', '未成年', 'AI', '虛擬', '機率', '商標', '免責', 'MIT', 'assets/vendor/licenses', ISSUES_URL])
        assert.ok(t.includes(must), `使用條款應該提到「${must}」`);
});

test('兩份文件都有最後更新日期與每個區塊都有內容', () => {
    assert.match(LEGAL_UPDATED, /^\d{4}-\d{2}-\d{2}$/);
    for (const doc of [PRIVACY, TERMS]) {
        assert.ok(doc.title && doc.summary && doc.id);
        for (const s of doc.sections) { assert.ok(s.h); assert.ok(s.blocks.length > 0, `${doc.title}「${s.h}」沒有內容`); }
    }
    for (const f of ['privacy.html', 'terms.html']) assert.ok(read(f).includes(`最後更新：${LEGAL_UPDATED}`));
});

test('隱私權政策裡寫的清除路徑，App 裡真的有（設定 → 資料備份與還原 → 清除所有資料）', () => {
    const backup = read('js/apps/settings/backup-settings.js');
    assert.ok(backup.includes("textContent: '清除所有資料'"));
    assert.ok(read('js/apps/settings/index.js').includes("path: '/legal/privacy'") && read('js/apps/settings/index.js').includes("path: '/legal/terms'"));
    assert.ok(read('js/apps/registry.js').includes("import('./legal/index.js')"));
    assert.ok(read('js/app.js').includes('runPendingWipe'));
});
