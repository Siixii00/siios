// 產生網站頁面：
//  · legal-site/public/（獨立網站，部署到 Cloudflare Pages，不在 App 裡）：index.html（繁體中文）、legal-<語言>.html（sc、en、ja、ko、vi、th），
//    以及舊網址 privacy.html、terms.html、disclaimer.html（轉到 index.html 的對應段落）
//  · 根目錄（GitHub Pages，App 的網站）：credits.html（致謝與開源授權），以及 privacy.html、terms.html、disclaimer.html
//    （只剩一個轉到上面那個獨立網站的小頁，商店表單、書庫頁尾與別人貼過的舊連結才不會失效）
// 文字：使用條款／隱私權政策／免責聲明在 legal-site/text-*.mjs（每種語言一個檔案）；致謝在 js/core/legal-text.js（App 裡的致謝頁也用它）。
// 改了文字後執行：node scripts/build-legal-pages.mjs（tests/unit/legal-pages.test.mjs 會檢查這些檔案是最新的）
import { mkdirSync, writeFileSync } from 'node:fs';
import { CREDITS, DISCLAIMER, LEGAL_UPDATED, URL_RE, SITE_URL, LEGAL_SITE_URL } from '../js/core/legal-text.js';
import { LEGAL } from '../legal-site/text-tc.mjs';
import { LEGAL_SC, DISCLAIMER_SC } from '../legal-site/text-sc.mjs';
import { LEGAL_JA, DISCLAIMER_JA } from '../legal-site/text-ja.mjs';
import { LEGAL_EN, DISCLAIMER_EN } from '../legal-site/text-en.mjs';
import { LEGAL_KO, DISCLAIMER_KO } from '../legal-site/text-ko.mjs';
import { LEGAL_VI, DISCLAIMER_VI } from '../legal-site/text-vi.mjs';
import { LEGAL_TH, DISCLAIMER_TH } from '../legal-site/text-th.mjs';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const linkify = s => esc(s).replace(URL_RE, u => `<a href="${u}">${u}</a>`);
const blockHtml = b => Array.isArray(b) ? `<ul>\n${b.map(i => `<li>${linkify(i)}</li>`).join('\n')}\n</ul>` : `<p>${linkify(b)}</p>`;

// 有「部分」（part）的文件：部分用 h2、節用 h3；沒有部分的文件（致謝、免責聲明方塊）：節用 tag
function sectionsHtml(sections, tag, lawLabel) {
    const tagOf = sections.some(s => s.part) ? 'h3' : tag;
    return sections.map(s => {
        const part = s.part ? `<h2 id="${s.partId}">${esc(s.part)}</h2>\n` : '';
        const law = s.law ? `\n<div class="law"><p><b>${esc(lawLabel)}</b></p>\n<ul>\n${s.law.map(i => `<li>${linkify(i)}</li>`).join('\n')}\n</ul></div>` : '';
        return part + `<${tagOf}${s.id ? ` id="${s.id}"` : ''}>${esc(s.h)}</${tagOf}>\n` + s.blocks.map(blockHtml).join('\n') + law;
    }).join('\n');
}

const UI = {
    'zh-Hant': { updated: '最後更新：', home: '回到 SIIOS', law: '法律依據', fonts: '"Noto Sans TC","PingFang TC","Microsoft JhengHei"' },
    'zh-Hans': { updated: '最后更新：', home: '回到 SIIOS', law: '法律依据', fonts: '"Noto Sans SC","PingFang SC","Microsoft YaHei"' },
    ja: { updated: '最終更新日：', home: 'SIIOS に戻る', law: '法的根拠', fonts: '"Noto Sans JP","Hiragino Sans","Yu Gothic UI",Meiryo' },
    en: { updated: 'Last updated: ', home: 'Back to SIIOS', law: 'Legal basis', fonts: 'Roboto' },
    ko: { updated: '최종 수정일: ', home: 'SIIOS로 돌아가기', law: '법적 근거', fonts: '"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic"' },
    vi: { updated: 'Cập nhật lần cuối: ', home: 'Về SIIOS', law: 'Căn cứ pháp lý', fonts: 'Roboto,"Noto Sans"' },
    th: { updated: 'อัปเดตล่าสุด: ', home: 'กลับไปที่ SIIOS', law: 'ฐานทางกฎหมาย', fonts: '"Noto Sans Thai",Thonburi,"Leelawadee UI"' }
};
const STYLE = fonts => `<style>
body{margin:0;background:#faf9f6;color:#111827;font:16px/1.7 -apple-system,BlinkMacSystemFont,"Segoe UI",${fonts},sans-serif}
main{max-width:720px;margin:0 auto;padding:24px 20px 64px}
h1{font-size:26px;margin:8px 0 4px}h2{font-size:20px;margin:36px 0 6px;padding-top:8px;border-top:1px solid #e5e5ea}h3{font-size:17px;margin:24px 0 4px}
p,li{font-size:15px}ul{padding-left:22px}li{margin:4px 0}
.meta{color:#6b6b6b;font-size:14px}a{color:#0b57d0}nav{display:flex;gap:16px;flex-wrap:wrap;margin-bottom:8px}
li,p{overflow-wrap:anywhere}
.notice{margin:16px 0 4px;padding:2px 18px 12px;background:#fff;border:1px solid #e5e5ea;border-radius:12px}
.notice h2{margin:14px 0 0;padding:0;border:0;font-size:18px}.notice h3{font-size:15px;margin:12px 0 0}.notice p{margin:4px 0}
.law{margin:10px 0;padding:4px 14px;background:#f3f4f6;border-radius:8px;color:#4b5563}.law p,.law li{font-size:13.5px;margin:2px 0}.law ul{margin:2px 0}
</style>`;

// page：{ lang, disclaimer（簡短免責聲明，沒有就 null）, home（回 App 的連結）, others（[{lang, href, label}]，其他語言的版本，可省略） }
export function renderLegalPage(doc, page) {
    const ui = UI[page.lang];
    const parts = doc.sections.filter(s => s.part);
    const notice = page.disclaimer ? `<aside class="notice" id="disclaimer">\n<h2>${esc(page.disclaimer.title)}</h2>\n${sectionsHtml(page.disclaimer.sections, 'h3', ui.law)}\n</aside>\n` : '';
    const toc = parts.length ? `<nav class="toc">${parts.map(s => `<a href="#${s.partId}">${esc(s.part)}</a>`).join('')}</nav>\n` : '';
    const others = page.others || [];
    const alt = others.map(o => `<link rel="alternate" hreflang="${o.lang}" href="${o.href}">\n`).join('');
    return `<!doctype html>
<html lang="${page.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(doc.title)}｜SIIOS</title>
<meta name="description" content="${esc(doc.summary)}">
${alt}${STYLE(ui.fonts)}
</head>
<body>
<main>
<nav><a href="${page.home}">${ui.home}</a>${others.map(o => `<a href="${o.href}" lang="${o.lang}">${esc(o.label)}</a>`).join('')}</nav>
<h1>${esc(doc.title)}</h1>
<p class="meta">${ui.updated}${LEGAL_UPDATED}</p>
${toc}${notice}${sectionsHtml(doc.sections, 'h2', ui.law)}
</main>
</body>
</html>
`;
}

// 舊網址（privacy.html、terms.html、disclaimer.html）：轉到合併後的文件。tc／sc 是繁體與簡體頁的網址（或相對路徑）
function renderRedirectPage(anchor, tc, sc) {
    const tcHref = `${tc}#${anchor}`, scHref = `${sc}#${anchor}`;
    return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>使用條款、隱私權政策與免責聲明｜SIIOS</title>
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url=${tcHref}">
<script>location.replace(${JSON.stringify(tcHref)})</script>
${STYLE(UI['zh-Hant'].fonts)}
</head>
<body>
<main>
<p>這一頁已經移到獨立的網站：<a href="${tcHref}">使用條款、隱私權政策與免責聲明</a>，會自動前往；沒有跳轉的話請點連結。</p>
<p lang="zh-Hans">这一页已经移到独立的网站：<a href="${scHref}">使用条款、隐私政策与免责声明</a>（简体中文版）。</p>
</main>
</body>
</html>
`;
}

const ANCHORS = [['privacy.html', 'privacy'], ['terms.html', 'terms'], ['disclaimer.html', 'disclaimer']];

// 獨立網站（Cloudflare Pages）：首頁就是繁體版文件，其他語言是 legal-<語言>.html；每一頁都能切到其他語言
const LANGUAGES = [
    ['index.html', 'zh-Hant', '繁體中文', LEGAL, DISCLAIMER],
    ['legal-sc.html', 'zh-Hans', '简体中文', LEGAL_SC, DISCLAIMER_SC],
    ['legal-en.html', 'en', 'English', LEGAL_EN, DISCLAIMER_EN],
    ['legal-ja.html', 'ja', '日本語', LEGAL_JA, DISCLAIMER_JA],
    ['legal-ko.html', 'ko', '한국어', LEGAL_KO, DISCLAIMER_KO],
    ['legal-vi.html', 'vi', 'Tiếng Việt', LEGAL_VI, DISCLAIMER_VI],
    ['legal-th.html', 'th', 'ไทย', LEGAL_TH, DISCLAIMER_TH]
];
export function legalSitePages() {
    return {
        ...Object.fromEntries(LANGUAGES.map(([file, lang, , doc, disclaimer]) => [file, renderLegalPage(doc, { lang, disclaimer, home: SITE_URL, others: LANGUAGES.filter(l => l[0] !== file).map(([f, code, label]) => ({ lang: code, href: './' + f, label })) })])),
        ...Object.fromEntries(ANCHORS.map(([file, anchor]) => [file, renderRedirectPage(anchor, 'index.html', 'legal-sc.html')]))
    };
}

// App 的網站（GitHub Pages）：致謝頁，加上轉到獨立網站的舊網址小頁
export function appSitePages() {
    return {
        'credits.html': renderLegalPage(CREDITS, { lang: 'zh-Hant', disclaimer: null, home: './' }),
        ...Object.fromEntries(ANCHORS.map(([file, anchor]) => [file, renderRedirectPage(anchor, LEGAL_SITE_URL, LEGAL_SITE_URL + 'legal-sc.html')]))
    };
}

if (process.argv[1] && process.argv[1].endsWith('build-legal-pages.mjs')) {
    const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
    mkdirSync(root + 'legal-site/public', { recursive: true });
    for (const [name, html] of Object.entries(legalSitePages())) writeFileSync(root + 'legal-site/public/' + name, html);
    for (const [name, html] of Object.entries(appSitePages())) writeFileSync(root + name, html);
    console.log('已更新 legal-site/public/ 與根目錄的 credits.html、privacy.html、terms.html、disclaimer.html');
}
