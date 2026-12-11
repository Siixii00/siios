import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colorOf, gradientColor, rgba } from '../../js/core/thumbnail.js';

test('colorOf：幾乎全透明的底色不算，看得到的才算', () => {
    assert.deepEqual(colorOf('rgb(10, 20, 30)'), { r: 10, g: 20, b: 30, a: 1 });
    assert.deepEqual(colorOf('rgba(10, 20, 30, 0.5)'), { r: 10, g: 20, b: 30, a: 0.5 });
    assert.equal(colorOf('rgba(0, 0, 0, 0)'), null);
    assert.equal(colorOf('rgba(0, 0, 0, 0.01)'), null);
    assert.equal(colorOf('transparent'), null);
    assert.equal(colorOf(''), null);
    assert.equal(colorOf(undefined), null);
});

test('gradientColor：漸層取第一個色標；不是漸層（或沒有顏色）就是沒有', () => {
    assert.deepEqual(gradientColor('linear-gradient(135deg, rgb(111, 131, 255), rgb(76, 214, 255))'), { r: 111, g: 131, b: 255, a: 1 });
    assert.deepEqual(gradientColor('radial-gradient(circle, rgba(1, 2, 3, 0.8) 0%, rgba(0, 0, 0, 0) 70%)'), { r: 1, g: 2, b: 3, a: 0.8 });
    assert.equal(gradientColor('none'), null);
    assert.equal(gradientColor('url("https://x.com/a.png")'), null);
    assert.equal(gradientColor(''), null);
});

test('rgba：輸出可以直接給 canvas 的顏色字串，透明度可以再乘一個係數', () => {
    assert.equal(rgba({ r: 1, g: 2, b: 3, a: 1 }), 'rgba(1,2,3,1)');
    assert.equal(rgba({ r: 1, g: 2, b: 3, a: 0.5 }, 0.5), 'rgba(1,2,3,0.25)');
});
