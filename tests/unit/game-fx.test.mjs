// 遊戲畫面的手感：水波紋蓋得滿按鈕、關掉動態時全部停
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rippleBox, motionOff } from '../../js/core/game-fx.js';

test('水波紋從按的地方長出來，圓要蓋到最遠的角', () => {
    const rect = { left: 10, top: 20, right: 110, bottom: 60 };
    const c = rippleBox(rect, 10, 20); // 按在左上角
    const r = Math.hypot(100, 40);
    assert.deepEqual([c.size, c.left, c.top], [r * 2, -r, -r]);
    const mid = rippleBox(rect, 60, 40); // 按在正中間
    assert.equal(mid.size, Math.hypot(50, 20) * 2);
    assert.equal(mid.left + mid.size / 2, 50);
    assert.equal(mid.top + mid.size / 2, 20);
});

test('系統要減少動態，或 App 裡關掉動態，都算關', () => {
    const doc = motion => ({ documentElement: { dataset: { motion } } });
    const media = matches => () => ({ matches });
    assert.equal(motionOff(doc(undefined), media(false)), false);
    assert.equal(motionOff(doc('off'), media(false)), true);
    assert.equal(motionOff(doc(undefined), media(true)), true);
    assert.equal(motionOff(doc(undefined), undefined), false);
});

test('舊系統不認得 @property：角度要有預設值，不然漸層整個失效、小球會一閃一閃', () => {
    const css = readFileSync(new URL('../../css/motion.css', import.meta.url), 'utf8');
    assert.ok(css.includes('var(--fx-angle'));
    assert.ok(!css.includes('var(--fx-angle)'));
});

test('新加的動畫在「減少動態」和「關閉動態」時都會停', () => {
    const css = readFileSync(new URL('../../css/motion.css', import.meta.url), 'utf8');
    const reduced = css.slice(css.lastIndexOf('@media (prefers-reduced-motion'));
    for (const sel of ['.fx-beam::after', '.fx-ripple', '.fx-screen', '.ar-grid > *', '.dt-say-bubble', '.dt-typing .dt-bubble::before']) {
        assert.ok(reduced.includes(sel), `減少動態：${sel}`);
        assert.ok(css.includes(`html[data-motion="off"] ${sel}`), `關閉動態：${sel}`);
    }
});
