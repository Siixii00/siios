// 農場的畫面：遊戲抬頭、像素圖示的工具鍵、晚上亮燈
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENE, farmHtml, nightFor, lampFor } from '../../js/apps/farm/scene.js';

test('抬頭換成遊戲式：返回、招牌、錢包', () => {
    const out = farmHtml('$30');
    assert.ok(!out.includes('ios-header'));
    assert.match(out, /class="gx-round" data-act="back"/);
    assert.match(out, /class="gx-sign">農場</);
    assert.match(out, /farm-balance/);
});

test('工具和底部按鈕都是立體鍵＋像素圖示，功能不變', () => {
    const out = farmHtml('$30');
    for (const attr of ['data-mode="plant"', 'data-mode="water"', 'data-mode="fert"', 'data-act="harvestall"', 'data-sheet="stock"', 'data-sheet="orders"', 'data-sheet="animals"', 'data-sheet="book"']) {
        assert.match(out, new RegExp(`<button[^>]*class="gx-key[^"]*"[^>]*${attr}[^>]*><img class="px`), attr);
    }
    assert.match(out, /\$30/);
});

test('場景：原本的圖層都在，另外有路燈、螢火蟲、炊煙', () => {
    for (const cls of ['fm-field', 'fm-visitor', 'fm-animals', 'fm-rain', 'fm-night', 'fm-fx']) assert.ok(SCENE.includes(cls), cls);
    assert.equal([...SCENE.matchAll(/class="fm-lamp"/g)].length, 2);
    assert.ok(SCENE.includes('fm-firefly') && SCENE.includes('fm-smoke'));
    assert.ok(SCENE.indexOf('fm-lights') > SCENE.indexOf('fm-night'), '燈要畫在夜色上面才會亮');
});

test('天黑才亮燈', () => {
    assert.equal(nightFor(12), 0);
    assert.equal(lampFor(12), 0);
    assert.equal(nightFor(23), 0.5);
    assert.equal(lampFor(23), 1);
    assert.ok(lampFor(18) > 0 && lampFor(18) < 1);
});
