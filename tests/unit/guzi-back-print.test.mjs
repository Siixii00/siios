import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../js/vendor/three.module.min.js';
import { buildProduct } from '../../js/apps/guzi-guide/three-product.js';

const render = () => ({ width: 200, height: 200 }); // 貼圖只要大小，內容不影響形狀
const printed = (kind, opts) => {
    const out = [];
    buildProduct(THREE, { kind, bg: '#ffffff', layers: [] }, render, opts).traverse(o => { if (o.isMesh && o.material.map) out.push(o); });
    return out;
};

test('透明的板狀商品：背面貼同一張圖，只從背後看得到（所以左右相反）', () => {
    const [front, back, ...rest] = printed('keychain');
    assert.equal(rest.length, 0);
    assert.ok(front.position.z > 0 && back.position.z < 0);
    assert.equal(front.material.side, THREE.FrontSide);
    assert.equal(back.material.side, THREE.BackSide);
    assert.equal(back.geometry, front.geometry); // 同一組座標：從背後看就是鏡像
    assert.equal(back.material.map, front.material.map);
});

test('看不穿的底材（紙、金屬）背面沒有圖', () => {
    assert.equal(printed('postcard').length, 1);
    assert.equal(printed('keychain', { material: 'gold' }).length, 1);
    assert.equal(printed('keychain', { material: 'glass' }).length, 2);
});

test('展示台上傳了材質貼圖（說明寫貼在背面與側面）：背面的圖案不蓋掉它', () => {
    const designFaces = printed('keychain', { map: { width: 4, height: 4 } }).filter(o => !o.material.userData.side);
    assert.equal(designFaces.length, 1);
});
