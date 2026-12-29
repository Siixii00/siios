// 谷子的 3D 預覽：外形取自 2D 的輪廓（canvas-render 的 outlineOf），正面貼上設計稿畫好的樣子。
// 板狀的商品把輪廓擠出厚度；杯子、瓶子、蠟燭把印刷範圍捲在圓柱上；公仔、玩偶、扭蛋、亞克力立方是立體實物，交給 three-solid.js 用基本形狀組起來。
// Three.js 用的是約會系統那個舞台（three-stage.js）。
// 只在瀏覽器裡用：呼叫端要處理「這台裝置不支援 3D」的錯誤，退回平面預覽。
import { createStage } from '../dating/three-stage.js';
import { outlineOf, diecutContour } from './canvas-render.js';
import { isDiecut } from './diecut.js';
import { boundsOf } from './outline.js';
import { formOf, MATERIALS } from './form3d.js';
import { finishLook, bakedFinish } from './look3d.js';
import { buildSolid } from './three-solid.js';
import { buildDisc } from './three-disc.js';
import { buildDoll } from './three-doll.js';
import { arrange } from './three-mount.js';

const SIZE = 5; // 最長邊的長度（舞台的相機看得到約 7 單位高）
const LIFT = 0.004; // 正面的貼圖板離本體的距離，免得兩個面搶同一個位置

const texture = (THREE, canvas) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };

// 側面與背面的材質（底材）。map 是使用者上傳的材質貼圖（展示台），有的話換成貼圖、底色用白色才不會染色；rep 是貼圖每單位長度重複幾次
// （板狀的背面用世界座標當 UV，圓柱的蓋子是 0～1，所以兩邊給不同的值）
function sideMaterial(THREE, key, bg, map = null, rep = 0.25) {
    const m = MATERIALS[key];
    const color = map ? new THREE.Color('#ffffff') : m.color ? new THREE.Color(m.color) : new THREE.Color(bg).offsetHSL(0, 0, -0.06); // 布品：側面與背面用底色再深一點
    const mat = new THREE.MeshPhysicalMaterial({ color, roughness: m.rough, metalness: m.metal, envMapIntensity: 1, ...(m.opacity ? { transparent: true, opacity: m.opacity } : {}) });
    if (map) { const t = texture(THREE, map); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); mat.map = t; }
    mat.userData.side = true; // 底材：工藝（tuneFinish）只套在貼了設計稿圖的材質上，不要誤套在它身上
    return mat;
}

// 板狀：本體是輪廓擠出的厚度，正面另外貼一片同樣輪廓的貼圖板（座標對回畫布，貼圖就剛好對上）
function plate(THREE, design, canvas, form, map, art) {
    const W = canvas.width, H = canvas.height, depth = form.depth * SIZE, g = new THREE.Group();
    const cut = art && diecutContour(design, art); // 照圖案切的商品：外形看只有圖案的那張畫布
    // 畫布的 (cx, cy) 放在原點、一格是 s 單位。照圖案切的商品只佔畫布一部分，用外形自己的大小與中心，才不會在舞台上小一號
    const box = cut && boundsOf(cut.outline), cx = box ? (box.x0 + box.x1) / 2 : W / 2, cy = box ? (box.y0 + box.y1) / 2 : H / 2;
    const s = box ? (SIZE * 0.9) / Math.max(box.x1 - box.x0, box.y1 - box.y0) : SIZE / Math.max(W, H);
    const mapPt = ([x, y]) => new THREE.Vector2((x - cx) * s, (cy - y) * s);
    const hole = cut?.hole, circle = hole && Array.from({ length: 32 }, (_, i) => [hole.x + Math.cos(i / 16 * Math.PI) * hole.r, hole.y - Math.sin(i / 16 * Math.PI) * hole.r]);
    if (hole) g.userData.hang = { x: (hole.x - cx) * s, y: (cy - hole.y) * s }; // 掛件要穿過這個孔（three-mount.js）
    const found = cut ? [{ outline: cut.outline, holes: circle ? [circle] : [] }] : outlineOf(design.kind, W, H);
    const shapes = found.map(({ outline, holes }) => { const sh = new THREE.Shape(outline.map(mapPt)); sh.holes = holes.map(h => new THREE.Path(h.map(mapPt))); return sh; });

    const side = sideMaterial(THREE, form.material, design.bg, map);
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: false }), side);
    body.geometry.translate(0, 0, -depth / 2);
    g.add(body);

    const faceGeo = new THREE.ShapeGeometry(shapes), pos = faceGeo.attributes.position, uv = faceGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) / s + cx) / W, 1 - (cy - pos.getY(i) / s) / H); // 位置換回畫布的比例；畫布上方是 v = 1
    const clear = MATERIALS[form.material].clear;
    const face = new THREE.Mesh(faceGeo, new THREE.MeshPhysicalMaterial({
        map: texture(THREE, canvas), transparent: true, roughness: clear ? 0.25 : 0.85, metalness: 0, clearcoat: clear ? 1 : 0, clearcoatRoughness: 0.08, envMapIntensity: 0.7
    }));
    face.position.z = depth / 2 + LIFT;
    g.add(face);
    // 看得穿的底材（亞克力、玻璃）：從背面看得到同一張圖，左右相反（同一片形狀只畫朝後的那一面就是鏡像）。展示台上傳了貼圖的話背面留給貼圖
    if (MATERIALS[form.material].opacity && !map) {
        const back = new THREE.Mesh(faceGeo, face.material.clone());
        back.material.side = THREE.BackSide;
        back.position.z = -depth / 2 - LIFT;
        g.add(back);
    }

    if (form.base) { // 立牌插在底座上：圓台，或燈牌的黑色方座
        const b = boundsOf(found[0].outline), bottom = (cy - b.y1) * s, w = (b.x1 - b.x0) * s;
        const base = form.base === 'disc'
            ? new THREE.Mesh(new THREE.CylinderGeometry(w * 0.52, w * 0.52, 0.16, 48), sideMaterial(THREE, 'acrylic', design.bg))
            : new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.5, depth * 5), new THREE.MeshStandardMaterial({ color: '#2d2d33', roughness: 0.5 }));
        if (form.base === 'disc') base.scale.z = 0.4;
        const h = form.base === 'disc' ? 0.16 : 0.5;
        base.position.y = bottom + 0.08 - h / 2; // 板子下緣插進底座一點點
        g.add(base);
    }
    return g;
}

// 圓柱：商品的印刷範圍（art）捲在正面。貼圖的寬度就是圓周，印刷範圍照原本的大小放在正中間，所以不會被拉伸
function cylinder(THREE, design, art, form, map) {
    const W = art.width, H = art.height, s = SIZE / Math.max(W, H), g = new THREE.Group();
    const o = boundsOf(outlineOf(design.kind, W, H)[0].outline), a = boundsOf(outlineOf(design.kind, W, H, 'art')[0].outline);
    const ow = o.x1 - o.x0, oh = o.y1 - o.y0, r = (ow / 2) * s, h = oh * s;

    const wrap = document.createElement('canvas');
    wrap.width = Math.round(Math.PI * ow); wrap.height = Math.round(oh);
    const x = wrap.getContext('2d');
    x.fillStyle = form.wrap; x.fillRect(0, 0, wrap.width, wrap.height);
    x.drawImage(art, a.x0, a.y0, a.x1 - a.x0, a.y1 - a.y0, (wrap.width - (a.x1 - a.x0)) / 2, a.y0 - o.y0, a.x1 - a.x0, a.y1 - a.y0);
    const tex = texture(THREE, wrap);
    tex.wrapS = THREE.RepeatWrapping; tex.offset.x = 0.5; // 圓柱的接縫在正面：把貼圖的正中間轉到正面來

    const cap = sideMaterial(THREE, form.material, design.bg, map, 1), clear = MATERIALS[form.material].clear;
    const bodyMat = new THREE.MeshPhysicalMaterial({ map: tex, roughness: clear ? 0.28 : 0.85, metalness: MATERIALS[form.material].metal * 0.4, clearcoat: clear ? 1 : 0, clearcoatRoughness: 0.1, envMapIntensity: 0.8 });
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 64), [bodyMat, cap, cap]));

    if (form.lid) {
        const lh = h * form.lid.h, lm = new THREE.MeshStandardMaterial({ color: form.lid.color, roughness: form.lid.metal ? 0.3 : 0.5, metalness: form.lid.metal ? 1 : 0.1 });
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.01, r * 1.01, lh, 64), lm);
        lid.position.y = form.lid.over ? h / 2 + lh / 2 : h / 2 - lh / 2; // over：蓋在上面；否則嵌在上緣
        g.add(lid);
    }
    if (form.handle) {
        const R = h * 0.24, handle = new THREE.Mesh(new THREE.TorusGeometry(R, h * 0.045, 14, 32, Math.PI), cap);
        handle.rotation.z = -Math.PI / 2; handle.position.set(r - h * 0.02, 0, 0); // 半圈的環，兩端接在杯身右側
        g.add(handle);
    }
    return g;
}

// 閃粉的亮點：一張隨機的法線貼圖（每個像素的朝向都亂一點，轉動時各自反光）。整個程式只做一張，物件收掉時不跟著丟（disposeTree 只丟 map）
let glitterTex = null;
function glitterMap(THREE) {
    if (glitterTex) return glitterTex;
    const N = 256, c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = c.height = N;
    const img = x.createImageData(N, N);
    for (let i = 0; i < N * N; i++) {
        const t = Math.random() ** 2 * 0.8, a = Math.random() * Math.PI * 2; // 大部分只歪一點點，少數歪很多才是亮點
        img.data.set([(Math.cos(a) * t * 0.5 + 0.5) * 255, (Math.sin(a) * t * 0.5 + 0.5) * 255, (Math.sqrt(1 - t * t) * 0.5 + 0.5) * 255, 255], i * 4);
    }
    x.putImageData(img, 0, 0);
    glitterTex = new THREE.CanvasTexture(c);
    glitterTex.wrapS = glitterTex.wrapT = THREE.RepeatWrapping; glitterTex.repeat.set(6, 6); glitterTex.magFilter = THREE.NearestFilter;
    return glitterTex;
}

// 彩虹箔：材質算完顏色之後，依「視線與表面的夾角」和圖上的位置換成彩虹色，混進去一些。轉動時色帶會跟著移
function foilShader(THREE, m, [strength, density]) {
    m.onBeforeCompile = sh => {
        sh.uniforms.foil = { value: new THREE.Vector2(strength, density) };
        sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform vec2 foil;\nvoid main() {').replace('#include <opaque_fragment>', `#include <opaque_fragment>
        float foilAngle = dot(normalize(nonPerturbedNormal), normalize(vViewPosition)); // 用沒被閃粉凹凸擾動的法線，色帶才不會長出雜訊
        vec3 foilColor = 0.5 + 0.5 * cos(6.2832 * (foilAngle * foil.y + vMapUv.x * 0.9 + vMapUv.y * 0.6 + vec3(0.0, 0.33, 0.67)));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, foilColor, foil.x);`);
    };
}

// 工藝的材質（look3d.js）：只套在貼了設計稿圖的材質上（有 map 的）；側面、底座、盒子維持原本的材質
function tuneFinish(THREE, root, finish) {
    const { glitter, foil, ...look } = finishLook(finish);
    if (!glitter && !foil && !Object.keys(look).length) return;
    root.traverse(o => {
        for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
            if (!m.map || !m.isMeshPhysicalMaterial || m.userData.side) continue;
            for (const [k, v] of Object.entries(look)) { if (m[k]?.isColor) m[k].set(v); else m[k] = v; }
            if ('emissive' in look) m.emissiveMap = m.map; // 夜光：圖本身發光，不是整片發亮
            if (glitter) { m.normalMap = glitterMap(THREE); m.normalScale.set(0.9, 0.9); }
            if (foil) foilShader(THREE, m, foil);
            m.needsUpdate = true;
        }
    });
}

// 粗糙度／金屬度細調（展示台的滑桿）：蓋在整件商品的材質上，null 是不動；掛件與桌面場景（userData.prop）不算。第一次呼叫時記下材質原本的值，所以調回 null 就還原
export function tuneSurface(obj, { rough = null, metal = null } = {}) {
    if (obj.userData.prop) return;
    for (const m of Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : []) {
        if (!m.isMeshStandardMaterial) continue;
        const b = (m.userData.base ||= { roughness: m.roughness, metalness: m.metalness });
        m.roughness = rough ?? b.roughness; m.metalness = metal ?? b.metalness;
    }
    for (const c of obj.children) tuneSurface(c, { rough, metal });
}

// render(design, artOnly)：回傳設計稿畫好的畫布；artOnly 為真時只要印刷範圍裡的內容（圓柱用），不含商品本身的光影
// opts 是展示台的設定（都可以不給）：material 換底材（form3d.js 的 MATERIALS；立體實物沒有底材，不受影響）、map 是上傳的材質貼圖（畫布，貼在底材上）、
// rough／metal 是粗糙度與金屬度、size 是寬高厚相對原本的倍率、mount／charm 是擺放（掛件或桌面場景）與掛件的顏色（three-mount.js）。
// 回傳的物件 userData.dims 是商品的尺寸（毫米）
export function buildProduct(THREE, design, render, opts = {}) {
    const form = { ...formOf(design.kind) };
    if (MATERIALS[opts.material]) form.material = opts.material;
    const flat = { ...design, finish: bakedFinish(design.finish) }, draw = artOnly => render(flat, artOnly); // 貼圖用的 2D 畫面：幻彩交給 3D 材質，不重複畫
    const g = form.type === 'solid' ? (form.disc ? buildDisc : form.cutout ? buildDoll : buildSolid)(THREE, design, draw(true)) // 立體實物與音樂周邊：用基本形狀組起來，臉（封面）用印刷範圍的圖；棉花娃娃是把畫出來的輪廓吹鼓
        : form.type === 'cylinder' ? cylinder(THREE, design, draw(true), form, opts.map) : plate(THREE, design, draw(false), form, opts.map, isDiecut(design.kind) ? draw(true) : null);
    tuneFinish(THREE, g, design.finish);
    tuneSurface(g, opts);
    return arrange(THREE, g, design.kind, opts);
}

// 在 host 裡開一個 3D 舞台。render 由呼叫端提供（它決定解析度與怎麼載入圖片）。
// 回傳的 opts 是展示台的設定（見 buildProduct），改完呼叫 redraw() 重做模型；只改粗糙度／金屬度呼叫 tune() 就好，不用重做。dims 是目前模型的尺寸（毫米，見 three-mount.js）
export async function mountProduct(host, render) {
    const stage = await createStage(host, { height: 300, cam: [0, 0.4, 11], look: [0, 0, 0] });
    const viewer = {
        stage, // 展示台（ui-studio.js）要用舞台的視角與燈光
        opts: {}, design: null, dims: null,
        show(design) { viewer.design = design; viewer.redraw(); },
        redraw() {
            if (!viewer.design) return;
            const g = buildProduct(stage.THREE, viewer.design, render, viewer.opts);
            viewer.dims = g.userData.dims; stage.show(g);
        },
        tune() { tuneSurface(stage.root, viewer.opts); },
        dispose() { stage.dispose(); host.replaceChildren(); }
    };
    return viewer;
}
