// 3D 衣服人台：照衣服設計穿上（上衣款式、領口、細節、布料、花紋、袖長、版型、上下身、鞋襪、配件）。款式和平面小人（pixel.js）對得上。
import { buildHead } from './three-head.js';
import { SKINS, HAIR_COLORS, OUTFIT_COLORS, ONEPIECE, NO_PATTERN } from './pixel.js';
import { cel, outline, lathe, mix } from './three-toon.js';

// 人台臉上的淡淡自然妝；腮紅深淺照角色設定，化過的腮紅色、唇色也帶著
const natural = look => ({
    base: 0, blush: look.blush || look.blushColor ? 1 : 0, blushColor: look.blushColor || (look.blush === 2 ? '#ee6a6a' : '#f29a9a'),
    eyeshadow: 0, shadowColor: '#b98a74', eyeliner: 1, lashes: 0, brows: 0, lips: 1, lipColor: look.lipColor || '#d9757f', extras: 0
});
const WHITE = '#f4f1ea', GOLD = '#d9a441', RED = '#b4503f', NAVY = '#3f5a6e', INK = '#2b2830', LEATHER = '#8a5a3a';
// 上衣的剖面（半徑, 高度）；前後厚度是左右的 0.76 倍
const TORSO = [[0.4, 0.28], [0.37, 0.55], [0.43, 0.9], [0.49, 1.25], [0.47, 1.47], [0.27, 1.62], [0.15, 1.66]];
function radiusAt(y) {
    if (y <= TORSO[0][1]) return TORSO[0][0];
    for (let i = 1; i < TORSO.length; i++) {
        const [r0, y0] = TORSO[i - 1], [r1, y1] = TORSO[i];
        if (y <= y1) return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
    }
    return TORSO[TORSO.length - 1][0];
}
// 圓領、V 領、方領、一字領的開口下緣（x, y）
const OPENING = {
    0: [[-0.2, 1.6], [-0.15, 1.49], [-0.08, 1.42], [0, 1.4], [0.08, 1.42], [0.15, 1.49], [0.2, 1.6]],
    1: [[-0.2, 1.6], [-0.1, 1.38], [0, 1.14], [0.1, 1.38], [0.2, 1.6]],
    2: [[-0.19, 1.62], [-0.19, 1.28], [0, 1.28], [0.19, 1.28], [0.19, 1.62]],
    5: [[-0.37, 1.45], [-0.2, 1.33], [0, 1.31], [0.2, 1.33], [0.37, 1.45]]
};

function texture(THREE, draw, w, h, repeat) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
    return t;
}
// 上衣的底色、花紋、布料質感畫在同一張貼圖
function cloth(x, hex, pattern, fabric) {
    x.fillStyle = hex; x.fillRect(0, 0, 128, 128);
    x.fillStyle = 'rgba(255,255,255,.4)';
    if (pattern === 1) for (let y = 0; y < 128; y += 32) x.fillRect(0, y, 128, 14);
    else if (pattern === 2) for (let i = 0; i < 128; i += 42) { x.fillRect(i, 0, 12, 128); x.fillRect(0, i, 128, 12); }
    else if (pattern === 3) { x.fillStyle = '#ffffff'; for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) { x.beginPath(); x.arc(16 + q * 32 + (r % 2) * 16, 16 + r * 32, 6, 0, Math.PI * 2); x.fill(); } }
    const light = 'rgba(255,255,255,.22)', dark = 'rgba(40,20,20,.18)';
    if (fabric === 1) for (let i = 0; i < 128; i += 4) { x.fillStyle = (i * 7) % 12 < 6 ? 'rgba(255,255,255,.1)' : 'rgba(40,20,20,.09)'; x.fillRect(i, 0, 1, 128); x.fillRect(0, i, 128, 1); } // 亞麻：細經緯
    else if (fabric === 2) { // 絲綢：柔和的直向光澤
        const g = x.createLinearGradient(0, 0, 128, 0);
        for (const [at, k] of [[0, 0], [0.3, 0.34], [0.42, 0.06], [0.55, 0.2], [0.8, 0], [1, 0]]) g.addColorStop(at, 'rgba(255,255,255,' + k + ')');
        x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    } else if (fabric === 3) for (let i = 0, n = 7; i < 1100; i++) { // 羊毛：細毛粒
        n = (n * 137 + 29) % 16381; const px = n % 128; n = (n * 137 + 29) % 16381;
        x.fillStyle = i % 2 ? 'rgba(255,255,255,.2)' : 'rgba(40,20,20,.16)'; x.beginPath(); x.arc(px, n % 128, 1.3, 0, Math.PI * 2); x.fill();
    }
    else if (fabric === 4) { x.lineWidth = 2; x.strokeStyle = light; for (let i = -128; i < 128; i += 7) { x.beginPath(); x.moveTo(i, 128); x.lineTo(i + 128, 0); x.stroke(); } } // 牛仔：斜紋
    else if (fabric === 5) { x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.4)'; for (let r = 0; r < 8; r++) for (let q = 0; q < 8; q++) { x.beginPath(); x.arc(8 + q * 16 + (r % 2) * 8, 8 + r * 16, 6, 0, Math.PI * 2); x.stroke(); } } // 蕾絲：鏤空圈
    else if (fabric === 6) for (let i = 0; i < 128; i += 12) { x.fillStyle = dark; x.fillRect(i, 0, 3, 128); x.fillStyle = light; for (let y = 0; y < 128; y += 8) x.fillRect(i + 6, y, 4, 5); } // 針織：直條針目
}

export function buildMannequin(THREE, v, look) {
    const g = new THREE.Group();
    // 身體另外一組、壓矮一點：約 2.7 頭身的 Q 版比例
    const body = new THREE.Group(); body.scale.set(1.08, 0.8, 1.08); g.add(body);
    const skin = SKINS[look.skin], hairHex = HAIR_COLORS[look.hairColor];
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const mat = (hex, map = null) => cel(THREE, { color: map ? '#ffffff' : hex, map, side: THREE.DoubleSide });
    const add = (geo, m, x = 0, y = 0, z = 0, line = 0.016, parent = body) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); if (line) outline(THREE, o, line); return o; };
    const turn = (points, segments) => lathe(THREE, points, segments);
    const ball = new THREE.SphereGeometry(1, 24, 16);
    // 壓扁拉長的圓球：鞋、包、花瓣、蝴蝶結都用它
    const blob = (hex, [x, y, z], [sx, sy, sz], line = 0.016, parent = body) => { const o = add(ball, mat(hex), x, y, z, line && line / Math.max(sx, sy, sz), parent); o.scale.set(sx, sy, sz); return o; };
    const box = (w, h, d, hex, x, y, z, line = 0.012, parent = body) => add(new THREE.BoxGeometry(w, h, d), mat(hex), x, y, z, line, parent);
    const tube = (points, r, hex, parent = body, closed = false) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), Math.max(12, points.length * 3), r, 8, closed), mat(hex), 0, 0, 0, 0, parent);
    const ring = (rx, rz, y, r, hex, { waves = 0, amp = 0, parent = body, x = 0, z = 0 } = {}) => tube(Array.from({ length: 140 }, (_, i) => {
        const a = (i / 140) * Math.PI * 2, k = 1 + amp * Math.abs(Math.sin(a * waves / 2));
        return V(x + Math.sin(a) * rx * k, y, z + Math.cos(a) * rz * k);
    }), r, hex, parent, true);

    const skinM = cel(THREE, { color: skin, side: THREE.DoubleSide }, -0.04), tc = v.topColor;
    const td = mix(THREE, tc, '#000000', 0.28), tl = mix(THREE, tc, '#ffffff', 0.42);
    const bc = v.bottomColor, bd = mix(THREE, bc, '#000000', 0.35), bl = mix(THREE, bc, '#ffffff', 0.22);
    const sc = v.shoeColor, sd = mix(THREE, sc, '#000000', 0.4), gm = mat(v.gearColor), gl = mix(THREE, v.gearColor, '#ffffff', 0.35);
    const pattern = NO_PATTERN.includes(v.top) ? 0 : v.topPattern; // 浴衣、制服、外套、水手服沒有花紋
    const topM = mat(tc, pattern || v.fabric ? texture(THREE, x => cloth(x, tc, pattern, v.fabric), 128, 128, [3, 2]) : null);
    const bottomM = mat(bc);
    const wide = [1, 1.18, 1.4][v.fit] ?? 1, onepiece = ONEPIECE.includes(v.top);
    const pants = !onepiece && [0, 1, 5, 7].includes(v.bottom), skirted = !onepiece && !pants; // 長褲、短褲、寬褲、吊帶褲
    let skirtPts = null; // 目前裙子的剖面，外搭要套在它外面
    const tuck = points => (v.outer === 4 ? points.map(([r, y]) => [Math.min(r, 0.58 + (r - 0.58) * 0.45), y]) : points); // 長版大衣底下的傘裙收攏

    // ── 貼著衣服表面的東西 ──
    const surf = (x, y, lift = 0.014) => { const R = radiusAt(y), k = Math.max(-0.97, Math.min(0.97, x / (R * wide))); return V(x, y, R * 0.76 * wide * Math.sqrt(1 - k * k) + lift); };
    const cord = (pts, r, hex, lift) => tube(pts.flatMap(([x, y], i) => {
        if (!i) return [surf(x, y, lift)];
        const [px, py] = pts[i - 1];
        return [0.25, 0.5, 0.75, 1].map(t => surf(px + (x - px) * t, py + (y - py) * t, lift));
    }), r, hex);
    // 兩條邊之間鋪一塊布（翻領、口袋、領帶…）
    const patch = (left, right, m, lift = 0.012) => {
        const N = 16, M = 10, pos = [], nor = [], index = [];
        const at = (list, t) => { const s = t * (list.length - 1), i = Math.min(list.length - 2, Math.floor(s)), f = s - i; return [list[i][0] + (list[i + 1][0] - list[i][0]) * f, list[i][1] + (list[i + 1][1] - list[i][1]) * f]; };
        for (let i = 0; i <= N; i++) {
            const a = at(left, i / N), b = at(right, i / N);
            for (let j = 0; j <= M; j++) {
                const x = a[0] + (b[0] - a[0]) * j / M, y = a[1] + (b[1] - a[1]) * j / M, p = surf(x, y, lift);
                const n = V(x / (radiusAt(y) * wide), 0.15, (p.z - lift) / (radiusAt(y) * wide * 0.58)).normalize();
                pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z);
            }
        }
        for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        geo.setIndex(index);
        return add(geo, m, 0, 0, 0, 0);
    };
    const button = (x, y, hex, r = 0.032, lift = 0.03) => blob(hex, surf(x, y, lift).toArray(), [r, r, r * 0.7], 0.007);
    const bow = ([x, y, z], k, hex, parent = body) => {
        for (const s of [-1, 1]) {
            blob(hex, [x + s * 0.12 * k, y + 0.012 * k, z], [0.12 * k, 0.078 * k, 0.045 * k], 0.012, parent).rotation.z = s * 0.3;
            const tail = add(new THREE.CylinderGeometry(0.022 * k, 0.052 * k, 0.2 * k, 8), mat(hex), x + s * 0.06 * k, y - 0.12 * k, z, 0.008, parent);
            tail.rotation.z = s * 0.42; tail.scale.z = 0.4;
        }
        blob(hex, [x, y, z + 0.025 * k], [0.045 * k, 0.055 * k, 0.045 * k], 0.008, parent);
    };

    // 荷葉邊：往下往外張開的一圈波浪布
    const frill = (rx, rz, y, depth, hex, { waves = 22, parent = body } = {}) => {
        const N = waves * 8, pos = [], index = [];
        for (let i = 0; i <= N; i++) {
            const a = (i / N) * Math.PI * 2, w = Math.abs(Math.sin(a * waves / 2)), k = 1.07 + 0.09 * w;
            pos.push(Math.sin(a) * rx, y, Math.cos(a) * rz, Math.sin(a) * rx * k, y - depth * (0.75 + 0.35 * w), Math.cos(a) * rz * k);
        }
        for (let i = 0; i < N; i++) { const a = i * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setIndex(index); geo.computeVertexNormals();
        return add(geo, mat(hex), 0, 0, 0, 0, parent);
    };

    // ── 頭：和妝容是同一顆 ──
    const head = buildHead(THREE, natural(look), look);
    head.remove(head.getObjectByName('neck'));
    head.scale.setScalar(0.47); head.position.set(0, 2.15, 0); g.add(head);
    add(new THREE.CylinderGeometry(0.13, 0.15, 0.55, 20), skinM, 0, 1.69, -0.05);

    // ── 身體與上衣 ──
    add(turn([[0.02, -0.26], [0.28, -0.18], [0.41, 0], [0.36, 0.25], [0.3, 0.55], [0.37, 0.9], [0.43, 1.25], [0.42, 1.45], [0.22, 1.6], [0.02, 1.64]]), skinM, 0, 0, 0, 0).scale.set(0.88, 1, 0.6); // 藏在衣服裡，縮一點才不會從布料穿出來
    const cami = v.top === 8, camiTop = 1.24;
    const torso = add(turn(cami ? [...TORSO.filter(([, y]) => y < camiTop), [radiusAt(camiTop), camiTop]] : TORSO), topM); torso.scale.set(wide, 1, 0.76 * wide); torso.name = 'top';
    if (cami) add(turn([[radiusAt(1.2) - 0.012, 1.2], ...TORSO.filter(([, y]) => y > camiTop)]), skinM).scale.set(wide, 1, 0.76 * wide);

    // ── 手臂、圓手、袖子（袖長：無袖、短袖、七分袖、長袖）──
    const sleeve = v.top === 2 || v.top === 8 ? 0 : [0, 0.45, 0.95, 1.38][v.sleeve] ?? 0.45;
    const outerHex = v.outerColor, outerDark = mix(THREE, outerHex, '#000000', 0.3), outerLight = mix(THREE, outerHex, '#ffffff', 0.35);
    const outerCloth = { 1: 6, 2: 4, 4: 3, 5: 6 }[v.outer] ?? 0; // 開衫、背心是針織，牛仔外套是斜紋，大衣是羊毛
    const outerM = v.outer ? mat(outerHex, outerCloth ? texture(THREE, x => cloth(x, outerHex, 0, outerCloth), 128, 128, [3, 2]) : null) : null;
    const sleeved = v.outer && v.outer !== 5;
    const tucked = v.outer && v.outer !== 2; // 外搭蓋到腰：裡面的腰帶要貼身，凸出去的部分不畫
    const thick = v.top === 4 ? 1.12 : 1; // 毛衣厚一點
    for (const s of [-1, 1]) {
        const arm = new THREE.Group(); arm.position.set(s * 0.48 * wide, 1.38, 0); arm.rotation.z = s * 0.24; arm.scale.set(1.25, 0.94, 1.25); body.add(arm);
        add(turn([[0.02, -1.42], [0.075, -1.37], [0.085, -1.0], [0.085, -0.75], [0.105, -0.35], [0.12, 0], [0.09, 0.09], [0.02, 0.11]], 20), skinM, 0, 0, 0, 0.016, arm);
        blob(skin, [0, -1.5, 0], [0.11, 0.15, 0.095], 0.016, arm);
        blob(skin, [-s * 0.085, -1.43, 0.035], [0.045, 0.07, 0.045], 0.012, arm); // 大拇指
        const edge = (y, r, tube_, hex, opts) => ring(r, r, y, tube_, hex, { ...opts, parent: arm });
        if (sleeve) {
            add(turn([[0.148 * thick, -sleeve], [0.156 * thick, -sleeve / 2], [0.16 * thick, -0.08], [0.148 * thick, 0.02], [0.115, 0.085], [0.065, 0.12], [0.005, 0.132]], 24), topM, 0, 0, 0, 0.016, arm);
            edge(-sleeve, 0.15 * thick, v.top === 4 || v.top === 1 ? 0.035 : 0.018, v.top === 5 ? tl : v.top === 3 || v.top === 9 ? WHITE : v.top === 10 ? GOLD : td);
            if (v.top === 6 && !sleeved) add(ball, topM, 0, -0.06, 0, 0.08, arm).scale.set(0.21, 0.2, 0.21); // 泡泡袖
            if (v.detail === 2) frill(0.15 * thick, 0.15 * thick, -sleeve + 0.02, 0.1, tl, { waves: 9, parent: arm });
            if (v.detail === 7) edge(-sleeve - 0.035, 0.16, 0.022, WHITE, { waves: 18, amp: 0.1 });
        }
        if (v.top === 2 && !sleeved) { // 浴衣的寬袖（套了長袖外搭就收在裡面）
            add(turn([[0.31, -1.05], [0.235, -0.5], [0.18, 0.05], [0.02, 0.15]], 24), topM, 0, 0, 0, 0.016, arm);
            edge(-1.05, 0.31, 0.03, td);
        }
        if (sleeved) { // 外搭的長袖
            add(turn([[0.182, -1.36], [0.188, -0.7], [0.192, -0.08], [0.178, 0.03], [0.135, 0.105], [0.07, 0.14], [0.005, 0.15]], 24), outerM, 0, 0, 0, 0.016, arm);
            edge(-1.36, 0.184, v.outer === 1 ? 0.035 : 0.022, v.outer === 2 ? GOLD : outerDark);
        }
    }

    // ── 腿（襪子、靴筒都放大同樣的倍數，才套得住）──
    const limb = (geo, m, s, line = 0.016) => { const o = add(geo, m, s * 0.24, 0, 0, line); o.scale.set(1.25, 1, 1.25); return o; };
    for (const s of [-1, 1]) limb(turn([[0.02, -2.2], [0.095, -2.15], [0.1, -1.95], [0.14, -1.35], [0.125, -1.05], [0.17, -0.55], [0.175, -0.22], [0.125, -0.03], [0.02, 0.05]], 24), skinM, s);

    // ── 下身：洋裝、浴衣是整件；其他是褲子或裙子 ──
    let hemY = skirted ? 0.5 : 0.31, hemR = skirted ? 0.43 : 0.45, hemDepth = 0.76;
    const skirt = wideOne => { const points = tuck(wideOne); add(turn(points), topM).scale.set(wide, 1, 0.82 * wide); [hemR, hemY] = points[0]; hemDepth = 0.82; skirtPts = points; };
    if (v.top === 2) skirt([[0.72, -1.95], [0.62, -1.0], [0.57, 0], [0.42, 0.45]]);
    else if (v.top === 6) skirt([[1.05, -1.2], [0.78, -0.55], [0.57, 0.08], [0.42, 0.45]]);
    else if (v.top === 10) skirt([[0.5, -1.35], [0.49, -0.75], [0.54, -0.05], [0.42, 0.45]]); // 旗袍：合身的直筒
    else if (pants) {
        add(turn([[0.02, -0.31], [0.3, -0.25], [0.45, -0.07], [0.435, 0.2], [0.35, 0.45]]), bottomM).scale.set(wide, 1, 0.6 * wide);
        const front = (x, y) => V(x, y, 0.44 * 0.6 * wide * Math.sqrt(Math.max(0, 1 - (x / (0.45 * wide)) ** 2)) + 0.012);
        const long = v.bottom === 0 || v.bottom === 7, loose = v.bottom === 5;
        const leg = loose ? [[0.3, -2.08], [0.27, -1.5], [0.245, -0.95], [0.23, -0.45], [0.22, -0.05]] // 寬褲：越往下越寬
            : long && v.shoes === 6 ? [[0.17, -0.95], [0.2, -0.7], [0.22, -0.45], [0.22, -0.05]] // 塞進長靴
                : long ? [[0.18, -2.08], [0.19, -1.35], [0.18, -1.05], [0.22, -0.45], [0.22, -0.05]] : [[0.24, -0.8], [0.235, -0.4], [0.22, -0.05]];
        const k = 1.12 * Math.sqrt(wide);
        for (const s of [-1, 1]) {
            add(turn(leg, 24), bottomM, s * 0.24, 0, 0).scale.set(k, 1, k * 1.07);
            ring(leg[0][0] * k, leg[0][0] * k * 1.07, leg[0][1] + 0.035, 0.03, long || loose ? bd : bl, { x: s * 0.24 }); // 褲管反摺
            tube([front(s * 0.16, 0.17), front(s * 0.23, 0.05), front(s * 0.37, 0.02)], 0.011, bd); // 口袋
        }
        tube([front(0, 0.16), front(0, -0.06), V(0, -0.25, 0.3 * 0.6 * wide + 0.008)], 0.009, bd); // 中線
    } else {
        const points = tuck(v.bottom === 3 ? [[0.9, -1.85], [0.74, -1.0], [0.59, 0], [0.42, 0.48]] : v.bottom === 6 ? [[0.86, -1.25], [0.72, -0.7], [0.59, 0.03], [0.42, 0.48]] : [[0.92, -0.8], [0.74, -0.35], [0.59, 0.05], [0.42, 0.48]]);
        skirtPts = points;
        let geo = turn(points, 36);
        if (v.bottom === 4) { // 百褶：隔一條往內收，面做成硬邊
            const p = geo.attributes.position;
            for (let i = 0; i < p.count; i++) if (Math.floor(i / points.length) % 2 && i % points.length < points.length - 1) { p.setX(i, p.getX(i) * 0.91); p.setZ(i, p.getZ(i) * 0.91); }
            geo = geo.toNonIndexed(); geo.computeVertexNormals();
        }
        add(geo, bottomM, 0, 0, 0, v.bottom === 4 ? 0 : 0.016).scale.set(wide, 1, 0.82 * wide);
        if (v.bottom !== 4) ring(points[0][0] * wide, points[0][0] * 0.82 * wide, points[0][1] + 0.03, 0.028, bd); // 裙襬滾邊
        ring(0.43 * wide, 0.43 * 0.82 * wide, 0.46, 0.04, bd); // 裙頭
    }
    if (pants && v.bottom !== 7) { // 褲頭和皮帶扣
        ring(0.442 * wide, 0.442 * 0.62 * wide, 0.19, 0.035, bd);
        box(0.11, 0.085, 0.03, GOLD, 0, 0.19, 0.442 * 0.62 * wide + 0.035);
    }

    // ── 上衣款式 ──
    const opening = (n, r, hex) => { const curve = OPENING[n]; patch(curve, curve.map(([x]) => [x, 1.66]), skinM, 0.008); cord(curve, r, hex, 0.02); };
    const shirtCollar = hex => { for (const s of [-1, 1]) { patch([[s * 0.01, 1.56], [s * 0.14, 1.24]], [[s * 0.2, 1.63], [s * 0.29, 1.38]], mat(hex), 0.04); cord([[s * 0.01, 1.56], [s * 0.14, 1.24], [s * 0.29, 1.38], [s * 0.2, 1.63]], 0.011, td, 0.046); } };
    const hem = r => ring(hemR * wide, hemR * hemDepth * wide, hemY, r, td);
    const own = v.neckline === 0; // 圓領＝照這件衣服原本的領子；選別的領口就換掉
    if (v.top === 2) { // 浴衣：交叉領（右邊壓左邊）、腰帶
        patch([[-0.14, 1.64], [0, 1.3]], [[0.14, 1.64], [0, 1.3]], skinM, 0.008);
        patch([[-0.25, 1.6], [0.02, 1.06]], [[-0.14, 1.64], [0.11, 1.14]], mat(WHITE), 0.018);
        patch([[0.14, 1.64], [-0.25, 0.8]], [[0.25, 1.6], [-0.15, 0.74]], mat(WHITE), 0.03);
        const obiHex = v.topColor === OUTFIT_COLORS[3] ? '#8a3b2e' : GOLD;
        const obi = add(turn((tucked ? [0.46, 0.55, 0.64, 0.72, 0.8] : [0.36, 0.5, 0.64, 0.8]).map(y => [tucked ? radiusAt(y) + 0.022 : Math.max(radiusAt(y), 0.43) + 0.035, y])), mat(obiHex)); obi.scale.set(wide, 1, (tucked ? 0.76 : 0.84) * wide); obi.name = 'obi';
        const [band, flat] = tucked ? [radiusAt(0.58) + 0.012, 0.76] : [0.475, 0.84];
        ring(band * wide, band * flat * wide, 0.58, tucked ? 0.018 : 0.025, RED);
        if (!tucked) {
            box(0.16, 0.46, 0.04, obiHex, 0.22, 0.14, 0.51 * wide).rotation.z = 0.08; // 垂下來的帶尾
            bow([0, 0.62, -0.52 * wide], 2.4, obiHex);
        }
        hem(0.04);
    } else {
        if (v.top === 0) { if (own) opening(0, 0.028, td); hem(0.018); }
        else if (v.top === 1) { // 連帽衫：帽子、抽繩、袋鼠口袋
            if (own) opening(0, 0.05, td);
            const hood = add(new THREE.TorusGeometry(0.34, 0.12, 12, 32), mat(td), 0, 1.52, -0.14); hood.rotation.x = Math.PI / 2 - 0.25; hood.scale.set(1.3 * wide, 1, 1);
            blob(td, [0, 1.25, -0.42 * wide], [0.34 * wide, 0.34, 0.15]);
            for (const s of [-1, 1]) { cord([[s * 0.09, 1.4], [s * 0.11, 1.2], [s * 0.12, 0.98]], 0.014, WHITE, 0.035); button(s * 0.12, 0.96, GOLD, 0.028, 0.035); }
            patch([[-0.2, 0.68], [-0.31, 0.4]], [[0.2, 0.68], [0.31, 0.4]], mat(td), 0.018);
            hem(0.05);
        } else if (v.top === 3) { // 制服：西裝外套、白襯衫、領帶
            patch([[-0.2, 1.64], [-0.005, 1.0]], [[0.2, 1.64], [0.005, 1.0]], mat(WHITE), 0.014);
            for (const s of [-1, 1]) {
                patch([[s * 0.2, 1.63], [s * 0.005, 0.98]], [[s * 0.33, 1.5], [s * 0.13, 1.13]], mat(td), 0.024);
                cord([[s * 0.33, 1.5], [s * 0.19, 1.34], [s * 0.24, 1.3], [s * 0.005, 0.96]], 0.012, INK, 0.03);
                if (own) patch([[s * 0.01, 1.54], [s * 0.1, 1.4]], [[s * 0.14, 1.64], [s * 0.19, 1.5]], mat(WHITE), 0.034);
            }
            if (v.neckwear !== 3 && v.neckwear !== 4) {
                const tie = v.topColor === OUTFIT_COLORS[0] || v.topColor === OUTFIT_COLORS[7] ? NAVY : RED;
                patch([[-0.04, 1.46], [-0.075, 1.02], [0, 0.88]], [[0.04, 1.46], [0.075, 1.02], [0, 0.88]], mat(tie), 0.036);
                blob(tie, surf(0, 1.47, 0.04).toArray(), [0.055, 0.045, 0.03], 0.008);
            }
            for (const y of [0.76, 0.54]) button(0.07, y, GOLD);
            cord([[0.17, 1.05], [0.33, 1.05]], 0.016, INK, 0.018); blob(GOLD, surf(0.25, 0.97, 0.02).toArray(), [0.035, 0.045, 0.016], 0.006);
            hem(0.022);
        } else if (v.top === 4) { // 毛衣：羅紋領口與下襬、麻花
            if (own) { opening(0, 0.065, td); for (const [x, y] of OPENING[0].slice(1, -1)) cord([[x * 0.86, y + 0.03], [x * 1.12, y - 0.045]], 0.008, tl, 0.085); }
            for (const x0 of [-0.15, 0.15]) for (const phase of [0, Math.PI]) cord(Array.from({ length: 13 }, (_, i) => [x0 + 0.032 * Math.sin(i * 1.25 + phase), 0.44 + i * 0.07]), 0.02, tl, 0.012);
            hem(0.06);
            for (let i = -6; i <= 6; i++) { const a = i * 0.2; tube([-0.045, 0.045].map(d => V(Math.sin(a) * (hemR * wide + 0.062), hemY + d, Math.cos(a) * (hemR * hemDepth * wide + 0.062))), 0.01, tl); }
        } else if (v.top === 5) { // 襯衫：領子、門襟、釦子、胸袋
            if (own) shirtCollar(tl);
            cord([[0, 1.36], [0, 0.34]], 0.03, tl, 0.004);
            if (v.detail !== 5) for (const y of [1.18, 0.95, 0.72, 0.49]) button(0, y, WHITE, 0.028, 0.04);
            cord([[-0.33, 1.08], [-0.16, 1.08], [-0.16, 0.9], [-0.245, 0.83], [-0.33, 0.9], [-0.33, 1.08]], 0.011, td, 0.016);
            hem(0.02);
        } else if (v.top === 6) { // 洋裝：腰間緞帶、荷葉下襬
            if (own) opening(0, 0.032, tl);
            ring((tucked ? 0.43 : 0.455) * wide, (tucked ? 0.43 * 0.76 : 0.455 * 0.84) * wide, 0.42, tucked ? 0.04 : 0.055, td);
            bow([0, 0.42, 0.455 * 0.84 * wide + 0.06], 1.25, td);
            frill(hemR * wide, hemR * hemDepth * wide, hemY + 0.03, 0.16, tl, { waves: 26 });
        } else if (v.top === 8) { // 吊帶背心：兩條肩帶、胸口滾邊
            ring(radiusAt(camiTop) * wide, radiusAt(camiTop) * 0.76 * wide, camiTop, 0.024, td);
            for (const s of [-1, 1]) cord([[s * 0.2, camiTop], [s * 0.22, 1.45], [s * 0.17, 1.61]], 0.026, tc, 0.022);
            bow(surf(0, camiTop - 0.02, 0.04).toArray(), 0.45, tl);
            hem(0.022);
        } else if (v.top === 9) { // 水手服：大方領、背後一片、領巾
            const light = new THREE.Color(tc).getHSL({}, THREE.SRGBColorSpace).l > 0.5, flap = light ? NAVY : WHITE, stripe = light ? WHITE : NAVY;
            patch([[-0.13, 1.64], [0, 1.2]], [[0.13, 1.64], [0, 1.2]], skinM, 0.008);
            for (const side of [-1, 1]) {
                patch([[side * 0.15, 1.64], [side * 0.01, 1.14]], [[side * 0.44, 1.47], [side * 0.15, 1.06]], mat(flap), 0.03);
                cord([[side * 0.39, 1.45], [side * 0.12, 1.1]], 0.012, stripe, 0.048);
            }
            box(0.66 * wide, 0.42, 0.04, flap, 0, 1.36, -0.4 * wide);
            const red = v.topColor === OUTFIT_COLORS[0] || v.topColor === OUTFIT_COLORS[7] ? NAVY : RED;
            patch([[-0.02, 1.12], [-0.13, 0.84]], [[0.02, 1.12], [0.13, 0.84]], mat(red), 0.05);
            blob(red, surf(0, 1.12, 0.06).toArray(), [0.06, 0.05, 0.035], 0.008);
            hem(0.032);
        } else if (v.top === 10) { // 旗袍：立領、斜襟盤釦、金色滾邊、側邊開衩
            if (own) { add(new THREE.CylinderGeometry(0.17, 0.2, 0.17, 28, 1, true), topM, 0, 1.66, -0.03, 0.012); ring(0.172, 0.172, 1.745, 0.014, GOLD, { z: -0.03 }); }
            cord([[0, 1.55], [0.11, 1.4], [0.24, 1.26], [0.36, 1.1]], 0.018, GOLD, 0.024);
            for (const [x, y] of [[0.05, 1.48], [0.18, 1.32], [0.31, 1.17]]) button(x, y, GOLD, 0.034, 0.04);
            ring(hemR * wide, hemR * hemDepth * wide, hemY, 0.028, GOLD);
            const onSkirt = (a, y, lift) => { const t = (y + 1.35) / 0.6, R = 0.5 - 0.01 * t; return V(Math.sin(a) * (R * wide + lift), y, Math.cos(a) * (R * 0.82 * wide + lift)); };
            const slit = new THREE.BufferGeometry().setFromPoints([onSkirt(0.62, -1.35, 0.008), onSkirt(1.02, -1.35, 0.008), onSkirt(0.82, -0.72, 0.008)]);
            slit.computeVertexNormals(); add(slit, skinM, 0, 0, 0, 0);
            tube([onSkirt(0.6, -1.35, 0.012), onSkirt(0.82, -0.7, 0.012), onSkirt(1.04, -1.35, 0.012)], 0.016, GOLD);
        } else { // 外套：敞開的夾克、裡面是白 T
            patch([[-0.14, 1.65], [-0.17, 0.3]], [[0.14, 1.65], [0.17, 0.3]], mat(WHITE), 0.014);
            for (const s of [-1, 1]) {
                cord([[s * 0.14, 1.62], [s * 0.155, 1.0], [s * 0.175, 0.32]], 0.028, td, 0.022);
                patch([[s * 0.15, 1.63], [s * 0.15, 1.02]], [[s * 0.36, 1.5], [s * 0.24, 1.18]], mat(own ? tl : td), 0.032);
                cord([[s * 0.24, 0.62], [s * 0.4, 0.6]], 0.024, td, 0.016);
            }
            if (v.detail !== 5) for (const y of [0.9, 0.7, 0.5]) button(-0.235, y, GOLD);
            if (own) cord([[-0.1, 1.55], [0, 1.47], [0.1, 1.55]], 0.022, tl, 0.026);
            hem(0.038);
        }
        // ── 另外選的領口 ──
        if (v.neckline === 1 || v.neckline === 2) opening(v.neckline, 0.03, td);
        else if (v.neckline === 3) { // 立領
            add(new THREE.CylinderGeometry(0.19, 0.24, 0.22, 28, 1, true), mat(tl), 0, 1.65, -0.03, 0.012);
            cord([[-0.21, 1.59], [-0.11, 1.51], [0, 1.49], [0.11, 1.51], [0.21, 1.59]], 0.05, tl, 0.03);
            cord([[0, 1.54], [0, 1.43]], 0.012, td, 0.075);
            cord([[0, 1.43], [0.07, 1.32], [0.17, 1.27]], 0.014, tl, 0.018);
            for (const [x, y] of [[0, 1.4], [0.15, 1.27]]) button(x, y, GOLD, 0.032, 0.035);
        } else if (v.neckline === 4) shirtCollar(v.top === 3 || v.top === 7 ? WHITE : tl);
        else if (v.neckline === 5) { // 一字領
            opening(5, 0.055, tl);
            for (let i = 0; i < 11; i++) { const x = -0.33 + i * 0.066; button(x, 1.27 + 0.12 * (x / 0.33) ** 2, tl, 0.036, 0.022); }
        }
    }

    // ── 細節 ──
    if (v.detail === 1) bow(surf(0, 1.06, 0.09).toArray(), 1.2, v.topColor === OUTFIT_COLORS[7] || v.topColor === OUTFIT_COLORS[0] ? WHITE : '#e86a8a');
    else if (v.detail === 2) { frill((hemR + 0.02) * wide, (hemR + 0.02) * hemDepth * wide, hemY + 0.02, 0.17, tl); ring((hemR + 0.022) * wide, (hemR + 0.022) * hemDepth * wide, hemY + 0.02, 0.02, td); }
    else if (v.detail === 3) for (const s of [-1, 1]) { patch([[s * 0.09, 0.68], [s * 0.11, 0.42]], [[s * 0.32, 0.68], [s * 0.3, 0.42]], mat(td), 0.05); cord([[s * 0.09, 0.68], [s * 0.32, 0.68]], 0.018, tl, 0.056); }
    else if (v.detail === 4) { // 刺繡：一朵小花兩片葉
        const [x, y, z] = surf(0.22, 1.08, 0.04).toArray();
        for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; blob(v.topColor === OUTFIT_COLORS[5] ? RED : WHITE, [x + Math.cos(a) * 0.055, y + Math.sin(a) * 0.065, z], [0.042, 0.05, 0.018], 0.006); }
        blob(GOLD, [x, y, z + 0.018], [0.03, 0.036, 0.018], 0.005);
        for (const s of [-1, 1]) blob('#5b7a52', [x + s * 0.085, y - 0.095, z - 0.004], [0.05, 0.028, 0.014], 0.005).rotation.z = s * 0.6;
    } else if (v.detail === 5) for (const y of [1.22, 0.99, 0.76, 0.53]) button(0, y, v.topColor === OUTFIT_COLORS[3] ? WHITE : GOLD, 0.044, 0.05);
    else if (v.detail === 6) { // 拉鍊
        cord([[0, 1.38], [0, 0.34]], 0.022, '#4a4448', 0.05);
        for (let y = 0.4; y < 1.34; y += 0.075) cord([[-0.035, y], [0.035, y]], 0.009, '#d6d2cc', 0.07);
        box(0.055, 0.12, 0.025, GOLD, 0, 1.32, surf(0, 1.32, 0.09).z);
    } else if (v.detail === 7) { // 蕾絲邊
        ring((hemR + 0.012) * wide, (hemR + 0.012) * hemDepth * wide, hemY - 0.035, 0.032, WHITE, { waves: 44, amp: 0.07 });
        for (let i = 0; i <= 12; i++) { const x = -0.24 + i * 0.04; button(x, 1.36 + 0.24 * (x / 0.24) ** 2, WHITE, 0.028, 0.05); }
    }

    // ── 吊帶裙、吊帶褲：胸前片和兩條吊帶，穿在上衣外面 ──
    if (!onepiece && (v.bottom === 6 || v.bottom === 7)) {
        patch([[-0.22, 1.02], [-0.32, 0.3]], [[0.22, 1.02], [0.32, 0.3]], bottomM, 0.062);
        cord([[-0.22, 1.02], [0.22, 1.02]], 0.022, bd, 0.07);
        cord([[-0.13, 0.76], [0.13, 0.76], [0.1, 0.56], [-0.1, 0.56], [-0.13, 0.76]], 0.011, bd, 0.072);
        for (const s of [-1, 1]) { cord([[s * 0.19, 1.0], [s * 0.26, 1.34], [s * 0.22, 1.6]], 0.042, bc, 0.07); button(s * 0.17, 0.96, GOLD, 0.042, 0.085); }
    }

    // ── 外搭：套在上衣、洋裝外面的一層，前面敞開 ──
    if (v.outer) {
        const skirtR = y => {
            for (let i = 1; skirtPts && i < skirtPts.length; i++) {
                const [r0, y0] = skirtPts[i - 1], [r1, y1] = skirtPts[i];
                if (y >= y0 && y <= y1) return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
            }
            return 0;
        };
        const low = { 1: 0.14, 2: 0.76, 3: 0.2, 4: -1.15, 5: 0.46 }[v.outer];
        const gap = { 1: 0.34, 2: 0.52, 3: 0.4, 4: 0.3, 5: 0.46 }[v.outer];
        const pad = v.outer === 5 ? 0.05 : v.outer === 4 ? 0.085 : 0.068;
        // 腰那一圈要包住上衣的下襬邊和皮帶（整件的洋裝、浴衣下襬本來就露在外套下面）
        const overHem = y => (onepiece ? 0 : hemR + 0.11 - Math.max(0, y - hemY - 0.08) * 0.6);
        const radius = y => Math.max(radiusAt(y) + pad, overHem(y), skirtR(y) ? skirtR(y) * 1.08 + 0.07 : 0);
        const ys = [low];
        for (let y = low + 0.14; y < 1.5; y += 0.14) ys.push(y);
        ys.push(1.5, 1.62);
        const rings = ys.map(y => [radius(y), y]);
        if (v.outer === 4) for (let i = rings.length - 2; i >= 0; i--) if (rings[i][1] < 0.5) rings[i][0] = Math.max(rings[i][0], rings[i + 1][0] + 0.012); // 大衣從腰往下垂，只會越來越寬
        const around = y => { // 外搭在高度 y 的半徑（釦子、腰帶貼在上面）
            const i = Math.max(1, rings.findIndex(([, at]) => at >= y)), [r0, y0] = rings[i - 1], [r1, y1] = rings[i];
            return r0 + (r1 - r0) * (y - y0) / (y1 - y0);
        };
        const profile = [...rings, [0.21, 1.675]];
        const shell = add(lathe(THREE, profile, 40, gap, Math.PI * 2 - gap * 2), outerM, 0, 0, 0, 0.016);
        shell.scale.set(wide, 1, 0.76 * wide); shell.name = 'outer';
        const at = (r, y, a, lift = 0.012) => V(Math.sin(a) * (r * wide + lift), y, Math.cos(a) * (r * 0.76 * wide + lift));
        for (const s of [-1, 1]) tube(profile.map(([r, y]) => at(r, y, s * gap)), v.outer === 1 ? 0.034 : 0.02, v.outer === 1 ? outerLight : outerDark); // 門襟
        tube(Array.from({ length: 41 }, (_, i) => at(profile[0][0], low, gap + (Math.PI * 2 - gap * 2) * i / 40, 0.006)), v.outer === 1 || v.outer === 5 ? 0.036 : 0.022, outerDark); // 下襬
        const lapel = (hex, y0, wideTip) => { for (const s of [-1, 1]) patch([[s * 0.19, 1.63], [s * 0.15, y0]], [[s * wideTip, 1.46], [s * 0.17, y0]], mat(hex), 0.09); };
        if (v.outer === 1) for (const y of [0.92, 0.66, 0.4]) blob(WHITE, at(around(y), y, gap + 0.07, 0.03).toArray(), [0.036, 0.04, 0.022], 0.007);
        if (v.outer === 2) {
            lapel(outerLight, 1.3, 0.38);
            for (const s of [-1, 1]) {
                cord([[s * 0.22, 1.08], [s * 0.4, 1.08]], 0.02, GOLD, 0.085);
                cord([[s * 0.22, 1.08], [s * 0.31, 0.98], [s * 0.4, 1.08]], 0.012, outerDark, 0.085);
                blob(GOLD, at(around(0.86), 0.86, s * (gap + 0.06), 0.03).toArray(), [0.03, 0.034, 0.02], 0.006);
            }
        }
        if (v.outer === 3) {
            lapel(outerDark, 0.92, 0.36);
            blob(GOLD, at(around(0.74), 0.74, gap + 0.07, 0.03).toArray(), [0.045, 0.05, 0.025], 0.007);
            for (const s of [-1, 1]) cord([[s * 0.22, 0.52], [s * 0.4, 0.52]], 0.022, outerDark, 0.085);
        }
        if (v.outer === 4) {
            lapel(outerLight, 0.98, 0.42);
            tube(Array.from({ length: 41 }, (_, i) => at(around(0.46), 0.46, gap + (Math.PI * 2 - gap * 2) * i / 40, 0.03)), 0.05, outerDark); // 腰帶
            box(0.1, 0.12, 0.04, GOLD, ...at(around(0.46), 0.46, gap + 0.04, 0.07).toArray());
            for (const y of [0.24, -0.02]) for (const s of [-1, 1]) blob(GOLD, at(around(y), y, s * (gap + 0.09), 0.03).toArray(), [0.038, 0.042, 0.022], 0.007);
        }
        if (v.outer === 5) for (const y of [0.74, 0.58]) blob(outerDark, at(around(y), y, gap + 0.08, 0.03).toArray(), [0.04, 0.044, 0.024], 0.007);
    }

    // ── 襪子與鞋 ──
    if (v.socks) {
        const shape = v.socks === 1 ? [[0.115, -2.15], [0.125, -1.85]] : [[0.115, -2.15], [0.155, -1.35], [0.145, -1.15]];
        const stripes = v.socks === 3 ? texture(THREE, x => { x.fillStyle = WHITE; x.fillRect(0, 0, 8, 64); x.fillStyle = RED; for (let y = 0; y < 64; y += 16) x.fillRect(0, y, 8, 7); }, 8, 64, [1, 2]) : null;
        const sockM = mat(v.socks === 2 ? INK : WHITE, stripes);
        for (const s of [-1, 1]) {
            limb(turn(shape, 24), sockM, s).name = 'sock';
            const [r, y] = shape[shape.length - 1];
            ring(r * 1.27, r * 1.27, y, 0.022, v.socks === 2 ? '#4a4550' : WHITE, { x: s * 0.24 });
        }
    }
    // 長褲、寬褲蓋在靴子外面時，靴筒藏在褲管裡（長靴配長褲是把褲管塞進去）
    const bootHidden = pants && (v.bottom === 5 || (v.shoes === 1 && (v.bottom === 0 || v.bottom === 7)));
    for (const s of [-1, 1]) {
        const x = s * 0.24;
        const sole = (hex, y = -2.33, h = 0.085) => { const o = add(new THREE.CylinderGeometry(1, 1, 1, 28), mat(hex), x, y, 0.1, 0); o.scale.set(0.235, h, 0.355); ring(0.235, 0.355, y - h / 2, 0.01, INK, { x, z: 0.1 }); };
        const foot = () => { blob(skin, [x, -2.22, 0.1], [0.18, 0.13, 0.29]); for (let i = -2; i <= 2; i++) blob(skin, [x + i * 0.062, -2.245, 0.37 - Math.abs(i) * 0.022], [0.036, 0.04, 0.045], 0.007); };
        if (v.shoes === 4) { // 木屐
            foot();
            box(0.44, 0.11, 0.7, LEATHER, x, -2.385, 0.1);
            for (const dz of [-0.2, 0.2]) box(0.44, 0.13, 0.09, '#6e4630', x, -2.5, 0.1 + dz);
            tube([V(x - 0.18, -2.32, 0.03), V(x - 0.09, -2.12, 0.2), V(x, -2.17, 0.36), V(x + 0.09, -2.12, 0.2), V(x + 0.18, -2.32, 0.03)], 0.03, RED);
        } else if (v.shoes === 2) { // 涼鞋
            foot();
            sole(sc, -2.34, 0.09);
            for (const [z, k] of [[0.26, 0.86], [0.04, 1]]) { const strap = add(new THREE.TorusGeometry(0.19 * k, 0.042, 8, 28, Math.PI), mat(sc), x, -2.3, z, 0.008); strap.scale.y = 0.95; }
        } else if (v.shoes === 5) { // 瑪麗珍：淺口圓頭、腳背一條帶子
            foot();
            sole(sd, -2.34, 0.08);
            blob(sc, [x, -2.255, 0.29], [0.2, 0.115, 0.17]);
            blob(sc, [x, -2.255, -0.08], [0.19, 0.11, 0.13]);
            const strap = add(new THREE.TorusGeometry(0.175, 0.034, 8, 28, Math.PI), mat(sc), x, -2.23, 0.08, 0.008); strap.scale.y = 0.95;
            blob(GOLD, [x + s * 0.18, -2.17, 0.09], [0.034, 0.034, 0.03], 0.007);
        } else {
            blob(sc, [x, -2.2, 0.1], [0.22, 0.17, 0.34]);
            if (v.shoes === 0) { // 球鞋：白底、白鞋頭、鞋帶
                sole(WHITE);
                blob(WHITE, [x, -2.255, 0.32], [0.17, 0.085, 0.13], 0.008);
                const lace = new THREE.Color(sc).getHSL({}).l > 0.6 ? '#7a6a66' : WHITE;
                for (let i = 0; i < 3; i++) box(0.17, 0.022, 0.032, lace, x, -2.026 - i * 0.016, 0.13 + i * 0.075, 0.006);
                for (const d of [-1, 1]) tube([V(x + d * 0.222, -2.25, -0.02), V(x + d * 0.216, -2.2, 0.14), V(x + d * 0.19, -2.23, 0.28)], 0.022, RED);
                tube([V(x - 0.09, -2.06, 0.05), V(x, -2.0, 0.03), V(x + 0.09, -2.06, 0.05)], 0.018, sd);
            } else if (v.shoes === 1) { // 靴子：靴筒、反摺、扣帶
                sole(sd);
                if (bootHidden) continue;
                limb(turn([[0.135, -2.2], [0.15, -1.7], [0.178, -1.45]], 24), mat(sc), s);
                ring(0.222, 0.222, -1.45, 0.045, sd, { x });
                ring(0.19, 0.19, -1.82, 0.022, sd, { x });
                box(0.075, 0.065, 0.03, GOLD, x, -1.82, 0.205, 0.006);
            } else if (v.shoes === 6) { // 長靴：靴筒到膝下、前面鞋帶
                sole(sd);
                if (bootHidden) continue;
                limb(turn([[0.14, -2.2], [0.17, -1.75], [0.177, -1.3], [0.19, -0.85]], 24), mat(sc), s);
                ring(0.24, 0.24, -0.85, 0.045, sd, { x });
                for (let i = 0; i < 4; i++) { const y = -1.9 + i * 0.26; tube([V(x - 0.07, y + 0.07, 0.222), V(x + 0.07, y - 0.03, 0.225)], 0.016, GOLD); tube([V(x + 0.07, y + 0.07, 0.222), V(x - 0.07, y - 0.03, 0.225)], 0.016, GOLD); }
            } else { // 皮鞋：橫帶、圓扣、亮面
                sole(sd);
                const strap = add(new THREE.TorusGeometry(0.205, 0.032, 8, 28, Math.PI), mat(sd), x, -2.19, 0.05, 0.008); strap.scale.y = 0.9;
                blob(GOLD, [x + s * 0.17, -2.11, 0.09], [0.033, 0.033, 0.033], 0.007);
                blob('#fdfaf5', [x - 0.075, -2.08, 0.28], [0.03, 0.012, 0.035], 0);
            }
        }
    }

    // ── 配件（戴在頭上的掛在頭底下，跟著頭的大小走）──
    const dark = mat(INK);
    const wear = (geo, m, x, y, z, line = 0.04) => add(geo, m, x, y, z, line, head);
    const hb = (hex, p, s, line = 0.04) => blob(hex, p, s, line, head);
    const ht = (points, r, hex, closed) => tube(points.map(p => V(...p)), r, hex, head, closed);
    if (v.headgear === 1 || v.headgear === 2) { // 眼鏡是方框、圓框眼鏡是圓框
        for (const s of [-1, 1]) {
            const cx = s * 0.88, cy = -0.3, z = 2.08;
            if (v.headgear === 2) wear(new THREE.TorusGeometry(0.54, 0.05, 8, 36), dark, cx, cy, z, 0);
            else ht([[-0.6, 0.2], [-0.5, 0.36], [0, 0.4], [0.5, 0.36], [0.6, 0.2], [0.57, -0.24], [0.45, -0.36], [0, -0.38], [-0.45, -0.36], [-0.57, -0.24]].map(([x, y]) => [cx + x, cy + y, z]), 0.055, INK, true);
            ht([[s * 1.45, -0.2, 2.02], [s * 1.95, -0.22, 1.05], [s * 2.1, -0.42, 0]], 0.045, INK);
        }
        ht([[-0.32, -0.2, 2.1], [0, -0.1, 2.17], [0.32, -0.2, 2.1]], 0.045, INK);
    }
    if (v.headgear === 3) { // 貓耳：髮箍、毛色外耳、粉紅內耳
        for (const s of [-1, 1]) {
            wear(new THREE.ConeGeometry(0.68, 1.4, 20), mat(hairHex), s * 1.35, 2.3, 0).rotation.z = -s * 0.38;
            const inner = wear(new THREE.ConeGeometry(0.42, 0.95, 20), mat('#f2a9b8'), s * 1.33, 2.24, 0.36, 0); inner.rotation.z = -s * 0.38; inner.scale.z = 0.55;
        }
        wear(new THREE.TorusGeometry(2.32, 0.085, 8, 56, Math.PI), dark, 0, 0.02, 0.15, 0.02);
    }
    if (v.headgear === 4) { // 棒球帽
        wear(new THREE.SphereGeometry(2.4, 32, 14, 0, Math.PI * 2, 0, Math.PI * 0.45), gm, 0, 0.36, 0);
        const brim = wear(new THREE.CylinderGeometry(1.7, 1.7, 0.18, 32, 1, false, -Math.PI / 2, Math.PI), mat(mix(THREE, v.gearColor, '#000000', 0.25)), 0, 0.78, 1.75);
        brim.rotation.x = 0.3; brim.scale.z = 0.8;
        hb(gl, [0, 2.76, 0], [0.24, 0.13, 0.24]);
        hb(WHITE, [0, 1.7, 1.99], [0.3, 0.3, 0.09]).rotation.x = -0.62;
        ring(2.38, 2.38, 0.76, 0.06, gl, { parent: head });
    }
    if (v.headgear === 5) { // 毛帽：羅紋反摺、毛球
        wear(new THREE.SphereGeometry(2.46, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.46), gm, 0, 0.42, 0);
        ring(2.42, 2.42, 0.85, 0.22, gl, { parent: head, waves: 72, amp: 0.035 });
        hb(WHITE, [0, 3.0, 0], [0.48, 0.46, 0.48]);
    }
    if (v.headgear === 6) { // 髮帶和蝴蝶結
        wear(new THREE.TorusGeometry(2.24, 0.17, 10, 56), gm, 0, 1.15, 0, 0.03).rotation.x = Math.PI / 2 - 0.2;
        bow([1.45, 1.75, 1.75], 3.6, v.gearColor, head);
    }
    if (v.headgear === 7) { // 小花：五片花瓣
        const flower = new THREE.Group(); head.add(flower); flower.position.set(1.72, 1.45, 1.4); flower.quaternion.setFromUnitVectors(V(0, 0, 1), V(0.62, 0.45, 0.64).normalize());
        for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + Math.PI / 2; blob('#f08ba3', [Math.cos(a) * 0.33, Math.sin(a) * 0.33, 0], [0.27, 0.27, 0.11], 0.03, flower); }
        blob(GOLD, [0, 0, 0.12], [0.18, 0.18, 0.12], 0.03, flower);
    }
    if (v.headgear === 8) { // 貝雷帽：扁扁的、歪一邊、頂端一根小蒂
        const beret = new THREE.Group(); head.add(beret); beret.position.set(0.3, 1.5, -0.1); beret.rotation.z = -0.22;
        add(new THREE.SphereGeometry(2.5, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), gm, 0, 0, 0, 0.04, beret).scale.y = 0.6;
        add(new THREE.CylinderGeometry(0.09, 0.13, 0.42, 10), mat(mix(THREE, v.gearColor, '#000000', 0.3)), 0, 1.62, 0, 0.03, beret);
        ring(2.38, 2.38, -0.22, 0.12, mix(THREE, v.gearColor, '#000000', 0.3), { parent: beret });
    }
    if (v.headgear === 9) bow([0, 2.6, 0.7], 8, v.gearColor, head); // 大蝴蝶結
    if (v.neckwear === 4) { // 領帶
        patch([[-0.045, 1.44], [-0.11, 0.86], [0, 0.68]], [[0.045, 1.44], [0.11, 0.86], [0, 0.68]], gm, 0.074);
        blob(v.gearColor, surf(0, 1.46, 0.08).toArray(), [0.07, 0.058, 0.035], 0.008);
        cord([[-0.06, 1.0], [0.06, 1.08]], 0.014, gl, 0.085);
    }
    if (v.neckwear === 1) { // 圍巾：繞一圈，一端垂在前面
        const scarf = add(new THREE.TorusGeometry(0.3, 0.17, 14, 36), gm, 0, 1.53, -0.02); scarf.rotation.x = Math.PI / 2 + 0.16; scarf.scale.set(1.12 * wide, 1.05, 1.15);
        patch([[0.04, 1.5], [0.06, 0.82]], [[0.25, 1.5], [0.29, 0.82]], gm, 0.085);
        cord([[0.06, 0.94], [0.285, 0.94]], 0.02, gl, 0.09);
        for (let x = 0.08; x < 0.29; x += 0.048) cord([[x, 0.82], [x + 0.006, 0.74]], 0.013, v.gearColor, 0.09);
    }
    if (v.neckwear === 2) { // 項圈和鈴鐺
        cord([[-0.22, 1.6], [-0.12, 1.5], [0, 1.47], [0.12, 1.5], [0.22, 1.6]], 0.034, INK, 0.05);
        blob(GOLD, surf(0, 1.4, 0.09).toArray(), [0.065, 0.075, 0.055], 0.01);
    }
    if (v.neckwear === 3) bow(surf(0, 1.3, 0.1).toArray(), 1.35, v.gearColor);
    if (v.bag === 1) { // 後背包：背在後面，前面看得到背帶
        blob(LEATHER, [0, 0.95, -0.47 * wide], [0.5 * wide, 0.56, 0.3]);
        blob('#a06c47', [0, 0.72, -0.7 * wide], [0.34 * wide, 0.26, 0.12]);
        const lift = v.outer ? 0.11 : 0.06; for (const s of [-1, 1]) { cord([[s * 0.27, 1.6], [s * 0.31, 1.2], [s * 0.29, 0.55]], 0.04, LEATHER, lift); box(0.1, 0.07, 0.03, GOLD, s * 0.31, 0.95, surf(s * 0.31, 0.95, lift + 0.05).z, 0.006); }
    }
    if (v.bag === 2) { // 側背包：斜背帶
        cord([[0.32, 1.56], [0.05, 1.12], [-0.22, 0.7], [-0.4, 0.34]], 0.03, LEATHER, v.outer ? 0.11 : 0.06);
        blob(LEATHER, [-0.72 * wide, 0.06, 0.26], [0.3, 0.27, 0.15]);
        blob('#a06c47', [-0.72 * wide, 0.17, 0.33], [0.26, 0.14, 0.11]);
        blob(GOLD, [-0.72 * wide, 0.08, 0.44], [0.04, 0.045, 0.025], 0.006);
    }
    if (v.bag === 3) { // 手提袋
        const hand = 0.48 * wide + 0.36;
        const bag = add(turn([[0.02, -0.33], [0.3, -0.31], [0.23, 0.2], [0.02, 0.21]], 28), mat('#c9b48f'), hand, -0.4, 0.08); bag.scale.z = 0.6;
        add(new THREE.TorusGeometry(0.16, 0.028, 8, 28, Math.PI), mat(LEATHER), hand, -0.21, 0.1, 0.008);
        blob(RED, [hand, -0.43, 0.26], [0.07, 0.065, 0.02], 0.006);
    }
    g.position.y = -0.6;
    return g;
}
