// 約會 App 的立體背景：約會地點或小鎮，站在裡面的像素小人。畫布整個 App 共用一個。
// 沒有 WebGL（webglOk() 為 false）時呼叫端不用它，維持原本的平面畫面。
import { createDiorama, webglOk, spriteImage } from '../../core/diorama.js';
import { box, at } from '../../core/props3d.js';
import { spriteSvg } from './pixel.js';
import { sceneSpec, townSpec, lightFor, STAND } from './scene3d.js';

export { webglOk };

// 約會中：這個地點
export function dateScene(sceneId, slot) {
    const spec = sceneSpec(sceneId);
    return {
        light: lightFor(spec.night ? 'night' : slot),
        parts: [box(60, 0.2, 60, 0, -0.2, 0, spec.ground), ...spec.parts],
        spot: { x: 0, z: STAND.z },
        camera: { tilt: 14, dist: 16, fitW: 5.6, area: 8 }
    };
}

// 約會首頁：整座小鎮，兩個人站在最下面那條街
export function townScene(slot, locked) {
    const spec = townSpec({ locked }), light = lightFor(slot);
    return {
        light: { ...light, hemi: Math.max(light.hemi, 1.35) },
        parts: [box(60, 0.2, 60, 5, -0.42, 8, '#8fc27f'), ...spec.ground, ...spec.houses.flatMap(h => at(h.parts, h.x, h.z))],
        spot: { x: 5, z: 15.6 }, // 往後仰的頭頂不能碰到房子的雨遮
        person: STAND.town,
        lean: 46,
        camera: { tilt: 46, dist: 24, fitW: 6, area: 14 }
    };
}

export function createDateStage() {
    let dio = null, loading = null, observer = null, dead = false, ticket = 0;

    // 鏡頭：兩個人的腳踩在 view（畫面上留給場景的那一塊）的下緣
    function frame(host, view, { camera, spot, person = STAND.height, lean = 0 }, bubble) {
        const w = host.clientWidth, h = host.clientHeight;
        if (!w || !h) return;
        const cam = { ...camera, target: [spot.x, 1.15, spot.z] };
        dio.frame(cam, w, h);
        const feet = dio.project(spot.x, 0, spot.z).y;
        const top = host.getBoundingClientRect().top;
        const wanted = view.getBoundingClientRect().bottom - top - 6;
        dio.frame({ ...cam, shift: (feet - Math.max(wanted, h * 0.22)) / h }, w, h);
        dio.render();
        if (!bubble) return;
        const head = person + 0.1, rad = lean * Math.PI / 180;
        const p = dio.project(spot.x, head * Math.cos(rad), spot.z - head * Math.sin(rad));
        bubble.style.top = `${p.y + top - view.getBoundingClientRect().top}px`;
    }

    // scene：dateScene／townScene；people：[{ key, look, dx, flip }]。bubble：跟在兩人頭上的對話框
    async function mount(root, scene, people, bubble = null) {
        const host = root.querySelector('.dt-stage3d'), view = root.querySelector('.dt-view3d');
        if (!host || !view || dead) return;
        const mine = ++ticket;
        loading ||= createDiorama().then(d => { if (dead) d.dispose(); else dio = d; });
        const [images] = await Promise.all([Promise.all(people.map(p => spriteImage(spriteSvg(p.look)))), loading]);
        if (dead || mine !== ticket || !host.isConnected) return;
        const { light, parts, spot, person = STAND.height, lean = 0 } = scene;
        host.style.background = `linear-gradient(${light.sky[0]}, ${light.sky[1]} 70%)`;
        host.appendChild(dio.canvas);
        dio.show({ parts }, light);
        people.forEach((p, i) => { dio.stand(p.key, images[i], spot.x + p.dx * person / STAND.height, spot.z, person, lean); dio.flip(p.key, p.flip); });
        observer?.disconnect();
        observer = new ResizeObserver(() => frame(host, view, scene, bubble)); // 打開動作面板、叫出鍵盤時重新對位
        observer.observe(view);
        observer.observe(host);
        frame(host, view, scene, bubble);
        dio.breathe();
    }

    function dispose() {
        dead = true;
        observer?.disconnect();
        dio?.dispose();
        dio = null;
    }

    return { mount, dispose };
}
