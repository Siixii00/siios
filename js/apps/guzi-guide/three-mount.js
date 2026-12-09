// 展示台的「擺放與尺寸」：商品的真實尺寸（毫米，可以改）、掛件（鑰匙圈、鏈條、球鏈、吊繩）與桌面場景（書桌、餐盤）。
// 都是用 three.js 的基本形狀組出來的；THREE 由呼叫端傳進來（three-product.js）。只在瀏覽器裡用。
// 掛件與場景的群組標了 userData.prop：粗糙度／金屬度細調（three-product.js 的 tuneSurface）只改商品本身，不動它們。
import { sizeMm, hangable, formOf } from './form3d.js';
import { isHang, isScene, ratioOf } from './look3d.js';

const FRAME = 5.6; // 整件放進畫面的最大寬與高：舞台的相機看得到約 7 單位高；手機直式時寬度先到頂，大約是這個數字（three-stage.js 的 resize）

const prop = () => { const g = new THREE.Group(); g.userData.prop = true; return g; };
let THREE; // arrange 開頭設定（這個檔案不自己載入 three.js）

// 掛件：從商品上緣往上掛。cx 是掛的位置（商品的水平中心），top 是商品的上緣；color 是五金（或吊繩）的顏色
function charmOf(type, color, cx, top) {
    const g = prop(), metal = new THREE.MeshStandardMaterial({ color, metalness: 0.85, roughness: 0.28 });
    const ring = (R, tube, y, rotY, sy = 1, mat = metal) => { // 一個圈；rotY 讓它斜著看才像穿過去；sy 拉長成橢圓
        const m = new THREE.Mesh(new THREE.TorusGeometry(R, tube, 14, 40), mat);
        m.position.set(cx, y, 0); m.rotation.y = rotY; m.scale.y = sy; g.add(m);
    };
    if (type === 'ring') ring(0.55, 0.05, top + 0.42, 1.0);
    else if (type === 'chain') {
        ring(0.2, 0.04, top + 0.1, 1.0); // 穿過商品的小圈
        for (let i = 0; i < 3; i++) ring(0.1, 0.028, top + 0.38 + i * 0.22, i % 2 ? 0 : Math.PI / 2, 1.7); // 鏈環：一環橫一環直
        ring(0.42, 0.045, top + 1.3, 0.5); // 最上面的大圈
    } else if (type === 'beads') { // 一圈小球排成長橢圓，下緣穿過商品上緣
        const rx = 0.32, ry = 0.7, N = 18, ball = new THREE.SphereGeometry(0.065, 16, 12);
        for (let i = 0; i < N; i++) {
            const a = (i / N) * Math.PI * 2, m = new THREE.Mesh(ball, metal);
            m.position.set(cx + Math.sin(a) * rx, top - 0.08 + ry - Math.cos(a) * ry, 0); g.add(m);
        }
    } else { // cord：吊繩圈加一個小金屬環
        ring(0.3, 0.032, top - 0.08 + 0.75, 0, 2.4, new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
        ring(0.12, 0.035, top + 0.02, 1.0);
    }
    return g;
}

// 木紋：橫向的深淺細線疊在木色上。用固定的亂數種子，重畫時才不會每次花紋都不一樣
function woodTexture() {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = 256; c.height = 128;
    x.fillStyle = '#d4ad7c'; x.fillRect(0, 0, 256, 128);
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 70; i++) {
        const y = rnd() * 128;
        x.strokeStyle = `rgba(120, 80, 40, ${0.06 + rnd() * 0.1})`; x.lineWidth = 1 + rnd() * 2;
        x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(80, y + (rnd() - 0.5) * 10, 170, y + (rnd() - 0.5) * 10, 256, y); x.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
}

const box = (w, h, d, color, x, y, z, rotY = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
    m.position.set(x, y, z); m.rotation.y = rotY; return m;
};
const cyl = (r0, r1, h, color, x, y, z, o = {}) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 32), new THREE.MeshPhysicalMaterial({ color, roughness: o.rough ?? 0.5, clearcoat: o.clear ?? 0 }));
    m.position.set(x, y, z); m.rotation.z = o.tilt ?? 0; return m;
};

// 書桌：木桌面，後面左邊一個筆筒（三枝鉛筆）、右邊一本書。top 是商品的下緣＝桌面
function desk(b) {
    const g = prop(), top = b.min.y, w = Math.max(5, b.max.x - b.min.x + 1.6), map = woodTexture();
    map.repeat.set(2, 1);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, 3.2), new THREE.MeshStandardMaterial({ map, roughness: 0.6 }));
    slab.position.y = top - 0.15; g.add(slab);
    const cx = -w / 2 + 0.6;
    g.add(cyl(0.3, 0.26, 0.7, '#8fb8de', cx, top + 0.35, -0.9, { rough: 0.4 }));
    for (const [c, dx, dz, tilt] of [['#f2b5b5', -0.1, 0.05, 0.12], ['#ffd34f', 0.06, -0.06, -0.08], ['#bfe3f5', 0.08, 0.08, 0.04]]) g.add(cyl(0.03, 0.03, 0.8, c, cx + dx, top + 0.75, -0.9 + dz, { tilt }));
    const bx = w / 2 - 0.9;
    g.add(box(1.2, 0.2, 0.9, '#e8b4a0', bx, top + 0.1, -0.85, -0.25), box(1.1, 0.14, 0.82, '#fffaf0', bx + 0.02, top + 0.1, -0.85, -0.25));
    return g;
}

// 餐盤：淡藍的瓷盤（跟預設的米色格紋背景分得開），盤心稍微深一點，前面右邊兩個馬卡龍
function dish(b) {
    const g = prop(), top = b.min.y, r = Math.max(2.4, (b.max.x - b.min.x) / 2 + 0.6);
    g.add(cyl(r, r * 0.78, 0.16, '#cfe3ee', 0, top - 0.08, 0, { rough: 0.25, clear: 0.8 }), cyl(r * 0.72, r * 0.72, 0.02, '#b9d3e2', 0, top + 0.001, 0, { rough: 0.3 }));
    [['#f6b8c8', r * 0.5, r * 0.3], ['#bfe3d0', r * 0.5 + 0.65, r * 0.5]].forEach(([c, x, z]) => {
        for (const y of [0.14, 0.27]) { // 上下兩片餅乾，中間夾奶油
            const m = new THREE.Mesh(new THREE.SphereGeometry(0.28, 28, 16), new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.55 }));
            m.scale.y = 0.5; m.position.set(x, top + y, z); g.add(m);
        }
        g.add(cyl(0.25, 0.25, 0.07, '#fff6e6', x, top + 0.205, z));
    });
    return g;
}

// 把做好的商品擺好：
// ① 量出商品的尺寸（毫米＝form3d.js 登記的最長邊與厚度，再按 3D 模型的比例換算），依 size（寬、高、厚相對原本的倍率）拉伸；
// ② mount 是掛件或場景（look3d.js 的 MOUNTS）時，把商品與掛件／場景放進同一個群組；
// ③ 有改尺寸或擺放時，整件縮到放得進畫面並把中心放在原點（舞台繞原點轉）。什麼都沒改就原封不動回傳商品，跟以前一樣。
// 回傳的物件 userData.dims = { nominal: [寬, 高, 厚]（毫米，原本的）, now: [寬, 高, 厚]（改過之後的） }
export function arrange(three, body, kind, { size, mount = '', charm = '#cfd4da' } = {}) {
    THREE = three;
    const measure = o => new THREE.Box3().setFromObject(o), vec = () => new THREE.Vector3();
    const d0 = measure(body).getSize(vec()), spec = sizeMm(kind), k = spec.long / Math.max(d0.x, d0.y, d0.z);
    const nominal = [d0.x * k, d0.y * k, spec.thick ?? d0.z * k];
    const ratio = [0, 1, 2].map(i => ratioOf(1, size?.[i]));
    body.scale.set(...ratio);
    const dims = { nominal, now: nominal.map((v, i) => v * ratio[i]) };

    const hang = isHang(mount) && hangable(kind), scene = isScene(mount);
    if (!hang && !scene && ratio.every(r => r === 1)) { body.userData.dims = dims; return body; }

    const g = new THREE.Group(), f = formOf(kind);
    g.add(body);
    if (scene && f.type === 'plate' && !f.base) body.rotation.x = -0.1; // 薄的板子往後靠著站
    const b = measure(body);
    if (hang) g.add(charmOf(mount, charm, (b.min.x + b.max.x) / 2, b.max.y));
    else if (scene) g.add((mount === 'desk' ? desk : dish)(b));
    const all = measure(g), c = all.getCenter(vec()), s = all.getSize(vec()), fit = Math.min(1, FRAME / s.x, FRAME / s.y);
    g.scale.setScalar(fit); g.position.copy(c).multiplyScalar(-fit);
    g.userData.dims = dims;
    return g;
}
