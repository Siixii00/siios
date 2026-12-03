// 把商品的 2D 輪廓（canvas 的 moveTo／lineTo／arc／arcTo／曲線…）錄成多邊形，3D 預覽用它擠出外形。
// 只認路徑指令；其他（fill、clip、漸層、變形…）一律當作什麼都不做，所以可以直接把商品畫外形的函式拿來呼叫。
// 純函式，不碰瀏覽器，可以在 Node 裡測試。
const TWO_PI = Math.PI * 2;
const STEP = Math.PI / 24; // 圓弧每一段最多轉 7.5 度

const area = pts => { let a = 0; for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; a += x0 * y1 - x1 * y0; } return a / 2; };

// 點在多邊形裡面嗎（射線法）
function inside(pts, [px, py]) {
    let hit = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
}

// 回傳 { ctx, polygons() }：把 ctx 交給商品的外形函式去畫，再用 polygons() 取回畫出來的每一條封閉路徑
export function recordPath() {
    let subs = [], cur = null, start = null;
    const begin = (x, y) => { cur = { pts: [[x, y]], closed: false }; subs.push(cur); start = [x, y]; };
    const reopen = () => { if (cur?.closed) begin(start[0], start[1]); }; // closePath 之後再畫，是從上一條的起點接著畫新的一條
    const to = (x, y) => { reopen(); if (!cur) begin(x, y); else cur.pts.push([x, y]); };
    const last = () => cur && cur.pts[cur.pts.length - 1];

    // 圓或橢圓的一段弧（超過一圈就是整圈，跟瀏覽器一樣）
    const ellipse = (x, y, rx, ry, rot, a0, a1, ccw) => {
        let sweep = a1 - a0;
        if (Math.abs(sweep) >= TWO_PI) sweep = ccw ? -TWO_PI : TWO_PI;
        else if (!ccw) sweep = ((sweep % TWO_PI) + TWO_PI) % TWO_PI;
        else sweep = -((((a0 - a1) % TWO_PI) + TWO_PI) % TWO_PI);
        const n = Math.max(1, Math.ceil(Math.abs(sweep) / STEP)), cr = Math.cos(rot), sr = Math.sin(rot);
        for (let i = 0; i <= n; i++) {
            const a = a0 + (sweep * i) / n, ex = Math.cos(a) * rx, ey = Math.sin(a) * ry;
            to(x + ex * cr - ey * sr, y + ex * sr + ey * cr);
        }
    };

    const methods = {
        beginPath() { subs = []; cur = null; start = null; },
        moveTo(x, y) { begin(x, y); },
        lineTo: to,
        closePath() { if (cur) cur.closed = true; },
        arc(x, y, r, a0, a1, ccw = false) { ellipse(x, y, r, r, 0, a0, a1, ccw); },
        ellipse(x, y, rx, ry, rot, a0, a1, ccw = false) { ellipse(x, y, rx, ry, rot, a0, a1, ccw); },
        arcTo(x1, y1, x2, y2, r) {
            const p = last();
            if (!p) { begin(x1, y1); return; }
            const v0 = [p[0] - x1, p[1] - y1], v1 = [x2 - x1, y2 - y1], l0 = Math.hypot(...v0), l1 = Math.hypot(...v1);
            const cross = v0[0] * v1[1] - v0[1] * v1[0];
            if (!r || !l0 || !l1 || Math.abs(cross) < 1e-9) { to(x1, y1); return; }
            const ang = Math.atan2(Math.abs(cross), v0[0] * v1[0] + v0[1] * v1[1]), d = r / Math.tan(ang / 2);
            const bis = [v0[0] / l0 + v1[0] / l1, v0[1] / l0 + v1[1] / l1], bl = Math.hypot(...bis), k = r / Math.sin(ang / 2);
            const cx = x1 + (bis[0] / bl) * k, cy = y1 + (bis[1] / bl) * k;
            const t0 = [x1 + (v0[0] / l0) * d, y1 + (v0[1] / l0) * d], t1 = [x1 + (v1[0] / l1) * d, y1 + (v1[1] / l1) * d];
            const a0 = Math.atan2(t0[1] - cy, t0[0] - cx), a1 = Math.atan2(t1[1] - cy, t1[0] - cx);
            const sweep = ((a1 - a0 + 3 * Math.PI) % TWO_PI) - Math.PI; // 切點之間的弧一定小於半圈，取最短的那個方向
            const n = Math.max(1, Math.ceil(Math.abs(sweep) / STEP));
            to(t0[0], t0[1]);
            for (let i = 1; i <= n; i++) { const a = a0 + (sweep * i) / n; to(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
        },
        bezierCurveTo(c1x, c1y, c2x, c2y, x, y) {
            const p = last() || (begin(c1x, c1y), last()), [x0, y0] = p;
            for (let i = 1; i <= 16; i++) {
                const t = i / 16, u = 1 - t;
                to(u * u * u * x0 + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * x, u * u * u * y0 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y);
            }
        },
        quadraticCurveTo(cx, cy, x, y) {
            const p = last() || (begin(cx, cy), last()), [x0, y0] = p;
            for (let i = 1; i <= 12; i++) { const t = i / 12, u = 1 - t; to(u * u * x0 + 2 * u * t * cx + t * t * x, u * u * y0 + 2 * u * t * cy + t * t * y); }
        },
        rect(x, y, w, h) { begin(x, y); to(x + w, y); to(x + w, y + h); to(x, y + h); cur.closed = true; },
        roundRect(x, y, w, h, radii = 0) {
            const r = Math.min(Math.abs(Array.isArray(radii) ? radii[0] : radii) || 0, Math.abs(w) / 2, Math.abs(h) / 2);
            methods.moveTo(x + r, y); methods.arcTo(x + w, y, x + w, y + h, r); methods.arcTo(x + w, y + h, x, y + h, r);
            methods.arcTo(x, y + h, x, y, r); methods.arcTo(x, y, x + w, y, r); methods.closePath();
        }
    };
    const gradient = () => ({ addColorStop() {} });
    const ctx = new Proxy({}, {
        get: (t, k) => (k in methods ? methods[k] : /^create/.test(String(k)) ? gradient : () => {}),
        set: () => true
    });
    return {
        ctx,
        // 每一條路徑的點（去掉重複的點與首尾相同的那一個，少於三個點的不算）
        polygons: () => subs.map(s => {
            const out = [];
            for (const p of s.pts) { const q = out[out.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6) out.push(p); }
            if (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-6) out.pop();
            return out;
        }).filter(p => p.length >= 3 && Math.abs(area(p)) > 1e-6)
    };
}

// 多邊形分成「外框」與「洞」：被奇數個別條路徑包住的是洞（跟 evenodd 填色一樣），歸給包住它的最小的那條外框
export function shapesOf(polygons) {
    const info = polygons.map((pts, i) => ({ pts, i, a: Math.abs(area(pts)) }));
    for (const p of info) p.parents = info.filter(q => q !== p && q.a > p.a && inside(q.pts, p.pts[0]));
    const shapes = info.filter(p => p.parents.length % 2 === 0).map(p => ({ outline: p.pts, holes: [], _p: p }));
    for (const p of info.filter(q => q.parents.length % 2 === 1)) {
        const owner = p.parents.filter(q => q.parents.length === p.parents.length - 1).sort((x, y) => x.a - y.a)[0];
        shapes.find(s => s._p === owner)?.holes.push(p.pts);
    }
    return shapes.map(({ outline, holes }) => ({ outline, holes }));
}

export function boundsOf(pts) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { x0, y0, x1, y1 };
}
