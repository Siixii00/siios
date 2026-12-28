// 裁切畫面的算式（純函式，tests/unit/crop-math.test.mjs 直接測）。畫面在 image-crop.js。
// view = { zoom, x, y }：zoom 是相對於「剛好填滿框」的倍率（1＝填滿裁中間）；
// x、y 是 0～1 的位置（0.5 置中），意思和 CSS background-position 的百分比一樣，所以圖比框大或比框小都不會拖出去。

export const MAX_ZOOM = 4;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// 最小倍率：整張圖都看得到
export const minZoom = (iw, ih, fw, fh) => Math.min(fw / iw, fh / ih) / Math.max(fw / iw, fh / ih);

export function normalizeView(view, min) {
    const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);
    return { zoom: clamp(num(view?.zoom, 1), min, MAX_ZOOM), x: clamp(num(view?.x, 0.5), 0, 1), y: clamp(num(view?.y, 0.5), 0, 1) };
}

// 圖要畫在框裡的哪裡、多大
export function drawRect(iw, ih, fw, fh, view) {
    const scale = Math.max(fw / iw, fh / ih) * view.zoom;
    const w = iw * scale, h = ih * scale;
    return { x: (fw - w) * view.x, y: (fh - h) * view.y, w, h };
}

// 手指移動 (dx, dy) 之後的 view
export function dragView(view, dx, dy, iw, ih, fw, fh) {
    const r = drawRect(iw, ih, fw, fh, view);
    const move = (pos, d, room) => (Math.abs(room) < 0.5 ? pos : clamp((pos * room + d) / room, 0, 1));
    return { ...view, x: move(view.x, dx, fw - r.w), y: move(view.y, dy, fh - r.h) };
}
