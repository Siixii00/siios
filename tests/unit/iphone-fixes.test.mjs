// iPhone 實機逐頁檢查（2027-01-02）找到的問題，一個問題一個測試
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { splitEmoji } from '../../js/core/emoji-keep.js';

const root = new URL('../../', import.meta.url);
const src = (f) => readFileSync(new URL(f, root), 'utf8').replace(/\r\n/g, '\n');
// 取出一條 CSS 規則的大括號內容
const rule = (file, selector) => {
    const css = src(file);
    const at = css.indexOf(selector + ' {');
    assert.ok(at > -1, `${file} 找不到 ${selector}`);
    return css.slice(at, css.indexOf('}', at));
};

test('鍵盤：iOS App 打包要裝鍵盤外掛（不裝的話打字時整頁往上跑），Android 不動', () => {
    const sh = src('scripts/make-native.sh');
    assert.match(sh, /\[ "\$platform" = ios \][^\n]*@capacitor\/keyboard@8/);
    assert.match(sh, /npm install [^\n]*\$keyboard/);
});

test('程式用到的 Tailwind 底色與字色都有編進 css/tailwind.css', () => {
    const css = src('css/tailwind.css');
    const files = (dir) => readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (e.name === 'vendor' ? [] : files(`${dir}${e.name}/`)) : (e.name.endsWith('.js') ? [dir + e.name] : []));
    const used = new Set();
    for (const f of files('js/')) for (const m of src(f).matchAll(/(?<![\w:-])(?:bg|text)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|gray|slate)-\d{2,3}(?![\w/-])/g)) used.add(m[0]);
    assert.deepEqual([...used].filter((c) => !new RegExp(`\\.${c}(?![\\w-])`).test(css)), []);
});

test('世界書的頁面標題是中文，大小和其他頁一樣', () => {
    const js = src('js/apps/world-info/index.js');
    assert.ok(js.includes("titleContainer.textContent = '世界書';"));
    assert.ok(js.includes("titleContainer.style.fontSize = '17px';"));
});

test('底部按鈕列要讓出 iPhone 的橫條', () => {
    for (const [file, selector] of [
        ['js/apps/chrome/style.css', '.chrome-mobile .bottombar'],
        ['js/apps/instagram/style.css', ':where(body[data-app="instagram"]) .bottom-nav'],
        ['js/apps/youtube/style.css', '.yt-tabbar'],
        ['js/apps/mcp-market/style.css', '#mcp-bottom-bar']
    ]) assert.ok(rule(file, selector).includes('env(safe-area-inset-bottom'), `${file} ${selector}`);
});

test('Facebook 整頁要有畫面高度（只寫 100% 深色模式下半截是白的）', () => {
    assert.match(rule('js/apps/facebook/style.css', '.fb-app'), /height: var\(--app-h, 100dvh\);/);
});

test('街機廳的燈條不能把下面的按鈕一起拉進狀態列', () => {
    assert.match(rule('js/apps/arcade/style.css', '.ar-lights'), /margin: calc\(-1 \* var\(--sx-top, 12px\)\) -14px max\(0px, calc\(var\(--sx-top, 12px\) - 17px \+ var\(--squeeze, 0px\)\)\);/);
    // 下移之後要在瀏海機型把間距收緊，不然最底下那排按鈕被擠出畫面
    assert.match(rule('js/apps/arcade/style.css', '.ar-lobby'), /--squeeze: calc\(env\(safe-area-inset-top, 0px\) \/ 7\);.*gap: max\(4px, calc\(10px - var\(--squeeze\)\)\)/);
});

test('健康管理：標題置中、內容上面不要多空一截', () => {
    assert.ok(src('js/apps/health/index.js').includes('<h1 class="menu-title">健康管理</h1>'));
    assert.match(rule('js/apps/health/style.css', '.health-content'), /padding: 16px 16px 24px;/);
});

test('Bilibili「選擇角色」那一列不能貼著螢幕邊', () => {
    assert.match(rule('js/apps/bilibili/style.css', '.bili-char-selector'), /padding: [^;]*12px/);
});

test('交換日記的分頁按鈕是中文，英文介面也有翻譯', () => {
    const js = src('js/apps/exchange-diary/index.js');
    assert.ok(js.includes('data-view="calendar">月曆</button>') && js.includes('data-view="timeline">時間軸</button>'));
    const en = src('js/i18n/en/more-apps-a-l.js');
    assert.ok(en.includes('"月曆": "Calendar"') && en.includes('"時間軸": "Timeline"'));
});

test('角色 Wiki 的標題列和側欄標題要讓出狀態列', () => {
    assert.match(rule('js/apps/personal-wiki/style.css', '.wiki-mobile-header'), /padding: var\(--sx-top\) /);
    assert.match(rule('js/apps/personal-wiki/style.css', '.wiki-sidebar-header'), /padding: var\(--sx-top\) /);
});

test('漂流瓶在深色模式時標題列也要是深色', () => {
    assert.match(rule('js/apps/drift-bottle/style.css', 'html[data-sx-dark="1"] body[data-app="drift-bottle"] .ios-header'), /background: #0d47a1;/);
});

test('Twitch 的分類和搜尋要真的篩直播', async () => {
    const { matchStreams } = await import('../../js/apps/twitch/filter.js');
    const list = [
        { title: '阿澄的直播時間！', streamer: '阿澄', game: 'Just Chatting' },
        { title: '精彩直播 2', streamer: '主播2', game: 'Minecraft' }
    ];
    const names = (options) => matchStreams(list, options).map((s) => s.streamer);
    assert.deepEqual(names({}), ['阿澄', '主播2']);
    assert.deepEqual(names({ category: '聊天' }), ['阿澄']);
    assert.deepEqual(names({ category: '遊戲' }), ['主播2']);
    assert.deepEqual(names({ category: '音樂' }), []);
    assert.deepEqual(names({ word: ' mine ' }), ['主播2']);
    assert.deepEqual(names({ category: '聊天', word: '精彩' }), []);
    const js = src('js/apps/twitch/index.js');
    assert.ok(!js.includes("{ icon: 'search', onClick: () => {} }"), '右上角放大鏡不能是空的');
    assert.match(js, /addEventListener\('input'/);
});

test('宅家的頁面標題是中文', () => {
    assert.ok(src('js/apps/home/index.js').includes('<h1 class="menu-title">宅家</h1>'));
});

test('打工、農場、消消樂的招牌不能躲到瀏海底下', () => {
    assert.match(src('css/game-ui.css'), /\.gx-hud \.gx-sign \{[^}]*top: calc\(50% \+ max\(0px, var\(--sx-top, 12px\) - 12px\) \/ 2\);/);
});

test('主畫面的分頁小點不能貼著底部那一排', () => {
    assert.match(rule('css/shared.css', '.home-page-dots'), /margin: 12px 0 8px;/);
});

test('深色模式下彩色表情不能一起被反相：分段', () => {
    assert.deepEqual(splitEmoji('你好😊❤️!'), [{ text: '你好' }, { text: '😊❤️', emoji: true }, { text: '!' }]);
    // 膚色與組合表情要整個包在一起
    assert.deepEqual(splitEmoji('👍🏽👨‍👩‍👧'), [{ text: '👍🏽👨‍👩‍👧', emoji: true }]);
    // 用文字顏色畫的符號不能包（包了反而在深色底上看不見）
    assert.deepEqual(splitEmoji('© ™ ❤ 1#'), [{ text: '© ™ ❤ 1#' }]);
    assert.deepEqual(splitEmoji(''), []);
});

test('聊天泡泡和表情商店的表情套用不反相', () => {
    assert.ok(src('js/components.js').includes("const text = setTextKeepingEmoji(createElement('span', 'kakao-bubble-text'), content);"));
    assert.ok(!src('js/apps/chats/chat.js').includes('textEl.textContent ='), '編輯訊息後也要保持');
    assert.ok(src('js/apps/emoji-shop/index.js').includes('class="emoji-icon sx-keep"'));
});

test('開關不能被換顏色那一行蓋成看不見', () => {
    for (const file of ['js/apps/chats/chat-settings.js', 'js/apps/settings/char-settings.js', 'js/apps/settings/mcp-settings.js']) {
        // 整個換掉 className 會把寬高一起洗掉，開關變成 0×0
        assert.doesNotMatch(src(file), /[Tt]oggle\.className\s*=\s*[^'"`;]*\?\s*'bg-/, file);
    }
});
