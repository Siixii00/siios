// 音樂周邊的 3D：CD（水晶盒加一片從後面露出來的光碟）、黑膠（方形封套，唱片抽出一半）、卡帶（外殼、標籤、轉軸窗）。
// 尺寸照真實比例（水晶盒 142×125×10 mm、封套 314 mm、唱片 300 mm、卡帶 100×64×12 mm；長度單位大約 40 mm）。
// 正面貼設計稿畫好的封面（印刷範圍），背面貼自動排版的曲目表（canvas-disc.js 的 drawBack）。部位表在 form3d.js，2D 畫法在 canvas-disc.js。
// 只在瀏覽器裡用：呼叫端要處理「這台裝置不支援 3D」的錯誤，退回平面預覽。
import { partsOf, backAspectOf } from './form3d.js';
import { drawBack } from './canvas-disc.js';
import { kit, crop, texture, fitToSize } from './three-solid.js';

// 貼了圖的平面：寬度固定，高度照圖的比例；back 為真朝向背面。回傳放好位置（x、y、z）的 mesh
function printed(THREE, canvas, width, [x, y, z], back = false) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, (width * canvas.height) / canvas.width), new THREE.MeshPhysicalMaterial({ map: texture(THREE, canvas), roughness: 0.5, transparent: true })); // Physical：工藝（鐳射、雙閃）要用到它的幻彩
    m.position.set(x, y, z);
    if (back) m.rotation.y = Math.PI;
    return m;
}

// 背面的曲目表（照這一面的比例現畫）
function backCanvas(design) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = Math.round(512 / backAspectOf(design.kind));
    drawBack(c.getContext('2d'), design, c.width, c.height);
    return c;
}

// 透明塑膠的亮邊
function outline(THREE, mesh) {
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8 }));
    e.position.copy(mesh.position); e.renderOrder = 3;
    return e;
}

// 環狀的片（光碟、唱片標籤環）：繞 y 軸轉出來的環，再轉成軸朝 z（面朝前）
function ring(THREE, rIn, rOut, thick) {
    const geo = new THREE.LatheGeometry([[rIn, 0], [rOut, 0], [rOut, thick], [rIn, thick]].map(([x, y]) => new THREE.Vector2(x, y)), 64);
    geo.rotateX(Math.PI / 2);
    return geo;
}

// CD：透明的水晶盒（左邊書脊、封面、背面的曲目表），光碟斜靠在盒子右邊、從後面露出來（只蓋到盒子最右邊一點點，背面的曲目表看得到）
function cd(THREE, design, art) {
    const { g, add, plastic } = kit(THREE), p = partsOf(design), W = 3.55, H = 3.125, D = 0.25;
    add(new THREE.BoxGeometry(0.3, H, D + 0.01), plastic(p.spine, { roughness: 0.4 }), [-W / 2 + 0.15, 0, 0]); // 書脊
    g.add(printed(THREE, crop(design, art), 3.0, [0.1, 0, D / 2 - 0.03])); // 封面（在盒子裡面）
    g.add(printed(THREE, backCanvas(design), W - 0.4, [0.2, 0, -D / 2 + 0.03], true)); // 背面的曲目表
    const box = add(new THREE.BoxGeometry(W, H, D), plastic(p.box, { transparent: true, opacity: 0.22, roughness: 0.05, clearcoat: 0.6, envMapIntensity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    box.renderOrder = 2;
    g.add(outline(THREE, box));
    const lean = { rot: [0, -0.45, 0] };
    add(ring(THREE, 0.19, 1.5, 0.05), plastic(p.disc, { metalness: 0.85, roughness: 0.18, iridescence: 0.5, iridescenceIOR: 1.6, side: THREE.DoubleSide }), [2.95, -0.1, -0.32], lean); // 光碟
    add(ring(THREE, 0.19, 0.55, 0.054), plastic('#ffffff', { transparent: true, opacity: 0.55, roughness: 0.1 }), [2.95, -0.1, -0.32], lean); // 光碟內圈
    return g;
}

// 黑膠：方形封套（封面、背面曲目表），唱片從上面抽出一半（style 為 in 就收在裡面）
function vinyl(THREE, design, art) {
    const { g, add, plastic, darker } = kit(THREE), p = partsOf(design), S = 3.14, R = 1.5;
    add(new THREE.BoxGeometry(S, S, 0.05), plastic(darker(design.bg), { roughness: 0.8, clearcoat: 0 })); // 封套
    g.add(printed(THREE, crop(design, art), S * 0.99, [0, 0, 0.027]));
    g.add(printed(THREE, backCanvas(design), S * 0.99, [0, 0, -0.027], true));
    if (p.style !== 'out') return g;
    const c = document.createElement('canvas'); c.width = c.height = 512; // 唱片面：紋路與中間的標籤
    const x = c.getContext('2d');
    x.fillStyle = p.record; x.fillRect(0, 0, 512, 512);
    x.strokeStyle = 'rgba(255,255,255,0.1)'; x.lineWidth = 1.5;
    for (let r = 100; r < 250; r += 7) { x.beginPath(); x.arc(256, 256, r, 0, Math.PI * 2); x.stroke(); }
    x.fillStyle = p.label; x.beginPath(); x.arc(256, 256, 84, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#ffffff'; x.beginPath(); x.arc(256, 256, 8, 0, Math.PI * 2); x.fill();
    const face = new THREE.MeshPhysicalMaterial({ map: texture(THREE, c), roughness: 0.3, clearcoat: 0.8 });
    // 唱片露出封套上緣 38%；它的厚度在封套裡面，只有露出來的上半看得到
    add(new THREE.CylinderGeometry(R, R, 0.03, 72), [plastic(p.record), face, face], [0, S / 2 + 0.38 * 2 * R - R, 0], { rot: [Math.PI / 2, 0, 0] });
    return g;
}

// 卡帶：外殼、上面的標籤（封面）、下面兩個轉軸的窗與梯形下蓋；背面是曲目表
function cassette(THREE, design, art) {
    const { g, add, plastic, darker } = kit(THREE), p = partsOf(design), W = 2.5, H = 1.6, D = 0.3, clear = p.style === 'clear';
    const shell = add(new THREE.BoxGeometry(W, H, D), plastic(p.shell, clear ? { transparent: true, opacity: 0.5, roughness: 0.1, clearcoat: 1, depthWrite: false } : { roughness: 0.45 }));
    if (clear) { shell.renderOrder = 2; g.add(outline(THREE, shell)); }
    g.add(printed(THREE, crop(design, art), W * 0.82, [0, 0.29, D / 2 + 0.004])); // 標籤（封面）
    const dark = opacity => new THREE.MeshStandardMaterial({ color: '#2a2a30', roughness: 0.6, transparent: opacity < 1, opacity });
    add(new THREE.PlaneGeometry(1.1, 0.35), dark(clear ? 0.5 : 1), [0, -0.336, D / 2 + 0.004]); // 窗
    for (const x of [-0.3, 0.3]) {
        add(new THREE.TorusGeometry(0.11, 0.03, 12, 32), plastic('#f4f4f6'), [x, -0.336, D / 2 + 0.01]); // 轉軸
        add(new THREE.CylinderGeometry(0.2, 0.2, D * 0.7, 24), dark(1), [x, -0.336, 0], { rot: [Math.PI / 2, 0, 0] }); // 殼裡的捲軸（透明殼才看得到）
    }
    const trap = new THREE.Shape([[-0.58, -0.56], [0.58, -0.56], [0.75, -0.736], [-0.75, -0.736]].map(([x, y]) => new THREE.Vector2(x, y)));
    add(new THREE.ShapeGeometry(trap), plastic(darker(p.shell), { roughness: 0.6 }), [0, 0, D / 2 + 0.003]); // 下蓋
    g.add(printed(THREE, backCanvas(design), W * 0.96, [0, 0, -D / 2 - 0.004], true));
    return g;
}

const BUILD = { cd, vinyl, cassette };

// art：設計稿畫好的印刷範圍（封面），背面的曲目表由 design.disc 現畫。回傳放在原點、最長邊 5 的群組
export const buildDisc = (THREE, design, art) => fitToSize(THREE, BUILD[design.kind](THREE, design, art));
