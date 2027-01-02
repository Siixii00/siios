import Router from '../../router.js';
import { createElement, createToast } from '../../components.js';
import { SettingsDB, CharactersDB, UsersDB } from '../../db.js';
import APIClient from '../../api.js';
import { buildAppContext } from '../../core/app-context-builder.js';
import { saveInteractionMemory } from '../../core/memory-saver.js';
import { askConfirm } from '../../core/dialogs.js';
import { GIFTS, getInventoryCounts } from '../../core/gifts.js';
import { getBalance, charge, credit, formatMoney, WalletError } from '../../core/wallet.js';
import { COLS, ROWS, ART, TEA_AT, canPlace, autoPlace, normalize, itemAt, snap, waOf, footprint, turn } from './room.js';
import {
  SLOTS, itemById, ROOMS, BOARD_ROOMS, WALLS, itemsOfRoom, sanitizeRoom, sanitizeCharRoom, buildRoomPrompt, parseRoom, fallbackRoom, describeRoom,
  sanitizeGarage, VEHICLES, vehicleById
} from './house.js';
import { relationStage, emptyRelation, SOUVENIRS, SCENES } from '../dating/dating-data.js';
import { GROCERY, sanitizePantry } from '../dating/menus.js';
import { createDiorama, webglOk } from '../../core/diorama.js';
import { roomSpec, cellAt } from './room3d.js';
import { lightFor } from '../dating/scene3d.js';
import { timeSlot } from '../dating/dating-data.js';

// 宅家：佈置房間（家具從錢包購買）、做活動恢復精力、邀請角色來家裡、每日任務。
// 房子有好幾個空間：我的房間、客廳（自己佈置）、角色的房間（角色自己佈置，存下來）、小孩的房間（要蓋）、家門外的儲藏室與車庫。
// 精力值也會被聊天讀取，精力太低時角色會適度關心你。
const STATE_KEY = 'home_state';
const CHAR_ROOMS_KEY = 'home_char_rooms';
const MAX_HISTORY = 50;
const REGEN_BASE_MS = 6 * 60000; // 每 6 分鐘自然恢復 1 點（舒適度越高越快）
const COOLDOWN_MS = 60000;
const VISIT_COOLDOWN_MS = 30 * 60000;
const GARAGE_BUILD = 2000;

const DEFAULT_PLACED = { bed: 'bed1', desk: 'desk1' };

// need：需要房間裡有這個格子的家具才能做（我的房間或客廳都算）；energy：做完後精力變化
const ACTIVITIES = [
  { id: 'a3', name: '聽音樂', icon: 'music_note', energy: 1 },
  { id: 'a6', name: '吃零食', icon: 'cookie', energy: 1 },
  { id: 'a5', name: '小睡', icon: 'bedtime', energy: 3, need: 'bed' },
  { id: 'a2', name: '打遊戲', icon: 'sports_esports', energy: -2, need: 'desk' },
  { id: 'a1', name: '看電影', icon: 'movie', energy: -1, need: 'tv' },
  { id: 'a4', name: '閱讀', icon: 'menu_book', energy: 2, need: 'shelf' },
  { id: 'a7', name: '窩沙發放空', icon: 'weekend', energy: 2, need: 'sofa' },
  { id: 'a8', name: '照顧植物', icon: 'potted_plant', energy: 1, need: 'plant' },
  { id: 'a9', name: '做瑜珈', icon: 'self_improvement', energy: 2, need: 'rug' },
  { id: 'a10', name: '泡茶', icon: 'local_cafe', energy: 1, need: 'lamp' },
  { id: 'a11', name: '茶室品茶', icon: 'emoji_food_beverage', energy: 3, wa: TEA_AT } // 和風度到 TEA_AT 才解鎖
];

const TASKS = [
  { id: 't1', name: '做 3 次活動', goal: 3, reward: 100 },
  { id: 't2', name: '邀請朋友來家裡 1 次', goal: 1, reward: 200 },
  { id: 't3', name: '把精力恢復到 60 以上', goal: 1, reward: 100 }
];

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const fmtTime = ts => { const d = new Date(ts); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const fmtLeft = ms => { const s = Math.ceil(ms / 1000); return s >= 60 ? Math.ceil(s / 60) + ' 分' : s + ' 秒'; };
const clamp = n => Math.max(0, Math.min(100, n));
const sym = (name, cls = '') => `<span class="material-symbols-outlined ${cls}" aria-hidden="true">${name}</span>`;
const TABS = [['room', '房間', 'chair'], ['act', '活動', 'sports_esports'], ['visit', '朋友', 'group'], ['task', '任務', 'task_alt']];
const VEHICLE_ICONS = { bike: 'pedal_bike', scooter: 'moped', car: 'directions_car', convertible: 'speed' };
const HISTORY_ICONS = { visit: 'home', visitroom: 'meeting_room', drive: 'directions_car' };
const face = c => c.avatar ? `<img class="v-face" src="${esc(c.avatar)}" alt="">` : `<span class="v-face" data-no-i18n>${esc([...(c.name || '')][0] || '')}</span>`;

async function loadState() {
  const saved = (await SettingsDB.get(STATE_KEY)) || {};
  const rooms = saved.rooms || {};
  const s = {
    energy: typeof saved.energy === 'number' ? clamp(saved.energy) : 50,
    energyTs: saved.energyTs || Date.now(),
    activities: Array.isArray(saved.activities) ? saved.activities : [],
    owned: Array.isArray(saved.owned) ? saved.owned : [],
    cooldowns: saved.cooldowns || {},
    visits: saved.visits || {},
    tasks: saved.tasks && saved.tasks.date === today() ? saved.tasks : { date: today(), progress: {}, claimed: {} },
    // 舊存檔只有一個房間（placed / pos），現在是「我的房間」
    rooms: {
      mine: sanitizeRoom(rooms.mine || { placed: { ...DEFAULT_PLACED, ...(saved.placed || {}) }, pos: saved.pos }, 'mine'),
      shared: sanitizeRoom(rooms.shared, 'shared'),
      kids: sanitizeRoom(rooms.kids, 'kids')
    },
    built: { garage: !!saved.built?.garage, kids: !!saved.built?.kids },
    garage: sanitizeGarage(saved.garage)
  };
  for (const slot of Object.keys(DEFAULT_PLACED)) if (!s.rooms.mine.placed[slot]) s.rooms.mine.placed[slot] = DEFAULT_PLACED[slot]; // 床和書桌一定要有
  s.rooms.mine.pos = normalize(s.rooms.mine.placed, s.rooms.mine.pos);
  s.placed = s.rooms.mine.placed; s.pos = s.rooms.mine.pos; // 舊欄位保留（我的房間）
  return s;
}

const placedAll = s => [...Object.values(s.rooms.mine.placed), ...Object.values(s.rooms.shared.placed)]; // 舒適度與和風度算「我的房間＋客廳」
const comfortOf = s => placedAll(s).reduce((sum, id) => sum + (itemById(id)?.comfort || 0), 0);
const waTotal = s => Math.min(100, waOf(s.rooms.mine.placed) + waOf(s.rooms.shared.placed));
const regenMs = s => REGEN_BASE_MS / (1 + comfortOf(s) / 20);

// 離開期間自然恢復精力
function applyRegen(s) {
  const ms = regenMs(s), gain = Math.floor((Date.now() - s.energyTs) / ms);
  if (gain > 0) { s.energy = clamp(s.energy + gain); s.energyTs += gain * ms; }
  if (s.energy >= 100) s.energyTs = Date.now();
}

async function renderHome() {
  const container = createElement('div', 'app-container home-app');
  let alive = true;
  let tab = 'room';
  let room = 'mine'; // 房間分頁裡現在看哪一個空間：mine / shared / char / kids / out
  let outPlace = 'storage'; // 家門外：storage / garage
  let charSel = '';
  let sheet = null;
  let busy = false;
  let sel = null; // 房間裡目前選取的家具（格子 id）
  let drag = null;
  let lastDrag = 0;
  let outside = { pantry: {}, souvenirs: [], gifts: {} };
  let balance = await getBalance();
  const s = await loadState();
  let charRooms = {};
  applyRegen(s);
  if (s.energy < 60) s.tasks.lowSeen = true; // 「恢復到 60 以上」要先低於 60 才算
  const save = () => SettingsDB.set(STATE_KEY, s);
  const saveCharRooms = () => SettingsDB.set(CHAR_ROOMS_KEY, charRooms);
  await save();
  const cur = () => s.rooms[room] || s.rooms.mine; // 正在佈置的房間（角色的房間不能手動佈置）
  const has = slot => !!(s.rooms.mine.placed[slot] || s.rooms.shared.placed[slot]);
  const available = a => (!a.need || has(a.need)) && (!a.wa || waTotal(s) >= a.wa);
  const bump = (taskId, n = 1) => { s.tasks.progress[taskId] = (s.tasks.progress[taskId] || 0) + n; };

  function status() {
    const c = comfortOf(s), wa = waTotal(s);
    return `<section class="h-status"><div class="energy-bar">${sym('bolt')}<span class="energy-label">精力值</span><div class="energy-track"><div class="energy-fill" style="width:${s.energy}%"></div></div><span class="energy-value">${s.energy}%</span></div>
      <div class="h-chips"><span class="h-chip">舒適度 ${c}</span><span class="h-chip">和風度 ${wa}</span><small>${wa >= TEA_AT ? '茶室已解鎖' : '再 +' + (TEA_AT - wa) + ' 解鎖茶室'}</small></div>
      <div class="status-msg">${s.energy > 70 ? '精神飽滿！' : s.energy > 30 ? '還行，繼續宅吧～' : '該休息了...'}　·　每 ${Math.round(regenMs(s) / 60000 * 10) / 10} 分鐘恢復 1 點</div></section>`;
  }

  // 素材表上 (c, r) 開始、w×h 塊的圖塊；每塊分開畫，避免素材的 1px 間隙出現在家具中間
  const tiles = (c, r, w, h) => Array.from({ length: w * h }, (_, i) => `<i class="tl" style="--c:${c + i % w};--r:${r + Math.floor(i / w)}"></i>`).join('');
  const piece = (c, r, w, h, style, cls = '', attrs = '') => `<div class="furn ${cls}" ${attrs} style="--w:${w};${style}">${tiles(c, r, w, h)}</div>`;
  const cellOf = (fl, e) => {
    if (fl.hasAttribute('data-room3d')) {
      const p = dio?.pick(e.clientX, e.clientY), r = cur(), at = p?.key && r.pos[p.key], a = at && ART[r.placed[p.key]];
      if (a && !a.flat) {
        const f = footprint(r.placed[p.key], at.dir);
        return [Math.max(at.x, Math.min(at.x + f.w - 1, Math.floor(p.hit.x))), Math.max(at.y, Math.min(at.y + f.h - 1, Math.floor(p.hit.z)))];
      }
      return (p?.floor && cellAt(p.floor.x, p.floor.z)) || null;
    }
    const r = fl.getBoundingClientRect(), t = r.width / COLS; return [Math.floor((e.clientX - r.left) / t), Math.floor((e.clientY - r.top) / t)];
  };

  // 把立體房間放進剛畫好的頁面。畫布整個 App 只建一次
  function mount3d() {
    const host = container.querySelector('[data-room3d]');
    if (!host || !use3d) return;
    const place = (tries = 60) => {
      if (!alive || !host.isConnected) { if (alive && tries) requestAnimationFrame(() => place(tries - 1)); return; } // 第一次畫的時候頁面還沒接上
      const { r, editable } = board, w = host.clientWidth, spec = roomSpec(r, WALLS[r.wall]?.hex || WALLS[0].hex);
      host.appendChild(dio.canvas);
      // 室內開著燈：晚上也看得清楚，只有色調和檯燈跟著時段
      const day = lightFor(timeSlot().id);
      dio.show({ parts: spec.shell, items: spec.items }, { ...day, hemi: Math.max(day.hemi, 1.7), sun: Math.max(day.sun, 1.15), sunColor: day.lamps ? '#ffe2bd' : day.sunColor });
      dio.frame({ target: [COLS / 2, 0.5, ROWS / 2 - 0.3], tilt: 43, dist: 22, fitW: COLS + 0.45, fitH: 6.3, area: 6 }, w, host.clientHeight);
      if (editable && sel && r.placed[sel]) { const f = footprint(r.placed[sel], r.pos[sel]?.dir); dio.select(sel, f.w, f.h); }
      dio.render();
    };
    if (dio) return place();
    dioLoading ||= createDiorama().then(d => { if (alive) dio = d; else d.dispose(); }).catch(e => { console.warn('[stay] 立體房間開不起來，改用平面圖', e); use3d = false; });
    dioLoading.then(() => { if (!alive) return; if (use3d) place(); else draw(); });
  }

  function moveTo(slot, x, y) {
    const r = cur(), p = snap(r.placed[slot], x, y, r.pos[slot]?.dir);
    if (!canPlace(r.placed, r.pos, slot, p.x, p.y)) return false;
    r.pos[slot] = { ...r.pos[slot], ...p };
    return true;
  }

  // 一個房間的畫面。editable：可以點、拖曳（角色的房間只能看）
  let board = null; // 現在畫面上是哪一間房
  let dio = null, dioLoading = null, use3d = webglOk();
  function boardHtml(r, editable) {
    board = { r, editable };
    if (use3d) return `<div class="r-board r-3d sx-keep${editable && sel ? ' sel' : ''}" data-room3d ${editable ? 'data-act="floor"' : ''}></div>`;
    const furniture = Object.keys(r.placed).map(slot => {
      const a = ART[r.placed[slot]], p = r.pos[slot], f = footprint(r.placed[slot], p.dir);
      // 平面版的圖塊是正面圖：轉 90／270 度把整排立起來，轉 180 度左右翻
      const spin = !p.dir ? '' : p.dir === 2 ? ';scale:-1 1' : `;rotate:${p.dir === 1 ? 90 : -90}deg`;
      return piece(a.tile[0], a.tile[1], a.w, a.h, `--x:${p.x + (f.w - a.w) / 2};--y:${p.y + (f.h - a.h) / 2};z-index:${a.flat ? 1 : 1 + p.y + f.h}${spin}`, `${a.flat ? 'flat' : ''} ${editable && sel === slot ? 'on' : ''}`, `data-slot="${slot}"`);
    }).join('');
    return `<div class="r-board sx-keep"><div class="r-wall" style="--wall:${WALLS[r.wall]?.hex || WALLS[0].hex}">${piece(20, 12, 2, 1, '--x:1.5;--y:.4', 'deco')}${piece(19, 12, 1, 1, '--x:5;--y:.4', 'deco')}</div><div class="r-floor ${editable && sel ? 'sel' : ''}" ${editable ? 'data-act="floor"' : ''}>${furniture}</div></div>`;
  }

  function roomTabs() {
    const c = chars.find(x => x.id === charSel);
    return `<nav class="h-rooms">${[['mine', '我的房間'], ['shared', '客廳'], ['char', c ? `${esc(c.name)}的房間` : '角色的房間'], ['kids', '小孩的房間'], ['out', '家門外']]
      .map(([k, l]) => `<button data-act="room" data-id="${k}" class="${room === k ? 'on' : ''}">${l}</button>`).join('')}</nav>`;
  }

  function editableRoomHtml() {
    const def = ROOMS.find(r => r.id === room), r = cur();
    if (def.build && !s.built[room]) {
      return `<div class="h-build"><h3>${def.name}</h3><p>還沒有蓋這間房。蓋好之後可以自己佈置。</p><button class="h-btn" data-act="build" data-id="${room}">蓋一間（${formatMoney(def.build)}）</button></div>`;
    }
    const musthave = room === 'mine' ? Object.keys(DEFAULT_PLACED) : [];
    const bar = sel
      ? `<div class="r-bar"><b>${itemById(r.placed[sel]).name}</b><button class="h-btn" data-act="slot" data-id="${sel}">更換</button><button class="h-btn ghost" data-act="turn">轉向</button>${musthave.includes(sel) ? '' : '<button class="h-btn ghost" data-act="remove">收起</button>'}<button class="h-btn ghost" data-act="unsel">完成</button></div>`
      : '<div class="r-bar"><span class="r-pill">佈置中 · 點家具</span></div>';
    const wallBar = `<div class="r-walls"><small>牆色</small>${WALLS.map((w, i) => `<button class="r-wallbtn ${r.wall === i ? 'on' : ''}" data-act="wall" data-id="${i}" style="background:${w.hex}" aria-label="${w.name}"></button>`).join('')}</div>`;
    const shop = itemsOfRoom(room).filter(i => r.placed[i.slot] !== i.id).sort((a, b) => a.price - b.price).map(it => {
      const a = ART[it.id], owned = it.price === 0 || s.owned.includes(it.id);
      return `<button class="shop-card" data-act="place" data-id="${it.id}"><span class="shop-spr sx-keep" style="--w:${a.w}">${tiles(a.tile[0], a.tile[1], a.w, a.h)}</span><span class="shop-name">${it.name}</span><small>舒適 ${it.comfort}</small><b>${owned ? '放置' : formatMoney(it.price)}</b></button>`;
    }).join('');
    const note = { mine: '自己的房間。', shared: '你們共用的客廳：家具會算進舒適度與和風度，邀請朋友來的時候，大家會在這裡。', kids: '小孩的房間，可以放床、地毯、燈、植物和書櫃。' }[room];
    return `${boardHtml(r, true)}${bar}${wallBar}
      <h3 class="shop-title">家具商店</h3><div class="shop-strip">${shop}</div>
      <p class="hint">${note}點家具選取，再拖曳或點空格移動；同一件家具同一時間只能放在一個房間。家具越好，舒適度越高、精力恢復越快，也能解鎖更多活動。</p>`;
  }

  function charRoomHtml() {
    if (!chars.length) return '<div class="empty-history">還沒有角色。</div>';
    const c = chars.find(x => x.id === charSel) || chars[0], r = charRooms[c.id];
    const picker = chars.length > 1 ? `<select class="h-select" data-act="charsel">${chars.map(x => `<option value="${esc(x.id)}"${x.id === c.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : '';
    if (!r) return `${picker}<div class="h-build"><h3>${esc(c.name)}的房間</h3><p>${esc(c.name)}的房間還是空的。請${esc(c.name)}依自己的個性與品味佈置，佈置好的樣子會存下來。</p><button class="h-btn" data-act="genroom">請${esc(c.name)}佈置</button></div>`;
    return `${picker}${boardHtml(r, false)}<div class="h-roomdesc"><b>${esc(r.name || c.name + '的房間')}</b><p>${esc(r.desc)}</p><small>${esc(describeRoom(r, 'char'))}</small></div>
      <div class="r-bar"><button class="h-btn" data-act="visitroom">去${esc(c.name)}的房間坐坐</button><button class="h-btn ghost" data-act="genroom">重新佈置</button></div>
      <p class="hint">這間房是${esc(c.name)}自己佈置的，不能手動更動；重新佈置會讓${esc(c.name)}換一個樣子。約會、拜訪時，角色記得自己的房間長什麼樣子。</p>`;
  }

  function outsideHtml() {
    const chips = `<div class="h-subtabs">${[['storage', '儲藏室'], ['garage', '車庫']].map(([k, l]) => `<button data-act="out" data-id="${k}" class="${outPlace === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    if (outPlace === 'storage') {
      const pan = Object.entries(outside.pantry).map(([id, n]) => `<span class="h-chip">${GROCERY.find(g => g.id === id)?.icon || ''} ${esc(GROCERY.find(g => g.id === id)?.name || id)} ×${n}</span>`).join('');
      const gifts = GIFTS.filter(g => outside.gifts[g.id] > 0).map(g => `<span class="h-chip">${g.icon} ${esc(g.name)} ×${outside.gifts[g.id]}</span>`).join('');
      const sv = outside.souvenirs.map(x => `<span class="h-chip" title="${esc(SCENES.find(sc => sc.id === x.sceneId)?.name || '')}">${SOUVENIRS[x.sceneId]?.icon || '🎁'} ${esc(SOUVENIRS[x.sceneId]?.name || '')}<small>（${esc(x.charName)}）</small></span>`).join('');
      return `${chips}<div class="h-store"><h3>食材</h3><div class="h-chips">${pan || '<small>空的。到約會的超市買食材，就會放在這裡。</small>'}</div>
        <h3>禮物</h3><div class="h-chips">${gifts || '<small>沒有。到禮物商店買，可以送給朋友。</small>'}</div>
        <h3>約會的紀念品</h3><div class="h-chips">${sv || '<small>還沒有。在約會的地方做滿 3 件不同的事，就能帶走紀念品。</small>'}</div></div>`;
    }
    if (!s.built.garage) return `${chips}<div class="h-build"><h3>車庫</h3><p>家門外還沒有車庫。蓋好之後可以買車，開車載朋友去兜風。</p><button class="h-btn" data-act="build" data-id="garage">蓋車庫（${formatMoney(GARAGE_BUILD)}）</button></div>`;
    const rows = VEHICLES.map(v => {
      const owned = s.garage.owned.includes(v.id), on = s.garage.current === v.id;
      return `<div class="visit-row">${sym(VEHICLE_ICONS[v.id] || 'directions_car', 'v-icon')}<span class="v-name">${v.name}<small>${owned ? (on ? '現在開的這台' : '已經買了') : formatMoney(v.price)}</small></span>${owned ? (on ? '<small>使用中</small>' : `<button class="h-btn ghost" data-act="curveh" data-id="${v.id}">開這台</button>`) : `<button class="h-btn" data-act="buyveh" data-id="${v.id}">購買</button>`}</div>`;
    }).join('');
    const veh = vehicleById(s.garage.current);
    const drive = veh ? chars.map(c => {
      const left = (s.visits['drive:' + c.id] || 0) + VISIT_COOLDOWN_MS - Date.now();
      return `<div class="visit-row"><span class="v-name">開${veh.name}載${esc(c.name)}去兜風</span>${left > 0 ? `<small>${fmtLeft(left)}後可再去</small>` : `<button class="h-btn" data-act="drive" data-id="${c.id}">出發</button>`}</div>`;
    }).join('') : '<p class="hint">先買一台車，就能載朋友去兜風。</p>';
    return `${chips}<h3 class="shop-title">車庫</h3>${rows}<h3 class="shop-title">兜風</h3>${drive}`;
  }

  function roomHtml() {
    const body = room === 'char' ? charRoomHtml() : room === 'out' ? outsideHtml() : editableRoomHtml();
    return `${roomTabs()}${body}`;
  }

  function activitiesHtml() {
    return `<div class="activity-grid">${ACTIVITIES.map(a => {
      const ok = available(a), left = (s.cooldowns[a.id] || 0) + COOLDOWN_MS - Date.now();
      const need = a.need && !has(a.need) ? '需要' + SLOTS.find(x => x.id === a.need).name : '需要和風度 ' + a.wa;
      return `<button class="activity-btn ${ok ? '' : 'locked'}" data-act="do" data-id="${a.id}" ${ok && left <= 0 ? '' : 'disabled'}>${sym(a.icon, 'activity-icon')}<span class="activity-text"><span class="activity-name">${a.name}</span>${!ok ? `<small>${need}</small>` : left > 0 ? `<small>${fmtLeft(left)}後可再做</small>` : ''}</span>${ok ? `<b class="activity-gain ${a.energy < 0 ? 'down' : ''}">${a.energy > 0 ? '+' : ''}${a.energy}</b>` : sym('lock', 'activity-lock')}</button>`;
    }).join('')}</div>
    <div class="home-history"><h3>最近活動</h3>${s.activities.slice(-6).reverse().map(h => {
      const act = ACTIVITIES.find(x => x.id === h.id); // 角色寫的內容不要拿去翻譯
      return `<div class="history-row">${sym(act?.icon || HISTORY_ICONS[h.id] || 'home')}<span${act ? '' : ' data-no-i18n'}>${esc(h.text || act?.name || '')}</span><small>${fmtTime(h.time)}</small></div>`;
    }).join('') || '<div class="empty-history">還沒有活動紀錄</div>'}</div>`;
  }

  function visitsHtml(list) {
    if (!list.length) return '<div class="empty-history">還沒有角色可以邀請。</div>';
    return list.map(c => {
      const left = (s.visits[c.id] || 0) + VISIT_COOLDOWN_MS - Date.now();
      return `<div class="visit-row">${face(c)}<span class="v-name">${esc(c.name)}</span>${left > 0 ? `<small>${fmtLeft(left)}後可再邀請</small>` : `<button class="h-btn" data-act="invite" data-id="${c.id}">邀請來家裡</button>`}</div>`;
    }).join('') + '<p class="hint">朋友會依你的客廳佈置與精力和你一起度過時光，並記住這次相處。</p>';
  }

  function tasksHtml() {
    return TASKS.map(t => {
      const p = Math.min(t.goal, s.tasks.progress[t.id] || 0), done = p >= t.goal, claimed = s.tasks.claimed[t.id];
      return `<div class="visit-row"><span class="v-name">${t.name}<small>${p}/${t.goal} · 獎勵 ${formatMoney(t.reward)}</small><i class="task-bar"><i style="width:${p / t.goal * 100}%"></i></i></span>${claimed ? '<small>已領取</small>' : `<button class="h-btn" data-act="claim" data-id="${t.id}" ${done ? '' : 'disabled'}>領取</button>`}</div>`;
    }).join('') + '<p class="hint">任務每天重置，獎勵直接進「支付」錢包。</p>';
  }

  function sheetHtml() {
    if (!sheet) return '';
    if (sheet.type === 'story') return storyHtml();
    const sl = SLOTS.find(x => x.id === sheet.slot), r = cur();
    const rows = sl.items.map(it => {
      const owned = it.price === 0 || s.owned.includes(it.id), on = r.placed[sl.id] === it.id;
      const a = ART[it.id];
      return `<button class="shop-row" data-act="place" data-id="${it.id}" ${on ? 'disabled' : ''}><i class="spr-box"><span class="shop-spr sx-keep" style="--w:${a.w}">${tiles(a.tile[0], a.tile[1], a.w, a.h)}</span></i><span class="shop-info">${it.name}<small>舒適度 +${it.comfort}</small></span><b>${on ? '使用中' : owned ? '放置' : formatMoney(it.price)}</b></button>`;
    }).join('');
    const clear = !(room === 'mine' && Object.keys(DEFAULT_PLACED).includes(sl.id)) && r.placed[sl.id] ? '<button class="shop-row" data-act="remove"><span>移除這件家具</span><b></b></button>' : '';
    return `<div class="h-sheet-bg" data-act="closesheet"><div class="h-sheet"><h3>${sl.name}</h3>${rows}${clear}<button class="h-wide" data-act="closesheet">關閉</button></div></div>`;
  }

  let chars = [];
  let shown = ''; // 目前畫面用的 HTML
  const view = () => `
      <header class="ios-header"><button class="ios-back-btn" data-act="back"><i class="fas fa-chevron-left"></i> 返回</button><h1 class="menu-title">Stay</h1><span class="h-wallet">${formatMoney(balance)}</span></header>
      <div class="page">${status()}
        ${tab === 'room' ? roomHtml() : tab === 'act' ? activitiesHtml() : tab === 'visit' ? visitsHtml(chars) : tasksHtml()}
      </div>
      <nav class="h-nav">${TABS.map(([k, l, icon]) => `<button data-act="tab" data-tab="${k}" class="${tab === k ? 'on' : ''}">${sym(icon)}<span>${l}</span>${k === 'task' && TASKS.some(t => (s.tasks.progress[t.id] || 0) >= t.goal && !s.tasks.claimed[t.id]) ? '<i class="h-dot"></i>' : ''}</button>`).join('')}</nav>${sheetHtml()}`;

  // 整頁重畫會讓捲動位置歸零，所以先記下來再放回去
  function draw() {
    const at = ['.page', '.shop-strip', '.h-rooms', '.h-subtabs', '.h-sheet'].map(q => { const el = container.querySelector(q); return el && [q, el.scrollTop, el.scrollLeft]; }).filter(Boolean);
    container.innerHTML = shown = view();
    mount3d();
    for (const [q, top, left] of at) { const el = container.querySelector(q); if (el) { el.scrollTop = top; el.scrollLeft = left; } }
  }

  async function run(fn) {
    if (busy) return;
    busy = true;
    try { await fn(); applyRegen(s); if (s.energy < 60) s.tasks.lowSeen = true; else if (s.tasks.lowSeen) s.tasks.progress.t3 = 1; await save(); }
    catch (e) { createToast(e instanceof WalletError ? e.message : (e.message || '操作失敗'), 'error'); }
    finally { busy = false; balance = await getBalance(); if (alive) draw(); }
  }

  // 家門外的儲藏室：食材（約會的超市買的）、禮物、約會帶回來的紀念品
  async function loadOutside() {
    const rels = (await SettingsDB.get('dating_relations')) || {};
    outside = {
      pantry: sanitizePantry(await SettingsDB.get('dating_pantry')),
      gifts: await getInventoryCounts().catch(() => ({})),
      souvenirs: chars.flatMap(c => (rels[c.id]?.souvenirs || []).filter(id => SOUVENIRS[id]).map(sceneId => ({ sceneId, charName: c.name })))
    };
  }

  // 請模型用角色的身分，依個性與品味佈置自己的房間（沒有 AI 就依個性）；佈置好的樣子存下來
  async function genRoom(charId) {
    const c = chars.find(x => x.id === charId);
    const settings = await APIClient.getSettings();
    const user = (await UsersDB.getAll())[0], userName = user?.name || '';
    const rels = (await SettingsDB.get('dating_relations')) || {};
    const rel = { ...emptyRelation(), ...(rels[charId] || {}) };
    let result = null;
    if (settings.api_url && settings.api_key) {
      createToast(c.name + ' 正在佈置自己的房間…');
      try {
        const ctx = await buildAppContext({ characterId: charId });
        const raw = await APIClient.complete([{ role: 'system', content: [ctx.systemPrompt, buildRoomPrompt({ charName: c.name, userName, personality: c.personality, stage: relationStage(rel), dates: rel.dates })].filter(Boolean).join('\n\n') }, { role: 'user', content: '請佈置吧。' }], { temperature: 0.9, maxTokens: 800 });
        result = parseRoom(raw);
      } catch (e) { console.warn('[Stay] 角色佈置房間失敗，改用依個性的備用：', e); }
    }
    charRooms[charId] = result || fallbackRoom({ charId, personality: c.personality, charName: c.name, day: today() });
    await saveCharRooms();
    const r = charRooms[charId];
    saveInteractionMemory({ characterId: charId, userId: user?.id || '', sourceApp: 'home', sourceType: 'interaction', sourceSubtype: 'social', content: `${c.name}佈置了自己的房間：${describeRoom(r, 'char')}。${r.desc}`, importance: 0.4 });
    createToast(c.name + ' 的房間佈置好了', 'success');
  }

  // 去角色的房間坐坐：有 AI 就請角色用第一人稱描寫，沒有就用房間的描述
  async function visitRoom(charId) {
    const c = chars.find(x => x.id === charId), r = charRooms[charId];
    if (!r) throw new Error('請先請 ' + c.name + ' 佈置房間');
    const settings = await APIClient.getSettings();
    const user = (await UsersDB.getAll())[0], userName = user?.name || '你';
    let text = `${r.desc}\n（${c.name}泡了杯茶給你，你們在房間裡慢慢聊了一會兒。）`;
    if (settings.api_url && settings.api_key) {
      createToast('去 ' + c.name + ' 的房間…');
      const ctx = await buildAppContext({ characterId: charId });
      const system = (ctx.systemPrompt || '') + `\n\n【場景】${userName} 來到你的房間做客。你的房間是這樣的：${describeRoom(r, 'char')}。${r.desc} ${userName} 目前的精力是 ${s.energy}%${s.energy <= 30 ? '（看起來很累）' : ''}。你就是這個角色本人，用第一人稱描寫這次相處的經過與兩人的互動（3~5 句，可以用（）描寫動作），使用繁體中文，不要提到自己是 AI。`;
      text = await APIClient.complete([{ role: 'system', content: system }, { role: 'user', content: '請開始這次相處。' }], { temperature: 0.9, maxTokens: 400 });
    }
    s.energy = clamp(s.energy + 2);
    s.activities.push({ id: 'visitroom', icon: '🚪', text: `去 ${c.name} 的房間：${text.replace(/\s+/g, ' ').slice(0, 60)}`, time: Date.now() });
    s.activities = s.activities.slice(-MAX_HISTORY);
    saveInteractionMemory({ characterId: charId, userId: user?.id || '', sourceApp: 'home', sourceType: 'interaction', sourceSubtype: 'social', content: `${userName}來到我的房間做客（${describeRoom(r, 'char')}）。${text.replace(/\s+/g, ' ').slice(0, 200)}`, importance: 0.5 });
    sheet = { type: 'story', name: c.name + ' 的房間', text };
  }

  async function drive(charId) {
    const settings = await APIClient.getSettings();
    if (!settings.api_url || !settings.api_key) throw new Error('請先到設定填寫 API');
    const c = chars.find(x => x.id === charId), v = vehicleById(s.garage.current);
    const user = (await UsersDB.getAll())[0], userName = user?.name || '你';
    createToast('開著' + v.name + '載 ' + c.name + ' 出發…');
    const ctx = await buildAppContext({ characterId: charId });
    const system = (ctx.systemPrompt || '') + `\n\n【場景】${userName} 開著${v.name}載你去兜風。${userName} 目前的精力是 ${s.energy}%。你就是這個角色本人，用第一人稱描寫這趟兜風的經過、沿路的風景與兩人的互動（3~5 句，可以用（）描寫動作），使用繁體中文，不要提到自己是 AI。`;
    const text = await APIClient.complete([{ role: 'system', content: system }, { role: 'user', content: '請開始這趟兜風。' }], { temperature: 0.9, maxTokens: 400 });
    s.visits['drive:' + charId] = Date.now();
    s.energy = clamp(s.energy + 2);
    s.activities.push({ id: 'drive', icon: v.icon, text: `載 ${c.name} 去兜風：${text.replace(/\s+/g, ' ').slice(0, 60)}`, time: Date.now() });
    s.activities = s.activities.slice(-MAX_HISTORY);
    saveInteractionMemory({ characterId: charId, userId: user?.id || '', sourceApp: 'home', sourceType: 'interaction', sourceSubtype: 'social', content: `${userName}開著${v.name}載我去兜風。${text.replace(/\s+/g, ' ').slice(0, 200)}`, importance: 0.5 });
    sheet = { type: 'story', name: '兜風・' + c.name, text };
  }

  async function invite(charId) {
    const settings = await APIClient.getSettings();
    if (!settings.api_url || !settings.api_key) throw new Error('請先到設定填寫 API');
    const c = chars.find(x => x.id === charId);
    const user = (await UsersDB.getAll())[0];
    const userName = user?.name || '你';
    createToast('邀請 ' + c.name + ' 中…');
    const decor = describeRoom(s.rooms.shared);
    const ctx = await buildAppContext({ characterId: charId });
    const system = (ctx.systemPrompt || '') + `\n\n【場景】${userName} 邀請你來他的家裡玩，你們在客廳。客廳裡有：${decor}。${userName} 目前的精力是 ${s.energy}%${s.energy <= 30 ? '（看起來很累）' : ''}。你就是這個角色本人，用第一人稱描寫你這次拜訪的經過與兩人的互動（3~5 句，可以用（）描寫動作），使用繁體中文，不要提到自己是 AI。`;
    const text = await APIClient.complete([{ role: 'system', content: system }, { role: 'user', content: '請開始這次拜訪。' }], { temperature: 0.9, maxTokens: 400 });
    s.visits[charId] = Date.now();
    s.energy = clamp(s.energy + 2);
    bump('t2');
    s.activities.push({ id: 'visit', icon: '🏠', text: c.name + ' 來家裡：' + text.replace(/\s+/g, ' ').slice(0, 60), time: Date.now() });
    s.activities = s.activities.slice(-MAX_HISTORY);
    saveInteractionMemory({ characterId: charId, userId: user?.id || '', sourceApp: 'home', sourceType: 'interaction', sourceSubtype: 'social', content: `我去了${userName}的家（客廳裡有${decor}）。${text.replace(/\s+/g, ' ').slice(0, 200)}`, importance: 0.5 });
    sheet = { type: 'story', name: c.name, text };
  }

  async function onClick(e) {
    const el = e.target.closest('[data-act]');
    if (!el || el.tagName === 'SELECT') return;
    if (el.dataset.act === 'closesheet' && el.classList.contains('h-sheet-bg') && e.target !== el) return;
    const { act, id } = el.dataset;
    if (act === 'back') return Router.back();
    if (act === 'tab') { tab = el.dataset.tab; draw(); container.querySelector('.page').scrollTop = 0; return; }
    if (act === 'room') { room = id; sel = null; if (room === 'out') await loadOutside(); draw(); const strip = container.querySelector('.shop-strip'); if (strip) strip.scrollLeft = 0; return; }
    if (act === 'out') { outPlace = id; if (id === 'storage') await loadOutside(); return draw(); }
    if (act === 'closesheet') { sheet = null; return draw(); }
    if (act === 'slot') { sheet = { slot: id }; return draw(); }
    if (act === 'unsel') { sel = null; return draw(); }
    if (act === 'turn') return run(async () => { const r = cur(); if (r.pos[sel]) r.pos[sel] = turn(r.placed, r.pos, sel); });
    if (act === 'wall') return run(async () => { cur().wall = Number(id); });
    if (act === 'build') return run(async () => {
      const cost = id === 'garage' ? GARAGE_BUILD : ROOMS.find(r => r.id === id).build;
      await charge(cost, '宅家：蓋' + (id === 'garage' ? '車庫' : '小孩的房間'), { category: 'home' });
      s.built[id] = true;
      createToast('蓋好了', 'success');
    });
    if (act === 'buyveh') return run(async () => {
      const v = vehicleById(id);
      if (!v || s.garage.owned.includes(id)) return;
      await charge(v.price, '宅家：買' + v.name, { category: 'home' });
      s.garage = sanitizeGarage({ owned: [...s.garage.owned, id], current: id });
      createToast('買了 ' + v.icon + v.name, 'success');
    });
    if (act === 'curveh') return run(async () => { s.garage = sanitizeGarage({ ...s.garage, current: id }); });
    if (act === 'drive') return run(() => drive(id));
    if (act === 'genroom') return run(async () => {
      const c = chars.find(x => x.id === (charSel || chars[0]?.id));
      if (charRooms[c.id] && !(await askConfirm(`要請 ${c.name} 重新佈置房間嗎？\n現在的樣子會被換掉。`, { title: '重新佈置', confirmLabel: '重新佈置' }))) return;
      await genRoom(c.id);
    });
    if (act === 'visitroom') return run(() => visitRoom(charSel || chars[0]?.id));
    if (act === 'floor') {
      if (Date.now() - lastDrag < 300) return; // 剛拖曳完，後面接著來的 click 不算
      const r = cur(), cell = cellOf(el, e);
      if (!cell) return;
      const [cx, cy] = cell, hit = itemAt(r.placed, r.pos, cx, cy);
      if (hit && !ART[r.placed[hit]].flat) sel = hit === sel ? null : hit;
      else if (sel && moveTo(sel, cx, cy)) return run(async () => {});
      else sel = hit === sel ? null : hit;
      return draw();
    }
    if (act === 'place') return run(async () => {
      const it = itemById(id), r = cur();
      if (!it || !itemsOfRoom(room).some(i => i.id === id)) return;
      if (it.price > 0 && !s.owned.includes(id)) { await charge(it.price, '宅家家具：' + it.name, { category: 'home' }); s.owned.push(id); }
      for (const rid of BOARD_ROOMS) { // 一件家具同一時間只放在一個房間
        const o = s.rooms[rid];
        if (rid !== room && o.placed[it.slot] === id) { delete o.placed[it.slot]; delete o.pos[it.slot]; }
      }
      const old = r.pos[it.slot];
      r.placed[it.slot] = id;
      r.pos[it.slot] = old && canPlace(r.placed, r.pos, it.slot, old.x, old.y) ? old : autoPlace(r.placed, r.pos, it.slot);
      sel = it.slot;
      createToast('已放置 ' + it.icon + it.name, 'success');
      sheet = null;
    });
    if (act === 'remove') return run(async () => { const r = cur(), slot = sheet?.slot || sel; delete r.placed[slot]; delete r.pos[slot]; sel = null; sheet = null; });
    if (act === 'do') return run(async () => {
      const a = ACTIVITIES.find(x => x.id === id);
      if (!available(a) || (s.cooldowns[id] || 0) + COOLDOWN_MS > Date.now()) return;
      applyRegen(s);
      s.energy = clamp(s.energy + a.energy);
      s.energyTs = Date.now();
      s.cooldowns[id] = Date.now();
      s.activities.push({ id, text: a.name, time: Date.now() });
      s.activities = s.activities.slice(-MAX_HISTORY);
      bump('t1');
    });
    if (act === 'invite') return run(() => invite(id));
    if (act === 'claim') return run(async () => {
      const t = TASKS.find(x => x.id === id);
      if (s.tasks.claimed[id] || (s.tasks.progress[id] || 0) < t.goal) return;
      await credit(t.reward, '宅家任務：' + t.name, { category: 'home' });
      s.tasks.claimed[id] = true;
      createToast('領取 ' + formatMoney(t.reward), 'success');
    });
  }

  function storyHtml() {
    return `<div class="h-sheet-bg" data-act="closesheet"><div class="h-sheet"><h3>🏠 ${esc(sheet.name)}</h3><p class="story">${esc(sheet.text)}</p><button class="h-wide" data-act="closesheet">關閉</button></div></div>`;
  }

  chars = await CharactersDB.getAll();
  charSel = chars[0]?.id || '';
  const savedRooms = (await SettingsDB.get(CHAR_ROOMS_KEY)) || {};
  charRooms = Object.fromEntries(Object.entries(savedRooms).filter(([id, r]) => chars.some(c => c.id === id) && r?.placed).map(([id, r]) => [id, sanitizeCharRoom(r)]));
  container.addEventListener('click', onClick);
  container.addEventListener('change', e => { if (e.target.matches('[data-act="charsel"]')) { charSel = e.target.value; draw(); } });
  // 拖曳：先點選家具，再按住它移動（沒選取時不攔截，頁面照常能捲動）
  container.addEventListener('pointerdown', e => {
    const fl = e.target.closest('.r-floor, [data-room3d]');
    if (!fl || !sel || busy || room === 'char' || room === 'out') return;
    const r = cur(), cell = cellOf(fl, e);
    if (!cell || itemAt(r.placed, r.pos, ...cell) !== sel) return;
    const from = fl.hasAttribute('data-room3d') ? dio.pick(e.clientX, e.clientY).floor : null;
    drag = { fl, id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, from };
    fl.setPointerCapture(e.pointerId);
  });
  container.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    if (drag.from) {
      const to = dio.pick(e.clientX, e.clientY).floor;
      if (to) { drag.by = [to.x - drag.from.x, to.z - drag.from.z]; dio.move(sel, ...drag.by); }
    } else drag.fl.querySelector('.furn.on').style.translate = `${dx}px ${dy}px`; // 用 translate：家具轉過時拖曳方向才不會跟著轉
  });
  container.addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.moved) return;
    lastDrag = Date.now();
    const p = cur().pos[sel];
    const t = d.from ? 0 : d.fl.getBoundingClientRect().width / COLS;
    const [mx, my] = d.from ? d.by || [0, 0] : [(e.clientX - d.x0) / t, (e.clientY - d.y0) / t];
    run(async () => { moveTo(sel, p.x + Math.round(mx), p.y + Math.round(my)); });
  });
  container.addEventListener('pointercancel', () => { if (drag) { drag = null; draw(); } });
  draw();
  const timer = setInterval(() => {
    if (sheet || busy || drag) return;
    applyRegen(s);
    if (s.tasks.date !== today()) { // 跨過午夜：換新的一天的任務
      s.tasks = { date: today(), progress: {}, claimed: {}, lowSeen: s.energy < 60 };
      save();
    }
    if (view() !== shown) draw(); // 沒有東西變就不重畫
  }, 5000);
  return { element: container, cleanup: () => { alive = false; clearInterval(timer); dio?.dispose(); dio = null; } };
}

export default {
  id: 'stay',
  name: '宅家',
  icon: 'weekend',
  routes: [{ path: '/stay', render: renderHome }],
  navItem: { label: '宅家', icon: 'weekend', path: '/stay', showInNav: true, order: 126 },
  stylesPath: 'js/apps/home/style.css'
};
