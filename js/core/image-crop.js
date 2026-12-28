// 選圖片後拖一拖、放大縮小再用。桌布、App 圖示、照片小工具共用；圖片只在自己的裝置上處理。
import { createElement, createToast } from '../components.js';
import { SettingsDB } from '../db.js';
import { MAX_ZOOM, minZoom, normalizeView, drawRect, dragView } from './crop-math.js';

// 把裁好的結果畫進 fw × fh 的框。圖比框小（四周有空）時，用同一張圖放大糊掉墊在後面
function paint(ctx, img, fw, fh, view) {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    ctx.clearRect(0, 0, fw, fh);
    ctx.imageSmoothingQuality = 'high';
    const r = drawRect(iw, ih, fw, fh, view);
    if (r.w < fw - 0.5 || r.h < fh - 0.5) {
        const tiny = document.createElement('canvas');
        tiny.width = 24;
        tiny.height = Math.max(1, Math.round(24 * fh / fw));
        const c = drawRect(iw, ih, tiny.width, tiny.height, { zoom: 1, x: 0.5, y: 0.5 });
        tiny.getContext('2d').drawImage(img, c.x, c.y, c.w, c.h);
        ctx.drawImage(tiny, 0, 0, fw, fh); // Safari 沒有 ctx.filter，用「縮到很小再放大」糊掉
    }
    ctx.drawImage(img, r.x, r.y, r.w, r.h);
}

// aspect：框的寬高比；width：輸出圖片的寬（px）；type：'jpeg'（照片，比較小）或 'webp'（要保留透明的圖示）
// 回傳 { url, view }，取消或離開頁面回傳 null
export async function openCropper({ src, aspect, view = null, width, type = 'jpeg', round = false, title }) {
    const img = new Image();
    if (/^https?:/i.test(src)) img.crossOrigin = 'anonymous'; // 沒有這行，網路上的圖畫進畫布後就存不出來
    img.src = src;
    try { await img.decode(); }
    catch {
        createToast('這張圖片不能調整，請重新選一次照片', 'error');
        return null;
    }
    const iw = img.naturalWidth, ih = img.naturalHeight;
    return new Promise(resolve => {
        const overlay = createElement('div', 'sx-crop');
        const canvas = createElement('canvas', 'sx-crop-stage sx-keep');
        if (round) canvas.style.borderRadius = '22%';
        const slider = createElement('input', 'sx-crop-zoom', { type: 'range', step: 0.01, max: MAX_ZOOM, 'aria-label': '縮放' });
        const cancel = createElement('button', 'sx-crop-btn', { type: 'button', textContent: '取消' });
        const ok = createElement('button', 'sx-crop-btn sx-crop-ok', { type: 'button', textContent: '完成' });
        const row = createElement('div', 'sx-crop-row');
        row.append(cancel, ok);
        overlay.append(
            createElement('div', 'sx-crop-title', { textContent: title }),
            createElement('div', 'sx-crop-hint', { textContent: '用手指拖曳移動，兩指或下面的滑桿縮放' }),
            canvas, slider, row
        );

        let fw = 0, fh = 0, min = 1, cur = null;
        const draw = () => {
            const dpr = window.devicePixelRatio || 1;
            const ctx = canvas.getContext('2d');
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            paint(ctx, img, fw, fh, cur);
            slider.value = cur.zoom;
        };
        const layout = () => {
            const box = overlay.getBoundingClientRect();
            const maxW = box.width - 48, maxH = box.height - 230; // 扣掉標題、滑桿、按鈕
            fw = Math.max(40, Math.min(maxW, maxH * aspect, round ? 260 : Infinity));
            fh = fw / aspect;
            const dpr = window.devicePixelRatio || 1;
            canvas.width = Math.round(fw * dpr);
            canvas.height = Math.round(fh * dpr);
            canvas.style.width = fw + 'px';
            canvas.style.height = fh + 'px';
            min = minZoom(iw, ih, fw, fh);
            slider.min = min;
            cur = normalizeView(cur || view, min);
            draw();
        };
        const zoomTo = zoom => { cur = normalizeView({ ...cur, zoom }, min); draw(); };
        slider.oninput = () => zoomTo(Number(slider.value));

        // 一指拖曳、兩指縮放
        const points = new Map();
        const spread = () => { const [a, b] = [...points.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
        let pinch = null;
        canvas.addEventListener('pointerdown', e => {
            e.preventDefault();
            canvas.setPointerCapture(e.pointerId);
            points.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (points.size === 2) pinch = { distance: spread() || 1, zoom: cur.zoom };
        });
        canvas.addEventListener('pointermove', e => {
            const last = points.get(e.pointerId);
            if (!last) return;
            points.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (points.size === 1) { cur = dragView(cur, e.clientX - last.x, e.clientY - last.y, iw, ih, fw, fh); draw(); }
            else if (pinch) zoomTo(pinch.zoom * spread() / pinch.distance);
        });
        const lift = e => { points.delete(e.pointerId); if (points.size < 2) pinch = null; };
        canvas.addEventListener('pointerup', lift);
        canvas.addEventListener('pointercancel', lift);

        const finish = result => {
            window.removeEventListener('hashchange', leave);
            window.removeEventListener('resize', layout);
            overlay.remove();
            resolve(result);
        };
        const leave = () => finish(null);
        cancel.onclick = leave;
        ok.onclick = () => {
            const out = document.createElement('canvas');
            out.width = Math.round(width);
            out.height = Math.max(1, Math.round(width / aspect));
            paint(out.getContext('2d'), img, out.width, out.height, cur);
            try {
                let url = type === 'webp' ? out.toDataURL('image/webp', 0.9) : out.toDataURL('image/jpeg', 0.86);
                if (type === 'webp' && !url.startsWith('data:image/webp')) url = out.toDataURL('image/png'); // iPhone 的畫布存不出 WebP
                finish({ url, view: cur });
            } catch {
                createToast('這張圖片不能調整，請重新選一次照片', 'error');
                leave();
            }
        };
        window.addEventListener('hashchange', leave);
        window.addEventListener('resize', layout);
        (window.App?.getAppContainer() || document.getElementById('app')).appendChild(overlay);
        layout();
    });
}

// ───── 記住原圖：之後可以從原圖重新調整（不然裁掉的部分就回不來了）─────
const sourceKey = name => 'crop_source_' + name;
const signature = url => url.length + ':' + url.slice(-48); // 確認原圖是不是對應現在用的那一張（別處換過圖就不能套舊原圖）

export async function rememberSource(name, out, src, view) {
    await SettingsDB.set(sourceKey(name), { sig: signature(out), src, view });
}

export async function sourceFor(name, current) {
    const saved = await SettingsDB.get(sourceKey(name));
    return saved?.sig === signature(current) ? { src: saved.src, view: saved.view } : { src: current, view: null };
}
