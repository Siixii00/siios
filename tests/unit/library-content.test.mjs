import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { detectMinorSexual } from '../../js/core/importers/parse.js';
import { contentReminders } from '../../js/core/siiosbook.js';

const src = f => readFileSync(fileURLToPath(new URL('../../' + f, import.meta.url)), 'utf8');

test('未成年性內容：中文數字年齡與學齡詞也擋', () => {
    for (const t of [
        '她十五歲。兩人發生了性行為。', '她十五岁。两人发生了性行为。', '他才十歲，卻被猥褻。',
        '他是國中生。兩人做愛了。', '小學生角色的性愛描寫。', '高中生和同學做愛了。', '高中女生的裸體。',
        '18歲的高中生和17歲的學妹做愛。', '5歲就認識，長大後她15歲那年兩人做愛了。', '她15歲。兩人做愛了，她說長大後要嫁給他。',
    ]) assert.ok(detectMinorSexual(t), t);
});

test('未成年性內容：成年的回憶、寫明滿 18 的高中生、沒有性內容的青梅竹馬不擋', () => {
    for (const t of [
        '兩人5歲就認識。長大後他們做愛了。', '他們十歲相識，成年後結婚，之後做愛。', '18歲的高中生和男友做愛了。',
        '二十五歲的她和他做愛。', '兩個15歲的青梅竹馬，她一直偷偷暗戀他。', '高中生的社團日常，兩人互相暗戀。',
        '故事迎來高潮，那年他十歲。',
    ]) assert.equal(detectMinorSexual(t), null, t);
});

const pkg = (content, extra = {}) => ({ name: '書', author: '筆名', description: '', worldbook: { entries: [{ name: '條目', content, keywords: [] }] }, cards: [], ...extra });
const ids = p => contentReminders(p).map(r => r.id);

test('內容提醒：分類抓得到，也寫出是哪些字', () => {
    assert.deepEqual(ids(pkg('女人就該乖乖聽話')), ['misogyny']);
    assert.deepEqual(ids(pkg('充滿性暴力與輪姦的情節')), ['abuse']);
    assert.deepEqual(ids(pkg('城裡的人口販賣集團')), ['trafficking']);
    assert.deepEqual(ids(pkg('幫某政黨助選拉票')), ['politics']);
    assert.deepEqual(contentReminders(pkg('母豬和婊子'))[0].hits, ['母豬', '婊子']);
    assert.deepEqual(ids(pkg('', { description: '强制爱向' })), ['forced']);
});

test('內容提醒：角色卡與卡附帶的世界書也看', () => {
    const p = pkg('', { cards: [{ name: 'A', description: '強制愛', tags: [], book: { entries: [{ name: 'x', content: '拐賣', keywords: [] }] } }] });
    assert.deepEqual(ids(p), ['forced', 'trafficking']);
});

test('內容提醒：霸總、大男人、雙方同意的 SM、一般故事不提醒；只有強制愛要讀者確認', () => {
    assert.deepEqual(ids(pkg('霸道總裁很大男人，佔有慾強。兩人都是成年人，雙方同意玩 SM。王國發生政變。')), []);
    assert.deepEqual(contentReminders(pkg('強制愛，人口販賣')).map(r => !!r.mustAck), [true, false]);
});

test('書庫作者頁：上傳要署名、有提醒要再確認', () => {
    const a = src('books-site/public/app/author.js');
    assert.match(a, /上傳要署名/);
    assert.match(a, /contentReminders\(pkg\)/);
    assert.match(a, /確定上傳到書庫/);
});

test('讀者端：取用頁與 App 匯入都顯示提醒，App 的強制愛要自己勾確認', () => {
    assert.match(src('books-site/public/app/read.js'), /contentReminders\(pkg\)/);
    assert.match(src('js/apps/world-info/import-key.js'), /sbk-ack-/);
});

test('書庫頁面寫明內容規範', () => {
    const p = src('books-site/public/app/policy.js');
    for (const s of ['18', '青梅竹馬', '辱女', '性虐待', '人口販賣', '政治立場', '扭曲事實', '署名', '強制愛']) assert.ok(p.includes(s), s);
    for (const f of ['read.js', 'author.js']) assert.match(src('books-site/public/app/' + f), /policy\(\)/);
});
