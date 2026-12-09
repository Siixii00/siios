import test from 'node:test';
import assert from 'node:assert/strict';
import { FINISHES } from '../../js/apps/guzi-guide/data.js';
import { FINISH_LOOK, finishLook, bakedFinish } from '../../js/apps/guzi-guide/look3d.js';

// MeshPhysicalMaterial 認得的屬性（打錯字不會報錯，只是沒效果，所以用測試擋）。
// 純數字 0～1；emissiveIntensity 與 envMapIntensity 可以大於 1；glitter 與 foil 是自訂的（three-product.js 處理）
const UNIT = ['roughness', 'metalness', 'clearcoat', 'clearcoatRoughness'];
const KNOWN = [...UNIT, 'glitter', 'foil', 'emissive', 'emissiveIntensity', 'envMapIntensity'];

test('每一種工藝在 3D 都登記了材質：不多不少，一般工藝什麼都不改', () => {
    assert.deepEqual(Object.keys(FINISH_LOOK).sort(), Object.keys(FINISHES).sort());
    assert.deepEqual(FINISH_LOOK.plain, {});
});

test('工藝的材質欄位：名稱都是認得的、數值在合理範圍', () => {
    for (const [id, look] of Object.entries(FINISH_LOOK)) {
        for (const [k, v] of Object.entries(look)) {
            assert.ok(KNOWN.includes(k), `${id}.${k} 不是認得的材質屬性`);
            if (UNIT.includes(k)) assert.ok(typeof v === 'number' && v >= 0 && v <= 1, `${id}.${k} = ${v}`);
        }
        if ('emissive' in look) assert.match(look.emissive, /^#[0-9a-f]{6}$/i, `${id}.emissive`);
        if ('emissiveIntensity' in look) assert.ok(look.emissiveIntensity > 0 && look.emissiveIntensity <= 2, `${id}.emissiveIntensity`);
        if ('glitter' in look) assert.equal(look.glitter, true, `${id}.glitter 只有「有」，沒有就不要寫`);
        if ('foil' in look) {
            const [strength, density] = look.foil;
            assert.equal(look.foil.length, 2, `${id}.foil 是 [強度, 條紋密度]`);
            assert.ok(strength > 0 && strength <= 0.6, `${id}.foil 強度太大會把圖蓋掉：${strength}`);
            assert.ok(density > 0 && density <= 8, `${id}.foil 條紋密度：${density}`);
        }
    }
});

test('鐳射與雙閃是隨角度變色的彩虹箔；閃粉與雙閃有亮點；夜光自己發光；燙色是金屬', () => {
    assert.ok(FINISH_LOOK.laser.foil && FINISH_LOOK.holo.foil && !FINISH_LOOK.glitter.foil);
    assert.ok(FINISH_LOOK.glitter.glitter && FINISH_LOOK.holo.glitter && !FINISH_LOOK.laser.glitter);
    assert.ok(FINISH_LOOK.holo.foil[0] > FINISH_LOOK.laser.foil[0], '雙閃比鐳射更花');
    assert.ok(FINISH_LOOK.glow.emissiveIntensity > 0);
    assert.ok(FINISH_LOOK.emboss.metalness >= 0.3);
});

test('finishLook：不認得的工藝退回一般', () => {
    assert.equal(finishLook('laser'), FINISH_LOOK.laser);
    assert.equal(finishLook('不存在'), FINISH_LOOK.plain);
    assert.equal(finishLook(undefined), FINISH_LOOK.plain);
});

test('bakedFinish：3D 自己做彩虹箔的工藝，貼圖用「一般」（不重複畫 2D 的漸層）；其他工藝照原樣', () => {
    assert.equal(bakedFinish('laser'), 'plain');
    assert.equal(bakedFinish('holo'), 'plain');
    for (const f of ['plain', 'glitter', 'emboss', 'glow']) assert.equal(bakedFinish(f), f);
    assert.equal(bakedFinish('不存在'), '不存在', '不認得的不報錯，也不改它（2D 畫法本來就會略過）');
});
