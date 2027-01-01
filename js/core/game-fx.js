// 遊戲畫面的手感：點下去的水波紋，和「要不要放動畫」的判斷。樣式在 css/motion.css。

// 系統要求減少動態，或 App 設定裡關掉動態
export const motionOff = (doc = globalThis.document, media = globalThis.matchMedia) =>
    doc?.documentElement?.dataset?.motion === 'off' || !!media?.('(prefers-reduced-motion: reduce)').matches;

// 以按下的位置為圓心，大到蓋得住最遠的角
export function rippleBox(rect, x, y) {
    const r = Math.hypot(Math.max(x - rect.left, rect.right - x), Math.max(y - rect.top, rect.bottom - y));
    return { size: r * 2, left: x - rect.left - r, top: y - rect.top - r };
}

// root 裡符合 selector 的按鈕：手指按下的位置長出一圈
export function bindRipple(root, selector) {
    root.addEventListener('pointerdown', e => {
        const el = e.target.closest?.(selector);
        if (!el || motionOff()) return;
        const box = rippleBox(el.getBoundingClientRect(), e.clientX, e.clientY);
        const wrap = document.createElement('span'), dot = document.createElement('i');
        wrap.className = 'fx-ripple';
        wrap.setAttribute('aria-hidden', 'true');
        dot.style.cssText = `width:${box.size}px;height:${box.size}px;left:${box.left}px;top:${box.top}px`;
        wrap.appendChild(dot);
        el.appendChild(wrap);
        setTimeout(() => wrap.remove(), 500);
    });
}
