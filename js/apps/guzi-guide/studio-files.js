// 展示台讀使用者選的檔案（材質貼圖、環境全景圖）。只在瀏覽器裡用；讀不了就丟帶中文說明的錯誤，由呼叫端顯示
import { parseHdr } from './hdr.js';

const decode = file => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('讀不到這張圖')); };
    img.src = url;
});

// 縮成最長邊 max 像素的畫布（手機上太大的圖會吃光記憶體，貼在商品上也用不到那麼細）
function shrink(img, max) {
    const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
}

// 材質貼圖：回傳畫布（最長邊 1024）
export async function readSurfaceMap(file) {
    return shrink(await decode(file), 1024);
}

// 環境光用的全景圖：.hdr（Radiance，見 hdr.js）或一般圖片（最長邊 2048），回傳 three.js 的貼圖。
// .hdr 解碼時就縮到最寬 1024，再轉成半精度浮點數上傳（iPhone 的 WebGL2 對半精度貼圖的支援比單精度好）。檔案太大會吃光手機記憶體，所以有上限
export async function readPanorama(THREE, file) {
    if (/\.hdr$/i.test(file.name)) {
        if (file.size > 60e6) throw new Error('這個 .hdr 太大了（上限 60 MB）');
        const { width, height, data } = parseHdr(new Uint8Array(await file.arrayBuffer()));
        const half = new Uint16Array(data.length);
        for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(data[i], 65504));
        const tex = new THREE.DataTexture(half, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
        tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
        return tex;
    }
    const tex = new THREE.CanvasTexture(shrink(await decode(file), 2048));
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}
