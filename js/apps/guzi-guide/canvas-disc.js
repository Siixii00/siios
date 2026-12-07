// 音樂周邊（CD、黑膠、卡帶）的 2D 畫法：正面是封面（卡帶是標籤）的示意圖，背面是自動排好的曲目表。
// 部位的顏色與款式照設計稿的 parts（部位表在 form3d.js），專輯資料在設計稿的 disc（disc-core.js）。
// 圖層印在封面裡（art）；背面由程式排版，不能自己放圖層。畫圖小工具由 canvas-render.js 傳進來（避免兩支檔案互相引用）。
// 只用標準的 2D context 方法、不量文字寬度（假的 context 沒有 measureText），所以字級由格子大小決定，太長的曲名依字數截斷。
import { partsOf } from './form3d.js';
import { secText, totalSeconds } from './disc-core.js';

const TWO_PI = Math.PI * 2;
const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';

const lum = hex => { const n = parseInt(/^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : 'fff8f0', 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const cut = (s, n) => { const a = Array.from(s); return a.length > n ? a.slice(0, Math.max(1, n - 1)).join('') + '…' : s; };

// 背面：整片填封面的底色，上面是專輯名、歌手、一行一首的曲目（版面寬的分兩欄）、最下面一行「共幾首・多長」。W、H 是這一面的畫布大小
export function drawBack(c, design, W, H) {
    const d = design.disc || { name: '', artist: '', tracks: [] }, ink = lum(design.bg) > 0.55 ? '#3a2f28' : '#fff8f0', pad = Math.min(W, H) * 0.07;
    c.save();
    c.clearRect(0, 0, W, H);
    c.fillStyle = /^#[0-9a-f]{6}$/i.test(design.bg) ? design.bg : '#fff8f0'; c.fillRect(0, 0, W, H);
    c.fillStyle = ink; c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    if (!d.name && !d.artist && !d.tracks.length) {
        c.globalAlpha = 0.5; c.textAlign = 'center'; c.font = `700 ${Math.min(W, H) * 0.06}px ${FONT}`;
        c.fillText('曲目表印在這裡', W / 2, H / 2); c.restore(); return;
    }
    const size = Math.min(H * 0.1, W * 0.075, (W - pad * 2) / Math.max(8, Array.from(d.name).length));
    let y = pad + size;
    c.font = `700 ${size}px ${FONT}`; c.fillText(d.name || '無題專輯', pad, y);
    if (d.artist) { c.globalAlpha = 0.7; c.font = `500 ${size * 0.6}px ${FONT}`; y += size * 0.75; c.fillText(d.artist, pad, y); c.globalAlpha = 1; }
    y += size * 0.45;
    c.globalAlpha = 0.35; c.fillRect(pad, y, W - pad * 2, Math.max(1, H * 0.004)); c.globalAlpha = 1;
    const n = d.tracks.length, total = totalSeconds(d.tracks), foot = Math.min(W, H) * 0.045;
    if (n) {
        const cols = W / H > 1.3 ? 2 : 1, rows = Math.ceil(n / cols), top = y + size * 0.3, rowH = Math.min((H - pad - foot * 1.8 - top) / Math.max(rows, 6), size * 0.9);
        const colW = (W - pad * 2) / cols, f = Math.min(rowH * 0.62, colW / 14);
        c.font = `500 ${f}px ${FONT}`;
        d.tracks.forEach((t, i) => {
            const col = Math.floor(i / rows), x = pad + col * colW, ry = top + ((i % rows) + 1) * rowH - rowH * 0.25, hasSec = t.sec > 0;
            c.textAlign = 'left'; c.globalAlpha = 0.6; c.fillText(String(i + 1).padStart(2, '0'), x, ry);
            c.globalAlpha = 1; c.fillText(cut(t.name, Math.floor((colW - f * 2.4 - (hasSec ? f * 3.4 : 0) - pad * 0.5) / f)), x + f * 2.2, ry);
            if (hasSec) { c.textAlign = 'right'; c.globalAlpha = 0.7; c.fillText(secText(t.sec), x + colW - pad * 0.5, ry); }
        });
        c.textAlign = 'right'; c.globalAlpha = 0.6; c.font = `500 ${foot}px ${FONT}`;
        c.fillText(`共 ${n} 首${total ? `・${secText(total)}` : ''}`, W - pad, H - pad * 0.7);
    }
    c.restore();
}

export function discGeo({ roundRect, mix, shadowOnly, groundShadow, gloss, boxSlot }) {
    const fillEllipse = (c, x, y, rx, ry, color) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TWO_PI); c.fillStyle = color; c.fill(); };
    const fillRound = (c, x, y, w, h, r, color) => { c.beginPath(); roundRect(c, x, y, w, h, r); c.fillStyle = color; c.fill(); };
    const rim = (c, W, color = 'rgba(0,0,0,0.16)') => { c.strokeStyle = color; c.lineWidth = Math.max(1, W * 0.004); c.stroke(); };
    // geo(W, H) 回傳各部分的位置；art 是封面的 [x, y, w, h]。新圖層的預設位置就是封面（硬性範圍），跟畫出來的封面一致
    const artSlot = (aspect, geo) => { const H = 1 / aspect, [x, y, w, h] = geo(1, H).art; return boxSlot(aspect, [x, y, x + w, y + h].map((v, i) => (i % 2 ? v / H : v))); };
    const artPath = geo => (c, W, H) => { const [x, y, w, h] = geo(W, H).art; c.beginPath(); roundRect(c, x, y, w, h, W * 0.004); };
    const glow = (c, W, H, path, a) => { c.save(); path(c, W, H); c.clip(); gloss(c, W, H, a); c.restore(); };

    // CD：水晶盒（左邊一條書脊，右邊是正方形的封面）
    const cd = (W, H) => ({ x: W * 0.02, y: H * 0.03, w: W * 0.96, h: H * 0.94, spine: W * 0.1, art: [W * 0.13, H * 0.05, W * 0.8, H * 0.9] });
    const cdGeo = {
        slots: aspect => [artSlot(aspect, cd)],
        outer(c, W, H) { const g = cd(W, H); c.beginPath(); roundRect(c, g.x, g.y, g.w, g.h, W * 0.012); },
        art: artPath(cd),
        under(c, W, H) { shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.3)', W * 0.03, W * 0.008, H * 0.014); },
        body(c, W, H, bg, design) {
            const p = partsOf(design), g = cd(W, H);
            this.outer(c, W, H); c.fillStyle = mix(p.box, '#ffffff', 0.35); c.fill(); rim(c, W);
            fillRound(c, g.x, g.y, g.spine, g.h, W * 0.01, p.spine);
            if (design.disc?.name) { // 書脊上的專輯名（直的）
                c.save(); c.translate(g.x + g.spine / 2, H / 2); c.rotate(-Math.PI / 2); c.fillStyle = 'rgba(255,255,255,0.85)'; c.textAlign = 'center'; c.textBaseline = 'middle';
                c.font = `700 ${g.spine * 0.5}px ${FONT}`; c.fillText(design.disc.name.slice(0, 14), 0, 0); c.restore();
            }
        },
        over(c, W, H) { glow(c, W, H, (cc, w, h) => this.outer(cc, w, h), 0.26); c.save(); this.art(c, W, H); rim(c, W, 'rgba(0,0,0,0.12)'); c.restore(); }
    };

    // 黑膠：方形封套，唱片從上面抽出一半（style 為 in 就收在裡面）
    const vinyl = (W, H) => { const s = W * 0.94, bottom = H * 0.985, top = bottom - s; return { x: W * 0.03, top, s, cx: W / 2, cy: H * 0.015 + W * 0.45, r: W * 0.45, art: [W * 0.035, top + W * 0.005, W * 0.93, W * 0.93] }; };
    const vinylGeo = {
        slots: aspect => [artSlot(aspect, vinyl)],
        outer(c, W, H) { const g = vinyl(W, H), top = H * 0.015; c.beginPath(); roundRect(c, g.x, top, g.s, H * 0.985 - top, W * 0.02); },
        art: artPath(vinyl),
        under(c, W, H, bg, design) {
            const p = partsOf(design), g = vinyl(W, H);
            groundShadow(c, W / 2, H * 0.985, W * 0.42, H * 0.012, 0.3);
            if (p.style !== 'out') return;
            fillEllipse(c, g.cx, g.cy, g.r, g.r, p.record);
            c.strokeStyle = 'rgba(255,255,255,0.1)'; c.lineWidth = Math.max(1, W * 0.003);
            for (const k of [0.92, 0.82, 0.72, 0.62, 0.52]) { c.beginPath(); c.arc(g.cx, g.cy, g.r * k, 0, TWO_PI); c.stroke(); }
            fillEllipse(c, g.cx, g.cy, g.r * 0.32, g.r * 0.32, p.label); fillEllipse(c, g.cx, g.cy, g.r * 0.04, g.r * 0.04, '#ffffff');
            c.beginPath(); c.arc(g.cx, g.cy, g.r, 0, TWO_PI); rim(c, W, 'rgba(255,255,255,0.18)');
        },
        body(c, W, H, bg) {
            const g = vinyl(W, H);
            shadowOnly(c, () => { c.beginPath(); roundRect(c, g.x, g.top, g.s, g.s, W * 0.01); }, 'rgba(40,28,18,0.3)', W * 0.03, 0, H * 0.01);
            fillRound(c, g.x, g.top, g.s, g.s, W * 0.01, mix(bg, '#000000', 0.12)); c.beginPath(); roundRect(c, g.x, g.top, g.s, g.s, W * 0.01); rim(c, W);
        },
        over(c, W, H) { glow(c, W, H, this.art, 0.22); c.save(); this.art(c, W, H); rim(c, W, 'rgba(0,0,0,0.1)'); c.restore(); }
    };

    // 卡帶：外殼上方是標籤（封面），下面是有兩個轉軸的透明窗，最底下是梯形的下蓋
    const cas = (W, H) => ({ x: W * 0.02, y: H * 0.04, w: W * 0.96, h: H * 0.92, art: [W * 0.09, H * 0.09, W * 0.82, H * 0.46] });
    const casGeo = {
        slots: aspect => [artSlot(aspect, cas)],
        outer(c, W, H) { const g = cas(W, H); c.beginPath(); roundRect(c, g.x, g.y, g.w, g.h, W * 0.03); },
        art: artPath(cas),
        under(c, W, H) { shadowOnly(c, () => this.outer(c, W, H), 'rgba(40,28,18,0.3)', W * 0.03, W * 0.008, H * 0.02); },
        body(c, W, H, bg, design) {
            const p = partsOf(design), clear = p.style === 'clear';
            this.outer(c, W, H); c.fillStyle = clear ? mix(p.shell, '#ffffff', 0.55) : p.shell; c.fill(); rim(c, W);
            fillRound(c, W * 0.28, H * 0.6, W * 0.44, H * 0.22, W * 0.02, clear ? 'rgba(40,40,48,0.35)' : '#2a2a30'); // 窗
            for (const x of [0.38, 0.62]) { c.beginPath(); c.arc(W * x, H * 0.71, W * 0.048, 0, TWO_PI); c.strokeStyle = '#f4f4f6'; c.lineWidth = W * 0.012; c.stroke(); fillEllipse(c, W * x, H * 0.71, W * 0.02, W * 0.02, '#f4f4f6'); }
            c.beginPath(); c.moveTo(W * 0.2, H * 0.96); c.lineTo(W * 0.8, H * 0.96); c.lineTo(W * 0.73, H * 0.85); c.lineTo(W * 0.27, H * 0.85); c.closePath(); // 下蓋
            c.fillStyle = clear ? 'rgba(60,60,70,0.3)' : mix(p.shell, '#000000', 0.2); c.fill();
            for (const [x, y] of [[0.055, 0.09], [0.945, 0.09], [0.055, 0.91], [0.945, 0.91]]) fillEllipse(c, W * x, H * y, W * 0.011, W * 0.011, mix(p.shell, '#000000', 0.35)); // 螺絲
        },
        over(c, W, H) { glow(c, W, H, (cc, w, h) => this.outer(cc, w, h), 0.2); c.save(); this.art(c, W, H); rim(c, W, 'rgba(0,0,0,0.14)'); c.restore(); }
    };

    return { cd: cdGeo, vinyl: vinylGeo, cassette: casGeo };
}
