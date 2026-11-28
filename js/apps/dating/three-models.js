// 3D 模型：妝容用的頭、金工飾品。Three.js 由 three-stage.js 載入後傳進來（THREE）。
import { drawFace } from './design-draw.js';
import { METALS } from './design-specs.js';
import { SKINS, HAIR_COLORS, EYE_COLORS } from './pixel.js';

// ───── 頭：臉（含妝）畫在貼圖上，貼在橢圓球的正面 ─────
export function buildHead(THREE, v, look) {
    const g = new THREE.Group();
    const skin = SKINS[look.skin], hair = HAIR_COLORS[look.hairColor];
    const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = skin; ctx.fillRect(0, 0, 1024, 512);
    // 球的正面在貼圖橫向 25% 的位置；臉的範圍約水平 ±55°、垂直 ±45°
    drawFace(ctx, { cx: 256, cy: 256, w: 330, h: 270, v, skin, eye: EYE_COLORS[look.eyeColor], hair, oval: false });
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const gloss = v.base === 2;
    const head = new THREE.Mesh(new THREE.SphereGeometry(2, 64, 40), new THREE.MeshStandardMaterial({ map: tex, roughness: gloss ? 0.32 : v.base === 1 ? 0.9 : 0.62, metalness: 0, envMapIntensity: 0.5 }));
    head.scale.set(0.9, 1.08, 0.94); g.add(head);

    const hairMat = new THREE.MeshStandardMaterial({ color: hair, roughness: 0.5, envMapIntensity: 0.5 });
    // 頭頂與兩側的頭髮，前面留出額頭
    const cap = new THREE.Mesh(new THREE.SphereGeometry(2.1, 48, 28, Math.PI / 2 + 0.75, Math.PI * 2 - 1.5, 0, Math.PI * 0.62), hairMat);
    cap.scale.set(0.93, 1.1, 0.98); g.add(cap);
    const part = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, hairMat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); };
    const ball = new THREE.SphereGeometry(1, 24, 16);
    if ([2, 3, 6].includes(look.hair)) part(ball, 0, -1.2, -0.55, 1.75, 2.5, 1.2);
    else if (look.hair === 1) part(ball, 0, -0.45, -0.3, 1.9, 1.55, 1.5);
    else if (look.hair === 4) part(ball, 0, -0.2, -2.1, 0.55, 1.3, 0.55);
    else if (look.hair === 5) { part(ball, -2.0, -0.6, -0.2, 0.5, 1.4, 0.5); part(ball, 2.0, -0.6, -0.2, 0.5, 1.4, 0.5); }
    else if (look.hair === 7) part(ball, 0, 2.3, -0.2, 0.7, 0.7, 0.7);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.72, 1.3, 24), new THREE.MeshStandardMaterial({ color: skin, roughness: 0.7 }));
    neck.position.set(0, -2.15, -0.1); g.add(neck);
    for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), new THREE.MeshStandardMaterial({ color: skin, roughness: 0.7 })); ear.scale.set(0.5, 1, 0.8); ear.position.set(s * 1.82, -0.05, -0.05); g.add(ear); }
    g.position.y = 0.4;
    return g;
}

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

// ───── 人台：穿上衣服設計的樣子（顏色、花紋、袖長、版型、上下身、鞋襪、配件）─────
function patternTexture(THREE, pattern, hex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = hex; x.fillRect(0, 0, 128, 128);
    x.fillStyle = 'rgba(255,255,255,.4)'; x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 10;
    if (pattern === 1) for (let y = 0; y < 128; y += 32) x.fillRect(0, y, 128, 14);
    else if (pattern === 2) { for (let i = 0; i < 128; i += 42) { x.fillRect(i, 0, 12, 128); x.fillRect(0, i, 128, 12); } }
    else if (pattern === 3) { x.fillStyle = '#ffffff'; for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) { x.beginPath(); x.arc(16 + q * 32 + (r % 2) * 16, 16 + r * 32, 6, 0, Math.PI * 2); x.fill(); } }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2);
    return t;
}

export function buildMannequin(THREE, v, look) {
    const g = new THREE.Group();
    const skin = SKINS[look.skin], hairHex = HAIR_COLORS[look.hairColor];
    const mat = (hex, rough = 0.85, map = null) => new THREE.MeshStandardMaterial({ color: map ? '#ffffff' : hex, map, roughness: rough, envMapIntensity: 0.4, side: THREE.DoubleSide });
    const col = k => v[k]; // 衣服設計裡的顏色本來就是色碼
    const add = (geo, m, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
    const skinM = mat(skin, 0.7), top = col('topColor');
    const topM = mat(top, 0.85, v.topPattern ? patternTexture(THREE, v.topPattern, top) : null);
    const bottomM = mat(col('bottomColor'));
    const wide = [1, 1.18, 1.4][v.fit] ?? 1, onepiece = v.top === 2 || v.top === 6;
    // 頭與頭髮
    add(new THREE.SphereGeometry(0.62, 32, 24), skinM, 0, 2.55, 0);
    add(new THREE.SphereGeometry(0.66, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(hairHex, 0.55), 0, 2.58, -0.03);
    for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.06, 10, 8), mat('#2b2024', 0.4), s * 0.22, 2.55, 0.57);
    add(new THREE.CylinderGeometry(0.2, 0.24, 0.35, 16), skinM, 0, 1.95, 0);
    // 上身與袖子（袖長：無袖 0、短袖 0.55、七分袖 1.05、長袖 1.55）
    add(new THREE.CylinderGeometry(0.72 * wide, 0.6 * wide, 1.7, 24), topM, 0, 1.0, 0);
    const sleeve = [0, 0.55, 1.05, 1.55][v.sleeve] ?? 0.55;
    for (const s of [-1, 1]) {
        const arm = new THREE.Group(); arm.position.set(s * (0.86 * wide), 1.7, 0); arm.rotation.z = s * 0.14; g.add(arm);
        const part = (len, y, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * Math.sqrt(wide), 0.15, len, 12), m); o.position.y = y; arm.add(o); };
        part(1.6, -0.8, skinM);
        if (v.top !== 2 && sleeve > 0) part(sleeve, -sleeve / 2 + 0.05, topM);
        if (v.top === 2) part(1.3, -0.65, topM);
    }
    // 下身：洋裝、浴衣是整件；其他是褲子或裙子
    const legTop = -0.1;
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.2, 0.17, 2.1, 14), skinM, s * 0.3, legTop - 1.05, 0);
    if (onepiece) add(new THREE.CylinderGeometry(0.6 * wide, (v.top === 2 ? 0.95 : 1.15) * wide, v.top === 2 ? 2.2 : 1.5, 28), topM, 0, v.top === 2 ? -0.95 : -0.55, 0);
    else if (v.bottom === 0) for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.22 * Math.sqrt(wide), 0.19, 2.1, 14), bottomM, s * 0.3, legTop - 1.05, 0);
    else if (v.bottom === 1) for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.23, 0.22, 0.8, 14), bottomM, s * 0.3, legTop - 0.4, 0);
    else add(new THREE.CylinderGeometry(0.62 * wide, (v.bottom === 3 ? 1.0 : 0.95) * wide, v.bottom === 3 ? 2.0 : 0.95, v.bottom === 4 ? 16 : 28), v.bottom === 4 ? new THREE.MeshStandardMaterial({ color: col('bottomColor'), roughness: 0.85, flatShading: true, side: THREE.DoubleSide }) : bottomM, 0, v.bottom === 3 ? -0.9 : -0.55, 0);
    // 襪子與鞋
    if (v.socks) for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.19, 0.17, v.socks === 1 ? 0.35 : 0.9, 12), mat(v.socks === 2 ? '#2b2830' : '#f4f1ea'), s * 0.3, -2.0, 0);
    const shoeM = mat(col('shoeColor'), 0.6);
    for (const s of [-1, 1]) {
        add(new THREE.BoxGeometry(0.4, v.shoes === 1 ? 0.7 : 0.25, 0.7), shoeM, s * 0.3, v.shoes === 1 ? -2.0 : -2.2, 0.1);
        if (v.shoes === 4) add(new THREE.BoxGeometry(0.4, 0.15, 0.55), mat('#8a5a3a'), s * 0.3, -2.4, 0.1);
    }
    // 配件
    const gear = col('gearColor'), gm = mat(gear, 0.7);
    if (v.headgear === 1 || v.headgear === 2) for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.2, 0.025, 8, 24), mat('#2b2830', 0.4), s * 0.23, 2.55, 0.6);
    if (v.headgear === 3) for (const s of [-1, 1]) add(new THREE.ConeGeometry(0.2, 0.45, 4), mat(hairHex, 0.55), s * 0.38, 3.15, 0, 0, -s * 0.3);
    if (v.headgear === 4) { add(new THREE.SphereGeometry(0.68, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), gm, 0, 2.62, 0); add(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 20, 1, false, -Math.PI / 2, Math.PI), gm, 0, 2.62, 0.45); }
    if (v.headgear === 5) { add(new THREE.SphereGeometry(0.7, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.6), gm, 0, 2.62, 0); add(new THREE.SphereGeometry(0.14, 12, 10), mat('#f4f1ea'), 0, 3.3, 0); }
    if (v.headgear === 6) add(new THREE.TorusGeometry(0.65, 0.06, 8, 32), gm, 0, 2.95, 0, Math.PI / 2 - 0.2);
    if (v.headgear === 7) add(new THREE.SphereGeometry(0.16, 14, 10), mat('#e86a8a'), 0.5, 3.0, 0.3);
    if (v.neckwear === 1) add(new THREE.TorusGeometry(0.34, 0.12, 10, 24), gm, 0, 1.85, 0, Math.PI / 2);
    if (v.neckwear === 2) add(new THREE.TorusGeometry(0.27, 0.03, 8, 24), mat('#2b2830', 0.4), 0, 1.9, 0, Math.PI / 2);
    if (v.neckwear === 3) for (const s of [-1, 1]) add(new THREE.ConeGeometry(0.16, 0.34, 8), gm, s * 0.16, 1.78, 0.5, 0, s * 1.5);
    if (v.bag === 1) add(new THREE.BoxGeometry(1.0 * wide, 1.2, 0.5), mat('#8a5a3a'), 0, 1.0, -0.6);
    if (v.bag === 2) add(new THREE.BoxGeometry(0.7, 0.55, 0.3), mat('#8a5a3a'), -1.0, 0.1, 0.1);
    if (v.bag === 3) add(new THREE.BoxGeometry(0.6, 0.55, 0.3), mat('#c9b48f'), 1.15, -0.55, 0.1);
    g.position.y = 0.3;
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
