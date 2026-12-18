import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRIVACY, TERMS, CREDITS, DISCLAIMER, LEGAL_UPDATED, ISSUES_URL, URL_RE, LICENSES_URL } from '../../js/core/legal-text.js';
import { renderLegalPage } from '../../scripts/build-legal-pages.mjs';

const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const text = doc => doc.sections.map(s => s.h + '\n' + s.blocks.flat().join('\n')).join('\n');

test('privacy.html、terms.html 是最新的（改了 js/core/legal-text.js 後請執行 node scripts/build-legal-pages.mjs）', () => {
    assert.equal(read('privacy.html'), renderLegalPage(PRIVACY, TERMS));
    assert.equal(read('terms.html'), renderLegalPage(TERMS, PRIVACY));
});

test('隱私權政策：講到資料存在哪、每一個會連到外部的服務、怎麼刪除', () => {
    const t = text(PRIVACY);
    for (const must of ['IndexedDB', 'API 金鑰', '出生日期', 'GitHub', 'Google Drive', 'Notion', 'Discord', 'Cloudflare', 'Open-Meteo', 'OpenStreetMap', 'catbox.moe', 'Unsplash', 'Hacker News', '研究參與', '清除所有資料', '13 歲', ISSUES_URL])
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
    for (const doc of [PRIVACY, TERMS, CREDITS]) {
        assert.ok(doc.title && doc.summary && doc.id);
        for (const s of doc.sections) { assert.ok(s.h); assert.ok(s.blocks.length > 0, `${doc.title}「${s.h}」沒有內容`); }
    }
    for (const f of ['privacy.html', 'terms.html', 'credits.html']) assert.ok(read(f).includes(`最後更新：${LEGAL_UPDATED}`));
});

test('credits.html 是最新的；致謝頁沒有免責聲明，隱私權政策與使用條款有', () => {
    assert.equal(read('credits.html'), renderLegalPage(CREDITS, null));
    assert.ok(!read('credits.html').includes('id="disclaimer"'));
    assert.equal(PRIVACY.disclaimer, true); assert.equal(TERMS.disclaimer, true); assert.ok(!CREDITS.disclaimer);
});

test('文字裡的網址：只吃半形網址字元，後面接中文標點不會被吃進連結；每個網址都找得到', () => {
    assert.equal('見 https://a.example/b?c=1&d=2。然後' .match(URL_RE)[0], 'https://a.example/b?c=1&d=2');
    assert.equal('（https://kenney.nl）' .match(URL_RE)[0], 'https://kenney.nl');
    const urls = text(CREDITS).match(URL_RE);
    assert.ok(urls.length >= 10, `致謝頁至少有 10 個連結，實際 ${urls.length}`);
    assert.ok(urls.includes(LICENSES_URL) && urls.includes(ISSUES_URL));
    const html = read('credits.html');
    for (const u of urls) assert.ok(html.includes(`<a href="${u}">`), `credits.html 少了連結 ${u}`);
});

test('致謝與開源授權：列了專案裡實際用到的東西，而且授權檔、版本都和專案裡的一致', () => {
    const t = text(CREDITS);
    for (const must of ['Kenney', 'Roguelike Indoor', 'Tiny Farm', 'CC0', 'Material Symbols', 'Apache', 'Font Awesome', 'CC BY 4.0', 'Inter', 'Be Vietnam Pro', 'Space Grotesk', 'Overpass Mono', 'JetBrains Mono', 'SIL Open Font License', 'idb', 'ISC', 'qrcode-generator', 'DENSO WAVE', 'Tailwind', 'three.js', 'JSZip', 'Open-Meteo', 'OpenStreetMap', 'ODbL', 'Unsplash', 'Hacker News', 'MIT', LICENSES_URL, ISSUES_URL])
        assert.ok(t.includes(must), `致謝頁應該提到「${must}」`);
    // 授權全文真的在 assets/vendor/licenses
    for (const f of ['Inter-OFL', 'Be-Vietnam-Pro-OFL', 'Space-Grotesk-OFL', 'Overpass-Mono-OFL', 'JetBrains-Mono-OFL', 'Material-Symbols-Apache-2.0-LICENSE', 'FontAwesome-Free-LICENSE', 'idb-ISC-LICENSE'])
        assert.ok(read(`assets/vendor/licenses/${f}.txt`).length > 500, `${f}.txt`);
    // 字型的版權人：致謝頁寫的和授權檔裡的一樣
    for (const [f, who] of [['Inter-OFL', 'The Inter Project Authors'], ['Be-Vietnam-Pro-OFL', 'The Be Vietnam Pro Project Authors'], ['Space-Grotesk-OFL', 'The Space Grotesk Project Authors'], ['Overpass-Mono-OFL', 'The Overpass Project Authors'], ['JetBrains-Mono-OFL', 'The JetBrains Mono Project Authors']]) {
        assert.ok(read(`assets/vendor/licenses/${f}.txt`).includes(who) && t.includes(who), `${f}：${who}`);
    }
    // Kenney 兩包都是 CC0；qrcode-generator 檔頭是 MIT
    for (const f of ['assets/farm/Kenney-License.txt', 'assets/stay/Kenney-License.txt']) assert.ok(read(f).includes('Creative Commons Zero'), f);
    assert.ok(/Licensed under the MIT license/.test(read('js/vendor/qrcode-generator.js')) && /DENSO WAVE/.test(read('js/vendor/qrcode-generator.js')));
    // 版本：Font Awesome、idb、Tailwind
    assert.ok(read('assets/vendor/fontawesome/css/all.min.css').includes('Font Awesome Free 6.5.1') && t.includes('Font Awesome Free 6.5.1'));
    assert.ok(read('assets/vendor/README.md').includes('idb 8.0.4') && t.includes('idb 8.0.4'));
    const pkg = JSON.parse(read('package.json')), tw = pkg.devDependencies.tailwindcss;
    assert.ok(t.includes(`Tailwind CSS ${tw}`) && read('css/tailwind.css').includes(`tailwindcss v${tw} | MIT License`));
    // 執行時用到的程式庫（自架）：版本與致謝頁一致
    assert.ok(read('js/vendor/three.module.min.js').includes('const t="160"') && t.includes('three.js 0.160.0'));
    assert.ok(read('js/vendor/jszip.min.js').includes('JSZip v3.10.2') && t.includes('JSZip 3.10.2'));
    assert.ok(read('js/core/real-world-context.js').includes('open-meteo.com') && read('js/apps/chats/chat-extras.js').includes('nominatim.openstreetmap.org'));
});

test('設定頁有「致謝與開源授權」入口，App 裡有 /legal/credits 路由', () => {
    assert.ok(read('js/apps/settings/index.js').includes("path: '/legal/credits'"));
    assert.ok(read('js/apps/legal/index.js').includes("path: '/legal/credits'") && read('js/apps/legal/index.js').includes('fillText'));
});

test('隱私權政策裡寫的清除路徑，App 裡真的有（設定 → 資料備份與還原 → 清除所有資料）', () => {
    const backup = read('js/apps/settings/backup-settings.js');
    assert.ok(backup.includes("textContent: '清除所有資料'"));
    assert.ok(read('js/apps/settings/index.js').includes("path: '/legal/privacy'") && read('js/apps/settings/index.js').includes("path: '/legal/terms'"));
    assert.ok(read('js/apps/registry.js').includes("import('./legal/index.js')"));
    assert.ok(read('js/app.js').includes('runPendingWipe'));
});
