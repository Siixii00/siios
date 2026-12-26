// 兩張 Q 版圖斜著交錯排滿整張：算每張圖放哪裡、要不要接白底。純函式（可在 node 測試）。

// 轉了 angle 度的方格，相鄰兩格放不同的圖。回傳 [{ x, y, which: 0|1 }]（圖片中心點）
export function tileLayout({ width, height, cell, angle }) {
    const rad = angle * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    const n = Math.ceil((Math.hypot(width, height) / 2 + cell) / cell);
    const margin = cell * 0.75; // 邊緣露出一部分的圖也要畫
    const out = [];
    for (let j = -n; j <= n; j++) {
        for (let i = -n; i <= n; i++) {
            const x = width / 2 + i * cell * cos - j * cell * sin;
            const y = height / 2 + i * cell * sin + j * cell * cos;
            if (x < -margin || x > width + margin || y < -margin || y > height + margin) continue;
            out.push({ x, y, which: Math.abs(i + j) % 2 });
        }
    }
    return out;
}

// 白底（或淺色底）的圖：回傳四角的顏色，拿來當整張的底色就看不出方框；透明或深色回傳 null
export function cornerColor(pixels, width, height) {
    const corners = [0, width - 1, (height - 1) * width, height * width - 1].map(i => pixels.slice(i * 4, i * 4 + 4));
    if (corners.some(c => c[3] < 250)) return null;
    const avg = [0, 1, 2].map(k => Math.round(corners.reduce((sum, c) => sum + c[k], 0) / 4));
    if ((0.2126 * avg[0] + 0.7152 * avg[1] + 0.0722 * avg[2]) / 255 < 0.75) return null;
    return '#' + avg.map(n => n.toString(16).padStart(2, '0')).join('');
}
