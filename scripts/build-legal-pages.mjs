// 產生網站上的靜態頁面 privacy.html、terms.html（商店上架表單要填一個公開網址）。
// 文字在 js/core/legal-text.js，App 裡的頁面（js/apps/legal）也用它。改了文字後執行：node scripts/build-legal-pages.mjs
// （tests/unit/legal-pages.test.mjs 會檢查這兩個檔案是最新的）
import { writeFileSync } from 'node:fs';
import { PRIVACY, TERMS, CREDITS, DISCLAIMER, LEGAL_UPDATED, URL_RE } from '../js/core/legal-text.js';

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const linkify = s => esc(s).replace(URL_RE, u => `<a href="${u}">${u}</a>`);
const sectionsHtml = (sections, tag) => sections.map(s => `<${tag}>${esc(s.h)}</${tag}>\n` + s.blocks.map(b => Array.isArray(b) ? `<ul>\n${b.map(i => `<li>${linkify(i)}</li>`).join('\n')}\n</ul>` : `<p>${linkify(b)}</p>`).join('\n')).join('\n');

export function renderLegalPage(doc, other) {
    const body = sectionsHtml(doc.sections, 'h2');
    const notice = doc.disclaimer ? `<aside class="notice" id="disclaimer">\n<h2>${esc(DISCLAIMER.title)}</h2>\n${sectionsHtml(DISCLAIMER.sections, 'h3')}\n</aside>\n` : '';
    return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(doc.title)}｜SIIOS</title>
<meta name="description" content="${esc(doc.summary)}">
<style>
body{margin:0;background:#faf9f6;color:#111827;font:16px/1.7 -apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif}
main{max-width:720px;margin:0 auto;padding:24px 20px 64px}
h1{font-size:26px;margin:8px 0 4px}h2{font-size:18px;margin:28px 0 6px}
p,li{font-size:15px}ul{padding-left:22px}li{margin:4px 0}
.meta{color:#6b6b6b;font-size:14px}a{color:#0b57d0}nav{display:flex;gap:16px;flex-wrap:wrap;margin-bottom:8px}
li,p{overflow-wrap:anywhere}
.notice{margin:16px 0 4px;padding:2px 18px 12px;background:#fff;border:1px solid #e5e5ea;border-radius:12px}
.notice h2{margin:14px 0 0}.notice h3{font-size:15px;margin:12px 0 0}.notice p{margin:4px 0}
</style>
</head>
<body>
<main>
<nav><a href="./">回到 SIIOS</a>${other ? `<a href="./${other.id}.html">${esc(other.title)}</a>` : ''}</nav>
<h1>${esc(doc.title)}</h1>
<p class="meta">最後更新：${LEGAL_UPDATED}</p>
${notice}${body}
</main>
</body>
</html>
`;
}

if (process.argv[1] && process.argv[1].endsWith('build-legal-pages.mjs')) {
    const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
    writeFileSync(root + 'privacy.html', renderLegalPage(PRIVACY, TERMS));
    writeFileSync(root + 'terms.html', renderLegalPage(TERMS, PRIVACY));
    writeFileSync(root + 'credits.html', renderLegalPage(CREDITS, null));
    console.log('已更新 privacy.html、terms.html、credits.html');
}
