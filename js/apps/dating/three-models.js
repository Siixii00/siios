// 3D 模型：金工飾品、餐桌；頭和衣服人台在 three-head.js、three-outfit.js。Three.js 由 three-stage.js 載入後傳進來（THREE）。
import { METALS } from './design-specs.js';
export { buildHead } from './three-head.js';
export { buildMannequin } from './three-outfit.js';

// ───── 金工飾品 ─────
function gemMesh(THREE, stone, hex, r) {
    if (!stone) return null;
    if (stone === 5) return new THREE.Mesh(new THREE.SphereGeometry(r, 32, 24), new THREE.MeshStandardMaterial({ color: '#f6f2ea', roughness: 0.22, metalness: 0.15, envMapIntensity: 1.2 }));
    const faceted = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.08, metalness: 0.25, flatShading: true, emissive: hex, emissiveIntensity: 0.14, envMapIntensity: 1.6 });
    let geo, mat = faceted;
    if (stone === 1) geo = new THREE.IcosahedronGeometry(r, 1);
    else if (stone === 3) { geo = new THREE.OctahedronGeometry(r * 1.15); geo.scale(1, 1, 0.75); }
    else if (stone === 2) {
        const s = new THREE.Shape(); s.moveTo(0, -1); s.bezierCurveTo(-1.6, 0.1, -0.7, 1.3, 0, 0.45); s.bezierCurveTo(0.7, 1.3, 1.6, 0.1, 0, -1);
        geo = new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.18, bevelSegments: 2 });
        geo.center(); geo.scale(r * 0.8, r * 0.8, r * 0.8);
    } else if (stone === 4) {
        geo = new THREE.SphereGeometry(r, 20, 14);
        const p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0) { const f = 1 - (y / r) * 0.7; p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); p.setY(i, y * 1.4); } }
        geo.computeVertexNormals();
    } else {
        geo = new THREE.SphereGeometry(r, 32, 20); geo.scale(1, 0.85, 0.75);
        mat = new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.1, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, emissive: hex, emissiveIntensity: 0.1, envMapIntensity: 1.4 });
    }
    return new THREE.Mesh(geo, mat);
}

export function buildJewelry(THREE, v) {
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: METALS[v.metal].hex, metalness: 1, roughness: 0.2, envMapIntensity: 1.3, side: THREE.DoubleSide });
    const r = [0.22, 0.32, 0.45][v.size] ?? 0.32;
    const add = (geo, x = 0, y = 0, z = 0, mat = metal) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
    const stone = (x, y, z, rr = r, claws = true) => {
        const m = gemMesh(THREE, v.stone, v.stoneColor, rr);
        if (!m) return;
        m.position.set(x, y, z); g.add(m);
        if (claws && v.stone !== 5) for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; add(new THREE.CylinderGeometry(0.03, 0.045, rr * 1.1, 8), x + Math.cos(a) * rr * 0.9, y - rr * 0.35, z + Math.sin(a) * rr * 0.9); }
    };
    const ring = (R, tube) => new THREE.TorusGeometry(R, tube, 24, 72);
    // 麻花：兩股細繩互相繞著圓周前進
    class Rope extends THREE.Curve {
        constructor(R, a, k, phase) { super(); Object.assign(this, { R, a, k, phase }); }
        getPoint(t, target = new THREE.Vector3()) { const th = t * Math.PI * 2, r = this.R + this.a * Math.cos(this.k * th + this.phase); return target.set(r * Math.cos(th), r * Math.sin(th), this.a * Math.sin(this.k * th + this.phase)); }
    }
    const rope = (R, a, k, tube) => { for (const phase of [0, Math.PI]) add(new THREE.TubeGeometry(new Rope(R, a, k, phase), 420, tube, 8, true)); };
    const type = v.type;
    if (type === 0) { // 戒指
        const R = 1.3;
        if (v.style === 0) add(ring(R, 0.14));
        else if (v.style === 1) { add(new THREE.CylinderGeometry(R, R, 0.75, 72, 1, true)).rotation.x = Math.PI / 2; add(ring(R, 0.05), 0, 0, 0.37); add(ring(R, 0.05), 0, 0, -0.37); }
        else if (v.style === 2) { add(ring(R, 0.07), 0, 0, 0.17); add(ring(R, 0.07), 0, 0, -0.17); }
        else rope(R, 0.1, 12, 0.085);
        stone(0, R + r * 0.85, 0);
        g.rotation.set(-0.55, 0.3, 0);
    } else if (type === 1) { // 耳環
        if (v.style === 0) { add(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 12), 0, 0, -0.5).rotation.x = Math.PI / 2; if (v.stone) stone(0, 0, 0.05, r * 1.4, false); else add(new THREE.SphereGeometry(0.3, 24, 16)); }
        else if (v.style === 1) { add(new THREE.TorusGeometry(0.28, 0.04, 12, 32, Math.PI), 0, 1.7, 0); add(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 8), 0, 0.95, 0); stone(0, 0.1 - r * 0.2, 0, r * 1.5, false); if (!v.stone) add(new THREE.SphereGeometry(0.28, 20, 14), 0, 0.25, 0); }
        else if (v.style === 2) { add(ring(1.1, 0.09), 0, 0, 0); stone(0, -1.1 - r * 0.2, 0, r * 0.8, false); }
        else { add(ring(0.55, 0.15), 0, 0, 0); stone(0, -0.55, 0.05, r * 0.7, false); }
        g.position.y = v.style === 0 ? 0 : 0.2;
    } else if (type === 2) { // 項鍊
        const pts = [[-2.2, 1.7], [-1.6, 0.3], [-0.8, -0.7], [0, -1.05], [0.8, -0.7], [1.6, 0.3], [2.2, 1.7]].map(([x, y]) => new THREE.Vector3(x, y, 0));
        const curve = new THREE.CatmullRomCurve3(pts);
        if (v.style === 2) for (let i = 0; i <= 26; i++) { const p = curve.getPoint(i / 26); add(new THREE.SphereGeometry(0.14, 20, 14), p.x, p.y, p.z, new THREE.MeshStandardMaterial({ color: '#f6f2ea', roughness: 0.22, metalness: 0.15, envMapIntensity: 1.2 })); }
        else add(new THREE.TubeGeometry(curve, 90, v.style === 1 ? 0.1 : 0.045, 10, false));
        add(new THREE.TorusGeometry(0.1, 0.03, 8, 16), 0, -1.1, 0);
        stone(0, -1.25 - r * (v.style === 3 ? 1.5 : 1), 0, v.style === 3 ? r * 1.4 : r);
        g.position.y = 0.5;
    } else { // 手鍊
        const R = 1.5;
        if (v.style === 0) add(ring(R, 0.06));
        else if (v.style === 1) { add(new THREE.CylinderGeometry(R, R, 0.6, 72, 1, true)).rotation.x = Math.PI / 2; add(ring(R, 0.05), 0, 0, 0.3); add(ring(R, 0.05), 0, 0, -0.3); }
        else if (v.style === 2) for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; add(new THREE.SphereGeometry(0.17, 20, 14), Math.cos(a) * R, Math.sin(a) * R, 0); }
        else rope(R, 0.07, 16, 0.05);
        stone(0, -R - r * 0.6, 0, r * 0.85, false);
        g.rotation.set(-0.5, 0.3, 0);
    }
    return g;
}

// ───── 餐桌：點的菜擺在桌上 ─────
function dish(THREE, look, x, z) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    const white = new THREE.MeshStandardMaterial({ color: '#f6f2ea', roughness: 0.3, envMapIntensity: 0.8 });
    const food = new THREE.MeshStandardMaterial({ color: look.color, roughness: 0.6, envMapIntensity: 0.4 });
    const add = (geo, mat, px, py, pz) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); g.add(m); return m; };
    if (look.kind === 'bowl') {
        add(new THREE.SphereGeometry(0.8, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f6f2ea', roughness: 0.3, side: THREE.DoubleSide }), 0, 0.8, 0);
        add(new THREE.CylinderGeometry(0.72, 0.72, 0.04, 28), food, 0, 0.62, 0);
        add(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 20), white, 0, 0.05, 0);
    } else if (look.kind === 'cup') {
        add(new THREE.CylinderGeometry(0.4, 0.32, 0.7, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#f6f2ea', roughness: 0.3, side: THREE.DoubleSide }), 0, 0.4, 0);
        add(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 24), food, 0, 0.66, 0);
        add(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 24), white, 0, 0.06, 0);
        add(new THREE.TorusGeometry(0.2, 0.05, 8, 16, Math.PI), white, 0.45, 0.4, 0).rotation.z = -Math.PI / 2;
        add(new THREE.CylinderGeometry(0.75, 0.75, 0.05, 28), white, 0, 0.02, 0).position.y = 0.02;
    } else if (look.kind === 'cake') {
        add(new THREE.CylinderGeometry(0.85, 0.85, 0.06, 28), white, 0, 0.03, 0);
        add(new THREE.CylinderGeometry(0.5, 0.5, 0.45, 24, 1, false, 0, Math.PI * 0.75), food, 0, 0.3, 0);
        add(new THREE.SphereGeometry(0.1, 12, 10), new THREE.MeshStandardMaterial({ color: '#c8365a', roughness: 0.4 }), 0.18, 0.58, 0.18);
    } else if (look.kind === 'skewer') {
        add(new THREE.CylinderGeometry(0.85, 0.85, 0.06, 28), white, 0, 0.03, 0);
        add(new THREE.CylinderGeometry(0.03, 0.03, 1.5, 8), new THREE.MeshStandardMaterial({ color: '#c9b48f' }), 0, 0.5, 0).rotation.z = 1.1;
        for (let i = 0; i < 3; i++) add(new THREE.SphereGeometry(0.2, 14, 10), food, -0.35 + i * 0.35, 0.35 + i * 0.28 - 0.1, 0);
    } else {
        add(new THREE.CylinderGeometry(0.9, 0.9, 0.06, 32), white, 0, 0.03, 0);
        const blob = add(new THREE.SphereGeometry(0.55, 20, 12), food, 0, 0.2, 0); blob.scale.set(1.1, 0.45, 1);
        add(new THREE.SphereGeometry(0.2, 12, 10), food, 0.3, 0.3, 0.2);
    }
    return g;
}

export function buildTable(THREE, items) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.3, 0.3, 48), new THREE.MeshStandardMaterial({ color: '#b98a5a', roughness: 0.7, envMapIntensity: 0.4 }));
    top.position.y = -0.2; g.add(top);
    const cloth = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.04, 48), new THREE.MeshStandardMaterial({ color: '#f1ece2', roughness: 0.9 }));
    cloth.position.y = -0.03; g.add(cloth);
    const n = Math.max(1, items.length), R = n === 1 ? 0 : n === 2 ? 1.1 : 1.45;
    items.forEach((it, i) => { const a = (i / n) * Math.PI * 2 + Math.PI / 2; g.add(dish(THREE, it.look || { kind: 'plate', color: '#d9a441' }, Math.cos(a) * R, Math.sin(a) * R)); });
    g.rotation.x = 0.45;
    return g;
}
