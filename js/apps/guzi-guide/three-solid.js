// 立體實物的 3D：公仔、絨毛玩偶、扭蛋、亞克力立方，用球、圓柱、方塊這些基本形狀照設計稿的 parts 組起來（不是從 2D 輪廓擠出來）。
// 臉（印刷範圍）是設計稿畫好的圖：公仔、玩偶、扭蛋把它貼在球面的一塊（faceCap，位置角度在 form3d.js 的 face），
// 亞克力立方則是浮在方塊中間的一張插片。部位表在 form3d.js，2D 正面圖在 canvas-solid.js，三邊要一起改。
// 只在瀏覽器裡用：呼叫端要處理「這台裝置不支援 3D」的錯誤，退回平面預覽。
import { outlineOf } from './canvas-render.js';
import { boundsOf } from './outline.js';
import { partsOf, solidOf } from './form3d.js';

const SIZE = 5; // 整件最長邊的長度，跟 three-product.js 的板狀商品一樣
const rad = d => (d * Math.PI) / 180;

// 印刷範圍外圍的方框（設計稿畫好的圖，圖層與工藝都在裡面；範圍外是透明的）
export function crop(design, art) {
    const b = boundsOf(outlineOf(design.kind, art.width, art.height, 'art')[0].outline);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(b.x1 - b.x0)); c.height = Math.max(1, Math.round(b.y1 - b.y0));
    c.getContext('2d').drawImage(art, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, 0, 0, c.width, c.height);
    return c;
}

export const texture = (THREE, canvas) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

// 球面上的一塊貼圖：中心的仰角 el、半個張角 half（度）。球的 UV 在局部範圍上是 0～1，所以整張臉剛好貼滿這一塊
function faceCap(THREE, r, canvas, { el, half }) {
    const e = rad(el), h = rad(half), phi = Math.min(Math.PI / 2, h / Math.cos(e)); // 越靠近上下，同樣的寬度要轉越大的水平角度
    const geo = new THREE.SphereGeometry(r * 1.004, 48, 32, Math.PI / 2 - phi, phi * 2, Math.PI / 2 - e - h, h * 2);
    return new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: texture(THREE, canvas), transparent: true, roughness: 0.45, clearcoat: 0.5, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }));
}

// 組模型的小工具：add(幾何, 材質, 位置, { scale, rot }) 放進同一個群組
export function kit(THREE) {
    const g = new THREE.Group();
    return {
        g,
        add(geo, mat, [x, y, z] = [0, 0, 0], { scale, rot } = {}) {
            const m = new THREE.Mesh(geo, mat);
            m.position.set(x, y, z);
            if (scale) m.scale.set(...scale);
            if (rot) m.rotation.set(...rot);
            g.add(m);
            return m;
        },
        ball: r => new THREE.SphereGeometry(r, 40, 28),
        plastic: (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2, ...o }),
        fur: color => new THREE.MeshPhysicalMaterial({ color, roughness: 1, sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.5) }),
        darker: color => new THREE.Color(color).multiplyScalar(0.75)
    };
}

// 公仔：大頭小身體站在圓底座上，髮型三種
function figure(THREE, design, art, solid) {
    const { g, add, ball, plastic, darker } = kit(THREE), p = partsOf(design), Y = 3.05;
    add(new THREE.CylinderGeometry(1.35, 1.4, 0.18, 48), plastic(p.base), [0, 0.09, 0]); // 底座
    for (const s of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.2, 0.22, 0.8, 24), plastic(darker(p.outfit)), [s * 0.3, 0.58, 0]); // 腿
        add(new THREE.CapsuleGeometry(0.14, 0.55, 8, 16), plastic(p.outfit), [s * 0.8, 1.55, 0], { rot: [0, 0, s * 0.3] }); // 手臂
        add(ball(0.16), plastic(design.bg), [s * 0.92, 1.18, 0.02]); // 手
    }
    add(new THREE.CylinderGeometry(0.52, 0.64, 1.15, 32), plastic(p.outfit), [0, 1.55, 0]); // 身體
    add(new THREE.SphereGeometry(1.25, 48, 32), plastic(design.bg), [0, Y, 0]); // 頭
    const hair = plastic(p.hair, { roughness: 0.55, side: THREE.DoubleSide });
    add(new THREE.SphereGeometry(1.31, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), hair, [0, Y, 0], { rot: [-0.6, 0, 0] }); // 頭髮：半球往後仰，前面露出臉、後面垂到後頸
    if (p.style === 'twin') for (const s of [-1, 1]) {
        add(ball(0.45), hair, [s * 1.35, Y - 0.35, -0.15], { scale: [0.8, 1.9, 0.8] }); // 馬尾
        add(ball(0.17), plastic(p.outfit), [s * 1.25, Y + 0.3, -0.1]); // 髮圈
    }
    if (p.style === 'bun') add(ball(0.5), hair, [0, Y + 1.15, -0.4]); // 包包頭
    const face = faceCap(THREE, 1.25, crop(design, art), solid.face);
    face.position.y = Y;
    g.add(face);
    return g;
}

// 絨毛玩偶：圓頭、胖身體、肚皮、手腳，耳朵三種；材質有一層絨毛的反光（sheen）
function plush(THREE, design, art, solid) {
    const { g, add, ball, fur } = kit(THREE), p = partsOf(design), main = fur(design.bg), Y = 3.15;
    add(ball(1.3), main, [0, 1.35, 0], { scale: [1, 1.05, 0.95] }); // 身體
    add(ball(0.9), fur(p.belly), [0, 1.3, 0.85], { scale: [1, 1.05, 0.5] }); // 肚皮
    add(ball(1.3), main, [0, Y, 0]); // 頭
    for (const s of [-1, 1]) {
        if (p.style === 'cat') {
            add(new THREE.ConeGeometry(0.5, 0.95, 24), main, [s * 0.85, Y + 1.1, 0], { rot: [0, 0, -s * 0.4] });
            add(new THREE.ConeGeometry(0.32, 0.65, 24), fur(p.inner), [s * 0.88, Y + 1.05, 0.15], { rot: [0, 0, -s * 0.4] });
        } else if (p.style === 'bunny') {
            add(ball(0.5), main, [s * 0.55, Y + 1.55, -0.1], { scale: [0.6, 2, 0.45], rot: [0, 0, -s * 0.15] });
            add(ball(0.5), fur(p.inner), [s * 0.55, Y + 1.55, 0.05], { scale: [0.35, 1.6, 0.3], rot: [0, 0, -s * 0.15] });
        } else {
            add(ball(0.45), main, [s * 0.95, Y + 0.95, 0]);
            add(ball(0.28), fur(p.inner), [s * 0.95, Y + 0.95, 0.22], { scale: [1, 1, 0.5] });
        }
        add(ball(0.45), main, [s * 1.35, 1.6, 0.15], { scale: [0.9, 1.3, 0.9], rot: [0, 0, s * 0.5] }); // 手
        add(ball(0.3), fur(p.paw), [s * 1.62, 1.2, 0.3]); // 掌心
        add(ball(0.55), fur(p.paw), [s * 0.65, 0.5, 0.55], { scale: [1, 0.8, 1.2] }); // 腳
    }
    const face = faceCap(THREE, 1.3, crop(design, art), solid.face);
    face.position.y = Y;
    g.add(face);
    return g;
}

// 扭蛋：上半透明、下半不透明的球，接縫一圈，放在底座上；臉是下半殼正面的圓形貼紙，透明的上半殼裡有一個小東西
function capsule(THREE, design, art, solid) {
    const { g, add, ball, plastic } = kit(THREE), p = partsOf(design), R = 1.9, Y = 2.6;
    add(new THREE.CylinderGeometry(0.95, 1.2, 0.75, 48), plastic(p.ring), [0, 0.375, 0]); // 底座
    const half = (from, mat) => add(new THREE.SphereGeometry(R, 56, 28, 0, Math.PI * 2, from, Math.PI / 2), mat, [0, Y, 0]);
    half(Math.PI / 2, plastic(design.bg, { clearcoat: 1, clearcoatRoughness: 0.1, side: THREE.DoubleSide })); // 下半殼
    add(ball(0.75), plastic(p.prize), [0, Y + 0.55, 0]); // 裡面的小東西
    half(0, plastic(p.top, { transparent: true, opacity: 0.5, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide, depthWrite: false })).renderOrder = 2; // 上半殼
    add(new THREE.TorusGeometry(R, 0.07, 16, 72), plastic(p.ring, { roughness: 0.3 }), [0, Y, 0], { rot: [Math.PI / 2, 0, 0] }); // 接縫
    const face = faceCap(THREE, R, crop(design, art), solid.face);
    face.position.y = Y;
    g.add(face);
    return g;
}

// 亞克力立方：透明的方塊、邊緣一圈亮線，中間浮著一張插片（臉，會微微發光），底下是有燈的底座
function cube(THREE, design, art) {
    const { g, add, plastic } = kit(THREE), p = partsOf(design), S = 3, cy = 0.42 + S / 2;
    add(new THREE.BoxGeometry(3.5, 0.4, 3.5), plastic(p.base), [0, 0.2, 0]); // 底座
    add(new THREE.BoxGeometry(3.3, 0.04, 3.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.base).lerp(new THREE.Color('#ffffff'), 0.75) }), [0, 0.41, 0]); // 燈面
    const face = crop(design, art), w = S * 0.75, tex = texture(THREE, face);
    add(new THREE.PlaneGeometry(w, (w * face.height) / face.width), new THREE.MeshStandardMaterial({
        map: tex, transparent: true, side: THREE.DoubleSide, roughness: 0.6, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.25
    }), [0, cy, 0]).renderOrder = 1; // 插片
    const box = add(new THREE.BoxGeometry(S, S, S), plastic(p.tint, { transparent: true, opacity: 0.3, roughness: 0.05, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }), [0, cy, 0]);
    box.renderOrder = 2; // 方塊最後畫，才會蓋在插片前面
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box.geometry), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }));
    edges.position.copy(box.position); edges.renderOrder = 3;
    g.add(edges);
    return g;
}

const BUILD = { figure, plush, capsule, acrylic_cube: cube };

// art：設計稿畫好的印刷範圍（只有底色、圖層、工藝，不含 2D 的外形與光影）。回傳放在原點、最長邊 SIZE 的群組
export const buildSolid = (THREE, design, art) => fitToSize(THREE, BUILD[design.kind](THREE, design, art, solidOf(design.kind)));

// 放在原點、最長邊縮放到 SIZE（音樂周邊 three-disc.js 也用）
export function fitToSize(THREE, model) {
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), root = new THREE.Group();
    model.position.sub(box.getCenter(new THREE.Vector3()));
    root.add(model);
    root.scale.setScalar(SIZE / Math.max(size.x, size.y, size.z));
    return root;
}
