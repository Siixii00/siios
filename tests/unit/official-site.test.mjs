import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../../download.html', import.meta.url), 'utf8');
const i18n = readFileSync(new URL('../../assets/site/i18n.js', import.meta.url), 'utf8');
const T = vm.runInNewContext(i18n.slice(i18n.indexOf('const T'), i18n.indexOf('const LANGS')) + ';T');

test('官網有 GitHub 倉庫分頁，裡面連到倉庫', () => {
  assert.match(html, /role="tab" id="t-repo" aria-controls="repo"/);
  const panel = html.match(/<section class="page" role="tabpanel" id="repo"[\s\S]*?<\/section>/)?.[0];
  assert.ok(panel, '缺少 GitHub 分頁內容');
  assert.match(panel, /href="https:\/\/github\.com\/Siixii00\/siios"/);
});

test('官網每段中文都有五種翻譯', () => {
  const body = html.slice(html.indexOf('<body>'), html.indexOf('<script'));
  const found = [
    ...[...body.matchAll(/>([^<]+)</g)].map(m => m[1].trim()),
    ...[...body.matchAll(/(?:alt|aria-label)="([^"]+)"/g)].map(m => m[1]),
  ];
  const ownNames = ['繁體中文', '简体中文', '日本語'];
  for (const text of found.filter(s => /[\u4e00-\u9fff]/.test(s) && !ownNames.includes(s))) {
    assert.equal(T[text]?.length, 5, `沒有翻譯：${text}`);
  }
});
