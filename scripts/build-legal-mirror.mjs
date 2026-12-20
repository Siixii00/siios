// 備援網站（Cloudflare Pages 的 siios-disclaimer）要放的頁面：和 GitHub Pages 上同一份內容（legalPages），
// 差在首頁：index.html 就是繁體版的「使用條款、隱私權政策與免責聲明」，簡體版是 legal-sc.html；
// 舊網址 privacy.html、terms.html、disclaimer.html 轉到 index.html 的對應段落。
// 頁面之間用相對路徑互連（GitHub 連不上時還能互相切換），「回到 SIIOS」一律指向 App 的網址。
// 用法：node scripts/build-legal-mirror.mjs <輸出資料夾>，再把那個資料夾 wrangler pages deploy 上去
import { mkdirSync, writeFileSync } from 'node:fs';
import { SITE_URL } from '../js/core/legal-text.js';
import { legalPages } from './build-legal-pages.mjs';

export const mirrorPages = () => legalPages({ tcFile: 'index.html', home: SITE_URL });

if (process.argv[1] && process.argv[1].endsWith('build-legal-mirror.mjs')) {
    const out = process.argv[2];
    if (!out) { console.error('用法：node scripts/build-legal-mirror.mjs <輸出資料夾>'); process.exit(1); }
    mkdirSync(out, { recursive: true });
    const pages = mirrorPages();
    for (const [name, html] of Object.entries(pages)) writeFileSync(out + '/' + name, html);
    console.log('已寫出', Object.keys(pages).join('、'), '→', out);
}
