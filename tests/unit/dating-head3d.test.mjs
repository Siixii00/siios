import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../../js/vendor/three.module.min.js';
import { buildHead, buildMannequin } from '../../js/apps/dating/three-models.js';
import { SKINS, HAIR_COLORS, HAIR_STYLES, BANGS, EYES, BROWS, MOUTHS, MARKS, OUTFIT_COLORS } from '../../js/apps/dating/pixel.js';
import { OUTFIT, sanitizeValues } from '../../js/apps/dating/design-specs.js';

// 貼圖畫在 canvas 上，這裡不真的畫：假畫布只把每一筆記下來
globalThis.document = { createElement: () => {
    const log = [];
    const ctx = new Proxy({}, {
        get: (t, k) => (k in t ? t[k] : (...a) => { log.push(k + a.join()); return { addColorStop: (...c) => log.push('stop' + c.join()) }; }),
        set: (t, k, v) => ((t[k] = v), log.push(`${k}=${v}`), true)
    });
    return { getContext: () => ctx, log };
} };

const v = { base: 0, blush: 1, blushColor: '#e8867c', eyeshadow: 1, shadowColor: '#b98a74', eyeliner: 1, lashes: 1, brows: 0, lips: 1, lipColor: '#c8566a', extras: 0 };
const look = (hair, bangs = 0) => ({ skin: 1, hairColor: 1, eyeColor: 0, hair, bangs });
const outfit = (extra = {}) => ({ ...sanitizeValues(OUTFIT, {}), ...extra });
const hairHex = new THREE.Color(HAIR_COLORS[1]).getHexString();
const isHair = hit => hit.object.material.color.getHexString() === hairHex;
const SKIN = SKINS[1];
const EVERY_LOOK = HAIR_STYLES.flatMap((_, hair) => BANGS.map((_, bangs) => look(hair, bangs)));

// THREE 的射線偵測會把人台十一萬多個三角形幾乎試過一遍，一條射線好幾毫秒，整支測試要跑十幾分鐘。
// 這裡把每 64 個相鄰三角形包一個盒子，射線沒穿過盒子就整包跳過；穿過的照 THREE.Mesh.raycast 的算法算，打到的東西和位置一模一樣
const CHUNK = 64 * 3, models = new WeakMap(), ray = new THREE.Ray(), point = new THREE.Vector3();
function prepare(root) {
    root.updateMatrixWorld(true);
    const meshes = [];
    root.traverse(mesh => {
        if (mesh.raycast === THREE.Object3D.prototype.raycast || Object.hasOwn(mesh, 'raycast')) return; // 群組本來就打不到；描邊線自己把 raycast 關掉了
        assert.equal(mesh.raycast, THREE.Mesh.prototype.raycast, `多了一種打得到的東西（${mesh.type}），firstHit 要跟著處理`);
        mesh.geometry.computeBoundingBox();
        meshes.push({ mesh, box: mesh.geometry.boundingBox.clone().expandByScalar(1e-6), toLocal: mesh.matrixWorld.clone().invert() });
    });
    return meshes;
}
function chunk({ attributes: { position }, index }) {
    const points = Array.from({ length: position.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(position, i));
    const corners = index ? Array.from(index.array, i => points[i]) : points;
    return Array.from({ length: Math.ceil(corners.length / CHUNK) }, (_, i) => {
        const tris = corners.slice(i * CHUNK, (i + 1) * CHUNK);
        return { tris, box: new THREE.Box3().setFromPoints(tris).expandByScalar(1e-6) };
    });
}
// 從 from 朝 to 看過去第一個打到的東西。模型被看過第一次之後就不能再改
function firstHit(root, from, to) {
    if (!models.has(root)) models.set(root, prepare(root));
    const direction = to.clone().sub(from).normalize();
    let first, near = Infinity;
    for (const part of models.get(root)) {
        ray.set(from, direction).applyMatrix4(part.toLocal);
        if (!ray.intersectsBox(part.box)) continue;
        const { mesh } = part, side = mesh.material.side;
        for (const { box, tris } of (part.chunks ||= chunk(mesh.geometry))) {
            if (!ray.intersectsBox(box)) continue;
            for (let i = 0; i < tris.length; i += 3) {
                const a = tris[i], b = tris[i + 1], c = tris[i + 2];
                if (!(side === THREE.BackSide ? ray.intersectTriangle(c, b, a, true, point) : ray.intersectTriangle(a, b, c, side === THREE.FrontSide, point))) continue;
                point.applyMatrix4(mesh.matrixWorld);
                const distance = from.distanceTo(point);
                if (distance < near) { near = distance; first = { object: mesh, point: point.clone() }; }
            }
        }
    }
    return first;
}

// 臉的貼圖座標（1024×512）→ 這顆頭表面上對到的那一點（世界座標）
function facePoint(group, px, py) {
    const face = group.getObjectByName('face'), uv = face.geometry.attributes.uv, pos = face.geometry.attributes.position;
    let best = 0, near = Infinity;
    for (let i = 0; i < uv.count; i++) {
        const d = (uv.getX(i) * 1024 - px) ** 2 + ((1 - uv.getY(i)) * 512 - py) ** 2;
        if (d < near) { near = d; best = i; }
    }
    face.updateWorldMatrix(true, false);
    return face.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, best));
}
// 從預覽的相機看向那一點，回傳第一個打到的東西
function seen(group, camera, [px, py]) {
    group.updateMatrixWorld(true);
    const hit = firstHit(group, new THREE.Vector3(...camera), facePoint(group, px, py));
    assert.ok(hit, '量測點沒打到模型');
    return hit;
}
const HEAD_CAM = [0, 0.4, 9.5], BODY_CAM = [0, 0, 11];
const CROWN = [206, 256, 306].flatMap(px => [50, 65, 80].map(py => [px, py]));
const FACE = { 左眉: [183, 226], 右眉: [329, 226], 左眼: [183, 283], 右眼: [329, 283], 左眼尾: [149, 283], 右眼尾: [363, 283], 鼻: [256, 323], 嘴: [256, 348] };

test('3D 頭：每種髮型和瀏海，頭頂都是頭髮', () => {
    for (const l of EVERY_LOOK) {
        const head = buildHead(THREE, v, l);
        for (const p of CROWN) assert.ok(isHair(seen(head, HEAD_CAM, p)), `髮型 ${l.hair} 瀏海 ${l.bangs}：${p} 沒有頭髮`);
    }
});

test('3D 頭：每種髮型和瀏海，眉毛、眼睛、鼻子、嘴巴都看得到', () => {
    for (const l of EVERY_LOOK) {
        const head = buildHead(THREE, v, l);
        for (const [name, p] of Object.entries(FACE)) assert.equal(seen(head, HEAD_CAM, p).object.name, 'face', `髮型 ${l.hair} 瀏海 ${l.bangs}：${name}被擋住`);
    }
});

test('3D 頭：圓臉，寬不小於高、下巴短而圓', () => {
    const face = buildHead(THREE, v, look(0)).getObjectByName('face'), pos = face.geometry.attributes.position;
    const widthAt = y => { let w = 0; for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getY(i) - y) < 0.08) w = Math.max(w, Math.abs(pos.getX(i))); return w; };
    assert.ok(widthAt(-1.5) / widthAt(0) > 0.58, `下巴附近寬度只有臉寬的 ${(widthAt(-1.5) / widthAt(0)).toFixed(2)}`);
    const size = new THREE.Box3().setFromBufferAttribute(pos).getSize(new THREE.Vector3()).multiply(face.scale);
    assert.ok(size.x >= size.y, `臉寬 ${size.x.toFixed(2)}、臉高 ${size.y.toFixed(2)}`);
});

test('3D 人台：Q 版比例，約 2.7 頭身', () => {
    const body = buildMannequin(THREE, outfit(), look(0));
    body.updateMatrixWorld(true);
    const height = o => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()).y;
    const ratio = height(body.getObjectByName('head')) / height(body);
    assert.ok(ratio > 0.35 && ratio < 0.40, `頭占全身的 ${ratio.toFixed(2)}`);
});

test('3D 人台：和妝容用同一顆Q 版的頭，五官露出來、頭頂有頭髮', () => {
    const body = buildMannequin(THREE, outfit(), look(0, 0));
    assert.ok(body.getObjectByName('face')?.material.map, '人台的頭沒有畫臉');
    for (const [name, p] of Object.entries(FACE)) assert.equal(seen(body, BODY_CAM, p).object.name, 'face', `${name}被擋住`);
    assert.ok(isHair(seen(body, BODY_CAM, [256, 65])), '頭頂沒有頭髮');
});

test('3D 人台：衣服的每一個選項都做得出來', () => {
    for (const f of OUTFIT.fields.filter(f => f.kind === 'choice')) {
        f.options.forEach((_, i) => assert.doesNotThrow(() => buildMannequin(THREE, outfit({ [f.key]: i }), look(0)), `${f.label} ${i}`));
    }
});

test('3D 人台：長褲蓋到鞋面，腳踝不會露出膚色', () => {
    const skinHex = new THREE.Color(SKIN).getHexString();
    for (const bottom of [0, 5, 7]) for (const shoes of OUTFIT.fields.find(f => f.key === 'shoes').options.map((_, i) => i)) {
        const g = buildMannequin(THREE, outfit({ top: 0, bottom, shoes, socks: 0 }), look(0));
        g.updateMatrixWorld(true);
        const body = g.children[0], from = new THREE.Vector3(...BODY_CAM);
        const from0 = [2, 4, 5].includes(shoes) ? -2.0 : -2.12; // 涼鞋、木屐、瑪麗珍本來就露腳背，只看腳踝
        for (const x of [-0.3, -0.24, -0.18, 0.18, 0.24, 0.3]) for (let y = from0; y <= -1.9; y += 0.01) {
            const hit = firstHit(g, from, body.localToWorld(new THREE.Vector3(x, y, 0.2)));
            assert.ok(!hit || hit.object.material.color.getHexString() !== skinHex, `下身 ${bottom} 鞋子 ${shoes}：(${x}, ${y.toFixed(2)}) 露出膚色`);
        }
    }
});

// 從預覽相機看一排點，記下每一點打到什麼（顏色、有沒有貼圖、深度）；兩個選項記下來一樣，就是畫面上看不出差別
const span = (a, b, step) => Array.from({ length: Math.round((b - a) / step) + 1 }, (_, i) => a + i * step);
function signature(g, xs, ys, part = g.children[0]) {
    g.updateMatrixWorld(true);
    const from = new THREE.Vector3(...BODY_CAM);
    return ys.flatMap(y => xs.map(x => {
        const hit = firstHit(g, from, part.localToWorld(new THREE.Vector3(x, y, 0.2)));
        return hit ? hit.object.material.color.getHexString() + (hit.object.material.map ? 'm' : '') + hit.point.z.toFixed(2) : '-';
    })).join();
}
const REGION = {
    領口: [span(-0.36, 0.36, 0.03), span(1.0, 1.6, 0.03)],
    軀幹: [span(-0.46, 0.46, 0.02), span(0.24, 1.5, 0.02)],
    全身: [span(-1.1, 1.1, 0.04), span(-1.9, 1.5, 0.04)],
    腳: [span(-0.5, 0.5, 0.02), span(-2.5, -1.9, 0.02)]
};
function distinct(key, region, base = {}, part) {
    const n = OUTFIT.fields.find(f => f.key === key).options.length;
    const sigs = Array.from({ length: n }, (_, i) => { const g = buildMannequin(THREE, outfit({ ...base, [key]: i }), look(0)); return signature(g, ...REGION[region], part?.(g)); });
    const same = sigs.flatMap((s, i) => (sigs.indexOf(s) < i ? [`${sigs.indexOf(s)}＝${i}`] : []));
    assert.equal(same.length, 0, `${key} 看起來一樣的選項：${same.join('、')}`);
}

test('3D 人台：每一種上衣看起來都不一樣', () => distinct('top', '軀幹', { bottom: 0 }));
test('3D 人台：每一種領口看起來都不一樣', () => distinct('neckline', '領口', { top: 0 }));
test('3D 人台：每一種細節看起來都不一樣', () => distinct('detail', '軀幹', { top: 0 }));
test('3D 人台：每一種鞋子看起來都不一樣', () => distinct('shoes', '腳', { socks: 0, bottom: 1 }));
test('3D 人台：每一種襪子看起來都不一樣', () => distinct('socks', '腳', { bottom: 1 }));
test('3D 人台：每一種包包看起來都不一樣', () => distinct('bag', '全身'));
test('3D 人台：每一種頸部配件看起來都不一樣', () => distinct('neckwear', '領口'));
test('3D 人台：每一種頭上配件看起來都不一樣', () => {
    const n = OUTFIT.fields.find(f => f.key === 'headgear').options.length;
    const sigs = Array.from({ length: n }, (_, i) => { const g = buildMannequin(THREE, outfit({ headgear: i }), look(0)); return signature(g, span(-2.6, 2.6, 0.1), span(-2, 3.4, 0.1), g.getObjectByName('head')); });
    assert.equal(new Set(sigs).size, n, `只看得出 ${new Set(sigs).size} 種`);
});

test('3D 人台：每一種布料畫在上衣上的質感都不一樣', () => {
    const drawn = OUTFIT.fields.find(f => f.key === 'fabric').options.map((_, fabric) => {
        const top = buildMannequin(THREE, outfit({ fabric }), look(0)).getObjectByName('top');
        return top.material.map?.image.log.join() || '';
    });
    assert.equal(new Set(drawn).size, drawn.length, `只畫得出 ${new Set(drawn).size} 種`);
});

test('3D 人台：條紋襪有條紋', () => {
    const socks = [];
    buildMannequin(THREE, outfit({ socks: 3 }), look(0)).traverse(o => { if (o.name === 'sock') socks.push(o); });
    assert.equal(socks.length, 2);
    assert.ok(socks.every(s => s.material.map), '條紋襪是素色的');
});

test('3D 頭：每種髮型和瀏海都是一束束的髮片，不是一整片殼', () => {
    for (const l of EVERY_LOOK) {
        let locks = 0;
        buildHead(THREE, v, l).traverse(o => { if (o.name === 'lock') locks++; });
        assert.ok(locks >= 5, `髮型 ${l.hair} 瀏海 ${l.bangs}：只有 ${locks} 束`);
    }
});

test('3D 人台：下半身的衣服穿好，腰臀和大腿根不會露出膚色', () => {
    const skinHex = new THREE.Color(SKIN).getHexString();
    for (const top of [0, 4, 2, 6]) for (const bottom of [0, 1, 2, 3, 4]) for (const fit of [0, 2]) {
        const g = buildMannequin(THREE, outfit({ top, bottom, fit }), look(0));
        g.updateMatrixWorld(true);
        const body = g.children[0], from = new THREE.Vector3(...BODY_CAM);
        for (const x of [-0.42, -0.34, -0.24, -0.1, 0, 0.1, 0.24, 0.34, 0.42]) for (const y of [-0.15, -0.05, 0.05, 0.15, 0.25]) {
            const hit = firstHit(g, from, body.localToWorld(new THREE.Vector3(x, y, 0.2)));
            assert.ok(!hit || hit.object.material.color.getHexString() !== skinHex, `上衣 ${top} 下身 ${bottom} 版型 ${fit}：(${x}, ${y}) 露出膚色`);
        }
    }
    // 褲襠中間再掃密一點，藏在裡面的身體不能從布料穿出來
    for (const bottom of [0, 1]) for (const fit of [0, 2]) {
        const g = buildMannequin(THREE, outfit({ top: 0, bottom, fit }), look(0));
        g.updateMatrixWorld(true);
        const body = g.children[0], from = new THREE.Vector3(...BODY_CAM);
        for (let x = -0.1; x <= 0.1; x += 0.02) for (let y = -0.24; y <= 0.1; y += 0.02) {
            const hit = firstHit(g, from, body.localToWorld(new THREE.Vector3(x, y, 0.2)));
            assert.ok(!hit || hit.object.material.color.getHexString() !== skinHex, `下身 ${bottom} 版型 ${fit}：(${x.toFixed(2)}, ${y.toFixed(2)}) 露出膚色`);
        }
    }
});

test('3D 頭：每個頭髮零件都上了顏色，不會有黑掉的', () => {
    for (let hair = 0; hair < HAIR_STYLES.length; hair++) {
        buildHead(THREE, v, look(hair)).traverse(m => {
            if (m.isMesh && m.material.vertexColors) assert.ok(m.geometry.attributes.color, `髮型 ${hair} 有零件沒上色`);
        });
    }
});

test('3D 頭：鮑伯比短髮長', () => {
    const lowest = hair => { let y = Infinity; buildHead(THREE, v, look(hair)).traverse(m => { if (m.name === 'lock') { m.geometry.computeBoundingBox(); y = Math.min(y, m.geometry.boundingBox.min.y); } }); return y; };
    assert.ok(lowest(1) < lowest(0) - 0.25, `鮑伯 ${lowest(1).toFixed(2)}、短髮 ${lowest(0).toFixed(2)}`);
});

test('3D 頭：角色設定的眼型、眉毛、嘴巴、點綴都畫到臉上', () => {
    const painted = l => buildHead(THREE, v, l).getObjectByName('face').material.map.image.log.join();
    for (const [key, list] of [['eyes', EYES], ['brows', BROWS], ['mouth', MOUTHS], ['mark', MARKS]]) {
        assert.equal(new Set(list.map((_, i) => painted({ ...look(0), [key]: i }))).size, list.length, key);
    }
});

test('3D 人台：腮紅跟著角色設定', () => {
    const painted = blush => buildMannequin(THREE, outfit(), { ...look(0), blush }).getObjectByName('face').material.map.image.log.join();
    assert.equal(new Set([0, 1, 2].map(painted)).size, 3);
});

test('3D 人台：外搭每一款看得出來，上衣、洋裝外面都穿得上', () => {
    distinct('outer', '軀幹'); distinct('outer', '軀幹', { top: 6 }); distinct('outer', '全身', { top: 0, bottom: 0 });
});

test('3D 人台：外搭色換了看得出來', () => {
    for (let outer = 1; outer < 6; outer++) {
        const sig = hex => signature(buildMannequin(THREE, outfit({ outer, outerColor: hex }), look(0)), ...REGION.軀幹);
        assert.notEqual(sig('#b4503f'), sig('#5b7a52'), '外搭 ' + outer);
    }
});

test('3D 人台：每一種下身、上衣都長得不一樣（含新款）', () => {
    distinct('bottom', '全身'); distinct('top', '全身');
});

// 從背後看身體下半部：記下每一點打到什麼
function behind(g, y0, y1) {
    g.updateMatrixWorld(true);
    const body = g.children[0], V = (x, y, z) => body.localToWorld(new THREE.Vector3(x, y, z));
    return span(y0, y1, 0.015).flatMap(y => span(-0.36, 0.36, 0.06).map(x => {
        const hit = firstHit(g, V(x, y, -8), V(x, y, 0));
        return hit ? hit.object.material.color.getHexString() + (hit.object.material.map ? 'm' : '') + hit.point.z.toFixed(2) : '-';
    })).join();
}

test('3D 人台：裡面的衣服不會從外搭背後穿出來', () => {
    for (const [outer, low] of [[1, 0.2], [3, 0.26], [4, -0.8]]) for (const bottom of [0, 2, 3, 4]) for (const top of [0, 4]) {
        const shot = patch => behind(buildMannequin(THREE, outfit({ outer, top, bottom, ...patch }), look(0)), low, 0.48);
        assert.equal(shot({ topColor: '#b4503f' }), shot({ topColor: '#5b7a52' }), `外搭 ${outer}、下身 ${bottom}、上衣 ${top}：上衣穿出來`);
        if (outer === 4) assert.equal(shot({ bottomColor: '#b4503f' }), shot({ bottomColor: '#5b7a52' }), `大衣、下身 ${bottom}、上衣 ${top}：下身穿出來`);
    }
});

test('3D 人台：長版大衣越往下越寬，不會撐開又縮回去', () => {
    for (const p of [{ bottom: 0 }, { bottom: 2 }, { bottom: 3 }, { bottom: 4 }, { bottom: 6 }, { top: 2 }, { top: 6 }, { top: 10 }]) {
        const pos = buildMannequin(THREE, outfit({ outer: 4, ...p }), look(0)).getObjectByName('outer').geometry.attributes.position;
        const widest = new Map();
        for (let i = 0; i < pos.count; i++) { const y = +pos.getY(i).toFixed(3); widest.set(y, Math.max(widest.get(y) || 0, Math.abs(pos.getX(i)))); }
        const rings = [...widest].filter(([y]) => y < 0.4).sort((a, b) => a[0] - b[0]);
        for (let i = 1; i < rings.length; i++) assert.ok(rings[i - 1][1] >= rings[i][1] - 0.01, `${JSON.stringify(p)}：y=${rings[i - 1][0]} 寬 ${rings[i - 1][1].toFixed(2)}，上面一圈 ${rings[i][1].toFixed(2)}`);
    }
});

test('3D 人台：浴衣、洋裝穿在外搭裡面，背後和兩側不會穿出來', () => {
    for (const outer of [1, 3, 4, 5]) for (const top of [2, 6]) { // 背心沒有袖子，只看背後
        const shot = topColor => {
            const g = buildMannequin(THREE, outfit({ outer, top, topColor }), look(0)), low = { 3: 0.26, 5: 0.5 }[outer] ?? 0.2;
            g.getObjectByName('head').removeFromParent();
            g.updateMatrixWorld(true);
            const body = g.children[0], V = (x, y, z) => body.localToWorld(new THREE.Vector3(x, y, z));
            const sides = span(low, outer === 5 ? low - 1 : 0.5, 0.02).flatMap(y => [-0.3, -0.18].flatMap(z => [-8, 8].map(x =>
                firstHit(g, V(x, y, z), V(0, y, z))?.object.material.color.getHexString() || '-'))).join();
            return behind(g, low, 0.75) + sides;
        };
        assert.equal(shot(OUTFIT_COLORS[3]), shot('#5b7a52'), `外搭 ${outer}、上衣 ${top}`);
    }
});

test('3D 人台：長褲蓋住靴筒時，靴口和扣子不會浮在褲子外面', () => {
    for (const [bottom, shoes] of [[0, 1], [7, 1], [5, 1], [5, 6]]) {
        const legs = kind => signature(buildMannequin(THREE, outfit({ top: 0, bottom, shoes: kind, socks: 0, shoeColor: '#b4503f' }), look(0)), span(-0.55, 0.55, 0.02), span(-1.98, -0.8, 0.01));
        assert.equal(legs(shoes), legs(3), `下身 ${bottom}、鞋子 ${shoes}`);
    }
});
