// 外觀 → 按鈕樣式：node --test tests/unit/button-styles.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, buildCss, DEFAULTS } from '../../js/core/appearance.js';
import { BUTTON_STYLES, buttonCss } from '../../js/core/appearance-buttons.js';
import { checkBalanced } from '../../js/core/appearance-css.js';

const OTHERS = BUTTON_STYLES.filter(s => s.id !== 'glass');

test('四款樣式，預設是原本的玻璃', () => {
    assert.deepEqual(BUTTON_STYLES.map(s => s.id), ['glass', 'outline', 'pill', 'paper']);
    assert.equal(normalize(null).btn, 'glass');
    assert.equal(DEFAULTS.btn, 'glass');
    assert.equal(normalize({ btn: 'paper' }).btn, 'paper');
    assert.equal(normalize({ btn: '<x>' }).btn, 'glass');
});

test('舊使用者（沒選過）和選玻璃的畫面完全不變', () => {
    assert.equal(buttonCss('glass'), '');
    for (const old of [{}, { ui: 'android', mode: 'dark', color: '#EC4899' }]) {
        const css = buildCss(old);
        assert.equal(buildCss({ ...old, btn: 'glass' }), css);
        assert.doesNotMatch(css, /home-app-icon-bg|ios-btn-primary/);
    }
});

test('其他三款：主畫面圖示、Dock、主要按鈕都套到', () => {
    for (const { id } of OTHERS) {
        const css = buildCss({ btn: id });
        for (const sel of ['.home-app-icon-bg', '.home-dock-icon-bg', '.ios-btn-primary']) assert.ok(css.includes(sel), `${id} 少了 ${sel}`);
        assert.deepEqual(checkBalanced(buttonCss(id)), { ok: true }, id);
    }
});

test('自由組合的「加 App」格子維持虛線框：樣式不套到它，膠囊款只跟著變圓', () => {
    for (const { id } of OTHERS) {
        const tileRules = buttonCss(id).split('\n').filter(line => line.includes('.home-app-icon-bg,'));
        assert.ok(tileRules.length >= 3, id);
        for (const line of tileRules) assert.ok(line.includes(':not(.home-add-tile > *)'), `${id}: ${line}`);
    }
    assert.match(buttonCss('pill'), /\.home-add-tile \.home-app-icon-bg \{ border-radius: 50%; \}/);
});

test('使用者自己改的圖示顏色照樣有效：不用 !important，改過底色的圖示圖案維持白色', () => {
    for (const { id } of OTHERS) {
        const css = buttonCss(id);
        assert.doesNotMatch(css, /!important/, id);
        assert.match(css, /\[style\*="background"\] \.text-white \{ color: #fff; \}/, id);
    }
});
