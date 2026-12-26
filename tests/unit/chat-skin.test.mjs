import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSkin, checkSkinCss, scopeSkinCss, skinCss, encodeShare, decodeShare, SHARE_PREFIX } from '../../js/core/chat-skin.js';

const S = '.sx-room';

test('normalizeSkin：壞的值回到「跟主題」，數值夾在範圍內，背景圖只收 data 圖片', () => {
    const s = normalizeSkin({ name: ' ' + '很'.repeat(50), leftBg: 'red', rightBg: '#ABCDEF', radius: 999, borderWidth: -3, tail: 'x', bgImage: 'https://evil.example/a.png' });
    assert.equal(s.leftBg, '');
    assert.equal(s.rightBg, '#ABCDEF');
    assert.equal(s.radius, 28);
    assert.equal(s.borderWidth, 0);
    assert.equal(s.tail, '');
    assert.equal(s.bgImage, '');
    assert.equal(s.name.length, 30);
    assert.equal(normalizeSkin(null).radius, null);
    assert.equal(normalizeSkin({ bgImage: 'data:image/webp;base64,AAAA' }).bgImage, 'data:image/webp;base64,AAAA');
});

test('checkSkinCss：一般寫法、@media、@keyframes、data 圖片都可以', () => {
    const ok = [
        '.kakao-bubble-left { background: linear-gradient(90deg, #fff, #fee); border-radius: 20px; }',
        '@media (max-width: 400px) { .kakao-bubble-right { padding: 4px } }',
        '@keyframes pop { from { opacity: 0 } 50% { opacity: .5 } to { opacity: 1 } }\n.kakao-message-row { animation: pop .3s }',
        '.kakao-bubble-left::before { content: "🎀"; position: absolute; top: -10px }',
        '.kakao-chat-bg { background-image: url("data:image/png;base64,iVBOR+w0KG/go="); }',
        '/* 註解 */ .kakao-header { opacity: .9 }'
    ];
    for (const css of ok) assert.equal(checkSkinCss(css).ok, true, css + ' → ' + checkSkinCss(css).error);
});

test('checkSkinCss：會連到外面、躲避檢查、或跑出聊天室的寫法一律不收', () => {
    const bad = [
        '.a { background: url(https://evil.example/x.png) }',
        '.a { background: url("//evil.example/x.png") }',
        '.a { background: u\\72l(http://evil.example/x) }',
        '.a { background: url(x.png) }',
        '.a { background: image-set("https://evil.example/x" 1x) }',
        '.a { background: -webkit-image-set("x" 1x) }',
        '@import "https://evil.example/a.css";',
        '@font-face { font-family: x; src: local(y) }',
        '.a { width: expression(alert(1)) }',
        '.a { color: red ',
        '.a { x: ( } ) ; } * { display: none }',
        '.a { ~ * { display: none } }',
        '.a { content: "}" } body { display: none }',
        '~ .x { display: none }',
        '+ .x { display: none }',
        '.kakao-chat-bg ~ div { display: none }',
        '.kakao-chat-bg:hover + div { display: none }',
        '</style><script>alert(1)</script>',
        '/* 沒結束 .a { }',
        '@media print { @import url(a) ; }',
        'a'.repeat(20001)
    ];
    for (const css of bad) assert.equal(checkSkinCss(css).ok, false, '應該擋掉：' + css.slice(0, 60));
});

test('checkSkinCss：別人分享的樣式，content 只能放很短的裝飾字（擋假訊息）；自己寫的不限', () => {
    const phish = '.kakao-header::after { content: "請到 evil 點 com 輸入你的金鑰領獎勵" }';
    assert.equal(checkSkinCss(phish).ok, true);
    assert.equal(checkSkinCss(phish, { untrusted: true }).ok, false);
    assert.equal(checkSkinCss('.a::after { content: "一二三四五六" "七八九十十一十二" }', { untrusted: true }).ok, false);
    assert.equal(checkSkinCss('.a::after { content: "✿晚安✿" }', { untrusted: true }).ok, true);
});

test('scopeSkinCss：每個選擇器都只作用在聊天室裡；.kakao-chat-bg 指聊天室本身', () => {
    const out = scopeSkinCss('.kakao-bubble-left, :is(a, b) span { color: red }\nbody { margin: 0 }\n.kakao-chat-bg { color: blue }\n.kakao-chat-bg::after { content: "" }\n@media (min-width: 1px) { p { x: y } }\n@keyframes k { from { a: b } }', S);
    assert.match(out, /\.sx-room \.kakao-bubble-left, \.sx-room :is\(a, b\) span \{/);
    assert.match(out, /\.sx-room body \{/);
    assert.match(out, /(^|\n)\.sx-room \{ color: blue \}/);
    assert.match(out, /(^|\n)\.sx-room::after \{/);
    assert.match(out, /@media \(min-width: 1px\) \{\n\.sx-room p \{/);
    assert.match(out, /@keyframes k \{ from \{ a: b \} \}/);
});

test('skinCss：產生顏色變數、氣泡外型，最後一定有「返回鈕不能被藏掉」的保護；壞的 CSS 不會放進去', () => {
    const css = skinCss({ leftBg: '#112233', rightText: '#FFFFFF', radius: 4, tail: 'none', borderWidth: 2, borderColor: '#000000', avatar: 'hide', css: '.kakao-bubble-left { letter-spacing: 1px }' }, S);
    assert.match(css, /--kakao-bubble-left-bg: #112233/);
    assert.match(css, /--kakao-bubble-right-text: #FFFFFF/);
    assert.match(css, /border-radius: 4px/);
    assert.match(css, /border: 2px solid #000000/);
    assert.match(css, /::after[^{]*\{[^}]*display: none/);
    assert.match(css, /\.kakao-message-avatar[^{]*\{[^}]*display: none/);
    assert.match(css, /\.sx-room \.kakao-bubble-left \{ letter-spacing: 1px \}/);
    assert.match(css, /pointer-events: none !important/);
    assert.match(css, /button:first-child[^{]*\{[^}]*visibility: visible !important/);
    const bad = skinCss({ css: '.a { background: url(https://evil.example/x) }' }, S);
    assert.ok(!bad.includes('evil.example'));
    assert.ok(!skinCss({}, S).includes('--kakao-bubble-left-bg'), '沒指定的顏色跟主題，不寫變數');
});

test('skinCss 的層級保護：訊息區與輸入列蓋不過標題列；桌面模式的標題列不高過底部面板', () => {
    const css = skinCss({}, S);
    assert.match(css, /#app \.sx-room > main \{[^}]*isolation: isolate !important/);
    assert.match(css, /#app \.sx-room > \.kakao-chat-input-area \{[^}]*z-index: 50 !important/);
    // 桌面模式的底部面板是 z-index 10（css/shared.css），標題列要跟它同一層，輸入列再低一層
    assert.match(css, /body\.desktop-mode #app \.sx-room \.kakao-header \{[^}]*z-index: 10 !important/);
    assert.match(css, /body\.desktop-mode #app \.sx-room > \.kakao-chat-input-area \{[^}]*z-index: 9 !important/);
});

test('分享碼：不帶背景圖、匯入的標成 import、壞的內容擋下來', () => {
    const code = encodeShare({ name: '草莓牛奶 🍓', leftBg: '#FFEEEE', radius: 20, css: '.kakao-bubble-left { opacity: .9 }', bgImage: 'data:image/png;base64,AAAA', source: 'own' });
    assert.ok(code.startsWith('SIIOSKIN1:'));
    const r = decodeShare('  ' + code + '\n');
    assert.equal(r.ok, true, r.error);
    assert.equal(r.skin.name, '草莓牛奶 🍓');
    assert.equal(r.skin.radius, 20);
    assert.equal(r.skin.bgImage, '');
    assert.equal(r.skin.source, 'import');
    assert.equal(decodeShare('hello').ok, false);
    assert.equal(decodeShare('SIIOSKIN1:!!!!').ok, false);
    const evil = 'SIIOSKIN1:' + Buffer.from(JSON.stringify({ name: 'x', css: '.a { background: url(https://evil.example) }' })).toString('base64');
    assert.equal(decodeShare(evil).ok, false);
});

test('從書庫取得的裝扮標成 library，和分享碼一樣用嚴格規則', () => {
    assert.equal(normalizeSkin({ source: 'library' }).source, 'library');
    const phish = '.kakao-header::after { content: "請到別的網站輸入你的金鑰領獎勵" }';
    assert.ok(!skinCss({ source: 'library', css: phish }, S).includes('金鑰領獎勵'));
    assert.ok(skinCss({ source: 'own', css: phish }, S).includes('金鑰領獎勵'));
});

test('別人的樣式不能帶任何圖片（data: 的 SVG 可以畫出假訊息）；自己寫的可以', () => {
    const css = '.a { background: url(data:image/png;base64,AAAA) }';
    assert.equal(checkSkinCss(css).ok, true);
    const r = checkSkinCss(css, { untrusted: true });
    assert.equal(r.ok, false);
    assert.match(r.error, /圖片/);
});

test('書庫拿到的裝扮記著作者筆名；自己做的和貼分享碼的不能冒名', () => {
    assert.equal(normalizeSkin({ source: 'library', author: '  阿月  ' }).author, '阿月');
    assert.equal(normalizeSkin({ source: 'own', author: '阿月' }).author, '');
    const forged = SHARE_PREFIX + Buffer.from(JSON.stringify({ name: 'x', source: 'library', author: 'someone' })).toString('base64');
    assert.equal(decodeShare(forged).skin.author, '');
    assert.ok(!Buffer.from(encodeShare({ source: 'library', author: 'someone' }).slice(SHARE_PREFIX.length), 'base64').toString().includes('someone'));
});
