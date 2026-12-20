// 備援網站（Cloudflare Pages 的 siios-disclaimer）要放的三頁：index.html（免責聲明）、privacy.html、terms.html。
// 內容和 GitHub Pages 上的是同一份（renderLegalPage／renderDisclaimerPage），只改連結：
// 三頁之間互連改用相對路徑（GitHub 連不上時還能互相切換），「回到 SIIOS」一律指向 App 的網址。
// 用法：node scripts/build-legal-mirror.mjs <輸出資料夾>，再把那個資料夾 wrangler pages deploy 上去
import { mkdirSync, writeFileSync } from 'node:fs';
import { PRIVACY, TERMS } from '../js/core/legal-text.js';
import { renderLegalPage, renderDisclaimerPage } from './build-legal-pages.mjs';
import { SITE_URL } from './disclaimer-text.mjs';

const swap = (html, from, to) => {
    if (!html.includes(from)) throw new Error('找不到要換的連結：' + from);
    return html.split(from).join(to);
};

export function mirrorPages() {
    const legal = (doc, other) => swap(renderLegalPage(doc, other), '<a href="./">回到 SIIOS</a>', `<a href="${SITE_URL}">回到 SIIOS</a>`);
    let index = renderDisclaimerPage();
    for (const f of ['privacy.html', 'terms.html']) index = swap(index, `href="${SITE_URL}${f}"`, `href="./${f}"`);
    return { 'index.html': index, 'privacy.html': legal(PRIVACY, TERMS), 'terms.html': legal(TERMS, PRIVACY) };
}

if (process.argv[1] && process.argv[1].endsWith('build-legal-mirror.mjs')) {
    const out = process.argv[2];
    if (!out) { console.error('用法：node scripts/build-legal-mirror.mjs <輸出資料夾>'); process.exit(1); }
    mkdirSync(out, { recursive: true });
    const pages = mirrorPages();
    for (const [name, html] of Object.entries(pages)) writeFileSync(out + '/' + name, html);
    console.log('已寫出', Object.keys(pages).join('、'), '→', out);
}
