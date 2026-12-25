import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COMMUNITY_DISCORD, COMMUNITY_SOCIAL, DISCORD_INVITE_RE } from '../../js/core/community-config.js';
import { ISSUES_URL, LEGAL_SITE_URL } from '../../js/core/legal-text.js';
import { ENTRIES } from '../../js/apps/help/help-data.js';

const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('Discord 邀請連結：只開一個伺服器（裡面分區），繁簡兩頁指向同一個邀請網址', () => {
    assert.deepEqual(Object.keys(COMMUNITY_DISCORD).sort(), ['sc', 'tc']);
    for (const [lang, url] of Object.entries(COMMUNITY_DISCORD)) assert.ok(DISCORD_INVITE_RE.test(url), `${lang} 的連結格式不對：${url}`);
    assert.equal(COMMUNITY_DISCORD.tc, COMMUNITY_DISCORD.sc);
    for (const ok of ['https://discord.gg/abc-123', 'https://discord.com/invite/AbC123']) assert.ok(DISCORD_INVITE_RE.test(ok), ok);
    for (const bad of ['http://discord.gg/abc', 'https://discord.gg/', 'https://discord.gg/abc/def', 'https://evil.example/discord.gg/abc', 'javascript:alert(1)']) assert.ok(!DISCORD_INVITE_RE.test(bad), bad);
});

test('社群頁：繁體 /community、簡體 /community/sc 兩個路由；沒填連結就不顯示「加入」，GitHub 回報一律顯示；全部用外部連結開新分頁', () => {
    const page = read('js/apps/community/index.js');
    assert.ok(page.includes("path: '/community'") && page.includes("path: '/community/sc'"));
    assert.ok(page.includes('if (COMMUNITY_DISCORD[lang])') && page.includes('linkButton(p.issues, ISSUES_URL, false)'));
    assert.ok(page.includes("window.open(url, '_blank', 'noopener,noreferrer')"));
    assert.ok(read('js/apps/registry.js').includes("import('./community/index.js')"));
    assert.ok(ISSUES_URL.startsWith('https://github.com/') && LEGAL_SITE_URL.endsWith('/'));
});

test('小紅書與 X：兩頁都有按鈕，網址是各自官方網域、不帶分享追蹤參數', () => {
    assert.deepEqual(COMMUNITY_SOCIAL.map(s => new URL(s.url).host), ['r.rednote.com', 'x.com']);
    for (const s of COMMUNITY_SOCIAL) assert.ok(s.url.startsWith('https://') && !s.url.includes('?') && s.tc && s.sc, s.url);
    assert.ok(read('js/apps/community/index.js').includes('for (const s of COMMUNITY_SOCIAL) box.appendChild(linkButton(s[lang], s.url, false));'));
});

test('社群頁文字：繁簡分開撰寫、不含政治或所在地字句，有守則與防詐騙提醒，連到獨立網站的 #community', () => {
    const page = read('js/apps/community/index.js');
    const tc = page.slice(page.indexOf('    tc: {'), page.indexOf('    sc: {')), sc = page.slice(page.indexOf('    sc: {'), page.indexOf('};\n\nconst openExternal'));
    for (const must of ['社群守則', '防詐騙提醒', '不會私訊你要錢、API 金鑰或備份檔', "fullUrl: LEGAL_SITE_URL + '#community'"]) assert.ok(tc.includes(must), `繁體缺「${must}」`);
    for (const must of ['社区守则', '防诈骗提醒', '不会私信你要钱、API 密钥或备份文件', "fullUrl: LEGAL_SITE_URL + 'legal-sc#community'"]) assert.ok(sc.includes(must), `簡體缺「${must}」`);
    assert.ok(!/中華民國|中华民国|台灣|台湾|大陸|大陆|開發者位於|开发者位于/.test(page), '社群頁不該有政治或所在地字句');
    assert.equal(tc.replace("label: '简体中文'", '').match(/[体务隐设护讯听钱现经这个为们开关录说实际还从应该并让吗证显机据]/g), null, '繁體段落有簡體字');
});

test('入口：設定頁有「開發者社群」、新手引導結尾與使用說明都會指到它', () => {
    assert.ok(read('js/apps/settings/index.js').includes("title: '開發者社群'") && read('js/apps/settings/index.js').includes("path: '/community'"));
    const e = ENTRIES.find(x => x.id === 'community');
    assert.ok(e && e.path === '/community' && e.how.length >= 3);
    assert.ok(read('js/core/onboarding-core.js').includes('設定 → 開發者社群'));
});
