// 設計稿的資料格式與圖層操作（純函式，不碰畫面）。畫面與畫布繪製在 canvas-render.js 與設計編輯器。
// 座標一律用 0～1 的比例（x 對寬、y 對高），大小以「寬度的比例」計，所以預覽和匯出圖片大小無關。
import { KINDS, FINISHES, priceOf } from './data.js';
import { normalizeParts, mainOf, partsText, isDisc } from './form3d.js';
import { isDiecut, marginOf } from './diecut.js';
import { normalizeDisc, emptyDisc, discText } from './disc-core.js';

export const MAX_LAYERS = 20;
export const LAYER_TYPES = ['text', 'emoji', 'shape', 'avatar', 'image'];
export const SHAPES = ['circle', 'heart', 'star', 'square'];
export const BG_DEFAULT = '#fff8f0';
export const MAX_IMAGE_CHARS = 150000; // 上傳的圖縮小後轉成的 data URL 長度上限

// 商品畫布的寬高比（寬 ÷ 高）
export const ASPECT = {
    badge: 1, badge_square: 1, badge_heart: 1, badge_star: 1, badge_flower: 1, badge_hex: 1, badge_cat: 1, badge_bear: 1, badge_bunny: 1, pin: 0.9,
    diecut_charm: 1, diecut_stand: 0.75, diecut_sticker: 1,
    standee: 0.7, lightstand: 0.7, block: 0.8, acrylic_card: 0.7, keychain: 1, charm_heart: 1, charm_star: 1, charm_round: 1, luggagetag: 0.6, omamori: 0.62, ema: 1.15, dogtag: 0.62,
    shikishi: 0.9, poster: 0.7, postcard: 1.45, envelope: 1.4, ticket: 1.9, bookmark: 0.34, card: 0.7, photocard: 0.64, sticker: 1, sticky: 1, calendar: 0.75, paperbag: 0.85, notebook: 0.75, clearfile: 0.72,
    polaroid: 0.82, polaroid_free: 0.82, polaroid_collage: 0.82, polaroid_4: 0.82, photostrip: 0.33, photostrip_2: 0.6, photostrip_3: 0.4,
    mug: 1.15, tumbler: 0.45, coaster: 1, plate: 1, magnet: 1, mirror: 1, keycap: 1, umbrella: 1, candle: 0.9, mousepad: 1.25, deskmat: 1.9, tin: 1.1, puzzle: 1.25, frame: 0.8, fan: 0.74, phonecase: 0.52,
    tote: 0.85, bag: 0.8, pouch: 1.25, drawstring: 0.85, pencilcase: 1.8, blanket: 1.3, tshirt: 0.95, towel: 0.5, bandana: 1, cushion: 1,
    figure: 0.62, plush: 0.9, capsule: 0.85, acrylic_cube: 0.95, cotton_doll: 0.85, cd: 1.14, vinyl: 0.75, cassette: 1.57,
    setting_book: 0.74, art_book: 1.3, zine: 0.7
};
export const aspectOf = kind => ASPECT[kind] || 1;

// 圖層的基本大小（寬度的比例）：scale = 1 時，圖形／emoji／頭像／圖片的邊長，與文字的字級
export const BASE_SIZE = 0.3;
export const TEXT_SIZE = 0.14;
export const MAX_DESC = 60; // 商品敘述（這張圖畫的是什麼）的字數上限：AI 看不到圖，靠這句話認識它

// 新圖層一開始放哪裡：預設是畫布正中央（文字在中央偏下），但有些商品那裡不是印刷範圍（拍立得的白邊、多格款窗與窗的縫、
// 應援扇的字會掉出扇面）。slots 是商品給的位置表（canvas-render 的 slotsOf，沒有就照預設）：照片（圖片、頭像）依序放進
// 下一個窗，其他東西放在最後一張照片那一格（還沒有照片就第一格）；圖層一開始不大過那一格，免得蓋到隔壁的窗。
export function placeNew(slots, partial, layers = []) {
    if (!slots) return partial;
    const photo = t => t === 'image' || t === 'avatar', photos = layers.filter(l => photo(l.type)).length;
    const s = slots[(photo(partial.type) ? photos : Math.max(0, photos - 1)) % slots.length];
    const isText = partial.type === 'text', out = { ...partial, x: s.x, y: isText ? s.ty : s.y };
    if (s.fit && !isText && partial.scale > s.fit / BASE_SIZE) out.scale = s.fit / BASE_SIZE;
    return out;
}

// AI 放的圖層：中心不在任何一個窗（有 rx、ry 的位置）裡，就移到最近的窗（文字放 ty）。圖層放在窗外面會被裁掉、看不到，
// AI 很容易把圖放在正中央的窗縫上。多個窗的商品（拍立得的多格款）還會把圖層縮到放得進那一格，免得溢到隔壁的窗；
// 只有一個窗的不縮（整片鋪滿的大背景圖形是正常的設計）。沒有硬性範圍的商品（沒有 slots、滿版、吊飾這類只給建議位置的）原樣不動
export function fitToWindows(slots, layer) {
    const wins = (slots || []).filter(s => s.rx);
    if (!wins.length) return layer;
    const off = s => (layer.x - s.x) ** 2 + (layer.y - s.y) ** 2;
    let s = wins.find(w => Math.abs(layer.x - w.x) <= w.rx && Math.abs(layer.y - w.y) <= w.ry), out = layer;
    if (!s) { s = wins.reduce((a, b) => (off(b) < off(a) ? b : a)); out = { ...layer, x: s.x, y: layer.type === 'text' ? s.ty : s.y }; }
    const { w, h } = layerBox(out), k = wins.length > 1 && s.fit ? Math.min(1, s.fit / Math.max(w, h)) : 1;
    return k < 1 ? { ...out, scale: Math.max(0.2, out.scale * k) } : out;
}

const clamp = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const color = (v, d) => (/^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v).toLowerCase() : d);
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export const emptyDesign = (kind = 'badge') => ({ v: 1, kind: KINDS[kind] ? kind : 'badge', finish: 'plain', bg: BG_DEFAULT, layers: [] });

export function normalizeLayer(raw, id) {
    const type = LAYER_TYPES.includes(raw?.type) ? raw.type : null;
    if (!type) return null;
    const l = {
        id: String(raw.id || id), type,
        x: clamp(raw.x, 0, 1, 0.5), y: clamp(raw.y, 0, 1, 0.5),
        scale: clamp(raw.scale, 0.2, 4, 1), rot: clamp(raw.rot, -180, 180, 0), opacity: clamp(raw.opacity, 0.1, 1, 1),
        color: color(raw.color, '#5b4636')
    };
    if (type === 'text') { l.text = clip(raw.text, 12); if (!l.text) return null; }
    else if (type === 'emoji') { l.text = Array.from(String(raw.text ?? '')).slice(0, 2).join(''); if (!l.text.trim()) return null; }
    else if (type === 'shape') l.shape = SHAPES.includes(raw.shape) ? raw.shape : 'circle';
    else if (type === 'avatar') l.ref = clip(raw.ref, 80);
    else if (type === 'image') {
        const src = String(raw.src || '');
        if (!/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(src) || src.length > MAX_IMAGE_CHARS) return null; // 只收小的 data URL，不收外部連結
        l.src = src;
    }
    return l;
}

// 把來路不明的資料（AI 回覆、舊資料）整理成合法的設計稿：欄位限縮、數字夾住、壞圖層丟掉、超過上限截斷
export function normalizeDesign(raw) {
    const d = emptyDesign(raw?.kind);
    d.finish = FINISHES[raw?.finish] ? raw.finish : 'plain';
    d.bg = color(raw?.bg, mainOf(d.kind) ?? BG_DEFAULT); // 沒給的話用這一種商品的預設主色
    if (isDiecut(d.kind)) d.margin = marginOf({ kind: d.kind, margin: raw?.margin }); // 照圖案切的商品：留邊幾毫米
    const desc = clip(raw?.desc, MAX_DESC);
    if (desc) d.desc = desc;
    const parts = normalizeParts(d.kind, raw?.parts); // 立體實物的部位顏色與款式（其他商品沒有）
    if (parts) d.parts = parts;
    if (isDisc(d.kind)) d.disc = normalizeDisc(raw?.disc); // 音樂周邊印在背面的專輯資料（名稱、歌手、曲目表）
    const seen = new Set();
    for (const r of Array.isArray(raw?.layers) ? raw.layers : []) {
        if (d.layers.length >= MAX_LAYERS) break;
        const l = normalizeLayer(r, 'l' + (d.layers.length + 1));
        if (!l) continue;
        while (seen.has(l.id)) l.id += 'x';
        seen.add(l.id);
        d.layers.push(l);
    }
    return d;
}

// 換商品種類：立體實物的部位（parts）跟著種類換成預設值；主色（bg）如果還是舊種類的預設就換成新種類的預設，自己挑過的保留
// 專輯資料（disc）在 CD、黑膠、卡帶之間換的時候留著，換到別的商品就拿掉
export function setKind(design, kind) {
    if (!KINDS[kind] || kind === design.kind) return design;
    const { parts: _old, disc: _disc, margin: _margin, ...rest } = design, parts = normalizeParts(kind, null);
    const bg = design.bg === (mainOf(design.kind) ?? BG_DEFAULT) ? (mainOf(kind) ?? BG_DEFAULT) : design.bg;
    return { ...rest, kind, bg, ...(parts ? { parts } : {}), ...(isDisc(kind) ? { disc: design.disc || emptyDisc() } : {}) };
}

const nextId = d => 'l' + (d.layers.reduce((m, l) => Math.max(m, parseInt(String(l.id).replace(/\D/g, ''), 10) || 0), 0) + 1);

// 新增圖層（放在最上面）。回傳 { design, layer }；超過上限或內容不合法會丟錯
export function addLayer(design, partial) {
    if (design.layers.length >= MAX_LAYERS) throw new Error(`圖層最多 ${MAX_LAYERS} 個`);
    const layer = normalizeLayer({ ...partial, id: nextId(design) }, nextId(design));
    if (!layer) throw new Error('這個圖層的內容不完整');
    return { design: { ...design, layers: [...design.layers, layer] }, layer };
}

export const removeLayer = (design, id) => ({ ...design, layers: design.layers.filter(l => l.id !== id) });

export function updateLayer(design, id, patch) {
    return { ...design, layers: design.layers.map(l => (l.id === id ? (normalizeLayer({ ...l, ...patch, id }, id) || l) : l)) };
}

// 調整順序：up／down 一格，top／bottom 到最上或最下（陣列越後面越上層）
export function moveLayer(design, id, dir) {
    const i = design.layers.findIndex(l => l.id === id);
    if (i < 0) return design;
    const j = { up: i + 1, down: i - 1, top: design.layers.length - 1, bottom: 0 }[dir];
    if (j === undefined || j < 0 || j >= design.layers.length || j === i) return design;
    const layers = design.layers.slice();
    const [l] = layers.splice(i, 1);
    layers.splice(j, 0, l);
    return { ...design, layers };
}

export function duplicateLayer(design, id) {
    const src = design.layers.find(l => l.id === id);
    if (!src) return { design, layer: null };
    return addLayer(design, { ...src, x: Math.min(1, src.x + 0.06), y: Math.min(1, src.y + 0.06) });
}

// 圖層的外框大小（寬度的比例，不含旋轉）
export function layerBox(l) {
    if (l.type === 'text') return { w: Math.max(1, Array.from(l.text).length) * TEXT_SIZE * l.scale, h: TEXT_SIZE * 1.2 * l.scale };
    const s = BASE_SIZE * l.scale;
    return { w: s, h: s };
}

// 點在畫布上的哪個圖層（nx、ny 是 0～1 的比例座標）：從最上層往下找，會把點轉回圖層自己的方向再判斷；沒點到回傳 null
export function hitLayer(design, nx, ny) {
    const a = aspectOf(design.kind); // 以高為 1、寬為 a 的座標來算，大小（以寬計）也要乘 a
    for (let i = design.layers.length - 1; i >= 0; i--) {
        const l = design.layers[i], { w, h } = layerBox(l);
        const dx = (nx - l.x) * a, dy = ny - l.y, r = (-l.rot * Math.PI) / 180;
        const lx = dx * Math.cos(r) - dy * Math.sin(r), ly = dx * Math.sin(r) + dy * Math.cos(r);
        if (Math.abs(lx) <= (w * a) / 2 && Math.abs(ly) <= (h * a) / 2) return l.id;
    }
    return null;
}

// 這份設計做成實體大約多少錢（一件；跟柔造一樣看商品種類與工藝，不看圖層數）
export const designCost = d => priceOf(d.kind, d.finish, 'common');

// 圖片與頭像：AI 看不到圖的內容，只能靠敘述（desc）
const pictures = d => d.layers.filter(l => l.type === 'image' || l.type === 'avatar').length;
export const needsDescription = d => pictures(d) > 0 && !d.desc;

// 給記憶或 AI 看的一句話
export function describeDesign(d, name = '') {
    const texts = d.layers.filter(l => l.type === 'text').map(l => `「${l.text}」`).join('');
    const emojis = d.layers.filter(l => l.type === 'emoji').map(l => l.text).join('');
    const pics = pictures(d) ? `，含 ${pictures(d)} 張圖片或頭像${d.desc ? '' : '（沒有敘述，看不出內容）'}` : '';
    const look = [partsText(d), d.disc ? discText(d.disc) : ''].filter(Boolean).join('；');
    return `${name ? name + '：' : ''}${FINISHES[d.finish].name}${KINDS[d.kind].name}${look ? `（${look}）` : ''}，${d.layers.length} 個圖層${texts ? '，文字' + texts : ''}${emojis ? '，圖樣 ' + emojis : ''}${pics}${d.desc ? '，敘述：' + d.desc : ''}`;
}
