// 美甲的 2D 向量圖：整隻手／腳（依真實比例）、單根指甲的特寫（標出甲上皮、半月、甲床、側壁、游離緣）、側面剖面（延甲的結構）、收藏用的縮圖。
// 全部回傳 SVG 字串，座標單位是毫米（viewBox 就是真實尺寸），沒有碰 DOM，所以可以在 Node 裡檢查。尺寸與規則在 nail-anatomy.js。
import { seeded } from './nails.js';
import { DIGIT_NAMES, PART_NAME, LENGTHS, bodyOf, nailGeometry, nailOutline, stressZone, planDigit, materialOf, sexKey } from './nail-anatomy.js';
import { baseOf } from './nail-salon.js';

let seq = 0;
const f2 = v => Math.round(v * 100) / 100;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => clamp(Math.round(v + (B[i] - v) * t), 0, 255).toString(16).padStart(2, '0')).join(''); };
const poly = pts => 'M' + pts.map(([x, y]) => `${f2(x)} ${f2(y)}`).join('L') + 'Z';
// 主題色（深色模式會跟著換）。SVG 的 fill／stroke 屬性不一定吃 var()（iPhone 的 Safari 不保證），所以一律放在 style 裡
const MUTED = 'var(--dt-muted,#6b6258)', ACCENT = 'var(--dt-primary,#b4503f)';
const paint = (prop, c) => (c.startsWith('var(') ? `style="${prop}:${c}"` : `${prop}="${c}"`);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ───── 一片指甲（指甲座標：u 往右、v 從指尖往甲根）─────
const star = (cx, cy, r, fill) => `<path d="${poly(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; }))}" fill="${fill}"/>`;
const heart = (cx, cy, r, fill) => `<path d="M${f2(cx)} ${f2(cy + r * 0.9)}C${f2(cx - r * 1.4)} ${f2(cy)} ${f2(cx - r * 0.6)} ${f2(cy - r * 1.1)} ${f2(cx)} ${f2(cy - r * 0.35)}C${f2(cx + r * 0.6)} ${f2(cy - r * 1.1)} ${f2(cx + r * 1.4)} ${f2(cy)} ${f2(cx)} ${f2(cy + r * 0.9)}Z" fill="${fill}"/>`;
const dot = (cx, cy, r, fill, extra = '') => `<circle cx="${f2(cx)}" cy="${f2(cy)}" r="${f2(r)}" fill="${fill}"${extra}/>`;
const flower = (cx, cy, r, petal) => Array.from({ length: 5 }, (_, i) => dot(cx + Math.cos(i * Math.PI * 2 / 5) * r * 0.65, cy + Math.sin(i * Math.PI * 2 / 5) * r * 0.65, r * 0.5, petal)).join('') + dot(cx, cy, r * 0.36, '#f7d36b');

function patternSvg(f, w, L, F, rng, id) {
    const a = f.accent, u = fu => (fu - 0.5) * w, v = fv => fv * L, stroke = `stroke="${a}" fill="none"`;
    switch (f.pattern) {
        case 1: { const h = clamp(F * 0.9 + 1.6, 1.8, L * 0.45); return `<path d="M${-w} -1L${w} -1L${w} ${f2(h)}Q0 ${f2(h + w * 0.52)} ${-w} ${f2(h)}Z" fill="${a}"/>`; } // 法式：指尖一道弧形色帶，微笑線往甲根凹
        case 2: return `<linearGradient id="${id}g" x1="0" y1="1" x2="0" y2="0"><stop offset="0.2" stop-color="${a}" stop-opacity="0"/><stop offset="1" stop-color="${a}"/></linearGradient><rect x="${-w}" y="-1" width="${w * 2}" height="${L + 2}" fill="url(#${id}g)"/>`; // 漸層：甲根是底色、指尖變成配色
        case 3: return Array.from({ length: 13 }, (_, i) => `<line x1="${f2(u(0) + (i - 4) * w * 0.25)}" y1="${f2(L)}" x2="${f2(u(0) + (i - 4) * w * 0.25 + L * 0.5)}" y2="0" ${stroke} stroke-width="${f2(w * 0.09)}"/>`).join('');
        case 4: return Array.from({ length: 24 }, (_, k) => { const r = Math.floor(k / 4), c = k % 4; return dot(u(0) + (c + (r % 2 ? 0.75 : 0.25)) * w * 0.3, (r + 0.5) * L * 0.18, w * 0.065, a); }).join('');
        case 5: return [[0.3, 0.25, 0.14], [0.68, 0.45, 0.17], [0.34, 0.68, 0.12]].map(([x, y, s]) => star(u(x), v(y), w * s, a)).join('');
        case 6: return [[0.32, 0.26, 0.13], [0.68, 0.46, 0.16], [0.36, 0.7, 0.12]].map(([x, y, s]) => heart(u(x), v(y), w * s, a)).join('');
        case 7: return flower(u(0.35), v(0.32), w * 0.17, a) + flower(u(0.66), v(0.66), w * 0.13, a);
        case 8: return Array.from({ length: 5 }, (_, i) => `<path d="M${f2(u(rng()))} 0C${f2(u(rng()))} ${f2(L * 0.3)} ${f2(u(rng()))} ${f2(L * 0.6)} ${f2(u(rng()))} ${f2(L)}" stroke="${i % 2 ? '#fff' : a}" stroke-opacity=".6" stroke-width="${f2(w * (0.04 + rng() * 0.05))}" fill="none"/>`).join('');
        case 9: return [1, 2, 3, 4].map(i => `<line x1="${f2(u(i * 0.22 + 0.06))}" y1="0" x2="${f2(u(i * 0.22 + 0.06))}" y2="${f2(L)}" ${stroke} stroke-width="${f2(Math.max(0.2, w * 0.045))}"/><line x1="${f2(u(0))}" y1="${f2(i * L * 0.2)}" x2="${f2(u(1))}" y2="${f2(i * L * 0.2)}" ${stroke} stroke-width="${f2(Math.max(0.2, w * 0.045))}"/>`).join('');
        case 10: return Array.from({ length: 12 }, (_, k) => { const r = Math.floor(k / 4), c = k % 4, cx = u(0) + (c + 0.5 + (r % 2) * 0.5) * w * 0.28, cy = L * (0.12 + r * 0.16), rr = w * 0.12; return `<path d="M${f2(cx - rr)} ${f2(cy)}A${f2(rr)} ${f2(rr)} 0 0 0 ${f2(cx + rr)} ${f2(cy)}" ${stroke} stroke-width="${f2(Math.max(0.2, w * 0.04))}"/>`; }).join('');
        case 11: return Array.from({ length: 46 }, () => dot(u(rng()), v(rng()), Math.max(0.12, w * (0.015 + rng() * 0.025)), rng() > 0.5 ? a : '#fff', ` fill-opacity="${f2(0.45 + rng() * 0.5)}"`)).join('');
        default: return '';
    }
}

function finishSvg(f, w, L, rng, id) {
    const box = (fill, extra = '') => `<rect x="${-w}" y="-1" width="${w * 2}" height="${L + 2}" fill="${fill}"${extra}/>`;
    if (f.finish === 0 || f.finish === 5) return `<linearGradient id="${id}f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/></linearGradient>${box(`url(#${id}f)`)}<ellipse cx="${f2(-w * 0.2)}" cy="${f2(L * 0.42)}" rx="${f2(w * 0.07)}" ry="${f2(L * 0.2)}" transform="rotate(12 ${f2(-w * 0.2)} ${f2(L * 0.42)})" fill="#fff" fill-opacity=".6"/>`;
    if (f.finish === 1) return box('#fff', ' fill-opacity=".07"') + Array.from({ length: Math.round(w * L * 2.2) }, () => `<rect x="${f2((rng() - 0.5) * w)}" y="${f2(rng() * L)}" width=".12" height=".12" fill="#000" fill-opacity=".1"/>`).join('');
    if (f.finish === 2) return `<linearGradient id="${id}f" x1="0" y1="1" x2="1" y2="0"><stop offset=".28" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".62"/><stop offset=".72" stop-color="#fff" stop-opacity="0"/></linearGradient>${box(`url(#${id}f)`)}`;
    if (f.finish === 3) return `<linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".45" stop-color="#fff" stop-opacity=".08"/><stop offset=".75" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity=".4"/></linearGradient>${box(`url(#${id}f)`)}`;
    return `<radialGradient id="${id}f" cx=".45" cy=".4" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".62"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>${box(`url(#${id}f)`)}`;
}

function decorSvg(f, w, L, rng, id) {
    if (!f.decor) return '';
    const pts = [[0.5, 0.62], [0.36, 0.42], [0.62, 0.3]].slice(0, f.decor === 4 ? 1 : 3), r = w * 0.075;
    return pts.map(([px, py], k) => {
        const cx = (px - 0.5) * w, cy = py * L;
        if (f.decor === 1) return dot(cx, cy, r, '#fff', ' fill-opacity=".92"') + dot(cx, cy, r * 0.55, f.accent) + dot(cx - r * 0.25, cy - r * 0.25, r * 0.22, '#fff'); // 水鑽
        if (f.decor === 2) return `<radialGradient id="${id}p${k}" cx=".35" cy=".35" r=".75"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#d9d2c6"/></radialGradient>${dot(cx, cy, r * 1.05, `url(#${id}p${k})`)}`; // 珍珠
        if (f.decor === 3) return dot(cx, cy, r * 0.85, '#d8b04a') + dot(cx - r * 0.25, cy - r * 0.25, r * 0.3, '#fff', ' fill-opacity=".7"'); // 鉚釘
        if (f.decor === 4) { const b = w * 0.2; return `<path d="${poly([[cx, cy], [cx - b, cy - b * 0.7], [cx - b, cy + b * 0.7]])}" fill="${f.accent}"/><path d="${poly([[cx, cy], [cx + b, cy - b * 0.7], [cx + b, cy + b * 0.7]])}" fill="${f.accent}"/>${dot(cx, cy, r * 0.8, '#000', ' fill-opacity=".25"')}${dot(cx, cy, r * 0.6, f.accent)}`; } // 蝴蝶結
        return `<path d="${poly(Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 3 + rng(), rr = r * (0.8 + rng() * 0.9); return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; }))}" fill="#e6c15a"/>`; // 金箔
    }).join('');
}

// 一片上好甲油的指甲，畫在目前座標的 (0, 0)＝指尖正中、y 往甲根。回傳 { svg, outline }
function nailSvg({ d, base, plan, skin, id, seed = 1, cuticle = true }) {
    const geo = nailGeometry({ w: base.w, bedL: base.bedL, free: plan.free, shape: d.shape }), L = geo.L, w = base.w;
    const out = poly(nailOutline(geo, 40).map(([x, y]) => [x, L - y])), rng = seeded(seed * 9973 + 17);
    const dark = mix(skin, '#6b3a2a', 0.3), bed = mix(skin, '#ee8d8d', 0.4), sheer = d.finish === 5;
    const body = sheer
        ? `<rect x="${-w}" y="-1" width="${w * 2}" height="${L + 2}" fill="${bed}"/><rect x="${-w}" y="-1" width="${w * 2}" height="${f2(plan.free + 1)}" fill="#fbf1ea"/><rect x="${-w}" y="-1" width="${w * 2}" height="${L + 2}" fill="${d.base}" fill-opacity=".5"/>`
        : `<rect x="${-w}" y="-1" width="${w * 2}" height="${L + 2}" fill="${d.base}"/>`;
    const svg = `<clipPath id="${id}c"><path d="${out}"/></clipPath>
<clipPath id="${id}k"><rect x="${-w}" y="${f2(Math.max(-2, plan.free - 1.5))}" width="${w * 2}" height="${f2(L + 4)}"/></clipPath>
<path d="${out}" fill="none" stroke="${dark}" stroke-opacity=".38" stroke-width="${f2(w * 0.13)}" stroke-linejoin="round" clip-path="url(#${id}k)"/>
<g clip-path="url(#${id}c)">${body}${patternSvg(d, w, L, plan.free, rng, id)}${finishSvg(d, w, L, rng, id)}${decorSvg(d, w, L, rng, id)}</g>
<path d="${out}" fill="none" stroke="rgba(70,45,45,.32)" stroke-width="${f2(Math.max(0.16, w * 0.022))}" stroke-linejoin="round"/>${cuticle ? `
<ellipse cx="0" cy="${f2(L + 0.1)}" rx="${f2(w * 0.5)}" ry="${f2(Math.min(1.1, w * 0.1))}" fill="${skin}"/><path d="M${f2(-w * 0.5)} ${f2(L + 0.1)}Q0 ${f2(L - Math.min(1.1, w * 0.1) * 1.2)} ${f2(w * 0.5)} ${f2(L + 0.1)}" fill="none" stroke="${mix(skin, '#ffffff', 0.45)}" stroke-width=".25"/>` : ''}`;
    return { svg, geo, L };
}

// ───── 手指（腳趾）的外形 ─────
// 一根指（趾）：底座在 (0, 0)、往 −y 長出 T，指尖是半橢圓；底座比指尖粗（base 倍），手指約 1.3、腳趾約 1.12
function tubePts(T, width, base = 1.3) {
    const cap = width * 0.5, body = Math.max(1, T - cap), hw = t => width / 2 * (base - (base - 1) * t * t), pts = [];
    for (let k = 0; k <= 16; k++) pts.push([hw(k / 16), -body * k / 16]);
    for (let k = 1; k <= 12; k++) { const a = Math.PI / 2 * k / 12; pts.push([hw(1) * Math.cos(a), -body - cap * Math.sin(a)]); }
    return [...pts, ...pts.map(([x, y]) => [-x, y]).reverse()];
}

// 座標：x 往右、y 往上（手腕、腳踝是 0）；rot 是順時針的角度。t 是 { x, y 底座, rot, T 長度 }
const rad = d => d * Math.PI / 180;
const tipOf = (t, T = t.T) => [t.x + T * Math.sin(rad(t.rot)), t.y + T * Math.cos(rad(t.rot))];

// 手（右手的手背，手指朝上，拇指在左）：掌背 82 mm（男性 88）接著手指；指根的高度中指最高、小指最低；
// 手指緊靠在一起、只有微微外展；拇指是一段掌骨（從手腕旁斜出去）加兩節指節
const HAND_KNUCKLE = [80, 83, 80, 72], HAND_FAN = [-2, 0, 1.5, 4];
function handLayout(fingers, male) {
    const wrist = male ? 64 : 56, palm = male ? 6 : 0, gap = 0.4;
    const widths = fingers.slice(1).map(f => f.width * 1.3), total = widths.reduce((a, b) => a + b, 0) + gap * 3;
    let x = -total / 2;
    const four = widths.map((w, k) => { const c = x + w / 2; x += w + gap; return { x: c, y: HAND_KNUCKLE[k] + palm - 4, rot: HAND_FAN[k], T: fingers[k + 1].len + 21, f: fingers[k + 1], base: 1.3 }; });
    const meta = { x: -wrist / 2 + 10, y: 6, rot: -42, T: 44, f: { width: fingers[0].width * 1.35 }, base: 1.3 }; // 掌骨比指節粗，尖端的圓蓋剛好蓋住指節的底座（那就是拇指的關節）
    const [mx, my] = tipOf(meta, meta.T - meta.f.width * 0.5); // 掌骨圓蓋的圓心＝拇指的關節
    const thumb = { x: mx, y: my, rot: -28, T: fingers[0].len + 10, f: fingers[0], base: 1.3 };
    const top = four.map(t => t.y + 8), xl = four[0].x - widths[0] / 2, xr = four[3].x + widths[3] / 2;
    const palmD = `M${f2(-wrist / 2 - 2)} 0C${f2(-wrist / 2 - 4)} 20 ${f2(xl - 3)} 45 ${f2(xl)} ${top[0]}L${four.map((t, k) => `${f2(t.x)} ${top[k]}`).join('L')}L${f2(xr)} ${top[3]}C${f2(xr + 2)} 60 ${f2(wrist / 2 + 4)} 20 ${f2(wrist / 2 - 2)} 0Z`;
    return { tubes: [thumb, ...four], extras: [meta], palmD, order: [0, 1, 2, 3, 4], cut: -6 };
}

// 腳（右腳的腳背，腳趾朝上，大趾在左）：趾頭短而擠，大趾又粗又大；趾根排成一道弧，腳背的上緣沿著趾根走
const TOE_BASE_Y = [178, 177, 172, 166, 158], TOE_ROT = [0, 1, 3, 5, 8];
function footLayout(toes, male) {
    const gap = 0.4, widths = toes.map(f => f.width * 1.12), total = widths.reduce((a, b) => a + b, 0) + gap * 4, a = male ? 30 : 27;
    let x = -total / 2;
    const tubes = widths.map((w, i) => { const c = x + w / 2; x += w + gap; return { x: c, y: TOE_BASE_Y[i], rot: TOE_ROT[i], T: toes[i].len * 0.9 + (i === 0 ? 10 : 6), f: toes[i], base: 1.12 }; });
    const xl = tubes[0].x - widths[0] / 2, xr = tubes[4].x + widths[4] / 2;
    const edge = [...tubes].reverse().map(t => `${f2(t.x)} ${t.y + 4}`).join('L');
    const palmD = `M${-a} -10L${a} -10C${a + 3} 30 ${a + 6} 70 ${f2(xr - 8)} 105C${f2(xr - 4)} 128 ${f2(xr)} 140 ${f2(xr)} ${TOE_BASE_Y[4]}L${edge}L${f2(xl)} ${TOE_BASE_Y[0] + 2}C${f2(xl - 2)} 150 ${-a - 6} 125 ${-a - 2} 100C${-a - 1} 70 ${-a} 30 ${-a} -10Z`;
    return { tubes, extras: [], palmD, order: [4, 3, 2, 1, 0], cut: -96 };
}

// 整隻手或腳。design 是新版設計、salon 是這個人的資料（性別、手型、自然甲）；sel＝選中的那一根（-1＝沒有）；side＝'right'（預設）或 'left'：
// 左手（腳）是右手（腳）整個左右翻過來，拇指（大趾）在右邊；回傳 SVG 字串（可以點每一根指頭，data-d）。
// 畫面範圍依「最長的延甲」固定，改長度時整隻手不會縮放
export function bodySvg({ part, design, salon, skin, sel = -1, side = 'right' }) {
    const id = 'nb' + (++seq), male = sexKey(salon.sex) === 'm', fingers = bodyOf(part, salon.types[part], salon.sex);
    const L = part === 'hand' ? handLayout(fingers, male) : footLayout(fingers, male);
    const dark = mix(skin, '#5a2f22', 0.28), light = mix(skin, '#ffffff', 0.2), edge = mix(skin, '#5a2f22', 0.45);
    const maxExt = LENGTHS[part].at(-1).free - 1.5, pad = 7;
    const pts = L.tubes.flatMap(t => [tipOf(t, t.T + maxExt), tipOf(t)].map(([x, y]) => [x - t.f.width, x + t.f.width, y]));
    const minX = Math.min(...pts.map(p => p[0])) - pad, maxX = Math.max(...pts.map(p => p[1])) + pad, topUp = Math.max(...pts.map(p => p[2])) + pad;
    const left = side === 'left', vb = [f2(left ? -maxX : minX), f2(-topUp), f2(maxX - minX), f2(topUp + L.cut)];
    const all = [...L.extras, ...L.tubes];
    const defs = `<linearGradient id="${id}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
<mask id="${id}k" maskUnits="userSpaceOnUse" x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}"><rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${f2(vb[3] * 0.78)}" fill="#fff"/><rect x="${vb[0]}" y="${f2(vb[1] + vb[3] * 0.78)}" width="${vb[2]}" height="${f2(vb[3] * 0.22)}" fill="url(#${id}m)"/></mask>
<path id="${id}p" d="${L.palmD}"/>${all.map((t, k) => `<path id="${id}t${k}" d="${poly(tubePts(t.T, t.f.width, t.base))}"/>`).join('')}`;
    const place = (t, inner) => `<g transform="translate(${f2(t.x)} ${f2(-t.y)}) rotate(${t.rot})">${inner}</g>`;
    const ref = k => `<use href="#${id}t${k}" xlink:href="#${id}t${k}"`;
    const palm = attrs => `<use href="#${id}p" xlink:href="#${id}p" transform="scale(1 -1)"${attrs}/>`;
    const nExtra = L.extras.length, idx = i => i + nExtra;
    // 手：先畫拇指的指節，再畫掌骨（它圓圓的尖端蓋住指節的底座，變成關節），最後是四根手指
    const draw = part === 'hand' ? [idx(0), ...L.extras.map((_, k) => k), idx(1), idx(2), idx(3), idx(4)] : L.order.map(idx);
    const outline = draw.map(k => place(all[k], `${ref(k)}/>`)).join('') + palm('');
    // 全部同一個平塗的膚色（不疊陰影，疊了會在指根出現接縫），最後才畫掌心蓋住指根，所以接合處看不出線
    const fills = draw.map(k => place(all[k], `${ref(k)} fill="${light}"/>`)).join('') + palm(` fill="${light}"`);
    const details = L.tubes.map((t, i) => {
        const dg = design.digits[i], bs = baseOf(salon, part, i), plan = planDigit(part, bs, dg), n = nailSvg({ d: dg, base: bs, plan, skin, id: `${id}n${i}`, seed: i + 1 });
        const tipY = -t.T - (plan.free - 1.5), cuticle = tipY + bs.bedL + plan.free; // 甲上皮的位置（局部座標，y 往下為正）
        const hw = t.f.width / 2, crease = y => `<path d="M${f2(-hw * 0.75)} ${f2(y)}Q0 ${f2(y + 0.9)} ${f2(hw * 0.75)} ${f2(y)}" fill="none" stroke="${dark}" stroke-opacity=".28" stroke-width=".35" stroke-linecap="round"/>`;
        const dip = cuticle + 4, pip = -t.T * 0.5 + 6; // 遠端、近端指節的橫紋：一定在指甲下面，短的趾頭就只有一條
        const lines = (dip < -6 ? crease(dip) : '') + (part === 'hand' && pip > dip + 14 ? crease(pip) : '');
        // 選取框只畫指尖那一段（底部的平切口不該露出來）
        const mark = i === sel ? `<clipPath id="${id}h${i}"><rect x="-40" y="${f2(-t.T - 40)}" width="80" height="${f2(t.T * 0.62 + 40)}"/></clipPath>${ref(i + nExtra)} fill="none" style="stroke:var(--dt-primary,#b4503f)" stroke-width="1" stroke-opacity=".75" clip-path="url(#${id}h${i})"/>` : '';
        return `<g class="nl-dg" data-d="${i}" style="cursor:pointer">${place(t, `${ref(i + nExtra)} fill="#000" fill-opacity="0"/>${lines}<g transform="translate(0 ${f2(tipY)})">${n.svg}</g>${mark}`)}</g>`;
    }).join('');
    // 底部（手腕、腳踝）淡出，避免看起來被切掉
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb.join(' ')}" class="nl-body sx-keep" role="img" aria-label="${PART_NAME[part]}的美甲預覽"><defs>${defs}</defs>
<g mask="url(#${id}k)"><g${left ? ' transform="scale(-1 1)"' : ''}><g fill="${edge}" stroke="${edge}" stroke-width="1.5" stroke-linejoin="round">${outline}</g>${fills}${details}</g></g></svg>`;
}

// ───── 單根指甲的特寫：標出各個部位 ─────
export function closeupSvg({ part, i, design, salon, skin, mirror = false }) {
    const id = 'nc' + (++seq), f = bodyOf(part, salon.types[part], salon.sex)[i], dg = design.digits[i], bs = baseOf(salon, part, i), plan = planDigit(part, bs, dg);
    const n = nailSvg({ d: dg, base: bs, plan, skin, id, seed: i + 1 }), L = n.L, w = bs.w, hw = f.width / 2;
    const tipY = -(plan.free - 1.5), top = tipY - 6, bottom = tipY + L + 9, vw = Math.max(f.width * 1.5, 30) + 26, x0 = -vw / 2 + 5;
    const dark = mix(skin, '#5a2f22', 0.28), light = mix(skin, '#ffffff', 0.2), edge = mix(skin, '#5a2f22', 0.45);
    const tube = poly(tubePts(120, f.width));
    const note = (y, text, side, c = MUTED) => { const x = side > 0 ? hw + 1.5 : -hw - 1.5; return `<line x1="${f2(side > 0 ? Math.min(w / 2, hw * 0.8) : -Math.min(w / 2, hw * 0.8))}" y1="${f2(y)}" x2="${f2(x)}" y2="${f2(y)}" ${paint('stroke', c)} stroke-width=".18" stroke-dasharray=".6 .5"/><text x="${f2(x + side * 0.5)}" y="${f2(y + 0.55)}" font-size="1.75" ${paint('fill', c)} text-anchor="${side > 0 ? 'start' : 'end'}">${esc(text)}</text>`; };
    const lunY = tipY + L - Math.min(2.2, bs.bedL * 0.17) * 0.6;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f2(x0)} ${f2(top)} ${f2(vw)} ${f2(bottom - top)}" class="nl-closeup sx-keep" role="img" aria-label="${DIGIT_NAMES[part][i]}的指甲特寫">
<defs><linearGradient id="${id}s" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${dark}" stop-opacity=".2"/><stop offset=".35" stop-color="${dark}" stop-opacity="0"/><stop offset=".65" stop-color="${dark}" stop-opacity="0"/><stop offset="1" stop-color="${dark}" stop-opacity=".2"/></linearGradient></defs>
<path d="${tube}" transform="translate(0 120)" fill="${edge}" stroke="${edge}" stroke-width="1.5"/><path d="${tube}" transform="translate(0 120)" fill="${light}"/><path d="${tube}" transform="translate(0 120)" fill="url(#${id}s)"/>
<g transform="translate(0 ${f2(tipY)})${mirror ? ' scale(-1 1)' : ''}">${n.svg}</g>
<ellipse cx="0" cy="${f2(lunY)}" rx="${f2(w * 0.3)}" ry="${f2(Math.min(2.2, bs.bedL * 0.17))}" fill="none" style="stroke:${MUTED}" stroke-opacity=".55" stroke-width=".18" stroke-dasharray=".5 .4"/>
${note(tipY + L + 1.3, '甲上皮（死皮）', 1)}${note(lunY - 1.4, '半月', 1)}${note(tipY + plan.free + bs.bedL * 0.5, `甲床 ${bs.bedL} mm`, 1)}${note(tipY + Math.max(0.6, plan.free * 0.5), `游離緣 ${plan.free} mm`, 1, plan.need ? ACCENT : MUTED)}${note(tipY + L * 0.55, '側壁', -1)}</svg>`;
}

// ───── 側面剖面：自然甲、延甲、壓力點 ─────
export function sideSvg({ part, i, design, salon }) {
    const id = 'ns' + (++seq), bs = baseOf(salon, part, i), dg = design.digits[i], plan = planDigit(part, bs, dg);
    const L = bs.bedL + plan.free, nat = bs.bedL + bs.free, tipX = bs.bedL + 1.5, [z0, z1] = stressZone(L), apex = (z0 + z1) / 2;
    const m = materialOf(dg.mat), th = { tip: 0.75, gel: 1, acrylic: 1.25 }[m.id], mc = { tip: '#bcd8ee', gel: '#f3c9d8', acrylic: '#f6e3c4' }[m.id];
    const Y = 2.2; // 厚度的誇張倍率（甲板其實只有 0.5 mm 左右）
    const top = x => -(0.55 + th * (0.5 + 0.5 * Math.exp(-((x - apex) ** 2) / 8))) * Y;
    const x1 = 0.8, xs = Array.from({ length: 21 }, (_, k) => x1 + (L - x1) * k / 20);
    const overlay = plan.need ? `<path d="${poly([...xs.map(x => [x, top(x)]), [L, 0], [nat, 0], [nat, -0.55 * Y], [x1, -0.55 * Y]])}" fill="${mc}" fill-opacity=".85" stroke="#8a6a60" stroke-width=".12"/>` : '';
    const natPlate = `<rect x="0" y="${-0.55 * Y}" width="${f2(nat)}" height="${0.55 * Y}" fill="#fbf1ea" stroke="#8a6a60" stroke-width=".12"/>`;
    const polish = `<path d="${'M' + xs.map(x => `${f2(x)} ${f2(plan.need ? top(x) : -0.55 * Y)}`).join('L')}" fill="none" stroke="${dg.base}" stroke-width=".35"/>`;
    const finger = `M-9 0L${f2(tipX - 4)} 0C${f2(tipX - 1)} 0 ${f2(tipX)} 2 ${f2(tipX)} 4.6C${f2(tipX)} 7.2 ${f2(tipX - 1)} 9.5 ${f2(tipX - 4)} 9.5L-9 9.5Z`;
    const bracket = (xa, xb, y, text, c) => `<path d="M${f2(xa)} ${y - 0.5}L${f2(xa)} ${y}L${f2(xb)} ${y}L${f2(xb)} ${y - 0.5}" fill="none" ${paint('stroke', c)} stroke-width=".18"/><text x="${f2((xa + xb) / 2)}" y="${y + 1.9}" font-size="1.55" ${paint('fill', c)} text-anchor="middle">${esc(text)}</text>`;
    const span = Math.max(L, tipX) + 6;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-9.5 -9.5 ${f2(span + 10)} 34" class="nl-side sx-keep" role="img" aria-label="${DIGIT_NAMES[part][i]}的側面剖面">
<rect x="${f2(z0)}" y="-7.5" width="${f2(z1 - z0)}" height="7" style="fill:${ACCENT};stroke:${ACCENT}" fill-opacity=".1" stroke-opacity=".5" stroke-width=".12" stroke-dasharray=".5 .4"/>
<text x="${f2(apex)}" y="-8.2" font-size="1.45" ${paint('fill', ACCENT)} text-anchor="middle">壓力點（最厚處放這裡）</text>
<path d="${finger}" fill="#f1c8aa" stroke="#8a6a60" stroke-width=".15"/>
<rect x="0" y="0" width="${f2(bs.bedL)}" height=".7" fill="#ee9aa0"/>${natPlate}${overlay}${polish}
<ellipse cx="-.2" cy="${-0.5 * Y}" rx="1.2" ry=".9" fill="#f1c8aa" stroke="#8a6a60" stroke-width=".12"/>
${bracket(0, bs.bedL, 12, `甲床 ${bs.bedL} mm`, MUTED)}${bracket(bs.bedL, Math.max(nat, bs.bedL + 0.4), 16.2, `自然游離緣 ${bs.free} mm`, MUTED)}${plan.need ? bracket(nat, L, 20.4, `${m.name} +${plan.ext} mm`, ACCENT) : ''}
</svg>`;
}

// ───── 收藏用的縮圖：五片指甲排成一排 ─────
export function miniSvg({ design, salon, skin }) {
    const id = 'nm' + (++seq), part = design.part;
    const items = design.digits.map((d, i) => { const bs = baseOf(salon, part, i), plan = planDigit(part, bs, d); return { d, bs, plan, L: bs.bedL + plan.free }; });
    const gap = 2.4, maxL = Math.max(...items.map(x => x.L)), total = items.reduce((s, x) => s + x.bs.w, 0) + gap * 4;
    let x = 0;
    const parts = items.map((it, i) => { const cx = x + it.bs.w / 2; x += it.bs.w + gap; return `<g transform="translate(${f2(cx)} ${f2(maxL - it.L)})">${nailSvg({ d: it.d, base: it.bs, plan: it.plan, skin, id: `${id}${i}`, seed: i + 1, cuticle: false }).svg}</g>`; });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 ${f2(total + 2)} ${f2(maxL + 2)}" class="nl-mini sx-keep" role="img" aria-label="${esc(design.name)}">${parts.join('')}</svg>`;
}
