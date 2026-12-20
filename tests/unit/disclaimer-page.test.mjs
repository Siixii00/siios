import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DISCLAIMER, ISSUES_URL } from '../../js/core/legal-text.js';
import { renderDisclaimerPage } from '../../scripts/build-legal-pages.mjs';
import { APP_SC, COMMUNITY_TC, COMMUNITY_SC, SITE_URL } from '../../scripts/disclaimer-text.mjs';

const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const text = sections => sections.map(s => s.h + '\n' + s.blocks.flat().join('\n')).join('\n');

test('disclaimer.html 是最新的（改了文字後請執行 node scripts/build-legal-pages.mjs）', () => {
    assert.equal(read('disclaimer.html'), renderDisclaimerPage());
});

test('免責聲明頁：繁體含 App 的五點、簡體段數與繁體一致、兩邊都有「非官方」「社群」「回報」', () => {
    const html = read('disclaimer.html');
    for (const s of DISCLAIMER.sections) assert.ok(html.includes(`<h3>${s.h}</h3>`), `繁體缺「${s.h}」`);
    assert.equal(APP_SC.sections.length, DISCLAIMER.sections.length, '簡體版的段數要和 App 的免責聲明一樣（改了其中一邊，另一邊要跟著改）');
    assert.equal(COMMUNITY_SC.sections.length, COMMUNITY_TC.sections.length);
    COMMUNITY_TC.sections.forEach((s, i) => assert.equal(Array.isArray(s.blocks[0]), Array.isArray(COMMUNITY_SC.sections[i].blocks[0]), `「${s.h}」繁簡的格式（段落／清單）要一致`));
    for (const t of [text(COMMUNITY_TC.sections), text(COMMUNITY_SC.sections)]) {
        assert.ok(t.includes('非官方'));
        assert.ok(t.includes('MIT') && t.includes('API') && t.includes(ISSUES_URL));
    }
    assert.ok(html.includes('id="tc" lang="zh-Hant"') && html.includes('id="sc" lang="zh-Hans"'));
});

test('簡體版沒有混進繁體字（只檢查簡體的文字資料，連到繁體頁的連結文字不算）', () => {
    const sc = text(APP_SC.sections) + text(COMMUNITY_SC.sections) + APP_SC.title + COMMUNITY_SC.title;
    const trad = sc.match(/[體務隱設備護訊聽錢現會經與這個為們來時開關錄對說實際還從應該並讓嗎證顯機據]/g);
    assert.equal(trad, null, `簡體文字裡有繁體字：${trad}`);
});

test('頁面會貼到別的網站、放在別的網域：連結一律是完整網址或頁內錨點，沒有相對路徑', () => {
    const html = read('disclaimer.html');
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map(m => m[1]);
    assert.ok(hrefs.length >= 6);
    for (const h of hrefs) assert.ok(/^(https:\/\/|#)/.test(h), `相對連結：${h}`);
    assert.ok(hrefs.includes(SITE_URL) && hrefs.includes(SITE_URL + 'privacy.html') && hrefs.includes(SITE_URL + 'terms.html'));
});
