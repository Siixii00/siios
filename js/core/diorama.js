// 立體小場景的畫面：把 props3d 的零件資料畫出來。畫布建一次，換內容就重畫；平常不跑動畫（省電）。
// 沒有 WebGL 時 createDiorama 會丟錯，呼叫端退回原本的平面畫面。
import { loadThree, webglOk } from '../apps/dating/three-stage.js';
import { motionOff } from './game-fx.js';

export { webglOk };

const DEG = Math.PI / 180;

// 圓角方塊：卡通感靠這個。很薄或很大的零件（地板、牆）用一般方塊，接縫才不會露出來
function boxGeometry(THREE, [w, h, d]) {
    const small = Math.min(w, h, d), r = small >= 0.14 && Math.max(w, h, d) < 4 ? Math.min(0.06, small / 4) : 0;
    if (!r) return new THREE.BoxGeometry(w, h, d);
    const x = -w / 2 + r, y = -h / 2 + r, W = w - r * 2, H = h - r * 2;
    const s = new THREE.Shape();
    s.moveTo(x, y); s.lineTo(x + W, y); s.lineTo(x + W, y + H); s.lineTo(x, y + H); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d - r * 2, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3 });
    g.translate(0, 0, -(d - r * 2) / 2);
    return g;
}

// 像素小人的 SVG（兩格並排）畫成畫布，只取第一格
export function spriteImage(svg, { frames = 2, scale = 8 } = {}) {
    const [w, h] = /viewBox="0 0 (\d+) (\d+)"/.exec(svg).slice(1).map(Number);
    const img = new Image();
    return new Promise((ok, fail) => {
        img.onload = () => {
            const c = document.createElement('canvas');
            c.width = w / frames * scale; c.height = h * scale;
            const g = c.getContext('2d');
            g.imageSmoothingEnabled = false;
            g.drawImage(img, 0, 0, w * scale, h * scale);
            ok(c);
        };
        img.onerror = () => fail(new Error('小人畫不出來'));
        img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replace('<svg ', `<svg width="${w * scale}" height="${h * scale}" `));
    });
}

export async function createDiorama({ fov = 34 } = {}) {
    if (!webglOk()) throw new Error('這台裝置不支援 3D');
    const THREE = await loadThree();
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, globalThis.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false; // 擺設不會自己動：影子只在內容變了才重算
    const canvas = renderer.domElement;
    canvas.className = 'diorama sx-keep';
    canvas.style.cssText = 'width:100%;height:100%;display:block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200);
    const hemi = new THREE.HemisphereLight(0xffffff, 0xa98d74, 1.6);
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.001;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3;
    const lamps = new THREE.Group(), root = new THREE.Group();
    scene.add(hemi, sun, sun.target, lamps, root);

    // 卡通分層：四階明暗
    const ramp = new THREE.DataTexture(new Uint8Array([165, 200, 232, 255]), 4, 1, THREE.RedFormat);
    ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
    ramp.needsUpdate = true;

    const geos = new Map(), mats = new Map(), textures = new Set();
    const geometry = q => {
        const key = q.t === 'box' ? 'b' + q.s : q.t === 'cyl' ? `c${q.r},${q.rt},${q.h},${q.sides},${q.turn}` : `s${q.r}`;
        if (!geos.has(key)) {
            let g;
            if (q.t === 'box') g = boxGeometry(THREE, q.s);
            else if (q.t === 'cyl') { g = new THREE.CylinderGeometry(q.rt ?? q.r, q.r, q.h, q.sides || 20); if (q.turn) g.rotateY(q.turn); }
            else g = new THREE.SphereGeometry(q.r, 20, 14);
            geos.set(key, g);
        }
        return geos.get(key);
    };
    const material = (color, unlit) => {
        const key = color + unlit;
        if (!mats.has(key)) mats.set(key, unlit ? new THREE.MeshBasicMaterial({ color, toneMapped: false }) : new THREE.MeshToonMaterial({ color, gradientMap: ramp }));
        return mats.get(key);
    };

    let light = null, mark = null, raf = 0, dead = false;
    const groups = new Map(), boards = new Map();

    function mesh(q) {
        const glow = q.glow || (q.lamp && light.lamps), sky = q.sky;
        const m = new THREE.Mesh(geometry(q), material(sky ? light.sky[0] : q.lamp && light.lamps ? '#ffdf8f' : q.c, !!(glow || sky)));
        const h = q.t === 'box' ? q.s[1] : q.t === 'cyl' ? q.h : 2 * q.r * (q.sy ?? 1);
        m.position.set(q.p[0], q.p[1] + h / 2, q.p[2]);
        if (q.t === 'ball' && q.sy) m.scale.y = q.sy;
        m.castShadow = !glow && !sky && h >= 0.1 && q.cast !== false;
        m.receiveShadow = !glow && !sky;
        return m;
    }
    function addLamp(q, ox = 0, oz = 0) {
        if (!q.light || !light.lamps || lamps.children.length >= 4) return;
        const p = new THREE.PointLight(q.light, 3.2, 5, 1.6);
        p.position.set(q.p[0] + ox, q.p[1] + 0.2, q.p[2] + oz + 0.35);
        lamps.add(p);
    }
    const addParts = (parts, into, ox = 0, oz = 0) => { for (const q of parts) { into.add(mesh(q)); addLamp(q, ox, oz); } };

    // 立牌和選取框的幾何、材質是各自建的，丟掉前要還回去（擺設的是共用的，留到 dispose）
    const release = obj => obj?.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    function clear() {
        release(mark);
        for (const b of boards.values()) release(b);
        root.clear(); lamps.clear(); groups.clear(); boards.clear(); mark = null;
        for (const t of textures) t.dispose();
        textures.clear();
    }

    const api = {
        canvas,
        THREE,
        // parts：固定的擺設；items：可以點、可以搬的一組組東西 { key, x, z, w, parts }；lightSpec：scene3d.lightFor 的回傳值
        show({ parts = [], items = [] }, lightSpec) {
            clear();
            light = lightSpec;
            hemi.intensity = light.hemi;
            sun.intensity = light.sun;
            sun.color.set(light.sunColor);
            addParts(parts, root);
            for (const it of items) {
                const g = new THREE.Group();
                g.position.set(it.x, 0, it.z);
                g.userData = { key: it.key, x: it.x, z: it.z };
                addParts(it.parts, g, it.x, it.z);
                groups.set(it.key, g);
                root.add(g);
            }
            renderer.shadowMap.needsUpdate = true;
        },
        // 鏡頭：從 target 往前上方退 dist，仰角 tilt 度；fitW×fitH 是 target 那個距離一定要看得到的範圍。
        // shift：畫面內容往上推（佔高度的比例）
        frame({ target, tilt, dist, fitW, fitH = 0, shift = 0, area = 7 }, w, h) {
            renderer.setSize(w, h, false);
            camera.aspect = w / h;
            camera.fov = 2 * Math.atan(Math.max(fitW / 2 / dist / camera.aspect, fitH / 2 / dist)) / DEG;
            if (shift) camera.setViewOffset(w, h, 0, shift * h, w, h); else camera.clearViewOffset();
            camera.position.set(target[0], target[1] + Math.sin(tilt * DEG) * dist, target[2] + Math.cos(tilt * DEG) * dist);
            camera.lookAt(...target);
            camera.updateProjectionMatrix();
            camera.updateMatrixWorld();
            sun.position.set(target[0] - 4.5, 10, target[2] + 6);
            sun.target.position.set(...target);
            Object.assign(sun.shadow.camera, { left: -area, right: area, top: area, bottom: -area, near: 1, far: 30 });
            sun.shadow.camera.updateProjectionMatrix();
            renderer.shadowMap.needsUpdate = true;
        },
        render() { if (!dead) renderer.render(scene, camera); },
        // 點到哪裡：key／hit 是點到的那組東西和碰到的位置；floor 是那條視線落在地板上的位置
        pick(clientX, clientY) {
            const r = canvas.getBoundingClientRect();
            const ray = new THREE.Raycaster();
            ray.setFromCamera(new THREE.Vector2((clientX - r.left) / r.width * 2 - 1, 1 - (clientY - r.top) / r.height * 2), camera);
            const floor = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
            const first = ray.intersectObjects([...groups.values()], true)[0];
            let g = first?.object;
            while (g && !g.userData.key) g = g.parent;
            return { key: g?.userData.key || null, hit: first ? { x: first.point.x, z: first.point.z } : null, floor: floor ? { x: floor.x, z: floor.z } : null };
        },
        // 拖曳中：把那組東西暫時挪開 (dx, dz)
        move(key, dx, dz) {
            const g = groups.get(key);
            if (!g) return;
            g.position.set(g.userData.x + dx, 0.12, g.userData.z + dz);
            if (mark) mark.position.set(g.userData.x + dx + mark.userData.w / 2, 0.06, g.userData.z + dz + mark.userData.d / 2);
            renderer.shadowMap.needsUpdate = true;
            api.render();
        },
        // 選取中的東西腳下墊一塊亮色（w×d 是它佔的格子）
        select(key, w, d = 1, color = '#ffd34d') {
            if (mark) { release(mark); root.remove(mark); mark = null; }
            const g = groups.get(key);
            if (!g) return;
            mark = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.6, toneMapped: false }));
            mark.userData = { w, d };
            mark.position.set(g.userData.x + w / 2, 0.06, g.userData.z + d / 2);
            root.add(mark);
        },
        // 立牌：像素小人站在場景裡。image 是已經載好的圖或畫布；height 是高度（格）
        // lean：腳不動、往後仰幾度。鏡頭從高處往下看時要仰成跟鏡頭仰角一樣，人才不會被壓扁
        stand(key, image, x, z, height, lean = 0) {
            let b = boards.get(key);
            if (!b) {
                const tex = new THREE.CanvasTexture(image);
                tex.colorSpace = THREE.SRGBColorSpace;
                tex.magFilter = tex.minFilter = THREE.NearestFilter;
                tex.generateMipmaps = false;
                textures.add(tex);
                const width = height * image.width / image.height;
                b = new THREE.Group();
                const body = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5, toneMapped: false }));
                body.position.y = height / 2;
                const shade = new THREE.Mesh(new THREE.CircleGeometry(width * 0.34, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }));
                shade.rotation.x = -Math.PI / 2; shade.scale.y = 0.5; shade.position.y = 0.07;
                const up = new THREE.Group();
                up.add(body);
                b.add(shade, up);
                b.userData.body = body;
                b.userData.up = up;
                boards.set(key, b);
                root.add(b);
            }
            b.userData.up.rotation.x = -lean * DEG;
            b.position.set(x, 0, z);
        },
        flip(key, left) { const b = boards.get(key); if (b) b.userData.body.scale.x = left ? -1 : 1; },
        // 場景裡的一點落在畫布上的哪裡（CSS 像素）
        project(x, y, z) {
            const v = new THREE.Vector3(x, y, z).project(camera);
            return { x: (v.x + 1) / 2 * canvas.clientWidth, y: (1 - v.y) / 2 * canvas.clientHeight };
        },
        // 立牌輕輕起伏。畫面離開、切到背景或系統要求減少動態時就停
        breathe() {
            cancelAnimationFrame(raf);
            if (motionOff()) return;
            let last = 0;
            const loop = now => {
                if (dead || !canvas.isConnected) return;
                raf = requestAnimationFrame(loop);
                if (document.hidden || now - last < 60) return;
                last = now;
                let i = 0;
                for (const b of boards.values()) b.userData.body.position.y = b.userData.body.geometry.parameters.height / 2 + Math.max(0, Math.sin(now / 420 + i++ * 1.7)) * 0.05;
                api.render();
            };
            raf = requestAnimationFrame(loop);
        },
        dispose() {
            dead = true;
            cancelAnimationFrame(raf);
            clear();
            for (const g of geos.values()) g.dispose();
            for (const m of mats.values()) m.dispose();
            ramp.dispose();
            renderer.dispose();
            renderer.forceContextLoss(); // iOS 的 WebGL 畫布數量有限，用完就還回去
        }
    };
    return api;
}
