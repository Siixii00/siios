import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { CREDITS, DISCLAIMER, FIRST_RUN_NOTICE, LEGAL_UPDATED, ISSUES_URL, SITE_URL, REPO_URL, LEGAL_SITE_URL, URL_RE, LICENSES_URL } from '../../js/core/legal-text.js';
import { LEGAL } from '../../legal-site/text-tc.mjs';
import { LEGAL_SC, DISCLAIMER_SC } from '../../legal-site/text-sc.mjs';
import { LEGAL_JA, DISCLAIMER_JA } from '../../legal-site/text-ja.mjs';
import { LEGAL_EN, DISCLAIMER_EN } from '../../legal-site/text-en.mjs';
import { LEGAL_KO, DISCLAIMER_KO } from '../../legal-site/text-ko.mjs';
import { LEGAL_VI, DISCLAIMER_VI } from '../../legal-site/text-vi.mjs';
import { LEGAL_TH, DISCLAIMER_TH } from '../../legal-site/text-th.mjs';
import { legalSitePages, appSitePages } from '../../scripts/build-legal-pages.mjs';

const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const site = f => read('legal-site/public/' + f); // 獨立網站（Cloudflare Pages）的頁面：index.html＝繁體、legal-sc.html＝簡體
const text = doc => doc.sections.map(s => (s.part || '') + '\n' + s.h + '\n' + s.blocks.flat().join('\n') + '\n' + (s.law || []).join('\n')).join('\n');
const LAW_URL = pcode => 'https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=' + pcode;

test('網站上的頁面是最新的（改了文字後請執行 node scripts/build-legal-pages.mjs）', () => {
    for (const [name, html] of Object.entries(legalSitePages())) assert.equal(site(name), html, 'legal-site/public/' + name);
    for (const [name, html] of Object.entries(appSitePages())) assert.equal(read(name), html, name);
});

test('繁體與簡體是兩份分開的文件：各自一個檔案（在 legal-site/，不在 App 裡），節數、部分、段落與清單的數量一致', () => {
    assert.equal(LEGAL.sections.length, LEGAL_SC.sections.length);
    LEGAL.sections.forEach((s, i) => {
        const t = LEGAL_SC.sections[i];
        assert.equal(!!s.part, !!t.part, `第 ${i + 1} 節（${s.h}）繁簡的「部分」要一致`);
        assert.equal(s.partId, t.partId); assert.equal(s.id, t.id);
        assert.equal(s.blocks.length, t.blocks.length, `「${s.h}」的段落數`);
        s.blocks.forEach((b, j) => {
            assert.equal(Array.isArray(b), Array.isArray(t.blocks[j]), `「${s.h}」第 ${j + 1} 段繁簡的格式（段落／清單）`);
            if (Array.isArray(b)) assert.equal(b.length, t.blocks[j].length, `「${s.h}」清單的項目數`);
        });
    });
    assert.equal(DISCLAIMER_SC.sections.length, DISCLAIMER.sections.length);
    assert.ok(site('index.html').includes('<html lang="zh-Hant">') && site('legal-sc.html').includes('<html lang="zh-Hans">'));
});

test('使用條款、隱私權政策與免責聲明不在 App 與 GitHub Pages 裡：App 只剩致謝頁，設定入口開啟 Cloudflare 的獨立網站', () => {
    const app = read('js/apps/legal/index.js');
    assert.ok(app.includes("path: '/legal/credits'") && !app.includes("path: '/legal'") && !app.includes("path: '/legal/sc'") && !app.includes('LEGAL_SC'));
    for (const f of ['js/core/legal-text-sc.js', 'legal.html', 'legal-sc.html', 'scripts/build-legal-mirror.mjs']) assert.ok(!existsSync(new URL('../../' + f, import.meta.url)), f + ' 已經搬到 legal-site/');
    const core = read('js/core/legal-text.js');
    assert.ok(!/export const (LEGAL|LEGAL_SC)\b/.test(core) && core.includes("export const LEGAL_SITE_URL = 'https://siios-disclaimer.pages.dev/'"));
    const settings = read('js/apps/settings/index.js');
    assert.ok(settings.includes("action: () => window.open(LEGAL_SITE_URL, '_blank', 'noopener,noreferrer')") && settings.includes("window.open(LEGAL_SITE_URL + 'legal-sc', '_blank', 'noopener,noreferrer')"));
    assert.ok(!settings.includes("path: '/legal'") && !settings.includes("path: '/legal/sc'") && settings.includes("path: '/legal/credits'"));
    assert.ok(!read('js/apps/help/help-data.js').includes("path: '/legal'"));
    for (const f of ['credits.html', 'privacy.html', 'terms.html', 'disclaimer.html']) assert.ok(!read(f).includes('<h2 id="overview">'), f + ' 不該放使用條款本文');
});

test('不寫「中華民國」，也不寫開發者的所在地：準據法是「你所在地的法律」，列出的法規只供參考', () => {
    const pages = [text(LEGAL), text(LEGAL_SC), text(DISCLAIMER), text(CREDITS), site('index.html'), site('legal-sc.html'), read('credits.html'), read('README.md'), read('js/apps/community/index.js')].join('\n');
    assert.ok(!/中華民國|中华民国|開發者位於|开发者位于|位於台灣|位于台湾|台灣以外|台湾以外/.test(pages), '文件裡不該出現中華民國與開發者所在地');
    const tc = LEGAL.sections.find(s => s.id === 'general' || s.partId === 'general').blocks.join('\n'), sc = LEGAL_SC.sections.find(s => s.partId === 'general').blocks.join('\n');
    assert.ok(tc.includes('這份文件以你所在地的法律為準') && tc.includes('只是參考') && tc.includes('台灣地區'));
    assert.ok(sc.includes('这份文件以你所在地的法律为准') && sc.includes('只是参考') && sc.includes('中国的法规'));
    assert.ok(!/台灣|台湾/.test(text(LEGAL_SC)), '簡體版不提台灣');
    assert.ok(!/中國大陸|中国大陆/.test(text(LEGAL)), '繁體版不提中國大陸');
});

test('簡體版沒有繁體字、繁體版沒有簡體字（網頁上另一種語言的連結文字不算）', () => {
    const TRAD = /[體務隱設備護訊聽錢現會經與這個為們來時開關錄對說實際還從應該並讓嗎證顯機據]/g;
    const SIMP = /[体务隐设护讯听钱现经这个为们开关录说实际还从应该并让吗证显机据]/g;
    const sc = text(LEGAL_SC) + text(DISCLAIMER_SC) + LEGAL_SC.title + LEGAL_SC.summary + DISCLAIMER_SC.title;
    assert.equal(sc.match(TRAD), null, `簡體文字裡有繁體字：${sc.match(TRAD)}`);
    const tc = text(LEGAL) + text(DISCLAIMER) + LEGAL.title + LEGAL.summary + DISCLAIMER.title;
    assert.equal(tc.match(SIMP), null, `繁體文字裡有簡體字：${tc.match(SIMP)}`);
    const body = h => h.replace(/<nav>[\s\S]*?<\/nav>/, '').replace(/<link rel="alternate"[^>]*>/, '');
    assert.equal(body(site('legal-sc.html')).match(TRAD), null);
    assert.equal(body(site('index.html')).match(SIMP), null);
});

test('繁體只列台灣的法規、簡體只列中國大陸的法規；每條引用的法規都在最後的「引用的法規」裡', () => {
    const tc = text(LEGAL), sc = text(LEGAL_SC);
    const TW = ['個人資料保護法', '民法', '著作權法', '刑法', '電子支付機構管理條例', '銀行法', '兒童及少年福利與權益保障法'];
    const CN = ['个人信息保护法', '民法典', '著作权法', '刑法', '未成年人保护法', '生成式人工智能服务管理暂行办法', '非银行支付机构监督管理条例'];
    const lawsOf = doc => doc.sections.flatMap(s => s.law || []).join('\n');
    const tcLaws = lawsOf(LEGAL), scLaws = lawsOf(LEGAL_SC);
    for (const n of TW) assert.ok(tcLaws.includes(n), `繁體文件要引用《${n}》`);
    for (const n of CN) assert.ok(scLaws.includes(n), `簡體文件要引用《${n}》`);
    for (const n of ['民法典', '个人信息', '著作权法', '未成年人保护法', '非银行', '生成式人工智能']) assert.ok(!tc.includes(n), `繁體文件不該出現「${n}」`);
    for (const n of ['個人資料保護法', '電子支付機構管理條例', '兒童及少年福利與權益保障法']) assert.ok(!sc.includes(n), `簡體文件不該出現「${n}」`);
    const tcList = LEGAL.sections.find(s => s.id === 'laws'), scList = LEGAL_SC.sections.find(s => s.id === 'laws');
    for (const [pcode, name] of [['I0050021', '個人資料保護法'], ['B0000001', '民法'], ['J0070017', '著作權法'], ['C0000001', '刑法'], ['G0380237', '電子支付機構管理條例'], ['G0380001', '銀行法'], ['D0050001', '兒童及少年福利與權益保障法']])
        assert.ok(tcList.blocks[1].includes(`《${name}》：${LAW_URL(pcode)}`), `「引用的法規」缺《${name}》與網址`);
    for (const n of CN) assert.ok(scList.blocks[1].some(i => i.startsWith(`《${n}》`)), `「引用的法规」缺《${n}》`);
    assert.ok(scList.blocks[0].includes('https://flk.npc.gov.cn/'));
    // 條文引用要寫成「第 N 條」，每一節的法律依據每一項都有條號
    for (const [doc, re] of [[LEGAL, /第 \d+ 條/], [LEGAL_SC, /第 \d+ 条/]])
        for (const s of doc.sections.filter(x => x.law)) assert.ok(s.law.every(l => re.test(l)), `「${s.h}」的法律依據要有條號：${s.law}`);
});

test('沒有「虛擬貨幣」：文件改寫「SIIOS 本體與金流沒有任何交集」，繁體、簡體、網頁、設定頁、抽卡說明都一樣', () => {
    for (const t of [text(LEGAL), text(LEGAL_SC), text(DISCLAIMER), site('index.html'), site('legal-sc.html'), read('js/apps/settings/index.js'), read('js/apps/arcade/gacha-rates.js')])
        assert.ok(!/虛擬貨幣|虚拟货币/.test(t), '不該再出現虛擬貨幣');
    const money = s => s.id === 'no-money';
    const tc = LEGAL.sections.find(money), sc = LEGAL_SC.sections.find(money);
    assert.ok(tc.blocks[0].includes('SIIOS 本體不會與你的金流有任何交集') && tc.blocks[0].includes('不代收、不代付'));
    assert.ok(sc.blocks[0].includes('SIIOS 本体不会与你的资金往来有任何交集') && sc.blocks[0].includes('不代收、不代付'));
    assert.ok(tc.blocks.flat().join('').includes('抽卡的機率與保底都寫在抽卡畫面上') && sc.blocks.flat().join('').includes('抽卡的概率与保底都写在抽卡画面上'));
    assert.ok(LEGAL.summary.includes('金流') && LEGAL_SC.summary.includes('资金往来'));
});

test('防詐騙提醒：開發者不會主動私訊、不會要錢或金鑰，繁簡都有，也有報案的管道', () => {
    const tc = LEGAL.sections.find(s => s.id === 'anti-scam'), sc = LEGAL_SC.sections.find(s => s.id === 'anti-scam');
    const t = tc.blocks.flat().join('\n'), s = sc.blocks.flat().join('\n');
    for (const must of ['不會主動私訊你', 'API 金鑰', '備份檔', '165', SITE_URL, ISSUES_URL]) assert.ok(t.includes(must), `繁體防詐騙提醒要提到「${must}」`);
    for (const must of ['不会主动私信你', 'API 密钥', '备份文件', '110', SITE_URL, ISSUES_URL]) assert.ok(s.includes(must), `簡體防詐騙提醒要提到「${must}」`);
    assert.ok(text(LEGAL).includes('見「防詐騙提醒」') && text(LEGAL_SC).includes('见「防诈骗提醒」'));
});

test('隱私權政策：講到資料存在哪、每一個會連到外部的服務、怎麼刪除、你的權利', () => {
    const t = text(LEGAL);
    for (const must of ['IndexedDB', 'API 金鑰', '出生日期', 'GitHub', 'Google Drive', 'Notion', 'Discord', 'Cloudflare', 'Open-Meteo', 'OpenStreetMap', 'catbox.moe', 'Unsplash', 'Hacker News', '研究參與', '清除所有資料', '13 歲', '請求刪除', '製給複本', ISSUES_URL])
        assert.ok(t.includes(must), `隱私權政策應該提到「${must}」`);
    assert.ok(!/analytics|Google Analytics|廣告商/.test(t) || /沒有廣告/.test(t), '不該憑空提到分析工具');
    assert.ok(/沒有帳號、廣告或分析追蹤程式/.test(t), '要明講沒有廣告與分析追蹤');
    const s = text(LEGAL_SC);
    for (const must of ['IndexedDB', 'API 密钥', '出生日期', 'Open-Meteo', '研究参与', '清除所有数据', '查阅、复制', '更正、补充', '删除'])
        assert.ok(s.includes(must), `簡體隱私政策應該提到「${must}」`);
});

test('使用條款：年齡、AI 生成內容、第三方商標、免責', () => {
    const t = text(LEGAL);
    for (const must of ['18 歲', '未成年', 'AI', '商標', '免責', 'CC BY-NC 4.0', 'assets/vendor/licenses', '不討論政治', ISSUES_URL])
        assert.ok(t.includes(must), `使用條款應該提到「${must}」`);
    const s = text(LEGAL_SC);
    for (const must of ['18 岁', '未成年', 'AI', '商标', '免责', 'CC BY-NC 4.0', 'assets/vendor/licenses', '不讨论政治', ISSUES_URL])
        assert.ok(s.includes(must), `簡體使用條款應該提到「${must}」`);
});

test('免責聲明：不追蹤、AI 生成內容、非專業意見、內容自負、依現況提供，而且和程式實際行為一致', () => {
    const t = text(DISCLAIMER);
    for (const must of ['不追蹤', '追蹤程式', 'AI', '虛構', '不是醫療', '不審查', '自己負責', '依現況', '備份', '新手', '不是客服', '沒有收任何錢'])
        assert.ok(t.includes(must), `免責聲明應該提到「${must}」`);
    assert.equal(DISCLAIMER.sections.length, 6);
    // 「不追蹤」的例外要講清楚：研究參與是選填、預設關閉
    assert.ok(t.includes('研究參與') && t.includes('預設關閉'));
    assert.ok(read('js/core/research.js').includes('enabled: false'), '研究參與預設是關閉的（若改了預設值，免責聲明要一起改）');
});

test('年齡確認畫面另有一塊「先說清楚」：免費、開源、不代理代購、防詐騙、研究回饋（只限 Discord 群組）', () => {
    const items = FIRST_RUN_NOTICE.items, all = items.map(i => i.h + '\n' + i.text).join('\n');
    for (const must of ['完全免費', '付費', '詐騙', REPO_URL, '研究 AI', '代理', '代購', '驗證碼', '備份檔', '碩士', 'Discord', '論文'])
        assert.ok(all.includes(must), `說明應該提到「${must}」`);
    // 研究用途只限群組裡的回饋，不能讓人以為 App 裡的內容會被收走
    const research = items.find(i => i.text.includes('論文')).text;
    assert.ok(research.includes('Discord 群組') && research.includes('App 裡的聊天、角色和設定不會') && research.includes('放到群組') && research.includes('AI 使用習慣') && research.includes('不會直接引用'));
    // 授權是 CC BY-NC 4.0（禁止營利）：付費取得＝未經授權；不寫所在地
    for (const must of ['CC BY-NC 4.0', '禁止任何營利', '未經授權']) assert.ok(all.includes(must), `說明應該提到「${must}」`);
    assert.ok(!/非法|中華民國|台灣|[体务隐设护讯听钱现经这个为们来时开关]/.test(all));
    const gate = read('js/core/age-gate.js');
    assert.ok(gate.includes('${noticeHtml()}') && gate.indexOf('${noticeHtml()}') < gate.indexOf('${disclaimerHtml()}'), '放在免責聲明前面');
});

test('授權是 CC BY-NC 4.0（禁止營利）：LICENSE、README、外掛、商店文字、致謝與條款都一致，沒有地方還寫專案是 MIT', () => {
    const license = read('LICENSE');
    for (const must of ['CC BY-NC 4.0', 'https://creativecommons.org/licenses/by-nc/4.0/legalcode', 'Siixii00', 'assets/vendor/licenses', 'MIT'])
        assert.ok(license.includes(must), `LICENSE 應該提到「${must}」`);
    for (const f of ['README.md', 'activity-extension/README.md', 'docs/STORE_LISTING.md']) assert.ok(read(f).includes('CC BY-NC 4.0'), f);
    assert.ok(!/MIT License\s*$/m.test(read('README.md')) && !/MIT License\s*$/m.test(read('activity-extension/README.md')) && !read('docs/STORE_LISTING.md').includes('MIT'));
    assert.ok(text(CREDITS).includes('SIIOS 本身以 CC BY-NC 4.0'));
    for (const t of [text(LEGAL), text(LEGAL_SC)]) assert.ok(!/程式碼以 MIT|代码以 MIT|程式以 MIT|程序以 MIT|MIT 授權）|MIT 许可）/.test(t), '條款不能還寫專案是 MIT');
});

test('免責聲明顯示在兩個地方：第一次開啟（年齡確認畫面）、文件最上面（獨立網站的兩頁）；舊網址轉到對應段落', () => {
    const gate = read('js/core/age-gate.js');
    assert.ok(/import \{[^}]*\bDISCLAIMER\b[^}]*\} from '\.\/legal-text\.js'/.test(gate) && gate.includes('${disclaimerHtml()}'));
    assert.ok(gate.includes('id="ag-ok"') && gate.includes('overflow-y:auto'), '按鈕 id 不變、畫面比一屏長時可以捲動');
    for (const [file, doc, box] of [['index.html', LEGAL, DISCLAIMER], ['legal-sc.html', LEGAL_SC, DISCLAIMER_SC]]) {
        const html = site(file);
        assert.ok(html.includes('<aside class="notice" id="disclaimer">'));
        assert.ok(html.indexOf('id="disclaimer"') < html.indexOf('<h2 id="overview">'), `${file} 的免責聲明要在正文前面`);
        for (const s of box.sections) assert.ok(html.includes(s.h), `${file} 缺「${s.h}」`);
        for (const s of doc.sections) {
            if (s.part) assert.ok(html.includes(`<h2 id="${s.partId}">${s.part}</h2>`), `${file} 缺部分「${s.part}」`);
            if (s.id) assert.ok(html.includes(`id="${s.id}"`), `${file} 缺錨點 ${s.id}`);
        }
    }
    for (const [file, anchor] of [['privacy.html', 'privacy'], ['terms.html', 'terms'], ['disclaimer.html', 'disclaimer']]) {
        const inSite = site(file), onGithub = read(file);
        assert.ok(inSite.includes(`http-equiv="refresh" content="0; url=index.html#${anchor}"`) && inSite.includes(`href="legal-sc.html#${anchor}"`), `${file}（獨立網站）要轉到 index.html#${anchor}`);
        assert.ok(onGithub.includes(`http-equiv="refresh" content="0; url=${LEGAL_SITE_URL}#${anchor}"`) && onGithub.includes(`href="${LEGAL_SITE_URL}legal-sc.html#${anchor}"`), `${file}（GitHub Pages）要轉到獨立網站的 #${anchor}`);
        assert.ok(site('index.html').includes(`id="${anchor}"`) && site('legal-sc.html').includes(`id="${anchor}"`), `獨立網站的兩頁要有 #${anchor}`);
    }
});

test('文件有最後更新日期、每一節都有內容、繁簡互相連結', () => {
    assert.match(LEGAL_UPDATED, /^\d{4}-\d{2}-\d{2}$/);
    for (const doc of [LEGAL, LEGAL_SC, CREDITS]) {
        assert.ok(doc.title && doc.summary && doc.id);
        for (const s of doc.sections) { assert.ok(s.h); assert.ok(s.blocks.length > 0, `${doc.title}「${s.h}」沒有內容`); }
    }
    assert.ok(site('index.html').includes(`最後更新：${LEGAL_UPDATED}`) && read('credits.html').includes(`最後更新：${LEGAL_UPDATED}`));
    assert.ok(site('legal-sc.html').includes(`最后更新：${LEGAL_UPDATED}`));
    assert.ok(site('index.html').includes('<a href="./legal-sc.html" lang="zh-Hans">简体中文</a>') && site('legal-sc.html').includes('<a href="./index.html" lang="zh-Hant">繁體中文</a>'));
});

test('credits.html 是最新的；致謝頁沒有免責聲明方塊', () => {
    assert.equal(read('credits.html'), appSitePages()['credits.html']);
    assert.ok(!read('credits.html').includes('id="disclaimer"'));
});

test('文字裡的網址：只吃半形網址字元，後面接中文標點不會被吃進連結；每個網址都找得到', () => {
    assert.equal('見 https://a.example/b?c=1&d=2。然後' .match(URL_RE)[0], 'https://a.example/b?c=1&d=2');
    assert.equal('（https://kenney.nl）' .match(URL_RE)[0], 'https://kenney.nl');
    const urls = text(CREDITS).match(URL_RE);
    assert.ok(urls.length >= 10, `致謝頁至少有 10 個連結，實際 ${urls.length}`);
    assert.ok(urls.includes(LICENSES_URL) && urls.includes(ISSUES_URL));
    const html = read('credits.html');
    for (const u of urls) assert.ok(html.includes(`<a href="${u}">`), `credits.html 少了連結 ${u}`);
    const law = site('index.html');
    for (const u of LEGAL.sections.find(s => s.id === 'laws').blocks[1].join('\n').match(URL_RE)) assert.ok(law.includes(`<a href="${u}">`), `legal.html 少了法規連結 ${u}`);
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

test('設定頁有「使用條款、隱私權政策與免責聲明」（繁體、簡體各一格，開外部網址）與「致謝與開源授權」（App 內）的入口', () => {
    const settings = read('js/apps/settings/index.js');
    assert.ok(settings.includes("title: '使用條款、隱私權政策與免責聲明'") && settings.includes("title: '使用条款、隐私政策与免责声明（简体中文）'") && settings.includes("path: '/legal/credits'"));
    assert.ok(read('js/apps/legal/index.js').includes('fillText'));
});

test('文件裡寫的清除路徑，App 裡真的有（設定 → 資料備份與還原 → 清除所有資料）', () => {
    const backup = read('js/apps/settings/backup-settings.js');
    assert.ok(backup.includes("textContent: '清除所有資料'"));
    assert.ok(read('js/apps/registry.js').includes("import('./legal/index.js')"));
    assert.ok(read('js/app.js').includes('runPendingWipe'));
});

test('每個翻譯版的節、段落、清單數量和繁體版一樣，各有自己的頁面並互相連結', () => {
    const shape = d => d.sections.map(s => [!!s.part, s.partId, s.id, s.blocks.map(b => Array.isArray(b) ? b.length : 0), !!s.law]);
    const pages = [['index.html', 'zh-Hant', '繁體中文'], ['legal-sc.html', 'zh-Hans', '简体中文'], ['legal-en.html', 'en', 'English'], ['legal-ja.html', 'ja', '日本語'], ['legal-ko.html', 'ko', '한국어'], ['legal-vi.html', 'vi', 'Tiếng Việt'], ['legal-th.html', 'th', 'ไทย']];
    for (const [doc, box] of [[LEGAL_EN, DISCLAIMER_EN], [LEGAL_JA, DISCLAIMER_JA], [LEGAL_KO, DISCLAIMER_KO], [LEGAL_VI, DISCLAIMER_VI], [LEGAL_TH, DISCLAIMER_TH]]) {
        assert.deepEqual(shape(doc), shape(LEGAL));
        assert.deepEqual(shape(box), shape(DISCLAIMER));
    }
    for (const [file, lang] of pages) {
        const html = site(file);
        assert.ok(html.includes('<html lang="' + lang + '">'), file);
        for (const [other, code, label] of pages) if (other !== file) assert.ok(html.includes('<a href="./' + other + '" lang="' + code + '">' + label + '</a>'), file + ' 缺 ' + other);
        if (lang !== 'zh-Hant') assert.ok(!/台湾|台灣|\b165\b/.test(html), file + ' 不用台灣的法規和專線');
    }
});
