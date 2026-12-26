import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildFanficShare, SHARE_TEXT_MAX } from '../../js/core/fanfic-share.js';
import { describeMessageForAI } from '../../js/api.js';

test('分享同人文：卡片有標題、來源與作者、開頭；全文放 meta.text', () => {
    const m = buildFanficShare({ title: ' 雨夜 ', author: '某人', source: 'LOFTER', text: '第一段。\n\n  第二段。' });
    assert.equal(m.type, 'card');
    assert.equal(m.content, '《雨夜》');
    assert.equal(m.meta.title, '《雨夜》');
    assert.equal(m.meta.desc, '同人文・LOFTER・作者：某人\n第一段。 第二段。');
    assert.equal(m.meta.text, '第一段。\n\n  第二段。'.trim());
    assert.equal(m.meta.url, '');
});

test('分享同人文：沒有內文不能分享、沒標題用「未命名作品」、沒作者就不寫作者', () => {
    assert.equal(buildFanficShare({ title: 'x', text: '   ' }), null);
    assert.equal(buildFanficShare({}), null);
    const m = buildFanficShare({ source: 'AO3', text: '內文' });
    assert.equal(m.content, '《未命名作品》');
    assert.equal(m.meta.desc, '同人文・AO3\n內文');
});

test('分享同人文：開頭只取 60 字、全文超過上限會截斷並註明', () => {
    const m = buildFanficShare({ title: 't', text: '字'.repeat(100) });
    assert.equal(m.meta.desc.split('\n')[1], '字'.repeat(60) + '…');
    const long = buildFanficShare({ title: 't', text: '字'.repeat(SHARE_TEXT_MAX + 500) });
    assert.ok(long.meta.text.startsWith('字'.repeat(SHARE_TEXT_MAX)));
    assert.ok(long.meta.text.endsWith('沒有附上）'));
    assert.ok(long.meta.text.length < SHARE_TEXT_MAX + 30);
});

test('AI 看得到分享的全文；沒有 meta.text 的舊卡片描述不變', () => {
    const m = buildFanficShare({ title: '雨夜', source: 'AO3', text: '她撐著傘站在雨裡。' });
    const t = describeMessageForAI({ ...m, role: 'user' });
    assert.match(t, /^\[卡片：《雨夜》，同人文・AO3\n她撐著傘站在雨裡。\]/);
    assert.match(t, /【卡片內容】\n她撐著傘站在雨裡。$/);
    assert.equal(describeMessageForAI({ type: 'card', content: 'x', meta: { title: '標題', desc: '說明', url: '' } }), '[卡片：標題，說明]');
});

test('LOFTER 與 AO3 都有「分享給角色」按鈕，接到同一個函式', () => {
    const lofter = fs.readFileSync(new URL('../../js/apps/lofter/index.js', import.meta.url), 'utf8');
    const ao3 = fs.readFileSync(new URL('../../js/apps/ao3/index.js', import.meta.url), 'utf8');
    assert.match(lofter, /分享給角色[\s\S]{0,200}shareFanficToCharacter/);
    assert.match(ao3, /id="share-to-char"/);
    assert.match(ao3, /#share-to-char'\)\.onclick = \(\) => shareFanficToCharacter/);
});

test('聊天「分享」：連結角色看得到；沒填標題時文字不重複', () => {
    const card = (content, meta) => describeMessageForAI({ type: 'card', content, meta });
    assert.equal(card('好聽的歌', { title: '好聽的歌', desc: '副歌超讚', url: 'https://example.com/a' }), '[卡片：好聽的歌，副歌超讚，https://example.com/a]');
    assert.equal(card('副歌超讚', { title: '', desc: '副歌超讚', url: '' }), '[卡片：副歌超讚]');
    assert.equal(card('https://example.com/a', { title: 'https://example.com/a', desc: '', url: 'https://example.com/a' }), '[卡片：https://example.com/a]');
});
