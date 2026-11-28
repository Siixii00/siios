// 宅家的房子：有哪些空間（我的房間、客廳、角色的房間、小孩的房間、家門外的儲藏室與車庫）、各房間能放什麼、
// 角色的房間由模型佈置（沒有 AI 時依個性）、車庫的車、以及約會時要給角色看的「家裡的樣子」。純資料與純函式，不碰 DOM。
import { pickStyle, seeded, matchName } from '../dating/nails.js';
import { hashStr } from '../dating/pixel.js';
import { normalize } from './room.js';

// 每個格子可以放一件家具；comfort 會加總成「舒適度」
export const SLOTS = [
  { id: 'bed', name: '床', items: [{ id: 'bed1', name: '單人床', icon: '🛏️', price: 0, comfort: 1 }, { id: 'bed2', name: '雙人床', icon: '🛌', price: 800, comfort: 4 }, { id: 'bed3', name: '軟墊大床', icon: '👑', price: 2500, comfort: 8 }] },
  { id: 'desk', name: '書桌', items: [{ id: 'desk1', name: '木書桌', icon: '🪑', price: 0, comfort: 1 }, { id: 'desk2', name: '電競桌', icon: '🖥️', price: 1200, comfort: 3 }] },
  { id: 'sofa', name: '沙發', items: [{ id: 'sofa1', name: '懶骨頭', icon: '🫘', price: 400, comfort: 2 }, { id: 'sofa2', name: '小沙發', icon: '🛋️', price: 600, comfort: 3 }, { id: 'sofa3', name: '皮沙發', icon: '🛋️', price: 2000, comfort: 6 }] },
  { id: 'tv', name: '電視', items: [{ id: 'tv1', name: '小電視', icon: '📺', price: 900, comfort: 2 }, { id: 'tv2', name: '大電視', icon: '🎞️', price: 2800, comfort: 5 }] },
  { id: 'plant', name: '植物', items: [{ id: 'pl1', name: '仙人掌', icon: '🌵', price: 100, comfort: 1 }, { id: 'pl2', name: '盆栽', icon: '🪴', price: 300, comfort: 2 }, { id: 'pl3', name: '琴葉榕', icon: '🌿', price: 800, comfort: 3 }] },
  { id: 'rug', name: '地毯', items: [{ id: 'rug1', name: '小地毯', icon: '🟫', price: 350, comfort: 2 }, { id: 'rug2', name: '瑜珈墊', icon: '🧘', price: 450, comfort: 2 }] },
  { id: 'lamp', name: '燈', items: [{ id: 'lamp1', name: '檯燈', icon: '💡', price: 150, comfort: 1 }, { id: 'lamp2', name: '氛圍燈', icon: '🏮', price: 500, comfort: 2 }] },
  { id: 'shelf', name: '書櫃', items: [{ id: 'shelf1', name: '書櫃', icon: '📚', price: 700, comfort: 3 }] }
];
export const ALL_ITEMS = SLOTS.flatMap(s => s.items.map(i => ({ ...i, slot: s.id })));
export const itemById = id => ALL_ITEMS.find(i => i.id === id) || null;

// 房間：slots 是這間房能放的格子（null = 全部）；build 是要花多少錢蓋
export const ROOMS = [
  { id: 'mine', name: '我的房間', slots: null },
  { id: 'shared', name: '客廳', slots: ['sofa', 'tv', 'plant', 'rug', 'lamp', 'shelf'] },
  { id: 'char', name: '角色的房間', slots: null },
  { id: 'kids', name: '小孩的房間', slots: ['bed', 'rug', 'lamp', 'plant', 'shelf'], build: 3000 }
];
export const BOARD_ROOMS = ['mine', 'shared', 'kids']; // 自己佈置的房間（角色的房間由模型佈置）
export const slotsOf = roomId => ROOMS.find(r => r.id === roomId)?.slots || SLOTS.map(s => s.id);
export const itemsOfRoom = roomId => ALL_ITEMS.filter(i => slotsOf(roomId).includes(i.slot));

export const WALLS = [{ name: '米白', hex: '#ebe2cd' }, { name: '薄荷', hex: '#d6e8da' }, { name: '櫻粉', hex: '#f3dce2' }, { name: '霧藍', hex: '#d3dfe9' }, { name: '木色', hex: '#d9bd98' }, { name: '夜藍', hex: '#8b9bb8' }];

// 一個房間的存檔：{ placed: {格子: 家具 id}, pos, wall }；壞掉的值丟掉，位置重新排好
export function sanitizeRoom(raw, roomId) {
  const allowed = slotsOf(roomId), placed = {};
  for (const [slot, id] of Object.entries(raw?.placed && typeof raw.placed === 'object' ? raw.placed : {})) {
    const it = itemById(id);
    if (it && it.slot === slot && allowed.includes(slot)) placed[slot] = id;
  }
  const wall = Number.isInteger(raw?.wall) && raw.wall >= 0 && raw.wall < WALLS.length ? raw.wall : 0;
  return { placed, pos: normalize(placed, raw?.pos || {}), wall };
}

// ───── 角色的房間：由角色（模型）佈置，存下來 ─────
export const sanitizeCharRoom = raw => {
  const r = sanitizeRoom(raw, 'char');
  return { ...r, name: String(raw?.name ?? '').trim().slice(0, 14), desc: String(raw?.desc ?? '').trim().slice(0, 400), at: Number(raw?.at) || 0 };
};

export function buildRoomPrompt({ charName, userName, personality = '', stage, affection }) {
  const slotsDoc = SLOTS.map(s => `${s.id}（${s.name}）：${s.items.map(i => `${i.id} ${i.name}`).join('、')}`).join('\n');
  return [
    '# 佈置你自己的房間',
    `你是「${charName}」。請依你的個性、品味與生活習慣，佈置你自己的房間。這是你的私人空間，要真的像你。`,
    personality ? `你的個性：${String(personality).slice(0, 300)}` : '',
    `你和「${userName || '對方'}」的關係：${stage.name}（好感度 ${affection}/100）。`,
    '', '## 可以用的家具（每個格子最多放一件，可以不放）', slotsDoc,
    `牆的顏色：${WALLS.map(w => w.name).join('、')}`, '',
    '## 輸出（只輸出 JSON，不要其他文字）',
    '{"name":"房間的名稱，10 字內","wall":"牆色","items":{"格子 id":"家具 id",...},"desc":"用 2 到 4 句描寫這間房間的樣子、光線與味道，帶出你的個性，80 到 160 字"}',
    '一定要有 bed（床）。描寫保持含蓄。'
  ].filter(Boolean).join('\n');
}

export function parseRoom(raw) {
  const text = String(raw ?? '').replace(/```[a-z]*/gi, '');
  const m = /\{[\s\S]*\}/.exec(text);
  if (!m) return null;
  let o;
  try { o = JSON.parse(m[0]); } catch { return null; }
  if (!o || typeof o.items !== 'object' || !o.items) return null;
  const placed = {};
  for (const slot of SLOTS) { const it = itemById(o.items[slot.id]); if (it && it.slot === slot.id) placed[slot.id] = it.id; }
  if (!placed.bed) placed.bed = 'bed1';
  return sanitizeCharRoom({ name: o.name, desc: o.desc, wall: matchName(WALLS.map(w => w.name), o.wall, 0), placed, at: Date.now() });
}

// 沒有 AI 時：依個性挑一個風格（同一個角色同一個樣子）
const ROOM_STYLES = {
  gentle: { wall: 2, items: { bed: 'bed2', desk: 'desk1', sofa: 'sofa2', plant: 'pl2', rug: 'rug1', lamp: 'lamp1', shelf: 'shelf1' }, desc: n => `${n}的房間總是收拾得很整齊，窗邊擺著一盆綠色的植物，床上鋪著很軟的毯子，空氣裡有淡淡的洗衣精香味。` },
  cool: { wall: 3, items: { bed: 'bed1', desk: 'desk2', sofa: 'sofa3', tv: 'tv2', lamp: 'lamp1', shelf: 'shelf1' }, desc: n => `${n}的房間很簡潔，沒有多餘的東西，書桌上的東西排得整整齊齊，只有書櫃裡塞得滿滿的。` },
  lively: { wall: 1, items: { bed: 'bed2', desk: 'desk2', sofa: 'sofa1', tv: 'tv1', plant: 'pl1', rug: 'rug2', lamp: 'lamp2' }, desc: n => `${n}的房間有點亂，但亂得很可愛：地上有瑜珈墊，電視旁邊疊著遊戲片，仙人掌在窗邊曬太陽。` },
  romantic: { wall: 2, items: { bed: 'bed3', desk: 'desk1', sofa: 'sofa2', plant: 'pl3', rug: 'rug1', lamp: 'lamp2', shelf: 'shelf1' }, desc: n => `${n}的房間暖暖的，氛圍燈把牆壁染成淡淡的橘色，大床上堆著好幾個抱枕，書櫃裡夾著一些寫了字的小卡片。` },
  mystic: { wall: 5, items: { bed: 'bed2', desk: 'desk1', sofa: 'sofa3', plant: 'pl3', lamp: 'lamp2', shelf: 'shelf1' }, desc: n => `${n}的房間光線很暗，只有一盞氛圍燈亮著，深色的牆壁讓人分不清白天黑夜，書櫃裡的書大多沒有標題。` },
  artsy: { wall: 4, items: { bed: 'bed1', desk: 'desk1', sofa: 'sofa1', plant: 'pl2', rug: 'rug1', lamp: 'lamp1', shelf: 'shelf1' }, desc: n => `${n}的房間有木頭的味道，桌上攤著寫到一半的稿紙，窗邊的盆栽被照顧得很好，地毯上還留著咖啡的痕跡。` }
};
export function fallbackRoom({ charId = '', personality = '', charName = '角色', day = '' } = {}) {
  const style = pickStyle(personality), def = ROOM_STYLES[style.id] || ROOM_STYLES.gentle, rng = seeded(hashStr(`${charId}|${day}|room`));
  const items = { ...def.items };
  if (rng() < 0.4) delete items.rug; // 稍微不一樣
  return sanitizeCharRoom({ name: `${charName}的房間`, wall: def.wall, placed: items, desc: def.desc(charName), at: Date.now() });
}

// 房間寫成一句話（約會、拜訪時給角色看）
export function describeRoom(room, label = '') {
  const r = sanitizeRoom(room, label === 'char' ? 'char' : 'mine');
  const names = Object.values(r.placed).map(id => itemById(id)?.name).filter(Boolean);
  return `${names.length ? names.join('、') : '還沒有家具'}（牆是${WALLS[r.wall].name}色）`;
}

// ───── 車庫 ─────
export const VEHICLES = [
  { id: 'bike', name: '腳踏車', icon: '🚲', price: 1200 },
  { id: 'scooter', name: '小綿羊機車', icon: '🛵', price: 4500 },
  { id: 'car', name: '小客車', icon: '🚗', price: 9000 },
  { id: 'convertible', name: '敞篷車', icon: '🏎️', price: 18000 }
];
export const vehicleById = id => VEHICLES.find(v => v.id === id) || null;
export function sanitizeGarage(raw) {
  const owned = [...new Set((Array.isArray(raw?.owned) ? raw.owned : []).filter(id => vehicleById(id)))];
  return { owned, current: owned.includes(raw?.current) ? raw.current : (owned[owned.length - 1] || '') };
}

// ───── 約會時給角色看的「家裡的樣子」 ─────
// state：宅家的存檔；charRooms：角色房間的存檔 { [角色 id]: ... }
export function homeFacts(state, charRooms, charId, charName) {
  const parts = [];
  const rooms = state?.rooms || {};
  const shared = sanitizeRoom(rooms.shared, 'shared'), mine = sanitizeRoom(rooms.mine || { placed: state?.placed, pos: state?.pos }, 'mine');
  parts.push(`客廳：${describeRoom(shared)}`, `對方的房間：${describeRoom(mine)}`);
  const cr = charRooms?.[charId] ? sanitizeCharRoom(charRooms[charId]) : null;
  if (cr?.desc) parts.push(`${charName}自己的房間（${cr.name || '房間'}）：${describeRoom(cr, 'char')}。${cr.desc}`);
  if (state?.built?.kids) parts.push(`家裡有一間小孩的房間：${describeRoom(sanitizeRoom(rooms.kids, 'kids'))}`);
  const g = sanitizeGarage(state?.garage), cur = vehicleById(g.current);
  if (cur) parts.push(`車庫裡停著一台${cur.name}`);
  return parts.join('；');
}
export async function homeFactsFor(db, charId, charName) {
  try { return homeFacts(await db.get('home_state'), await db.get('home_char_rooms'), charId, charName); } catch { return ''; }
}
