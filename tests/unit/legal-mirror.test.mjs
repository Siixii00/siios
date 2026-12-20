import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mirrorPages } from '../../scripts/build-legal-mirror.mjs';
import { legalPages } from '../../scripts/build-legal-pages.mjs';
import { SITE_URL } from '../../js/core/legal-text.js';

const hrefsOf = html => [...html.matchAll(/href="([^"]*)"/g)].map(m => m[1]);
const BACK = `<a href="${SITE_URL}">回到 SIIOS</a>`;

test('備援網站有五頁：首頁（繁體版文件）、簡體版文件，以及三個舊網址的轉址頁', () => {
    assert.deepEqual(Object.keys(mirrorPages()).sort(), ['disclaimer.html', 'index.html', 'legal-sc.html', 'privacy.html', 'terms.html']);
});

test('備援網站的連結：頁面之間用相對路徑而且都有對應的頁面；「回到 SIIOS」指向 App；沒有指向 ./ 的連結', () => {
    const pages = mirrorPages();
    for (const [name, html] of Object.entries(pages)) {
        for (const h of hrefsOf(html)) {
            if (/^(https:\/\/|#)/.test(h)) continue;
            assert.ok(pages[h.replace(/^\.\//, '').replace(/#.*$/, '')], `${name} 的連結 ${h} 在備援網站上找不到對應的頁面（含指向 ./ 的連結）`);
        }
    }
    for (const name of ['index.html', 'legal-sc.html']) assert.ok(pages[name].includes(BACK), `${name} 的「回到 SIIOS」要指向 App 的網址`);
    assert.ok(pages['index.html'].includes('href="./legal-sc.html"') && pages['legal-sc.html'].includes('href="./index.html"'), '繁簡兩頁要能互相切換');
    for (const [name, anchor] of [['privacy.html', 'privacy'], ['terms.html', 'terms'], ['disclaimer.html', 'disclaimer']]) {
        assert.ok(pages[name].includes(`url=index.html#${anchor}`) && pages[name].includes(`href="legal-sc.html#${anchor}"`), `${name} 要轉到首頁的 #${anchor}`);
        assert.ok(pages['index.html'].includes(`id="${anchor}"`) && pages['legal-sc.html'].includes(`id="${anchor}"`));
    }
});

test('備援版和 GitHub Pages 上的是同一份內容，只差「回到 SIIOS」與首頁的檔名', () => {
    const mirror = mirrorPages(), github = legalPages();
    assert.equal(mirror['index.html'].replace(BACK, '<a href="./">回到 SIIOS</a>').replace('href="./legal-sc.html"', 'href="./legal-sc.html"'), github['legal.html']);
    assert.equal(mirror['legal-sc.html'].replace(BACK, '<a href="./">回到 SIIOS</a>').split('./index.html').join('./legal.html'), github['legal-sc.html']);
});
