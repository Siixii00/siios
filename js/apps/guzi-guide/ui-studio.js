// 3D 展示台：3D 預覽（three-product.js）加上視角、燈光與背景的控制列。設計分頁與圖鑑詳情共用。
// 燈光與背景記在這次開 App 的期間（模組變數）：切回平面再切到 3D、開另一件收藏，都不用重調。
import { createElement, createToast } from '../../components.js';
import { mountProduct } from './three-product.js';
import { VIEWS, LIGHTS, LOOK_RANGE, DEFAULT_LOOK, BACKGROUNDS, lightingOf } from './look3d.js';

const look = { ...DEFAULT_LOOK };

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
    const more = createElement('details', 'gz-studio-more');
    more.innerHTML = '<summary>燈光與背景</summary>';
    const lights = createElement('div', 'gz-chips'), sliders = createElement('div'), swatches = createElement('div', 'gz-swatches');
    more.append(lights, sliders, createElement('div', 'gz-label', { textContent: '背景' }), swatches);

    let queued = false;
    const applyLook = () => { // 滑桿拖動時一個畫面只套用一次（換環境要重做環境貼圖，不要每個 input 事件都做）
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; stage.setLook(lightingOf(look)); });
    };
    const paintLights = () => lights.replaceChildren(...Object.entries(LIGHTS).map(([id, l]) => {
        const b = createElement('button', 'gz-chip' + (id === look.light ? ' on' : ''), { textContent: l.name });
        b.onclick = () => { look.light = id; paintLights(); applyLook(); };
        return b;
    }));
    const SLIDERS = [['環境強度', 'env', v => v.toFixed(2) + '×'], ['主光強度', 'key', v => v.toFixed(2) + '×'], ['光源方位', 'azimuth', v => v + '°']];
    for (const [label, k, fmt] of SLIDERS) {
        const [min, max, step] = LOOK_RANGE[k], row = createElement('label', 'gz-slider');
        const input = createElement('input', '', { type: 'range', min, max, step, value: look[k] }), out = createElement('output', '', { textContent: fmt(look[k]) });
        input.oninput = () => { look[k] = +input.value; out.textContent = fmt(look[k]); applyLook(); };
        row.append(createElement('span', '', { textContent: label }), input, out);
        sliders.appendChild(row);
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
    paintLights(); paintBg();
    stage.setLook(lightingOf(look));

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
    bar.append(views, more, acts);

    return {
        show: design => viewer.show(design),
        dispose() { bar.remove(); host.style.background = ''; host.classList.remove('sx-keep', 'gz-big'); viewer.dispose(); }
    };
}
