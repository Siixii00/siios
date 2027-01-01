// 3D 預覽：Three.js 0.160.0 自架在 js/vendor/（用到才載入；跟 App 一起存進離線快取，離線也能用）。
// 提供舞台（光、相機、拖曳旋轉）和幾種模型的做法。載入或 WebGL 失敗時，呼叫端要退回平面預覽。

let loading = null;
export const loadThree = () => (loading ||= import('../../vendor/three.module.min.js').catch(e => { loading = null; throw e; }));

// 只試一次：手機上能同時開的 WebGL 有限，每問一次就開一個會把畫面上的場景擠掉
let webgl = null;
export function webglOk() {
    if (webgl === null) {
        try {
            const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
            webgl = !!gl;
            gl?.getExtension('WEBGL_lose_context')?.loseContext();
        } catch { webgl = false; }
    }
    return webgl;
}

export function disposeTree(obj) {
    obj.traverse(o => {
        o.geometry?.dispose?.();
        for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) { m.map?.dispose?.(); m.dispose?.(); }
    });
}

// 程式產生的環境光（一個漸層天空加三塊柔光板）：金屬需要有東西可以反射才會有金屬的樣子。
// sky 是 [下, 上] 兩個顏色，power 是整個環境的亮度倍率（setLook 用；不給就是原本的樣子）。
// pano 是使用者上傳的全景圖（貼圖，等距長方投影、寬高比 2:1）：有的話換成它，不用天空與柔光板
const SKY = ['#7d726b', '#fff7ee'];
function makeEnv(THREE, renderer, [skyLo, skyHi] = SKY, power = 1, pano = null) {
    const envScene = new THREE.Scene();
    if (pano) { // 貼在大球的內側；從裡面看貼圖是鏡像，scale.x = -1 翻回來
        const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.MeshBasicMaterial({ map: pano, side: THREE.BackSide, color: new THREE.Color(power, power, power), toneMapped: false }));
        ball.scale.x = -1; envScene.add(ball);
    } else {
        const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
        const pos = sky.geometry.attributes.position, colors = [], lo = new THREE.Color(skyLo).multiplyScalar(power), hi = new THREE.Color(skyHi).multiplyScalar(power), c = new THREE.Color();
        for (let i = 0; i < pos.count; i++) { c.lerpColors(lo, hi, (pos.getY(i) / 10 + 1) / 2); colors.push(c.r, c.g, c.b); }
        sky.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        envScene.add(sky);
        for (const [x, y, z, size] of [[5, 6, 4, 4], [-6, 3, 2, 3], [0, 8, -5, 5]]) {
            const box = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(power), side: THREE.DoubleSide }));
            box.position.set(x, y, z); box.lookAt(0, 0, 0); envScene.add(box);
        }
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
    const ambient = new THREE.AmbientLight(0xffffff, 0.55); scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(3, 5, 6); scene.add(key);
    const rim = new THREE.DirectionalLight(0xffe6d0, 0.8); rim.position.set(-4, 2, -3); scene.add(rim);
    const root = new THREE.Group(); scene.add(root);

    let drag = null, sway = true, turning = false, userY = 0, t0 = performance.now(), last = t0, raf = 0, dead = false, envKey = SKY.join() + 1, envArgs = [SKY, 1, null];
    // iOS 切到背景或記憶體吃緊會遺失 WebGL context：three 會自己重新上傳貼圖與模型，但環境光是「畫」出來的（PMREM），內容沒了，要用目前的參數重畫，不然亮面與金屬的反射會變暗
    el.addEventListener('webglcontextrestored', () => { if (!dead) scene.environment = makeEnv(THREE, renderer, ...envArgs); });
    const freeze = () => { if (sway) { userY = root.rotation.y; sway = false; } }; // 離開自動擺動時停在目前的角度，不要跳到別的角度
    el.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY }; freeze(); turning = false; stage.onGrab?.(); el.style.cursor = 'grabbing'; el.setPointerCapture(e.pointerId); });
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
        const now = performance.now();
        if (turning) userY += (now - last) * 0.0007; // 自動旋轉：約 9 秒轉一圈
        last = now;
        root.rotation.y = sway ? Math.sin((now - t0) / 1100) * 0.5 : userY;
        renderer.render(scene, camera);
        raf = requestAnimationFrame(loop);
    };
    loop();
    const stage = {
        THREE, root, scene, camera, renderer, dispose,
        onGrab: null, // 使用者伸手拖曳時呼叫（展示台用它把「自動旋轉」的按鈕放開）
        // 換新的模型：舊的收乾淨
        show(obj) { for (const c of [...root.children]) { root.remove(c); disposeTree(c); } root.add(obj); },
        resetView() { sway = true; turning = false; userY = 0; root.rotation.x = 0; },
        // 轉到指定角度（弧度）並停住，不再自動擺動
        setPose({ yaw = 0, pitch = 0 } = {}) { sway = false; turning = false; userY = yaw; root.rotation.x = pitch; },
        spin(on) { if (on) freeze(); turning = !!on; },
        // host 的大小變了（放大預覽）：依新的大小重設畫面；太窄時把相機拉遠到剛好放得下寬度（最長邊約 5.6 單位，含邊緣），免得寬的東西被切掉
        resize() {
            const w = host.clientWidth || width, h = host.clientHeight || height, aspect = w / h;
            renderer.setSize(w, h, false); // false：不動畫布的 CSS 大小（它跟著 host）
            camera.aspect = aspect; camera.position.z = Math.max(cam[2], 8.9 / aspect); camera.updateProjectionMatrix();
        },
        // 目前的畫面存成一張畫布（最長邊 long 像素，比螢幕上的清楚）；bg 是底色，不給就保留透明
        snapshot(bg = null, long = 1600) {
            const w0 = host.clientWidth || width, h0 = host.clientHeight || height, k = long / Math.max(w0, h0), pr = renderer.getPixelRatio();
            renderer.setPixelRatio(1); renderer.setSize(Math.round(w0 * k), Math.round(h0 * k), false);
            renderer.render(scene, camera); // 畫完馬上複製：沒有 preserveDrawingBuffer，等到下一個畫面就會是空的
            const c = document.createElement('canvas'), x = c.getContext('2d');
            c.width = el.width; c.height = el.height;
            if (bg) { x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height); }
            x.drawImage(el, 0, 0);
            renderer.setPixelRatio(pr); renderer.setSize(w0, h0, false);
            return c;
        },
        // 轉一圈拍 count 張（匯出 GIF 用）：回傳每張的像素，拍完轉回原本的角度。bg 是底色。
        // 自己在擺動或旋轉時從正面開始（第一格常被當預覽圖），使用者停在某個角度就從那個角度開始
        turntable(count, bg, long = 480) {
            const w0 = host.clientWidth || width, h0 = host.clientHeight || height, k = long / Math.max(w0, h0), pr = renderer.getPixelRatio(), y = root.rotation.y, from = sway || turning ? 0 : userY;
            renderer.setPixelRatio(1); renderer.setSize(Math.round(w0 * k), Math.round(h0 * k), false);
            const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
            c.width = el.width; c.height = el.height;
            const frames = [];
            for (let i = 0; i < count; i++) {
                root.rotation.y = from + (i / count) * Math.PI * 2;
                renderer.render(scene, camera);
                x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
                x.drawImage(el, 0, 0);
                frames.push(x.getImageData(0, 0, c.width, c.height).data);
            }
            root.rotation.y = y;
            renderer.setPixelRatio(pr); renderer.setSize(w0, h0, false);
            return { width: c.width, height: c.height, frames };
        },
        // 燈光：sky／envPower 換環境（有變才重做；pano 是使用者上傳的全景圖，有的話環境就是它），key／rim 是主光與輪廓光的顏色，keyPower 是主光倍率，azimuth 是主光的方位（度，0 在正前方）。不給的就是原本的樣子
        setLook({ sky = SKY, envPower = 1, pano = null, key: keyColor = '#ffffff', keyPower = 1, rim: rimColor = '#ffe6d0', ambient: amb = 0.55, azimuth = 27 } = {}) {
            const k = sky.join() + envPower + (pano?.uuid || '');
            if (k !== envKey) { envKey = k; envArgs = [sky, envPower, pano]; scene.environment?.dispose?.(); scene.environment = makeEnv(THREE, renderer, ...envArgs); }
            ambient.intensity = amb;
            key.color.set(keyColor); key.intensity = 1.7 * keyPower;
            const a = (azimuth * Math.PI) / 180; key.position.set(Math.sin(a) * 6.7, 5, Math.cos(a) * 6.7);
            rim.color.set(rimColor);
        }
    };
    return stage;
}
