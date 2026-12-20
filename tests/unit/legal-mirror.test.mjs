import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mirrorPages } from '../../scripts/build-legal-mirror.mjs';
import { SITE_URL } from '../../scripts/disclaimer-text.mjs';

const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const hrefsOf = html => [...html.matchAll(/href="([^"]*)"/g)].map(m => m[1]);
const BACK = `<a href="${SITE_URL}">回到 SIIOS</a>`;

test('備援網站有三頁：免責聲明（index）、隱私權政策、使用條款', () => {
    assert.deepEqual(Object.keys(mirrorPages()).sort(), ['index.html', 'privacy.html', 'terms.html']);
});

test('備援網站的連結：三頁互連用相對路徑而且都有對應的頁面；「回到 SIIOS」指向 App；沒有指向 ./ 的連結', () => {
    const pages = mirrorPages();
    for (const [name, html] of Object.entries(pages)) {
        assert.ok(html.includes(BACK), `${name} 的「回到 SIIOS」要指向 App 的網址`);
        for (const h of hrefsOf(html)) {
            if (/^(https:\/\/|#)/.test(h)) continue;
            assert.ok(pages[h.replace(/^\.\//, '')], `${name} 的連結 ${h} 在備援網站上找不到對應的頁面（含指向 ./ 的連結）`);
        }
    }
    const idx = hrefsOf(pages['index.html']);
    assert.ok(idx.includes('./privacy.html') && idx.includes('./terms.html'), '免責聲明頁要連到備援網站上的兩頁');
    assert.ok(!idx.includes(SITE_URL + 'privacy.html') && !idx.includes(SITE_URL + 'terms.html'));
});

test('備援版和 GitHub Pages 上的是同一份內容，只差上面那幾個連結', () => {
    const pages = mirrorPages();
    assert.equal(pages['privacy.html'].replace(BACK, '<a href="./">回到 SIIOS</a>'), read('privacy.html'));
    assert.equal(pages['terms.html'].replace(BACK, '<a href="./">回到 SIIOS</a>'), read('terms.html'));
    const back = pages['index.html'].split('href="./privacy.html"').join(`href="${SITE_URL}privacy.html"`).split('href="./terms.html"').join(`href="${SITE_URL}terms.html"`);
    assert.equal(back, read('disclaimer.html'));
});
