// 3D 的頭：臉（含妝）畫在貼圖上，頭髮是一束束有厚度的髮片。妝容預覽和衣服人台共用。
import { drawFace } from './design-draw.js';
import { SKINS, HAIR_COLORS, EYE_COLORS } from './pixel.js';
import { cel, outline, lathe } from './three-toon.js';

// 圓臉：臉頰鼓一點，下巴短而圓
function faceGeo(THREE) {
    const W = 64, geo = new THREE.SphereGeometry(2, W, 48), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), k = (Math.min(0, y) / 2) ** 2, cheek = 1 + 0.07 * Math.max(0, 1 - ((y / 2 + 0.4) / 0.4) ** 2);
        p.setX(i, p.getX(i) * (1 - 0.06 * k) * cheek);
        p.setY(i, y * (1 - 0.07 * k));
        p.setZ(i, p.getZ(i) * (1 - (p.getZ(i) > 0 ? 0.04 : 0.22) * k));
    }
    geo.computeVertexNormals();
    const n = geo.attributes.normal; // 貼圖接縫兩邊是同一個位置，法線要一樣，陰影才不會裂一條
    for (let i = 0; i < p.count; i += W + 1) {
        const avg = ['getX', 'getY', 'getZ'].map(get => (n[get](i) + n[get](i + W)) / 2);
        n.setXYZ(i, ...avg); n.setXYZ(i + W, ...avg);
    }
    return geo;
}

// ───── 頭髮 ─────
const clamp01 = x => Math.min(1, Math.max(0, x));
const ramp = (x, a, b) => clamp01((x - a) / (b - a));
// 底下那層罩子在正前方的髮際線（順序同 pixel.js 的 BANGS，π 的幾倍，從頭頂往下算）。比瀏海的髮尾高，髮束之間才看得出分開
const HAIRLINE = [0.32, 0.27, 0.26, 0.26, 0.27];
// 各髮型耳朵那一側垂到哪（順序同 HAIR_STYLES）：綁起來的髮型停在耳朵上面，耳朵露出來
const SIDE = [0.62, 0.8, 0.66, 0.66, 0.5, 0.5, 0.6, 0.5, 0.52, 0.5];
// 瀏海的每一束：[髮根的左右角度, 髮尾的左右角度, 髮尾往下到哪（π 的幾倍）, 半寬]。角度 0 是正前方，都停在眉毛上面或讓開眼睛
const both = list => list.flatMap(([a0, a1, tip, w]) => [[a0, a1, tip, w], [-a0, -a1, tip, w]]);
const BANG_LOCKS = [
    [-0.92, -0.61, -0.3, 0.01, 0.32, 0.63, 0.93].map((a, i) => [a * 0.45, a, i % 2 ? 0.392 : 0.412, 0.33]),
    [[-0.75, -0.98, 0.44, 0.3], [-0.72, -0.56, 0.36, 0.34], [-0.62, -0.12, 0.34, 0.38], [-0.5, 0.34, 0.37, 0.38], [-0.34, 0.78, 0.42, 0.36], [-0.2, 1.12, 0.5, 0.3]],
    both([[0.02, 0.32, 0.34, 0.32], [0.07, 0.64, 0.4, 0.36], [0.2, 1.06, 0.49, 0.32]]),
    both([[0.02, 0.22, 0.38, 0.28], [0.1, 0.66, 0.39, 0.32], [0.24, 1.04, 0.5, 0.3]]),
    [...both([[0.1, 0.62, 0.27, 0.36], [0.4, 1.06, 0.42, 0.3]]), [0, 0.12, 0.25, 0.34]]
];

// 照高度上色：下面暗一點，頭頂附近一圈斷續的亮光
function paint(THREE, geo) {
    const p = geo.attributes.position, color = [], shine = [];
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 - 0.2 * clamp01((1 - y) / 3.6);
        color.push(k, k, k);
        shine.push(Math.exp(-(((y - 1.42) / 0.15) ** 2)) * clamp01(z / 1.4) * clamp01(0.55 + 0.7 * Math.sin(Math.atan2(x, z) * 10)));
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    geo.setAttribute('aShine', new THREE.Float32BufferAttribute(shine, 1));
    return geo;
}

// 一束頭髮：沿著 points 走的扁水滴形，髮根圓、髮尾收尖。w 是半寬、h 是半厚；sharp 是一路削尖
function lockGeo(THREE, points, w, h, sharp) {
    const curve = new THREE.CatmullRomCurve3(points), N = 20, M = 12, pos = [], nor = [], index = [];
    const out = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i <= N; i++) {
        const t = i / N, c = curve.getPoint(t), along = curve.getTangent(t);
        out.set(c.x, c.y - Math.min(0, c.y), c.z).normalize(); // 朝外：下半部是離身體的中軸、上半部是離頭的中心
        side.crossVectors(along, out).normalize(); up.crossVectors(side, along).normalize();
        const k = sharp ? Math.max(0.02, (1 - t) ** 0.8) : Math.max(0.06, (t < 0.3 ? 0.6 + 0.4 * (t / 0.3) : 1) * (1 - t ** 4) ** 0.6);
        for (let j = 0; j <= M; j++) {
            const a = (j / M) * Math.PI * 2, cos = Math.cos(a), sin = Math.sin(a);
            v.copy(c).addScaledVector(side, cos * w * k).addScaledVector(up, sin * h * k);
            n.set(0, 0, 0).addScaledVector(side, cos / w).addScaledVector(up, sin / h).normalize();
            pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z);
        }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
        const a = i * (M + 1) + j, b = a + M + 1;
        index.push(a, b, a + 1, a + 1, b, b + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setIndex(index);
    return paint(THREE, geo);
}

// 頭髮的罩子：頭頂整圈蓋住，正面停在髮際線，過了眼角往下垂到 side，後腦勺一律蓋到脖子
function hairShell(THREE, r, front, side) {
    const geo = new THREE.SphereGeometry(r, 128, 24, 0, Math.PI * 2, 0, 1); // thetaLength 是 1，原本的角度就當比例用
    const p = geo.attributes.position, n = geo.attributes.normal, d = new THREE.Vector3();
    const smooth = t => t * t * (3 - 2 * t);
    for (let i = 0; i < p.count; i++) {
        d.fromBufferAttribute(p, i);
        const away = Math.atan2(d.x, d.z);
        const a = Math.abs(away), arch = front + 0.06 * Math.min(1, a / 0.8) ** 2;
        const low = arch + (side - arch) * smooth(ramp(a, 0.8, 1.15)) - (a > 0.95 && a < 2.1 ? 0.045 * Math.abs(Math.sin(a * 11)) : 0);
        const edge = low + (Math.max(low, 0.72) - low) * smooth(ramp(Math.abs(away), 1.8, 2.35));
        const theta = Math.acos(THREE.MathUtils.clamp(d.y / r, -1, 1)) * Math.PI * edge;
        d.set(Math.sin(away) * Math.sin(theta), Math.cos(theta), Math.cos(away) * Math.sin(theta));
        n.setXYZ(i, d.x, d.y, d.z);
        p.setXYZ(i, d.x * r, d.y * r, d.z * r);
    }
    return paint(THREE, geo);
}

// 後面的長髮：只圍後半圈的一整片，上面再疊髮束；wave 是捲度
function backHair(THREE, wave) {
    const curve = new THREE.SplineCurve([[0.3, -2.9], [1.0, -2.8], [1.6, -2.5], [1.95, -1.95], [2.1, -1.1], [2.12, -0.3], [2.0, 0.5]].map(([r, y]) => new THREE.Vector2(r, y))).getPoints(36);
    const geo = new THREE.LatheGeometry(curve, 72, Math.PI * 0.45, Math.PI * 1.1), p = geo.attributes.position;
    if (wave) {
        for (let i = 0; i < p.count; i++) { const k = 1 + wave * Math.sin(p.getY(i) * 4.5); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
        geo.computeVertexNormals();
    }
    return paint(THREE, geo);
}

function buildHair(THREE, g, look) {
    const style = look.hair, bangs = look.bangs, hex = HAIR_COLORS[look.hairColor];
    const hairMat = cel(THREE, { color: hex, vertexColors: true, side: THREE.DoubleSide }, 0.1, { shine: true, tint: [0.8, 0.72, 0.76] });
    const tie = cel(THREE, { color: '#e86a8a' }), ball = new THREE.SphereGeometry(1, 24, 16);
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    // 頭髮表面上的一點：az 左右角度、th 從頭頂往下（π 的幾倍）
    const on = (az, th, r = 2.2) => V(1.05 * r * Math.sin(th * Math.PI) * Math.sin(az), 1.02 * r * Math.cos(th * Math.PI), 1.04 * r * Math.sin(th * Math.PI) * Math.cos(az));
    const add = (geo, m, x = 0, y = 0, z = 0, line = 0.035) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); if (line) outline(THREE, o, line); return o; };
    const lock = (points, w, h = w * 0.34, line = 0.028, sharp = false) => { add(lockGeo(THREE, points, w, h, sharp), hairMat, 0, 0, 0, line).name = 'lock'; };
    // 從髮旋梳下來的一束：flick 是髮尾往外翹多少
    const comb = (a0, a1, tip, w, { r = 2.2, flick = 0 } = {}) => {
        const pts = [0, 0.25, 0.5, 0.75, 1].map(t => on(a0 + (a1 - a0) * t ** 1.4, 0.05 + (tip - 0.05) * t, r + 0.09 * Math.sin(Math.PI * t) - 0.06 * t ** 3 + flick * t ** 4));
        lock(pts, w);
    };

    add(hairShell(THREE, 2.16, HAIRLINE[bangs] ?? HAIRLINE[0], SIDE[style] ?? 0.62), hairMat, 0, 0, 0, 0.04).scale.set(1.05, 1.02, 1.04);
    (BANG_LOCKS[bangs] || BANG_LOCKS[0]).forEach(([a0, a1, tip, w], i) => comb(a0, a1, tip, w, { r: 2.2 + (i % 3) * 0.015 }));

    const long = style === 2 || style === 3, short = style === 8 || style === 9;
    // 鬢髮：耳朵前面兩束
    if (!short) for (const s of [-1, 1]) {
        const tip = style === 1 ? 0.84 : style === 0 ? 0.68 : 0.62;
        comb(s * 0.75, s * 1.2, tip - 0.08, 0.34, { r: 2.23 });
        comb(s * 1.05, s * 1.45, tip - 0.02, 0.44, { r: 2.2 });
    }
    // 後腦勺的髮束
    const nape = style === 1 ? 0.86 : style === 0 ? 0.73 : short ? 0.62 : 0.68;
    [1.72, 2.16, 2.6, 3.05].forEach((a, i) => { for (const s of [-1, 1]) comb(s * a * 0.92, s * a, nape + (i % 2) * 0.03, 0.46, { r: 2.2, flick: short ? 0.28 : style === 1 ? -0.05 : 0.1 }); });

    if (long) {
        const wave = style === 3 ? 0.17 : 0;
        add(backHair(THREE, wave && 0.035), hairMat).scale.set(1.06, 1, 1.05);
        // 垂下來的長髮束；最前面那兩束短一點、貼著臉頰，第二束落在肩膀前面
        for (const s of [-1, 1]) [1.22, 1.5, 1.95, 2.45, 2.95].forEach((a, i) => {
            const len = i ? 1 : 0.8, drop = i % 2 ? 0 : 0.25;
            const out = a > 1.8 ? 1 : 0; // 後面幾束只往外捲，往內擺會穿過後片
            const at = (r, y, k) => { const R = r + wave * (Math.sin(k) + out); return V(Math.sin(s * a) * R, y * len, Math.cos(s * a) * R); };
            lock([on(s * a, 0.3), on(s * a, 0.5, 2.28), at(2.3, -0.75, 0), at(2.28, -1.45, 2.4), at(2.15, -2.15, 4.8), at(1.85, -2.85 - drop, 7.2), at(1.5, -3.15 - drop, 8.6)], i ? 0.4 : 0.34);
        });
    } else if (style === 4) {
        for (const [dx, dy, dz, w] of [[0, 0, 0, 0.62], [0.35, -0.2, 0.3, 0.4], [-0.15, -0.35, -0.35, 0.42]])
            lock([V(1.35, 1.35, -1.25), V(2.25 + dx, 1.25 + dy * 0.3, -1.45 + dz), V(2.75 + dx, 0.1 + dy, -1.4 + dz), V(2.55 + dx, -1.25 + dy, -1.15 + dz), V(2.0 + dx, -2.1 + dy, -0.9 + dz)], w, w * 0.6);
        add(ball, tie, 1.42, 1.4, -1.25, 0.12).scale.setScalar(0.32);
    } else if (style === 5) {
        for (const s of [-1, 1]) {
            for (const [dx, dy, dz, w] of [[0, 0, 0, 0.56], [0.3, -0.25, 0.28, 0.34], [-0.2, -0.3, -0.3, 0.38]])
                lock([V(s * 2.15, 0.55, -0.3), V(s * (2.8 + dx), 0.25 + dy * 0.3, -0.35 + dz), V(s * (3.05 + dx), -0.75 + dy, -0.35 + dz), V(s * (2.85 + dx), -1.75 + dy, -0.25 + dz), V(s * (2.35 + dx), -2.4 + dy, -0.15 + dz)], w, w * 0.6);
            add(new THREE.TorusGeometry(0.46, 0.15, 10, 28), tie, s * 2.36, 0.48, -0.3, 0.03).rotation.set(0, Math.PI / 2, 0);
        }
    } else if (style === 6) {
        for (const s of [-1, 1]) {
            const knot = paint(THREE, ball.clone());
            for (let i = 0; i < 7; i++) { // 左右交錯的一節一節，看起來是編起來的
                const o = add(knot, hairMat, s * (2.02 + (i % 2 ? 0.1 : -0.1)), -0.95 - i * 0.32, 0.5, 0.07);
                o.scale.set(0.38 - i * 0.022, 0.25, 0.32 - i * 0.015); o.rotation.z = i % 2 ? 0.65 : -0.65;
            }
            add(ball, tie, s * 2.02, -3.2, 0.5, 0.18).scale.set(0.2, 0.13, 0.2);
            for (const dx of [-0.16, 0, 0.16]) lock([V(s * 2.02, -3.22, 0.5), V(s * (2.02 + dx), -3.5, 0.52), V(s * (2.02 + dx * 1.6), -3.78, 0.5)], 0.13);
        }
    } else if (style === 7) {
        add(paint(THREE, new THREE.SphereGeometry(0.76, 32, 20)), hairMat, 0, 2.42, -0.35, 0.05);
        for (let i = 0; i < 4; i++) { // 盤起來的幾圈
            const a0 = i * Math.PI / 2;
            lock([0, 0.4, 0.8, 1.2, 1.6, 2.0].map(k => V(Math.sin(a0 + k) * 0.8, 2.3 + k * 0.28, -0.35 + Math.cos(a0 + k) * 0.8)), 0.2, 0.12);
        }
        add(new THREE.TorusGeometry(0.55, 0.11, 10, 32), tie, 0, 1.98, -0.3, 0.03).rotation.x = Math.PI / 2;
    } else if (style === 8) {
        for (const [x, y, z] of [[0, 1, 0.05], [0.5, 0.88, 0.05], [-0.5, 0.88, 0.05], [0.9, 0.46, -0.1], [-0.9, 0.46, -0.1], [0, 0.82, -0.6], [0.6, 0.68, -0.5], [-0.6, 0.68, -0.5], [0.25, 0.95, 0.25], [-0.25, 0.95, 0.25], [0.95, 0.1, -0.45], [-0.95, 0.1, -0.45]]) {
            const d = V(x, y, z).normalize(), lean = V(0.22 + x * 0.1, 0.06, -0.12);
            lock([d.clone().multiplyScalar(1.9), d.clone().multiplyScalar(2.5).add(lean), d.clone().multiplyScalar(2.9).add(lean.multiplyScalar(2.4))], 0.5, 0.24, 0.028, true);
        }
    } else if (style === 9) {
        for (const s of [-1, 1]) {
            comb(s * 0.75, s * 1.2, 0.56, 0.3, { r: 2.23, flick: 0.18 });
            comb(s * 1.1, s * 1.75, 0.54, 0.36, { r: 2.2, flick: 0.4 });
        }
    }
}

// ───── 頭 ─────
export function buildHead(THREE, v, look) {
    const g = new THREE.Group(); g.name = 'head';
    const skin = SKINS[look.skin];
    const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = skin; ctx.fillRect(0, 0, 1024, 512);
    // 球的正面在貼圖橫向 25% 的位置；臉的範圍約水平 ±55°、垂直 ±45°
    const { eyes, brows, mouth, mark } = look;
    drawFace(ctx, { cx: 256, cy: 256, w: 330, h: 270, v, skin, eye: EYE_COLORS[look.eyeColor], hair: HAIR_COLORS[look.hairColor], oval: false, eyes, brows, mouth, mark });
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;

    const add = (geo, m, x = 0, y = 0, z = 0, line = 0.04, parent = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); if (line) outline(THREE, o, line); return o; };
    const soft = { tint: [0.93, 0.86, 0.85], width: 0.6 };
    const face = add(faceGeo(THREE), cel(THREE, { map: tex }, -0.2, soft)); face.name = 'face'; face.scale.set(1, 0.94, 0.95);
    const skinM = cel(THREE, { color: skin }, -0.04, soft);
    buildHair(THREE, g, look);
    // 脖子和一點肩膀（只有妝容預覽看得到；放到人台上會整組拿掉）
    const bust = new THREE.Group(); bust.name = 'neck'; g.add(bust);
    add(new THREE.CylinderGeometry(0.4, 0.46, 1.0, 24), skinM, 0, -2.0, -0.25, 0.04, bust);
    add(lathe(THREE, [[0.02, -3.75], [1.75, -3.65], [1.62, -3.1], [1.2, -2.75], [0.75, -2.55], [0.5, -2.36]], 48), cel(THREE, { color: '#ece4d8', side: THREE.DoubleSide }), 0, 0, -0.25, 0.04, bust).scale.z = 0.62;
    add(new THREE.TorusGeometry(0.49, 0.08, 10, 40), cel(THREE, { color: '#c9b39a' }), 0, -2.36, -0.25, 0.025, bust).rotation.x = Math.PI / 2;
    const ball = new THREE.SphereGeometry(1, 24, 16);
    for (const s of [-1, 1]) add(ball, skinM, s * 1.98, -0.38, -0.1, 0.13).scale.set(0.2, 0.36, 0.28);
    g.position.y = 0.4;
    return g;
}
