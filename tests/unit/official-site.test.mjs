import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../../download.html', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../../assets/site/i18n.js', import.meta.url), 'utf8');
const T = vm.runInNewContext(i18n.slice(i18n.indexOf('const T'), i18n.indexOf('const LANGS')) + ';T');

test('官網導覽連得到每一段，含 GitHub 倉庫', () => {
  const ids = [...html.matchAll(/<section id="([a-z]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids, ['home', 'chat', 'phone', 'together', 'life', 'tools', 'repo']);
  for (const id of ids) assert.match(html, new RegExp(`<a href="#${id}">`), `導覽缺 ${id}`);
  const repo = html.match(/<section id="repo"[\s\S]*?<\/section>/)[0];
  assert.match(repo, /href="https:\/\/github\.com\/Siixii00\/siios"/);
});

test('官網有聲音時可以選靜音進入，也能隨時關掉', () => {
  assert.match(html, /id="mute"/);
  assert.match(html, /id="snd"[^>]*aria-pressed="false"/);
});

test('官網每段中文都有六種翻譯（含泰文）', () => {
  const body = html.slice(html.indexOf('<body>'), html.indexOf('<script'));
  const found = [
    ...[...body.matchAll(/>([^<]+)</g)].map(m => m[1].trim()),
    ...[...body.matchAll(/(?:alt|aria-label)="([^"]+)"/g)].map(m => m[1]),
  ];
  const ownNames = ['繁體中文', '简体中文', '日本語'];
  assert.match(html, /<option value="th">/);
  for (const [key, row] of Object.entries(T)) assert.ok(row.length === 6 && /[\u0e00-\u0e7f]|SIIOS|[A-Za-z]/.test(row[5]), `泰文缺漏：${key}`);
  for (const text of found.filter(s => /[\u4e00-\u9fff]/.test(s) && !ownNames.includes(s))) {
    assert.equal(T[text]?.length, 6, `沒有翻譯：${text}`);
  }
});

test('手機版有漢堡選單，七頁都切得過去，也有上一頁和下一頁', () => {
  assert.match(html, /id="burger"[^>]*aria-controls="menu"/);
  const menu = html.match(/<dialog id="menu"[\s\S]*?<\/dialog>/)?.[0];
  assert.ok(menu, '缺少選單');
  for (const id of ['home', 'chat', 'phone', 'together', 'life', 'tools', 'repo']) assert.match(menu, new RegExp(`<a href="#${id}">`));
  assert.match(html, /id="prev"/);
  assert.match(html, /id="next"/);
});

test('下載彈窗有 Sideloadly 安裝教學，連到官方來源並講清楚帳密和限制', () => {
  const guide = html.match(/<details class="guide">[\s\S]*?<\/details>/)?.[0];
  assert.ok(guide, '缺少教學');
  assert.match(guide, /href="https:\/\/sideloadly\.io\/"/);
  assert.match(guide, /href="https:\/\/www\.apple\.com\/itunes\/download\/win64"/);
  assert.match(guide, /href="https:\/\/updates\.cdn-apple\.com\/[^"]+iCloudSetup\.exe"/);
  assert.match(guide, /第三方工具/);
  assert.match(guide, /7 天/);
});
