// 3D 展示台：3D 預覽（three-product.js）加上視角、燈光、背景、材質的控制列。設計分頁與圖鑑詳情共用。
// 燈光、背景與材質記在這次開 App 的期間（模組變數）：切回平面再切到 3D、開另一件收藏，都不用重調。
import { createElement, createToast } from '../../components.js';
import { mountProduct } from './three-product.js';
import { VIEWS, LIGHTS, LOOK_RANGE, SURFACE_RANGE, DEFAULT_LOOK, BACKGROUNDS, lightingOf } from './look3d.js';
import { MATERIALS, isSolid } from './form3d.js';
import { readSurfaceMap, readPanorama } from './studio-files.js';

// tex：上傳的材質貼圖 { canvas, name }；pano：上傳的環境全景圖 { tex, name }；沒有就是 null
const look = { ...DEFAULT_LOOK, tex: null, pano: null };

// 一排按鈕（items 是 [id, 名稱]…，目前選的 id 亮著）；一列滑桿（out 是右邊顯示數字的地方）
const chips = (items, cur, pick) => items.map(([id, name]) => {
    const b = createElement('button', 'gz-chip' + (id === cur ? ' on' : ''), { textContent: name });
    b.onclick = () => pick(id);
    return b;
});
function slider(label, [min, max, step], value, fmt, set) {
    const row = createElement('label', 'gz-slider'), input = createElement('input', '', { type: 'range', min, max, step, value }), out = createElement('output', '', { textContent: fmt(value) });
    input.oninput = () => { out.textContent = fmt(+input.value); set(+input.value); };
    row.append(createElement('span', '', { textContent: label }), input, out);
    return row;
}
const more = title => { const d = createElement('details', 'gz-studio-more'); d.innerHTML = `<summary>${title}</summary>`; return d; };

// host 是放 3D 舞台的容器；render 同 mountProduct；nameOf() 回傳匯出的檔名（不含副檔名）。控制列接在 host 後面。回傳 { show, dispose }，用法跟 mountProduct 一樣
export async function mountStudio(host, render, nameOf = () => 'guzi') {
    const viewer = await mountProduct(host, render), { stage } = viewer;
    const bar = createElement('div', 'gz-studio');
    host.after(bar);

    // 目前亮著的按鈕：VIEWS 的 id 或 'spin'；'free' 是都不亮（一開始的輕輕擺動、重置之後、手拖過之後）
    let cur = 'free';
    const views = createElement('div', 'gz-chips'), setCur = id => { cur = id; paintViews(); };
    const paintViews = () => views.replaceChildren(...[
        ...Object.entries(VIEWS).map(([id, v]) => [id, v.name, () => stage.setPose(v), id]),
        ['spin', '⟳ 自動旋轉', () => stage.spin(cur !== 'spin'), cur === 'spin' ? 'free' : 'spin'],
        ['reset', '重置視角', () => stage.resetView(), 'free']
    ].map(([id, label, act, next]) => {
        const b = createElement('button', 'gz-chip' + (id === cur ? ' on' : ''), { textContent: label });
        b.onclick = () => { act(); setCur(next); };
        return b;
    }));
    stage.onGrab = () => setCur('free'); // 手一拖，舞台就停下自動旋轉；這裡讓按鈕跟著放開
    paintViews();

    // 燈光與背景：收在一個可以展開的區塊
    const lighting = more('燈光與背景');
    const lights = createElement('div', 'gz-chips'), sliders = createElement('div'), swatches = createElement('div', 'gz-swatches');
    const envBox = createElement('div'), panoFile = createElement('input', '', { type: 'file', accept: '.hdr,image/*', hidden: true });
    lighting.append(lights, sliders, envBox, createElement('div', 'gz-label', { textContent: '背景' }), swatches);

    const lookOf = () => ({ ...lightingOf(look), pano: look.pano?.tex ?? null });
    let queued = false;
    const applyLook = () => { // 滑桿拖動時一個畫面只套用一次（換環境要重做環境貼圖，不要每個 input 事件都做）
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; stage.setLook(lookOf()); });
    };
    // 自訂環境光：上傳 .hdr 或一般的全景照片（2:1），亮面與金屬反射的就是它；環境強度滑桿照樣管亮度，燈光預設只剩主光與輪廓光的顏色
    panoFile.onchange = async () => {
        const f = panoFile.files[0]; panoFile.value = '';
        if (!f) return;
        try { const tex = await readPanorama(stage.THREE, f); look.pano?.tex.dispose(); look.pano = { tex, name: f.name }; paintEnv(); applyLook(); } catch (e) { createToast(e.message, 'error'); }
    };
    const paintEnv = () => {
        const up = createElement('button', 'gz-btn gz-ghost', { textContent: look.pano ? '換一張：' + look.pano.name : '上傳 HDR 或全景照片' }), acts = createElement('div', 'gz-actions');
        up.onclick = () => panoFile.click();
        acts.append(up);
        if (look.pano) { const rm = createElement('button', 'gz-btn gz-ghost', { textContent: '移除環境' }); rm.onclick = () => { look.pano.tex.dispose(); look.pano = null; paintEnv(); applyLook(); }; acts.append(rm); }
        envBox.replaceChildren(createElement('div', 'gz-label', { textContent: '自訂環境光（.hdr 或 2:1 的全景照片）' }), acts, panoFile);
    };
    const paintLights = () => lights.replaceChildren(...chips(Object.entries(LIGHTS).map(([id, l]) => [id, l.name]), look.light, id => { look.light = id; paintLights(); applyLook(); }));
    for (const [label, k, fmt] of [['環境強度', 'env', v => v.toFixed(2) + '×'], ['主光強度', 'key', v => v.toFixed(2) + '×'], ['光源方位', 'azimuth', v => v + '°']]) {
        sliders.appendChild(slider(label, LOOK_RANGE[k], look[k], fmt, v => { look[k] = v; applyLook(); }));
    }
    const paintBg = () => {
        host.style.background = look.bg; // 空字串＝回到原本的格紋
        host.classList.toggle('sx-keep', !!look.bg); // 深色模式不要把選的背景色改掉，不然和色塊對不上
        swatches.replaceChildren(...BACKGROUNDS.map(([c, name]) => {
            const b = createElement('button', 'gz-swatch sx-keep' + (c === look.bg ? ' on' : ''), { 'aria-label': '背景 ' + name, title: name });
            b.style.background = c || 'repeating-conic-gradient(#f3ece4 0 25%, #fff 0 50%) 0 0 / 10px 10px';
            b.onclick = () => { look.bg = c; paintBg(); };
            return b;
        }));
    };
    paintLights(); paintBg(); paintEnv();
    stage.setLook(lookOf());

    // 設定同步給模型：底材、貼圖、粗糙度與金屬度。換底材與貼圖要重做模型；滑桿只改材質的數值
    let kind = null;
    const sync = () => Object.assign(viewer.opts, { material: look.material, map: look.tex?.canvas ?? null, rough: look.rough, metal: look.metal });
    const redraw = () => { sync(); viewer.redraw(); paintSurface(); };

    // 材質：底材庫、上傳貼圖、粗糙度與金屬度。立體實物（公仔、玩偶…）沒有底材與貼圖，顏色在「部位」調，只有滑桿能用
    const surface = more('材質'), surfaceBody = createElement('div');
    surface.append(surfaceBody);
    const file = createElement('input', '', { type: 'file', accept: 'image/*', hidden: true });
    file.onchange = async () => {
        const f = file.files[0]; file.value = '';
        if (!f) return;
        try { look.tex = { canvas: await readSurfaceMap(f), name: f.name }; redraw(); } catch (e) { createToast(e.message, 'error'); }
    };
    const paintSurface = () => {
        const solid = isSolid(kind), parts = [];
        if (solid) parts.push(createElement('div', 'gz-label', { textContent: '立體實物沒有底材可以換（顏色在「部位」調），底下的粗糙度與金屬度可以用。' }));
        else {
            const grid = createElement('div', 'gz-chips');
            grid.append(...chips([['', '原本'], ...Object.entries(MATERIALS).map(([id, m]) => [id, m.name])], look.material, id => { look.material = id; redraw(); }));
            parts.push(createElement('div', 'gz-label', { textContent: '底材' }), grid, createElement('div', 'gz-label', { textContent: '材質貼圖（貼在背面與側面，不會改到正面的圖）' }));
            const up = createElement('button', 'gz-btn gz-ghost', { textContent: look.tex ? '換一張：' + look.tex.name : '上傳貼圖' }), acts = createElement('div', 'gz-actions');
            up.onclick = () => file.click();
            acts.append(up);
            if (look.tex) { const rm = createElement('button', 'gz-btn gz-ghost', { textContent: '移除貼圖' }); rm.onclick = () => { look.tex = null; redraw(); }; acts.append(rm); }
            parts.push(acts);
        }
        const tuned = (label, k) => {
            const row = slider(label, SURFACE_RANGE[k], look[k] ?? 0.5, v => v.toFixed(2), v => { look[k] = v; sync(); viewer.tune(); });
            if (look[k] === null) row.querySelector('output').textContent = '原本';
            return row;
        };
        parts.push(createElement('div', 'gz-label', { textContent: '細調（整件商品）' }), tuned('粗糙度', 'rough'), tuned('金屬度', 'metal'));
        if (look.rough !== null || look.metal !== null || look.material || look.tex) {
            const reset = createElement('button', 'gz-btn gz-ghost', { textContent: '還原材質' });
            reset.onclick = () => { look.material = ''; look.tex = null; look.rough = look.metal = null; redraw(); };
            parts.push(reset);
        }
        surfaceBody.replaceChildren(...parts, file);
    };

    // 匯出效果圖（目前的角度、燈光與背景，最長邊 1600 像素；背景選格紋就是透明底）、放大預覽
    const acts = createElement('div', 'gz-actions');
    const exp = createElement('button', 'gz-btn gz-ghost', { textContent: '匯出效果圖' }), big = createElement('button', 'gz-btn gz-ghost', { textContent: '放大預覽' });
    exp.onclick = () => stage.snapshot(look.bg || null).toBlob(blob => {
        if (!blob) { createToast('匯出失敗', 'error'); return; }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = nameOf() + '-3D.png';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
    big.onclick = () => {
        const on = host.classList.toggle('gz-big');
        big.textContent = on ? '縮小預覽' : '放大預覽';
        stage.resize();
    };
    acts.append(exp, big);
    bar.append(views, lighting, surface, acts);
    sync(); paintSurface();

    return {
        show(design) { kind = design.kind; paintSurface(); viewer.show(design); },
        dispose() { bar.remove(); host.style.background = ''; host.classList.remove('sx-keep', 'gz-big'); viewer.dispose(); }
    };
}
