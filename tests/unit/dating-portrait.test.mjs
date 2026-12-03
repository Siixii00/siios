import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXPRESSIONS, okUrl, sanitizePortrait, sanitizePortraits, expressionOf, portraitUrl, portraitFields, parsePortraitForm } from '../../js/apps/dating/portrait.js';

const A = 'https://img.example.com/a.png', B = 'https://img.example.com/b.webp?x=1&y=2';

test('網址：只收 http／https，不含空白、引號與角括號，太長不收', () => {
    for (const ok of [A, B, 'http://localhost:8080/a.png']) assert.equal(okUrl(ok), true, ok);
    for (const bad of ['', 'ftp://x/a.png', 'javascript:alert(1)', 'data:image/png;base64,xx', '//x.com/a.png', 'https://x.com/a b.png', 'https://x.com/"onerror=1', 'https://x.com/<a>', 'https://', null, undefined, 5, 'https://x.com/' + 'a'.repeat(2000)]) assert.equal(okUrl(bad), false, String(bad));
});

test('心情對應表情：開心、害羞、難過、生氣、驚訝；平靜、睏、沒寫的都不屬於任何表情', () => {
    assert.equal(expressionOf('開心'), 'happy');
    assert.equal(expressionOf('期待'), 'happy');
    assert.equal(expressionOf('感動'), 'happy');
    assert.equal(expressionOf('害羞'), 'shy');
    assert.equal(expressionOf('不開心'), 'sad'); // 否定詞不會被「開心」吃掉
    assert.equal(expressionOf('生氣'), 'angry');
    assert.equal(expressionOf('驚訝'), 'surprised');
    for (const none of ['平靜', '睏', '', undefined, '說不出的心情']) assert.equal(expressionOf(none), '', String(none));
    assert.equal(EXPRESSIONS.length, new Set(EXPRESSIONS.map(e => e.key)).size);
});

test('整理立繪：不合法的網址與多餘的欄位都丟掉', () => {
    assert.deepEqual(sanitizePortrait({ default: ` ${A} `, happy: B, shy: 'nope', evil: A, sad: 5 }), { default: A, happy: B });
    assert.deepEqual(sanitizePortrait(null), {});
    assert.deepEqual(sanitizePortrait('x'), {});
});

test('整理整份存檔：沒有任何合法網址的人整筆不留；壞資料回傳空物件；__proto__ 當 id 不會汙染', () => {
    const raw = JSON.parse('{"c1":{"default":"' + A + '"},"c2":{"default":"nope"},"c3":null,"__proto__":{"default":"' + B + '"}}');
    const out = sanitizePortraits(raw);
    assert.deepEqual(Object.keys(out).sort(), ['__proto__', 'c1']);
    assert.equal({}.default, undefined);
    for (const bad of [null, undefined, [], 'x', 3]) assert.deepEqual(sanitizePortraits(bad), {});
});

test('這個心情顯示哪一張：有對應的表情用表情，沒有就用預設；都沒有回傳空字串（畫像素小人）', () => {
    const p = { default: A, happy: B };
    assert.equal(portraitUrl(p, '開心'), B);
    assert.equal(portraitUrl(p, '害羞'), A); // 沒設害羞，退回預設
    assert.equal(portraitUrl(p, '平靜'), A);
    assert.equal(portraitUrl(p), A);
    assert.equal(portraitUrl({ happy: B }, '開心'), B);
    assert.equal(portraitUrl({ happy: B }, '難過'), ''); // 沒有預設也沒有這個表情
    assert.equal(portraitUrl(undefined, '開心'), '');
    assert.equal(portraitUrl({ default: 'javascript:alert(1)' }), '');
});

test('編輯表單：每個欄位帶著目前的網址；送出後空白的清除、不是網址的列出來', () => {
    const fields = portraitFields({ default: A, shy: B });
    assert.deepEqual(fields.map(f => f.key), ['default', ...EXPRESSIONS.map(e => e.key)]);
    assert.equal(fields[0].value, A);
    assert.equal(fields.find(f => f.key === 'shy').value, B);
    assert.equal(fields.find(f => f.key === 'sad').value, '');
    assert.deepEqual(parsePortraitForm({ default: A, happy: '', shy: B }), { entry: { default: A, shy: B }, bad: [] });
    const r = parsePortraitForm({ default: 'hello', happy: A, sad: 'ftp://x/a.png' });
    assert.deepEqual(r.entry, { happy: A });
    assert.deepEqual(r.bad, ['預設立繪', '難過']);
    assert.deepEqual(parsePortraitForm({}), { entry: {}, bad: [] });
});
