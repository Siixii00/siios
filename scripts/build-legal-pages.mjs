// 產生網站上的靜態頁面：legal.html（繁體）、legal-sc.html（簡體）、credits.html（致謝與開源授權，只有繁體），
// 以及三個舊網址 privacy.html、terms.html、disclaimer.html（只剩一個轉址小頁，指向 legal.html 的對應段落）。
// 商店上架表單要填的隱私權政策／使用條款網址仍然有效。
// 文字在 js/core/legal-text.js（繁體）與 legal-text-sc.js（簡體），App 裡的頁面（js/apps/legal）也用它們。
// 改了文字後執行：node scripts/build-legal-pages.mjs（tests/unit/legal-pages.test.mjs 會檢查這些檔案是最新的）
import { writeFileSync } from 'node:fs';
import { LEGAL, CREDITS, DISCLAIMER, LEGAL_UPDATED, URL_RE } from '../js/core/legal-text.js';
import { LEGAL_SC, DISCLAIMER_SC } from '../js/core/legal-text-sc.js';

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
    'zh-Hans': { updated: '最后更新：', home: '回到 SIIOS', law: '法律依据', fonts: '"Noto Sans SC","PingFang SC","Microsoft YaHei"' }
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

// page：{ lang, disclaimer（簡短免責聲明，沒有就 null）, home（回 App 的連結）, other（{href, label}，另一種語言的版本，沒有就 null） }
export function renderLegalPage(doc, page) {
    const ui = UI[page.lang];
    const parts = doc.sections.filter(s => s.part);
    const notice = page.disclaimer ? `<aside class="notice" id="disclaimer">\n<h2>${esc(page.disclaimer.title)}</h2>\n${sectionsHtml(page.disclaimer.sections, 'h3', ui.law)}\n</aside>\n` : '';
    const toc = parts.length ? `<nav class="toc">${parts.map(s => `<a href="#${s.partId}">${esc(s.part)}</a>`).join('')}</nav>\n` : '';
    const alt = page.other ? `<link rel="alternate" hreflang="${page.other.lang}" href="${page.other.href}">\n` : '';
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
<nav><a href="${page.home}">${ui.home}</a>${page.other ? `<a href="${page.other.href}" lang="${page.other.lang}">${esc(page.other.label)}</a>` : ''}</nav>
<h1>${esc(doc.title)}</h1>
<p class="meta">${ui.updated}${LEGAL_UPDATED}</p>
${toc}${notice}${sectionsHtml(doc.sections, 'h2', ui.law)}
</main>
</body>
</html>
`;
}

// 舊網址（privacy.html、terms.html、disclaimer.html）：轉到合併後的文件。商店表單、書庫頁尾與別人貼過的連結都還能用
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
<p>這一頁已經併入<a href="${tcHref}">使用條款、隱私權政策與免責聲明</a>，會自動前往；沒有跳轉的話請點連結。</p>
<p lang="zh-Hans">这一页已经并入<a href="${scHref}">使用条款、隐私政策与免责声明</a>（简体中文版）。</p>
</main>
</body>
</html>
`;
}

// 一整組頁面。GitHub Pages 用預設值；備援網站（Cloudflare Pages）的首頁就是繁體版（index.html），「回到 SIIOS」用完整網址
export function legalPages({ tcFile = 'legal.html', scFile = 'legal-sc.html', home = './' } = {}) {
    return {
        [tcFile]: renderLegalPage(LEGAL, { lang: 'zh-Hant', disclaimer: DISCLAIMER, home, other: { lang: 'zh-Hans', href: './' + scFile, label: '简体中文' } }),
        [scFile]: renderLegalPage(LEGAL_SC, { lang: 'zh-Hans', disclaimer: DISCLAIMER_SC, home, other: { lang: 'zh-Hant', href: './' + tcFile, label: '繁體中文' } }),
        'privacy.html': renderRedirectPage('privacy', tcFile, scFile),
        'terms.html': renderRedirectPage('terms', tcFile, scFile),
        'disclaimer.html': renderRedirectPage('disclaimer', tcFile, scFile)
    };
}

export const renderCredits = () => renderLegalPage(CREDITS, { lang: 'zh-Hant', disclaimer: null, home: './', other: null });

if (process.argv[1] && process.argv[1].endsWith('build-legal-pages.mjs')) {
    const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
    const pages = { ...legalPages(), 'credits.html': renderCredits() };
    for (const [name, html] of Object.entries(pages)) writeFileSync(root + name, html);
    console.log('已更新', Object.keys(pages).join('、'));
}
