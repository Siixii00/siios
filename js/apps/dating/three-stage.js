// 3D 預覽：Three.js 用到才從 CDN 載入（鎖定版本；service worker 會快取 jsdelivr，第一次載入後離線也能用）。
// 提供舞台（光、相機、拖曳旋轉）和幾種模型的做法。載入或 WebGL 失敗時，呼叫端要退回平面預覽。
import { drawNailTexture } from './nail-draw.js';

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
let loading = null;
export const loadThree = () => (loading ||= import(THREE_URL).catch(e => { loading = null; throw e; }));

export function webglOk() {
    try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}

export function disposeTree(obj) {
    obj.traverse(o => {
        o.geometry?.dispose?.();
        for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) { m.map?.dispose?.(); m.dispose?.(); }
    });
}

// 程式產生的環境光（一個漸層天空加三塊柔光板）：金屬需要有東西可以反射才會有金屬的樣子
function makeEnv(THREE, renderer) {
    const envScene = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
    const pos = sky.geometry.attributes.position, colors = [], lo = new THREE.Color('#7d726b'), hi = new THREE.Color('#fff7ee'), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) { c.lerpColors(lo, hi, (pos.getY(i) / 10 + 1) / 2); colors.push(c.r, c.g, c.b); }
    sky.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    envScene.add(sky);
    for (const [x, y, z, size] of [[5, 6, 4, 4], [-6, 3, 2, 3], [0, 8, -5, 5]]) {
        const box = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
        box.position.set(x, y, z); box.lookAt(0, 0, 0); envScene.add(box);
    }
    const pm = new THREE.PMREMGenerator(renderer);
    const tex = pm.fromScene(envScene, 0.03).texture;
    pm.dispose(); disposeTree(envScene);
    return tex;
}

// 在 host 裡建一個 3D 舞台。物件放進 stage.root：自己會輕輕左右擺動，拖曳可以轉。host 離開畫面後會自動收掉
export async function createStage(host, { height = 280, cam = [0, 0, 11], look = [0, 0, 0] } = {}) {
    if (!webglOk()) throw new Error('這台裝置不支援 3D');
    const THREE = await loadThree();
    const width = host.clientWidth || 320;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const el = renderer.domElement;
    el.style.cssText = 'width:100%;height:100%;display:block;touch-action:none;cursor:grab';
    host.replaceChildren(el);

    const scene = new THREE.Scene();
    scene.environment = makeEnv(THREE, renderer);
    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
    camera.position.set(...cam); camera.lookAt(...look);
    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(3, 5, 6); scene.add(key);
    const rim = new THREE.DirectionalLight(0xffe6d0, 0.8); rim.position.set(-4, 2, -3); scene.add(rim);
    const root = new THREE.Group(); scene.add(root);

    let drag = null, sway = true, userY = 0, t0 = performance.now(), raf = 0, dead = false;
    el.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; sway = false; el.style.cursor = 'grabbing'; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', e => {
        if (!drag) return;
        userY += (e.clientX - drag.x) * 0.01;
        root.rotation.x = Math.max(-0.9, Math.min(0.9, root.rotation.x + (e.clientY - drag.y) * 0.01));
        drag = { x: e.clientX, y: e.clientY };
    });
    const end = () => { drag = null; el.style.cursor = 'grab'; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);

    const dispose = () => { dead = true; cancelAnimationFrame(raf); scene.environment?.dispose?.(); disposeTree(scene); renderer.dispose(); };
    const loop = () => {
        if (dead) return;
        if (!host.isConnected) return dispose();
        root.rotation.y = sway ? Math.sin((performance.now() - t0) / 1100) * 0.5 : userY;
        renderer.render(scene, camera);
        raf = requestAnimationFrame(loop);
    };
    loop();
    return {
        THREE, root, scene, camera, renderer, dispose,
        // 換新的模型：舊的收乾淨
        show(obj) { for (const c of [...root.children]) { root.remove(c); disposeTree(c); } root.add(obj); },
        resetView() { sway = true; userY = 0; root.rotation.x = 0; }
    };
}

// ───── 手：從手背看，手指朝上，指甲面向你 ─────
// canvases 沒給的話就不貼指甲。design 是 nails.js 的設計
const FINGER_SPEC = [ // 拇指、食指、中指、無名指、小指：[底部 x, y, 總長, 半徑, 往外傾斜]
    [-1.2, -0.9, 1.25, 0.27, 0.75], [-0.82, 0.55, 1.75, 0.225, 0.06], [-0.28, 0.7, 1.95, 0.23, 0], [0.27, 0.65, 1.8, 0.22, -0.04], [0.78, 0.45, 1.4, 0.19, -0.14]
];
const LEN_SCALE = [0.8, 1, 1.28];

export function buildHand(THREE, design, skin = '#f3cfae') {
    const hand = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.7 });
    const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), skinMat); palm.scale.set(1.28, 1.4, 0.5); palm.position.set(0, -0.5, 0); hand.add(palm);
    const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.74, 1.8, 20), skinMat); wrist.position.set(0, -2.3, -0.02); wrist.scale.z = 0.62; hand.add(wrist);
    FINGER_SPEC.forEach(([x, y, len, r, tilt], i) => {
        const finger = new THREE.Group(); finger.position.set(x, y, 0); finger.rotation.z = tilt; hand.add(finger);
        let parent = finger;
        const segs = [0.36, 0.3, 0.34];
        segs.forEach((frac, k) => {
            const segLen = len * frac;
            const joint = new THREE.Group(); if (k > 0) joint.rotation.x = -0.12; parent.add(joint);
            const cap = new THREE.Mesh(new THREE.CapsuleGeometry(r * (1 - k * 0.04), segLen, 6, 14), skinMat); cap.position.y = segLen / 2; joint.add(cap);
            const next = new THREE.Group(); next.position.y = segLen; joint.add(next); parent = next;
            if (k === 2 && design) {
                const arc = 2.3, rr = r * (1 - k * 0.04) * 1.018, arcLen = rr * arc;
                const nh = arcLen * 1.18 * LEN_SCALE[design.length] * 1.15;
                const canvas = document.createElement('canvas');
                drawNailTexture(canvas, design.fingers[i], design.shape, nh / arcLen, i + 1);
                const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
                const fin = design.fingers[i].finish;
                const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.04, roughness: fin === 1 ? 0.85 : fin === 3 ? 0.12 : 0.22, metalness: fin === 3 ? 0.55 : 0.04 });
                const nail = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, nh, 28, 1, true, -arc / 2, arc), mat);
                nail.position.y = segLen - nh / 2 + r * 0.3; joint.add(nail);
            }
        });
    });
    hand.position.y = 0.1;
    return hand;
}
