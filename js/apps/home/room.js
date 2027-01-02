// 宅家的房間格子：家具佔幾格、用哪塊圖、和風度。只放純邏輯，不碰 DOM，方便測試。
// 圖塊來自 Kenney「Roguelike Indoor pack」（CC0，見 assets/stay/Kenney-License.txt）。
export const COLS = 7;
export const ROWS = 6;
export const TEA_AT = 50; // 和風度到這個數字就解鎖茶室

// tile：圖塊在素材表上的 [欄, 列]，往右、往下各取 w、h 塊；wa：和風度（簡單、素雅的家具分數高）。
// flat：地毯類，可以被別的家具踩在上面。
export const ART = {
  bed1: { w: 1, h: 1, tile: [8, 8], wa: 10 },
  bed2: { w: 2, h: 1, tile: [14, 8], wa: 6 },
  bed3: { w: 2, h: 1, tile: [14, 6], wa: 3 },
  desk1: { w: 2, h: 1, tile: [4, 4], wa: 10 },
  desk2: { w: 3, h: 1, tile: [23, 10], wa: 0 },
  sofa1: { w: 1, h: 1, tile: [17, 3], wa: 5 },
  sofa2: { w: 2, h: 1, tile: [4, 6], wa: 4 },
  sofa3: { w: 3, h: 1, tile: [4, 7], wa: 2 },
  tv1: { w: 1, h: 1, tile: [22, 4], wa: 3 },
  tv2: { w: 1, h: 1, tile: [21, 4], wa: 0 },
  pl1: { w: 1, h: 1, tile: [17, 0], wa: 4 },
  pl2: { w: 1, h: 1, tile: [16, 0], wa: 8 },
  pl3: { w: 1, h: 1, tile: [16, 0], wa: 10 },
  rug1: { w: 1, h: 1, tile: [24, 0], wa: 12, flat: true },
  rug2: { w: 3, h: 1, tile: [23, 0], wa: 8, flat: true },
  lamp1: { w: 1, h: 1, tile: [16, 6], wa: 5 },
  lamp2: { w: 1, h: 1, tile: [17, 7], wa: 15 },
  shelf1: { w: 2, h: 1, tile: [19, 17], wa: 10 }
};

// 家具轉向：dir 是順時針轉了幾個 90 度（0～3），奇數時佔的格子長寬對調。沒轉過的位置不存 dir
const dirOf = d => (d === 1 || d === 2 || d === 3 ? d : 0);
const spot = (x, y, dir) => (dirOf(dir) ? { x, y, dir: dirOf(dir) } : { x, y });
export function footprint(id, dir) {
  const a = ART[id];
  return dirOf(dir) % 2 ? { w: a.h, h: a.w } : { w: a.w, h: a.h };
}
const rectOf = (id, p) => ({ x: p.x, y: p.y, ...footprint(id, p.dir) });
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// 把家具左上角拉回房間內（拖到邊緣、點到邊角時用）
export function snap(id, x, y, dir = 0) {
  const f = footprint(id, dir);
  return { x: Math.max(0, Math.min(COLS - f.w, x)), y: Math.max(0, Math.min(ROWS - f.h, y)) };
}

// placed：{格子: 家具id}；pos：{格子: {x, y}}。slot 這件家具放在 (x, y) 行不行
export function canPlace(placed, pos, slot, x, y, dir = pos[slot]?.dir) {
  const f = footprint(placed[slot], dir);
  if (x < 0 || y < 0 || x + f.w > COLS || y + f.h > ROWS) return false;
  if (ART[placed[slot]].flat) return true;
  const r = { x, y, ...f };
  return Object.keys(placed).every(o => o === slot || ART[placed[o]].flat || !pos[o] || !overlap(r, rectOf(placed[o], pos[o])));
}

// 找第一個放得下的位置：一般家具由上往下（靠牆），地毯由下往上
export function autoPlace(placed, pos, slot, dir = pos[slot]?.dir) {
  const ys = Array.from({ length: ROWS }, (_, y) => y);
  if (ART[placed[slot]].flat) ys.reverse();
  for (const y of ys) for (let x = 0; x < COLS; x++) if (canPlace(placed, pos, slot, x, y, dir)) return spot(x, y, dir);
  return dirOf(dir) ? autoPlace(placed, pos, slot, 0) : null; // 轉直的放不下就轉回來；橫的一定放得下
}

// 順時針轉 90 度。原地放得下就原地，不然挪到最近放得下的地方（比中心的距離）；那個方向整間都放不下就再多轉一格
export function turn(placed, pos, slot) {
  const id = placed[slot], from = pos[slot], a = footprint(id, from.dir);
  const cx = from.x + a.w / 2, cy = from.y + a.h / 2;
  for (let step = 1; step < 4; step++) {
    const dir = (dirOf(from.dir) + step) % 4, f = footprint(id, dir);
    const far = p => (p.x + f.w / 2 - cx) ** 2 + (p.y + f.h / 2 - cy) ** 2;
    const cells = Array.from({ length: COLS * ROWS }, (_, i) => ({ x: i % COLS, y: Math.floor(i / COLS) })).sort((p, q) => far(p) - far(q));
    const free = [snap(id, from.x, from.y, dir), ...cells].find(p => canPlace(placed, pos, slot, p.x, p.y, dir));
    if (free) return spot(free.x, free.y, dir);
  }
  return from;
}

// 補齊或修正位置（舊存檔沒有位置、位置跑出房間或疊在一起時重新安排）
export function normalize(placed, pos = {}) {
  const sub = {}, out = {};
  for (const slot of Object.keys(placed)) {
    sub[slot] = placed[slot];
    const p = pos[slot];
    out[slot] = p && canPlace(sub, out, slot, p.x, p.y, p.dir) ? spot(p.x, p.y, p.dir) : autoPlace(sub, out, slot, p?.dir);
  }
  return out;
}

// 這格上最上面的家具（實心優先，其次地毯）；沒有就回傳 null
export function itemAt(placed, pos, x, y) {
  const here = Object.keys(placed).filter(o => pos[o] && overlap({ x, y, w: 1, h: 1 }, rectOf(placed[o], pos[o])));
  return here.find(o => !ART[placed[o]].flat) || here[0] || null;
}

export const waOf = placed => Math.min(100, Object.values(placed).reduce((n, id) => n + (ART[id]?.wa || 0), 0));
