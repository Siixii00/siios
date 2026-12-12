import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRIVACY, TERMS, DISCLAIMER, LEGAL_UPDATED, ISSUES_URL } from '../../js/core/legal-text.js';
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

test('免責聲明：不追蹤、AI 生成內容、非專業意見、內容自負、依現況提供，而且和程式實際行為一致', () => {
    const t = text(DISCLAIMER);
    for (const must of ['不追蹤', '追蹤程式', 'AI', '虛構', '不是醫療', '不審查', '自己負責', '依現況', '備份'])
        assert.ok(t.includes(must), `免責聲明應該提到「${must}」`);
    assert.equal(DISCLAIMER.sections.length, 5);
    // 「不追蹤」的例外要講清楚：研究參與是選填、預設關閉
    assert.ok(t.includes('研究參與') && t.includes('預設關閉'));
    assert.ok(read('js/core/research.js').includes('enabled: false'), '研究參與預設是關閉的（若改了預設值，免責聲明要一起改）');
});

test('免責聲明顯示在三個地方：第一次開啟（年齡確認畫面）、App 內隱私權政策／使用條款頁頂端、網站上的兩個靜態頁', () => {
    const gate = read('js/core/age-gate.js');
    assert.ok(gate.includes("import { DISCLAIMER } from './legal-text.js'") && gate.includes('${disclaimerHtml()}'));
    assert.ok(gate.includes('id="ag-ok"') && gate.includes('overflow-y:auto'), '按鈕 id 不變、畫面比一屏長時可以捲動');
    assert.ok(read('js/apps/legal/index.js').includes('DISCLAIMER.sections'));
    for (const [file, other, doc] of [['privacy.html', TERMS, PRIVACY], ['terms.html', PRIVACY, TERMS]]) {
        const html = read(file);
        assert.ok(html.includes('<aside class="notice" id="disclaimer">'));
        assert.ok(html.indexOf('id="disclaimer"') < html.indexOf('<h2>' + doc.sections[0].h + '</h2>'), `${file} 的免責聲明要在正文前面`);
        for (const s of DISCLAIMER.sections) assert.ok(html.includes(s.h), `${file} 缺「${s.h}」`);
    }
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
