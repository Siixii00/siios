import test from 'node:test';
import assert from 'node:assert/strict';
import { FINISHES } from '../../js/apps/guzi-guide/data.js';
import { FINISH_LOOK, finishLook, bakedFinish, VIEWS, LIGHTS, LOOK_RANGE, SURFACE_RANGE, DEFAULT_LOOK, BACKGROUNDS, lightingOf, MOUNTS, isHang, isScene, CHARM_COLORS, SIZE_RATIO, ratioOf } from '../../js/apps/guzi-guide/look3d.js';
import { MATERIALS, formKinds, formOf, sizeMm, hangable } from '../../js/apps/guzi-guide/form3d.js';
const HEX = /^#[0-9a-f]{6}$/i;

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

// ───── 展示台：視角、燈光、背景 ─────

test('視角：正面是 0、背面是半圈，俯仰不會翻過頭', () => {
    assert.deepEqual(Object.keys(VIEWS), ['front', 'angle', 'back']);
    assert.equal(VIEWS.front.yaw, 0);
    assert.equal(VIEWS.back.yaw, Math.PI);
    for (const [id, v] of Object.entries(VIEWS)) {
        assert.ok(v.name && Number.isFinite(v.yaw) && Math.abs(v.pitch) <= 0.9, id); // 0.9 是舞台拖曳的上限
    }
});

test('燈光預設：顏色合法、環境光不為負；柔光棚是原本舞台的設定（舞台預設值是 1.7／0.55，改了這裡就等於改了舞台）', () => {
    for (const [id, l] of Object.entries(LIGHTS)) {
        assert.ok(l.name, id);
        assert.equal(l.sky.length, 2, `${id}.sky 是 [下, 上]`);
        for (const c of [...l.sky, l.key, l.rim]) assert.match(c, HEX, `${id} 的顏色 ${c}`);
        assert.ok(l.ambient >= 0 && l.ambient <= 1.5, `${id}.ambient`);
    }
    assert.deepEqual(LIGHTS.studio, { name: '柔光棚', sky: ['#7d726b', '#fff7ee'], key: '#ffffff', rim: '#ffe6d0', ambient: 0.55 });
    assert.ok(LIGHTS.night.ambient < LIGHTS.studio.ambient, '夜景比較暗');
});

test('預設值在滑桿範圍內、背景第一個是格紋（空字串）、其餘是合法顏色', () => {
    assert.ok(LIGHTS[DEFAULT_LOOK.light]);
    for (const k of Object.keys(LOOK_RANGE)) {
        const [lo, hi, step] = LOOK_RANGE[k];
        assert.ok(lo < hi && step > 0 && DEFAULT_LOOK[k] >= lo && DEFAULT_LOOK[k] <= hi, k);
    }
    assert.equal(BACKGROUNDS[0][0], '');
    assert.equal(DEFAULT_LOOK.bg, '');
    for (const [c, name] of BACKGROUNDS.slice(1)) assert.ok(HEX.test(c) && name, c);
    assert.equal(new Set(BACKGROUNDS.map(([c]) => c)).size, BACKGROUNDS.length, '背景不重複');
});

test('lightingOf：預設值照舊；不認得的燈光退回柔光棚；不是數字退回預設；超出範圍夾回去', () => {
    const d = lightingOf(DEFAULT_LOOK);
    assert.deepEqual([d.envPower, d.keyPower, d.azimuth], [1, 1, 27]);
    assert.deepEqual(d.sky, LIGHTS.studio.sky);
    assert.equal(lightingOf({ light: 'night' }).rim, LIGHTS.night.rim);
    assert.deepEqual(lightingOf({ light: '不存在' }), lightingOf({ light: 'studio' }));
    assert.deepEqual(lightingOf(), lightingOf({}));
    const bad = lightingOf({ env: 'x', key: NaN, azimuth: null });
    assert.deepEqual([bad.envPower, bad.keyPower, bad.azimuth], [1, 1, 27]);
    const hi = lightingOf({ env: 99, key: 99, azimuth: 999 }), lo = lightingOf({ env: -5, key: -5, azimuth: -999 });
    assert.deepEqual([hi.envPower, hi.keyPower, hi.azimuth], [LOOK_RANGE.env[1], LOOK_RANGE.key[1], LOOK_RANGE.azimuth[1]]);
    assert.deepEqual([lo.envPower, lo.keyPower, lo.azimuth], [LOOK_RANGE.env[0], LOOK_RANGE.key[0], LOOK_RANGE.azimuth[0]]);
    assert.equal(lightingOf({ key: 0 }).keyPower, 0, '主光可以關掉（0 不是「沒填」）');
});

// ───── 材質：底材庫、粗糙度與金屬度 ─────

test('底材庫：14 種、名稱不重複、數值在範圍內；只有布用設計稿的底色，其他都有自己的顏色', () => {
    const ids = Object.keys(MATERIALS);
    assert.equal(ids.length, 14);
    assert.equal(new Set(ids.map(i => MATERIALS[i].name)).size, 14, '按鈕上的名稱不重複');
    for (const [id, m] of Object.entries(MATERIALS)) {
        assert.ok(m.name, `${id} 要有名稱`);
        assert.ok(m.color === null || HEX.test(m.color), `${id}.color`);
        assert.ok(m.rough >= 0 && m.rough <= 1 && m.metal >= 0 && m.metal <= 1, `${id} 粗糙度與金屬度`);
        if ('opacity' in m) assert.ok(m.opacity > 0 && m.opacity < 1, `${id}.opacity`);
    }
    assert.deepEqual(ids.filter(i => MATERIALS[i].color === null), ['cloth'], '換成別的底材才看得出顏色變了');
});

test('商品登記用的材質都在底材庫裡（展示台換回「原本」才有東西可以回）', () => {
    for (const k of formKinds()) {
        const f = formOf(k);
        if (f.type !== 'solid') assert.ok(MATERIALS[f.material], `${k} 的材質 ${f.material}`);
    }
});

test('細調滑桿：預設是 null（不動）；粗糙度最小不是 0（全光滑的面反射不到環境、會黑一片）；「原本」不是底材庫的一種', () => {
    assert.equal(DEFAULT_LOOK.rough, null);
    assert.equal(DEFAULT_LOOK.metal, null);
    assert.equal(DEFAULT_LOOK.material, '');
    assert.equal(MATERIALS[DEFAULT_LOOK.material], undefined);
    for (const [k, [lo, hi, step]] of Object.entries(SURFACE_RANGE)) assert.ok(lo < hi && step > 0 && hi <= 1 && lo >= 0, k);
    assert.ok(SURFACE_RANGE.rough[0] > 0);
});

// ───── 擺放與尺寸 ─────

test('每一種商品都登記了真實尺寸：板狀有厚度、圓柱與立體實物沒有（厚度從 3D 量）', () => {
    for (const k of formKinds()) {
        const s = sizeMm(k), f = formOf(k);
        assert.notDeepEqual(s, sizeMm('不存在'), `${k} 沒有登記尺寸`);
        assert.ok(s.long >= 15 && s.long <= 2000, `${k}.long = ${s.long}（毫米）`);
        if (f.type === 'plate') assert.ok(s.thick > 0 && s.thick <= s.long, `${k}.thick = ${s.thick}`);
        else assert.equal(s.thick, null, `${k} 不是板狀，厚度要從模型量`);
    }
    assert.deepEqual(sizeMm('不存在'), { long: 100, thick: null });
    assert.equal(sizeMm('badge').long, 58, '最常見的 58 公釐吧唧');
});

test('hangable：小、薄、沒有底座的板狀商品，加扭蛋與絨毛玩偶才掛得起來', () => {
    for (const k of ['badge', 'keychain', 'charm_heart', 'acrylic_card', 'omamori', 'photocard', 'capsule', 'plush']) assert.equal(hangable(k), true, k);
    for (const k of ['standee', 'lightstand', 'poster', 'mug', 'tumbler', 'cushion', 'tin', 'keycap', 'figure', 'cd', 'vinyl', 'umbrella', '不存在']) assert.equal(hangable(k), false, k);
    for (const k of formKinds()) if (hangable(k) && formOf(k).type === 'plate') assert.ok(sizeMm(k).long <= 200 && !formOf(k).base, k);
});

test('擺放：第一個是單件；掛件與場景互不重疊、都在清單裡；掛件顏色合法', () => {
    assert.equal(MOUNTS[0][0], '');
    const ids = MOUNTS.map(([id]) => id);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(new Set(MOUNTS.map(([, n]) => n)).size, MOUNTS.length, '按鈕名稱不重複');
    for (const id of ids.slice(1)) assert.equal(isHang(id) !== isScene(id), true, `${id} 不是掛件就是場景，不能兩者都是或都不是`);
    assert.ok(!isHang('') && !isScene(''));
    assert.deepEqual(ids.filter(isHang), ['ring', 'chain', 'beads', 'cord']);
    assert.deepEqual(ids.filter(isScene), ['desk', 'dish']);
    for (const [c, name] of CHARM_COLORS) assert.ok(HEX.test(c) && name, c);
    assert.equal(DEFAULT_LOOK.mount, '');
    assert.ok(CHARM_COLORS.some(([c]) => c === DEFAULT_LOOK.charm));
});

test('ratioOf：毫米數換成倍率，夾在 1/4～4；空白、0、負數、不是數字都當沒改', () => {
    assert.equal(ratioOf(58, 58), 1);
    assert.equal(ratioOf(50, 100), 2);
    assert.equal(ratioOf(50, 25), 0.5);
    assert.equal(ratioOf(50, 1), SIZE_RATIO[0], '太小夾回 1/4');
    assert.equal(ratioOf(50, 5000), SIZE_RATIO[1], '太大夾回 4 倍');
    for (const bad of [NaN, 0, -3, Infinity, undefined, null, '58']) assert.equal(ratioOf(50, bad), 1, String(bad));
    assert.equal(ratioOf(0, 10), 1, '原本是 0 就不除');
});
