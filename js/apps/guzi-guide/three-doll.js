// 棉花娃娃的 3D：設計稿畫好的版面（art）裡有東西的地方就是娃娃的外形（沒畫的地方是透明的），inflate.js 把它吹成圓鼓鼓的，
// 正面貼版面的圖，背面是背面布色（或也印同一張圖，鏡像）。布料的絨感用 sheen。
// 只在瀏覽器裡用：呼叫端要處理「這台裝置不支援 3D」的錯誤，退回平面預覽。
import { inflate, bleed } from './inflate.js';
import { partsOf } from './form3d.js';
import { texture, fitToSize } from './three-solid.js';

export function buildDoll(THREE, design, art) {
    const w = art.width, h = art.height, pixels = art.getContext('2d').getImageData(0, 0, w, h);
    const mesh = inflate(pixels.data, w, h);

    const tex = document.createElement('canvas'); // 貼圖：娃娃以外的地方用邊緣的顏色填滿，邊緣才不會出現一圈白邊或黑邊
    tex.width = w; tex.height = h;
    tex.getContext('2d').putImageData(new ImageData(bleed(pixels.data, w, h), w, h), 0, 0);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(mesh.uvs, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(mesh.colors, 3)); // 縫線那一圈壓暗
    geo.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    geo.addGroup(0, mesh.front, 0); geo.addGroup(mesh.front, mesh.back, 1);
    // inflate 的單位是版面像素；arrange（three-mount.js）會把最外層的縮放重設成 1，所以大小要直接做在頂點上，不能靠 fitToSize 的縮放（不然相機會跑進模型裡面）
    geo.computeBoundingBox();
    const size = geo.boundingBox.getSize(new THREE.Vector3()), k = 5 / Math.max(size.x, size.y, size.z);
    geo.scale(k, k, k);
    geo.computeVertexNormals();

    const cloth = o => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1, sheen: 1, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffffff'), ...o });
    const front = cloth({ map: texture(THREE, tex) });
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo, [front, partsOf(design).style === 'print' ? front : cloth({ color: design.bg })]));
    return fitToSize(THREE, g);
}
