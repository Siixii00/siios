import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXPRESSIONS, okUrl, sanitizePortrait, sanitizePortraits, expressionOf, portraitUrl, portraitFields, parsePortraitForm, setOf, putSet, portraitSets } from '../../js/apps/dating/portrait.js';
import { TOPS } from '../../js/apps/dating/pixel.js';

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

const C = 'https://img.example.com/c.png', D = 'https://img.example.com/d.png';
const UNIFORM = TOPS.indexOf('制服'), YUKATA = TOPS.indexOf('浴衣');

test('上衣套組：整理時留下合法的上衣編號與網址；編號超出範圍、不是數字、沒有網址的套都丟掉', () => {
    const raw = { default: A, byTop: { [UNIFORM]: { default: B, shy: 'nope' }, [YUKATA]: { shy: 'nope' }, 99: { default: C }, x: { default: C }, '': { default: C }, '-1': { default: C } } };
    assert.deepEqual(sanitizePortrait(raw), { default: A, byTop: { [UNIFORM]: { default: B } } });
    assert.deepEqual(sanitizePortrait({ default: A, byTop: {} }), { default: A }); // 沒有任何一套就不帶 byTop
    assert.deepEqual(sanitizePortrait({ default: A, byTop: 'x' }), { default: A });
    assert.deepEqual(sanitizePortraits({ c1: { byTop: { [UNIFORM]: { default: B } } }, c2: { byTop: { 99: { default: B } } } }), { c1: { byTop: { [UNIFORM]: { default: B } } } }); // 只有上衣套組也算有立繪
});

test('穿著對應的上衣就用那一套（先找這個表情，再找那套的預設）；那套兩樣都沒有才退回預設那套', () => {
    const p = { default: A, happy: B, byTop: { [UNIFORM]: { default: C, happy: D }, [YUKATA]: { sad: D } } };
    assert.equal(portraitUrl(p, '開心', UNIFORM), D); // 制服版的開心
    assert.equal(portraitUrl(p, '害羞', UNIFORM), C); // 制服版沒有害羞，用制服版的預設，不是預設那套的圖
    assert.equal(portraitUrl(p, '', UNIFORM), C);
    assert.equal(portraitUrl(p, '開心', 0), B); // 這種上衣沒有自己的一套：預設那套
    assert.equal(portraitUrl(p), A);
    assert.equal(portraitUrl(p, '難過', YUKATA), D);
    assert.equal(portraitUrl(p, '開心', YUKATA), B); // 浴衣版只有難過：開心退回預設那套
    assert.equal(portraitUrl({ byTop: { [UNIFORM]: { default: C } } }, '', 0), ''); // 沒有預設那套：畫像素小人
    assert.equal(portraitUrl(p, '開心', 99), B);
    assert.equal(portraitUrl(p, '開心', undefined), B);
});

test('編輯一套：setOf 讀、putSet 寫；清空的套整套移除，不影響別套與預設', () => {
    let p = {};
    p = putSet(p, 'base', { default: A });
    p = putSet(p, String(UNIFORM), { default: B, happy: C });
    p = putSet(p, String(YUKATA), { default: D });
    assert.deepEqual(p, { default: A, byTop: { [UNIFORM]: { default: B, happy: C }, [YUKATA]: { default: D } } });
    assert.deepEqual(setOf(p, 'base'), { default: A });
    assert.deepEqual(setOf(p, String(UNIFORM)), { default: B, happy: C });
    assert.deepEqual(setOf(p, '0'), {});
    p = putSet(p, String(UNIFORM), { default: '', happy: 'nope' }); // 清空（含不合法的）
    assert.deepEqual(p, { default: A, byTop: { [YUKATA]: { default: D } } });
    p = putSet(p, String(YUKATA), {});
    assert.deepEqual(p, { default: A }); // 最後一套也清空：byTop 消失
    p = putSet({ default: A, byTop: { [UNIFORM]: { default: B } } }, 'base', {}); // 預設那套清空，上衣的套組還在
    assert.deepEqual(p, { byTop: { [UNIFORM]: { default: B } } });
});

test('選單：預設加每種上衣，已設定的標出來', () => {
    const none = portraitSets({});
    assert.equal(none.length, 1 + TOPS.length);
    assert.equal(none[0].value, 'base');
    assert.deepEqual(none.slice(1).map(o => o.value), TOPS.map((_, i) => String(i)));
    assert.ok(none.every(o => !o.label.includes('已設定')));
    assert.ok(none[1 + UNIFORM].label.includes('穿「制服」時'));
    const some = portraitSets({ default: A, byTop: { [UNIFORM]: { default: B } } });
    assert.deepEqual(some.filter(o => o.label.includes('已設定')).map(o => o.value), ['base', String(UNIFORM)]);
});

// ───── 外貌敘述（AI 看圖寫的一句話，約會時角色只讀這句）─────
import { portraitDesc, putDesc, describeUrl } from '../../js/apps/dating/portrait.js';

test('外貌敘述：選填、整理空白、60 字內；沒有任何立繪網址就不留', () => {
    assert.equal(sanitizePortrait({ default: A, desc: '  黑長髮 \n 戴眼鏡  ' }).desc, '黑長髮 戴眼鏡');
    assert.equal(sanitizePortrait({ default: A, desc: '字'.repeat(90) }).desc.length, 60);
    assert.deepEqual(sanitizePortrait({ default: A, desc: '   ' }), { default: A });
    assert.deepEqual(sanitizePortrait({ desc: '沒有圖的敘述' }), {});
    assert.deepEqual(sanitizePortrait({ default: A, desc: 5 }), { default: A });
    assert.equal(portraitDesc({ default: A, desc: '短髮' }), '短髮');
    assert.equal(portraitDesc({ default: A }), '');
});

test('外貌敘述：舊資料（沒有 desc）不變；改立繪不會弄丟敘述；敘述不會混進一套立繪的欄位', () => {
    const old = { default: A, happy: B, byTop: { [UNIFORM]: { default: B } } };
    assert.deepEqual(sanitizePortrait(old), old);
    const withDesc = putDesc(old, '短髮、制服');
    assert.equal(portraitDesc(withDesc), '短髮、制服');
    assert.equal(portraitUrl(withDesc), A);
    assert.equal(portraitDesc(putSet(withDesc, 'base', { default: B })), '短髮、制服');
    assert.equal(portraitDesc(putSet(withDesc, String(UNIFORM), { default: A })), '短髮、制服');
    assert.deepEqual(setOf(withDesc, 'base'), { default: A, happy: B });
    assert.equal(portraitDesc(putDesc(withDesc, '')), '');
    assert.equal('desc' in putDesc(withDesc, ''), false);
});

test('外貌敘述：把整份立繪的圖拿掉，敘述也一起不留；看圖用預設那張，沒有預設就找第一張', () => {
    assert.deepEqual(sanitizePortraits({ x: { desc: '孤零零' }, y: { default: A, desc: '有圖' } }), { y: { default: A, desc: '有圖' } });
    assert.equal(describeUrl({ default: A, happy: B }), A);
    assert.equal(describeUrl({ happy: B }), B);
    assert.equal(describeUrl({ byTop: { [UNIFORM]: { shy: B } } }), B);
    assert.equal(describeUrl({}), '');
});
