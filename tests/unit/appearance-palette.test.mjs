import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PALETTES, mixHex, readableInk, lightness, paletteVars, paletteCss } from '../../js/core/appearance-palette.js';
import { DEFAULTS, normalize, buildCss } from '../../js/core/appearance.js';
import { APP_SNIPPETS, SNIPPETS, snippetsFor, sanitizeCss, checkBalanced } from '../../js/core/appearance-css.js';

const HEX = /^#[0-9A-Fa-f]{6}$/;
const css = name => readFileSync(new URL(`../../js/apps/${name}/style.css`, import.meta.url), 'utf8');

test('配色組合：id 不重複、顏色都是 6 位 hex、字色和底色的明暗差夠大', () => {
    assert.equal(new Set(PALETTES.map(p => p.id)).size, PALETTES.length);
    for (const p of PALETTES) {
        for (const k of ['color', 'bg', 'ink']) assert.match(p[k], HEX, `${p.id}.${k}`);
        assert.ok(Math.abs(lightness(p.bg) - lightness(p.ink)) > 0.5, `${p.id} 字看不清楚`);
    }
});

test('混色與讀得清楚的字色', () => {
    assert.equal(mixHex('#000000', '#FFFFFF', 0.5), '#808080');
    assert.equal(mixHex('#102030', '#102030', 0.7), '#102030');
    assert.equal(mixHex('壞的', '#FFFFFF', 0.5), '壞的');
    assert.equal(readableInk('#F6F1E7'), '#2A2622');
    assert.equal(readableInk('#24211E'), '#EFE8DA');
});

test('--sx 變數：沒指定就不產生；只指定強調色、只指定底色、全部指定', () => {
    assert.deepEqual(paletteVars({}), []);
    assert.deepEqual(paletteVars(), []);
    const names = list => list.map(v => v.split(':')[0]);
    assert.deepEqual(names(paletteVars({ accent: '#B4503F' })), ['--sx-accent', '--sx-accent-soft', '--sx-on-accent']);
    assert.deepEqual(names(paletteVars({ bg: '#F6F1E7' })), ['--sx-bg', '--sx-bg-deep', '--sx-card', '--sx-ink', '--sx-ink-soft', '--sx-line']);
    const all = paletteVars({ accent: '#E0A458', bg: '#24211E', ink: '#EFE8DA' });
    assert.equal(all.length, 9, '底色 3 + 文字 3 + 強調色 3，沒有重複');
    assert.ok(all.includes('--sx-bg: #24211E') && all.includes('--sx-ink: #EFE8DA'));
    assert.ok(all.includes('--sx-on-accent: #2A2622'), '很亮的強調色上面放深色字');
    assert.ok(paletteVars({ accent: '#223344' }).includes('--sx-on-accent: #FFFFFF'), '很暗的強調色上面放白字');
});

test('只指定底色時，字色依底色自動挑；卡片顏色在淺底上更亮、深底上只亮一點', () => {
    assert.ok(paletteVars({ bg: '#FFFFFF' }).includes('--sx-ink: #2A2622'));
    assert.ok(paletteVars({ bg: '#101010' }).includes('--sx-ink: #EFE8DA'));
    const card = bg => paletteVars({ bg }).find(v => v.startsWith('--sx-card')).split(': ')[1];
    assert.ok(lightness(card('#F6F1E7')) > lightness('#F6F1E7'));
    assert.ok(lightness(card('#24211E')) > lightness('#24211E') && lightness(card('#24211E')) < 0.3);
});

test('外觀設定：底色、文字色壞掉就當沒指定；預設值是空字串', () => {
    assert.equal(DEFAULTS.bg, '');
    assert.equal(DEFAULTS.ink, '');
    const s = normalize({ bg: '#abcdef', ink: 'red' });
    assert.equal(s.bg, '#abcdef');
    assert.equal(s.ink, '');
    assert.equal(normalize(null).bg, '');
    assert.equal(normalize({ bg: 123 }).bg, '');
});

test('產生的 CSS：什麼都沒指定時不多出 :root；指定了才寫 --sx，主題色是預設綠色就不寫強調色', () => {
    assert.ok(!buildCss(DEFAULTS).includes('--sx-'));
    const withBg = buildCss({ ...DEFAULTS, bg: '#F6F1E7', ink: '#2A2622' });
    assert.ok(withBg.includes(':root { --sx-bg: #F6F1E7;'));
    assert.ok(!withBg.includes('--sx-accent'), '主題色還是預設的綠色 → 沒有指定強調色');
    const withColor = buildCss({ ...DEFAULTS, color: '#EC4899' });
    assert.ok(withColor.includes('--sx-accent: #EC4899') && !withColor.includes('--sx-bg'));
});

test('標題列：只有指定了底色／文字色／強調色才改，沒指定的不動；變數不會指向不存在的 --sx', () => {
    assert.equal(paletteCss({}), '');
    const head = p => paletteCss(p).split('\n')[1] || '';
    assert.equal(head({ accent: '#B4503F' }), ':is(.dating-app, .home-app, .farm-app) { --ios-blue: var(--sx-accent); }');
    assert.ok(head({ bg: '#F6F1E7' }).includes('--ios-nav-bg: var(--sx-bg)') && head({ bg: '#F6F1E7' }).includes('--ios-text: var(--sx-ink)'));
    assert.ok(!head({ ink: '#2A2622' }).includes('--ios-nav-bg'), '沒指定底色就不改標題列底色（--sx-bg 不存在）');
    assert.ok(head({ ink: '#2A2622' }).includes('--ios-border: var(--sx-line)'));
    for (const p of [{ bg: '#FFFFFF' }, { ink: '#000000' }, { accent: '#336699' }, { bg: '#FFFFFF', ink: '#000000', accent: '#336699' }]) {
        const text = paletteCss(p), made = new Set(paletteVars(p).map(v => v.split(':')[0]));
        for (const m of text.split('\n')[1]?.matchAll(/var\((--sx-[a-z-]+)\)/g) || []) assert.ok(made.has(m[1]), `${JSON.stringify(p)} 的標題列用了不存在的 ${m[1]}`);
    }
});

test('約會、宅家、農場的樣式表只讀有產生的 --sx 變數，也確實都讀了', () => {
    const made = new Set(paletteVars({ accent: '#E0A458', bg: '#24211E' }).map(v => v.split(':')[0]));
    for (const app of ['dating', 'home', 'farm']) {
        const used = new Set([...css(app).matchAll(/var\((--sx-[a-z-]+)/g)].map(m => m[1]));
        assert.ok(used.size >= 4, `${app} 幾乎沒用到配色變數`);
        for (const v of used) assert.ok(made.has(v), `${app} 用了不存在的 ${v}`);
    }
});

test('版面範例：每個都是合法的 CSS，改到的 class 真的存在於那個 App 的樣式表', () => {
    const owner = { dating: 'dating', stay: 'home', farm: 'farm' };
    for (const [app, list] of Object.entries(APP_SNIPPETS)) {
        const sheet = css(owner[app]);
        for (const n of list) {
            const { css: text, removed } = sanitizeCss(n.css);
            assert.deepEqual(removed, [], n.name);
            assert.ok(checkBalanced(text).ok, n.name);
            for (const c of text.matchAll(/\.([a-z][\w-]*)/g)) assert.ok(sheet.includes('.' + c[1]), `${app}「${n.name}」的 .${c[1]} 不在樣式表裡`);
        }
    }
});

test('各範圍可插入的範例：三個 App 與全域有配色變數，其他 App 只有通用範例', () => {
    const names = scope => snippetsFor(scope).map(n => n.name);
    for (const app of ['dating', 'stay', 'farm']) {
        assert.ok(names(app).includes('改配色變數'));
        assert.equal(names(app).length, APP_SNIPPETS[app].length + 1 + SNIPPETS.length);
        assert.ok(names(app).indexOf(APP_SNIPPETS[app][0].name) < names(app).indexOf('改配色變數'), '該 App 的版面範例排在前面');
    }
    assert.deepEqual(names('global'), ['改配色變數', ...SNIPPETS.map(n => n.name)]);
    assert.deepEqual(names('arcade'), SNIPPETS.map(n => n.name));
});
