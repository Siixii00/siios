// 美甲店的設計與推薦：每根手指（腳趾）各自的甲型、長度、延甲材料與款式，收藏與「正在戴的」，舊版設計的轉換，
// 角色依個性、膚色、手型、場合與目前的選擇推薦款式（AI 的提示詞與解析，沒有 AI 時的備案），以及給角色（與聊天室）看的文字描述。
// 純資料與純函式，不碰 DOM；幾何與規則在 nail-anatomy.js，畫面在 nail-svg.js 與 studio.js。
import { PATTERNS, FINISHES, DECORS, PALETTE, nameColor, matchName, seeded, pickStyle, newDesignId, toHex, sanitizeDesign as sanitizeOldDesign } from './nails.js';
import { SKINS, SKIN_NAMES, hashStr } from './pixel.js';
import { stageGroup } from './wardrobe.js';
import { extractJson } from '../../core/json-extract.js';
import {
    PART_NAME, DIGIT_NAMES, LENGTHS, MATERIALS, SHAPES, BED_LEVELS, FREE_LEVELS, CURVE_LEVELS, BODY_TYPES, defaultType, typeOf, sanitizeNatural, defaultNatural, nailBase, shapeId, shapeOf,
    materialOf, maxExtension, bestMaterial, planDigit, designCost, defaultLen, lengthOptions, lifeDays, sexKey, SEXES, PAIR
} from './nail-anatomy.js';

export { newDesignId, sexKey };

// ───── 左右 ─────
// 預設左右同款：左邊就是右邊的鏡像（改一邊兩邊都改）。「左右分開」之後左邊另外存一份（salon[part].left）；右邊（或同款時的兩邊）存在 salon[part] 本身
export const SIDES = ['right', 'left'];
export const sideKey = v => (v === 'left' ? 'left' : 'right');
export const sideName = (part, side) => `${sideKey(side) === 'left' ? '左' : '右'}${PART_NAME[part]}`;
export const isSplit = (salon, part) => !!salon[part].left;
// 這一邊現在戴著的 { worn, wornAt }（同款時左邊就是右邊；回傳的是原物件，可以直接改）
export const sideState = (salon, part, side = 'right') => (sideKey(side) === 'left' && salon[part].left ? salon[part].left : salon[part]);
// 換成那一邊的自然甲的資料：左右分開時，左邊的自然甲另外存，其他（性別、手型、收藏）都一樣。算長度、畫畫面、寫提示詞都傳這個進去就對了；
// 回傳的自然甲陣列是原本那一份（要改請就地改，例如 splice；直接 view.natural[part] = … 會寫到拷貝裡而不會存檔，所以那樣寫會丟錯）；同款時就是 salon 本身
export function forSide(salon, part, side = 'right') {
    const L = salon[part].left;
    if (sideKey(side) !== 'left' || !L) return salon;
    const natural = {};
    for (const p of Object.keys(salon.natural)) {
        const arr = p === part ? L.natural : salon.natural[p];
        Object.defineProperty(natural, p, { enumerable: true, get: () => arr, set() { throw new Error('forSide 的結果是唯讀的檢視：要改自然甲請就地改陣列（splice），不要整個換掉'); } });
    }
    return { ...salon, natural };
}
export const SALON_KEY = 'dating_nailsalon'; // { [使用者 id 或 'me']: 美甲店的資料（見 sanitizeSalon） }
const OLD_KEY = 'dating_nails';              // 舊版美甲設計器的收藏：第一次打開時轉成新版
export const MAX_DESIGNS = 20;               // 手、腳各自最多收藏幾組
const OLD_SHAPE_IDS = ['round', 'squoval', 'square', 'almond', 'stiletto', 'ballerina']; // 舊版 SHAPES 的順序

// ───── 一根指（趾）的設計 ─────
export const defaultDigit = () => ({ shape: 'squoval', len: defaultLen(), mat: 'gel', base: '#f2b8b0', accent: '#fbf7f0', pattern: 0, finish: 0, decor: 0 });

const pick = (list, v, d) => (Number.isInteger(v) && v >= 0 && v < list.length ? v : d);
export function sanitizeDigit(raw, part = 'hand') {
    const s = raw && typeof raw === 'object' ? raw : {}, d = defaultDigit();
    return {
        shape: shapeId(s.shape, d.shape), len: pick(LENGTHS[part], s.len, d.len), mat: MATERIALS.some(m => m.id === s.mat) ? s.mat : d.mat,
        base: toHex(s.base, d.base), accent: toHex(s.accent, d.accent), pattern: pick(PATTERNS, s.pattern, 0), finish: pick(FINISHES, s.finish, 0), decor: pick(DECORS, s.decor, 0)
    };
}

export const defaultDesign = (part = 'hand') => ({ v: 2, id: '', name: part === 'foot' ? '我的足部美甲' : '我的手部美甲', part, by: 'me', note: '', digits: Array.from({ length: 5 }, defaultDigit) });

// 舊版設計（五根手指、一種甲型、短／中／長）→ 新版的手部設計。長度一律回到自然甲長度：舊版沒有「延甲」，也就沒有付過費
function migrateOld(raw) {
    const o = sanitizeOldDesign(raw);
    return {
        v: 2, id: o.id, name: o.name, part: 'hand', by: o.by, note: o.note,
        digits: o.fingers.map(f => sanitizeDigit({ ...f, shape: OLD_SHAPE_IDS[o.shape] || 'squoval', len: 1, mat: 'gel' }, 'hand'))
    };
}

export function sanitizeDesign(raw, part = 'hand') {
    const src = raw && typeof raw === 'object' ? raw : {};
    if (src.v !== 2 && Array.isArray(src.fingers)) return migrateOld(src);
    const p = src.part === 'foot' ? 'foot' : src.part === 'hand' ? 'hand' : part;
    const digits = Array.from({ length: 5 }, (_, i) => sanitizeDigit(src.digits?.[i], p));
    return {
        v: 2, id: typeof src.id === 'string' ? src.id.slice(0, 40) : '', name: String(src.name ?? '').trim().slice(0, 20) || defaultDesign(p).name, part: p,
        by: src.by === 'char' ? 'char' : 'me', note: String(src.note ?? '').slice(0, 200), digits
    };
}

// ───── 美甲店的資料（每個使用者一份）─────
// sex：'f' 女性、'm' 男性、'' 還沒選（先用女性的比例畫，描述裡也不提）；types：手型與足型；natural：每根指（趾）的自然甲狀況；hand／foot：{ designs 收藏, worn 現在戴著的（做好之後的快照，改收藏裡的原件不會讓它變）,
// wornAt 延甲做好（或補甲）的時間，沒有延甲就是 0, left 左右分開時左邊的 { worn, wornAt, natural 左邊的自然甲 }，同款時是 null }
export const defaultSalon = () => ({
    v: 2, sex: '', types: { hand: defaultType('hand'), foot: defaultType('foot') },
    natural: { hand: Array.from({ length: 5 }, () => defaultNatural('hand')), foot: Array.from({ length: 5 }, () => defaultNatural('foot')) },
    hand: { designs: [], worn: null, wornAt: 0, left: null }, foot: { designs: [], worn: null, wornAt: 0, left: null }
});

function sanitizePart(raw, part, rightNatural) {
    const designs = (Array.isArray(raw?.designs) ? raw.designs : []).slice(0, MAX_DESIGNS).map(d => sanitizeDesign(d, part)).filter(d => d.id && d.part === part);
    const worn = raw?.worn ? sanitizeDesign(raw.worn, part) : null;
    const own = (w, a) => { const ok = w && w.part === part ? w : null, at = Number(a); return { worn: ok, wornAt: ok && Number.isFinite(at) && at > 0 ? at : 0 }; };
    const out = { designs, ...own(worn, raw?.wornAt), left: null };
    if (raw?.left && typeof raw.left === 'object') { // 有 left 就是左右分開（左邊可以什麼都沒戴；自然甲沒存就先跟右邊一樣）
        out.left = { ...own(raw.left.worn ? sanitizeDesign(raw.left.worn, part) : null, raw.left.wornAt), natural: Array.from({ length: 5 }, (_, i) => sanitizeNatural(raw.left.natural?.[i] ?? rightNatural[i], part)) };
    }
    return out;
}

// 左右分開：左邊先複製右邊現在戴的、與右邊的自然甲；合併：以 keep 那一邊為準（戴的與自然甲都是），另一邊丟掉
export function splitSides(salon, part) {
    const L = salon[part];
    if (!L.left) L.left = { worn: L.worn ? sanitizeDesign(L.worn, part) : null, wornAt: L.wornAt, natural: salon.natural[part].map(n => ({ ...n })) };
}
export function mergeSides(salon, part, keep = 'right') {
    const L = salon[part];
    if (!L.left) return;
    if (sideKey(keep) === 'left') { L.worn = L.left.worn; L.wornAt = L.left.wornAt; salon.natural[part] = L.left.natural; }
    L.left = null;
}

// legacy：舊版 dating_nails 裡這個人的收藏（{ designs, current }），沒有新版資料時才用
export function sanitizeSalon(raw, legacy = null) {
    const src = raw && typeof raw === 'object' ? raw : null;
    const out = defaultSalon();
    out.sex = src?.sex === 'm' || src?.sex === 'f' ? src.sex : '';
    if (!src) {
        const old = (Array.isArray(legacy?.designs) ? legacy.designs : []).slice(0, MAX_DESIGNS).map(migrateOld).filter(d => d.id);
        out.hand = { designs: old, worn: old.find(d => d.id === legacy?.current) || null, wornAt: 0, left: null };
        return out;
    }
    for (const part of ['hand', 'foot']) {
        out.types[part] = typeOf(part, src.types?.[part]).id;
        out.natural[part] = out.natural[part].map((_, i) => sanitizeNatural(src.natural?.[part]?.[i], part));
        out[part] = sanitizePart(src[part], part, out.natural[part]);
    }
    return out;
}

export async function loadSalon(db, key) {
    const all = (await db.get(SALON_KEY)) || {};
    if (all[key]) return sanitizeSalon(all[key]);
    return sanitizeSalon(null, ((await db.get(OLD_KEY)) || {})[key]);
}
export async function saveSalon(db, key, salon) {
    const all = (await db.get(SALON_KEY)) || {};
    all[key] = sanitizeSalon(salon);
    await db.set(SALON_KEY, all);
}

export const baseOf = (salon, part, i) => nailBase(part, salon.types[part], i, salon.natural[part][i], salon.sex);
// 「男性標準手」這樣的稱呼；還沒選性別就只有「標準手」
export const bodyLabel = (salon, part) => `${SEXES.find(s => s.id === salon.sex)?.name || ''}${typeOf(part, salon.types[part]).name}${PART_NAME[part]}`;
export const plansOf = (salon, design) => design.digits.map((d, i) => planDigit(design.part, baseOf(salon, design.part, i), d));
// 延甲的結構一樣（甲型、長度、材料都沒變）就是已經有的，改顏色與款式不用再付一次延甲費。owned＝現在戴著的同一個部位的設計
export const sameExtension = (a, b) => !!a && !!b && a.shape === b.shape && a.len === b.len && a.mat === b.mat;
export function keptDigits(salon, design, owned) {
    const had = owned && owned.part === design.part ? plansOf(salon, owned) : [];
    return plansOf(salon, design).map((p, i) => p.need && !!had[i]?.need && sameExtension(owned.digits[i], design.digits[i]));
}
// pairs：做幾隻（左右同款 2，左右分開只做一隻 1）
export function costOf(salon, design, owned = null, pairs = PAIR) {
    const kept = keptDigits(salon, design, owned);
    return designCost(plansOf(salon, design).map((plan, i) => ({ plan: kept[i] ? null : plan, decor: design.digits[i].decor })), pairs);
}

// ───── 延甲的維持時間（真實日期）、補甲、卸甲 ─────
const DAY = 86400000;
// 現在戴著的延甲狀態：沒有延甲（或還不知道是哪天做的）是 null。state：ok 還久、soon 3 天內到期、due 已經過了建議的維持時間（只提醒，不會自己脫落）。
// 一組延甲一起做的，所以用最先到期的那一種材料算
export function extensionStatus(salon, part, now = Date.now(), side = 'right') {
    const L = sideState(salon, part, side), plans = L.worn ? plansOf(forSide(salon, part, side), L.worn).filter(p => p.need) : [];
    if (!plans.length || !L.wornAt) return null;
    const life = Math.min(...plans.map(p => lifeDays(p.material.id, part))), days = Math.max(0, Math.floor((now - L.wornAt) / DAY)), left = life - days;
    return { days, life, left, state: left <= 0 ? 'due' : left <= 3 ? 'soon' : 'ok', materials: [...new Set(plans.map(p => p.material.name))] };
}
export const hasExtension = (salon, part, side = 'right') => { const w = sideState(salon, part, side).worn; return !!w && plansOf(forSide(salon, part, side), w).some(p => p.need); };

// 卸甲：把延甲卸掉，長度回到自然甲能做到的最長，甲型、顏色與款式不變（回傳新的設計）
export function removeExtension(salon, raw) {
    const d = sanitizeDesign(raw), part = d.part;
    d.digits = d.digits.map((x, i) => {
        const opts = lengthOptions(part, baseOf(salon, part, i), x.mat);
        return opts[x.len]?.need ? { ...x, len: opts.filter(o => !o.need).at(-1)?.i ?? 0 } : x;
    });
    return d;
}
// 這組設計實際會戴出去的樣子：做不到的長度與材料先修正成做得到的（給角色挑的、舊資料用）
export function fitDesign(salon, raw) {
    const d = sanitizeDesign(raw), part = d.part;
    d.digits = d.digits.map((x, i) => {
        const base = baseOf(salon, part, i);
        let len = x.len, mat = x.mat, plan = planDigit(part, base, { ...x, len, mat });
        if (plan.need && !plan.ok) { mat = bestMaterial(part, base.bedL, LENGTHS[part][len].free - base.free); plan = planDigit(part, base, { ...x, len, mat }); } // 這種材料做不到：換一種做得到的
        while (!plan.ok && len > 0) { len--; plan = planDigit(part, base, { ...x, len, mat }); }
        return { ...x, len, mat };
    });
    return d;
}
// 戴上去的快照要不要重做：內容一樣就不算
export const designSig = d => JSON.stringify([d?.part, (d?.digits || []).map(x => [x.shape, x.len, x.mat, x.base, x.accent, x.pattern, x.finish, x.decor])]);

// 存進收藏（同一個 id 就覆蓋；沒有 id 就配一個，並寫回 draft.id）。收藏滿了回傳 null，什麼都不動
export function addToLibrary(salon, part, draft) {
    const L = salon[part], copy = sanitizeDesign({ ...draft, id: draft.id || newDesignId() }), i = L.designs.findIndex(x => x.id === copy.id);
    if (i < 0 && L.designs.length >= MAX_DESIGNS) return null;
    if (i >= 0) L.designs[i] = copy; else L.designs.unshift(copy);
    draft.id = copy.id;
    return copy;
}

// 戴上一組設計的整個流程：檢查 → 確認 → 存檔 → 結帳。io＝{ confirm(cost), charge(cost), save() }，都回傳 Promise（confirm、charge 回 boolean）。
// 先存檔再扣款：存檔失敗就不會扣到錢；扣款失敗（餘額不足等）就把剛存的還原。salon、side、draft 都由呼叫端在一開始就抓好傳進來，中間畫面切換也不會寫到別的地方。
// 回傳 { kind: 'error' | 'info', text }（沒戴成）、{ kind: 'cancel' }（使用者取消或付不出來）、{ kind: 'done', copy, cost, renamed }
export async function wearDesign(salon, part, side, draft, { inSalon, io, now = Date.now() }) {
    const view = forSide(salon, part, side), st = sideState(salon, part, side), L = salon[part], d = sanitizeDesign(draft);
    const plans = plansOf(view, d), badAt = plans.findIndex(p => !p.ok);
    if (badAt >= 0) return { kind: 'error', text: `${DIGIT_NAMES[part][badAt]}：${plans[badAt].issues[0]}` };
    if (!inSalon && plans.some(p => p.need)) return { kind: 'info', text: '想延長得到美甲店才能做（約會 → 美甲店）' };
    // 延甲只有在美甲店才能卸：在家換成沒有延甲的款式，等於悄悄把付過錢的延甲免費卸掉
    if (!inSalon && hasExtension(salon, part, side)) return { kind: 'info', text: '現在戴著延甲，在家不能換掉；要先到約會的美甲店卸甲（免費）' };
    const same = designSig(d) === designSig(st.worn);
    if (same && d.name === st.worn.name) return { kind: 'info', text: '現在戴著的就是這一組' };
    if (!L.designs.some(x => x.id === d.id) && L.designs.length >= MAX_DESIGNS) return { kind: 'error', text: `收藏滿了（最多 ${MAX_DESIGNS} 組），先刪掉一些再戴上` };
    const kept = keptDigits(view, d, st.worn);
    // 只改了名字：不是新做一次美甲，不收費、不重新計時
    const cost = inSalon && !same ? costOf(view, d, st.worn, isSplit(salon, part) ? 1 : 2) : { ext: 0, decor: 0, total: 0 };
    if (cost.total > 0 && !(await io.confirm(cost))) return { kind: 'cancel' };
    const before = { designs: L.designs.slice(), id: draft.id, worn: st.worn, wornAt: st.wornAt };
    const undo = async () => { L.designs = before.designs; draft.id = before.id; st.worn = before.worn; st.wornAt = before.wornAt; try { await io.save(); } catch { /* 還原也存不了：本來就沒存成功 */ } };
    const copy = addToLibrary(salon, part, draft);
    // 延甲有新做或改過的就重新計時；只是改顏色與款式（延甲沒動）就接著算；沒有延甲就沒有時間
    const fresh = plans.some((p, i) => p.need && !kept[i]);
    st.worn = sanitizeDesign(copy);
    st.wornAt = plans.some(p => p.need) ? (fresh || !before.wornAt ? now : before.wornAt) : 0;
    try { await io.save(); } catch (e) { await undo(); return { kind: 'error', text: '存檔失敗，沒有扣款' }; }
    if (cost.total > 0 && !(await io.charge(cost))) { await undo(); return { kind: 'cancel' }; }
    return { kind: 'done', copy, cost, renamed: same };
}

// ───── 文字描述（存下來，也送給角色與聊天室）─────
const patternText = f => f.pattern === 0 ? '' : f.pattern === 1 ? `，${nameColor(f.accent)}法式邊` : f.pattern === 2 ? `，向指尖漸層成${nameColor(f.accent)}` : `，${nameColor(f.accent)}${PATTERNS[f.pattern]}`;
export const colorText = f => `${FINISHES[f.finish]}${nameColor(f.base)}底${patternText(f)}${f.decor ? `，鑲${DECORS[f.decor]}` : ''}`;

function group(part, items, textOf) {
    const map = new Map();
    items.forEach((x, i) => { const t = textOf(x, i); map.set(t, [...(map.get(t) || []), i]); });
    const names = DIGIT_NAMES[part];
    return [...map].map(([t, ix]) => `${ix.length === 5 ? (part === 'hand' ? '五指' : '五趾') : ix.map(i => names[i]).join('、')}是${t}`);
}

// who＝「右手」「左腳」這樣的稱呼（左右分開時用）；沒給就是「左右同款」
export function describeDesign(raw, salon, who = null) {
    const d = sanitizeDesign(raw), part = d.part, plans = plansOf(salon, d);
    const form = group(part, d.digits, (x, i) => {
        const p = plans[i];
        return `${shapeOf(x.shape).name}・${LENGTHS[part][x.len].name}（游離緣約 ${p.free} mm${p.need ? `，用${p.material.name}接長 ${p.ext} mm` : '，自己的指甲'}）`;
    });
    const color = group(part, d.digits, colorText);
    return `${who || PART_NAME[part]}（${bodyLabel(salon, part)}${who ? '' : '，左右同款'}）：${form.join('；')}；${color.join('；')}${d.note ? `（設計想法：${d.note}）` : ''}`;
}

// 現在戴著的美甲（手、腳）；什麼都沒戴是空字串
export function wornNailsText(salon) {
    const out = [];
    for (const part of ['hand', 'foot']) {
        const L = salon[part];
        if (!L.left) { if (L.worn) out.push(describeDesign(L.worn, salon)); continue; }
        if (!L.worn && !L.left.worn) continue;
        for (const side of SIDES) { const w = sideState(salon, part, side).worn; out.push(w ? describeDesign(w, forSide(salon, part, side), sideName(part, side)) : `${sideName(part, side)}沒有特別的美甲`); }
    }
    return out.join('；');
}
// 聊天室的提示詞（角色在聊天室也知道你現在的指甲）；沒有戴著的美甲就不加
export function nailsPromptFor(salon) {
    const t = wornNailsText(salon);
    return t ? `# 對方現在的指甲（背景資訊，自然帶到就好，不用特地提起；對方問起才詳細說）\n${t}` : '';
}
// 小人手上的指甲顏色：現在戴著的手部美甲，中指的底色（看右手；右手沒戴、只有左手戴時看左手）
export const nailColorOf = salon => salon?.hand?.worn?.digits?.[2]?.base || salon?.hand?.left?.worn?.digits?.[2]?.base || '';

export function naturalText(salon, part) {
    const levelOf = (list, key) => { const c = {}; for (const n of salon.natural[part]) c[n[key]] = (c[n[key]] || 0) + 1; return list[+Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]].name; };
    const i = part === 'hand' ? 2 : 0, b = baseOf(salon, part, i);
    const ext = MATERIALS.map(m => `${m.name}最多 ${maxExtension(m.id, part, b.bedL)} mm`).join('、');
    return `${bodyLabel(salon, part)}；自然甲：甲床${levelOf(BED_LEVELS, 'bed')}（${DIGIT_NAMES[part][i]}約 ${b.bedL} mm）、游離緣${levelOf(FREE_LEVELS[part], 'free')}、C 弧${levelOf(CURVE_LEVELS, 'curve')}；${DIGIT_NAMES[part][i]}可延長：${ext}`;
}

// ───── 場合 ─────
// len＝想要的長度（LENGTHS 的編號）；palette＝這個場合偏好的顏色（沒寫就用角色的風格）；main／ring／side＝花紋（沒寫就用角色的風格）；
// finish／decor＝質感與無名指（大趾）的裝飾；why＝款式的說明、lenWhy＝長度的說明
export const OCCASIONS = [
    { id: 'daily', name: '日常／上班', len: { hand: 1, foot: 1 }, palette: ['#f2b8b0', '#c8a58a', '#fbf7f0', '#cfe3f3'], main: 0, ring: 0, side: 0, finish: 0, decor: 0, why: '平常要打字、做事，低調耐看的顏色比較不會膩', lenWhy: '平常要打字、做事，短一點最方便' },
    { id: 'date', name: '約會', len: { hand: 2, foot: 2 }, why: '約會想要有一點精緻感', lenWhy: '約會想要精緻一點，中等長度又不會不方便' },
    { id: 'party', name: '派對慶祝', len: { hand: 3, foot: 3 }, finish: 4, decor: 1, why: '派對可以大膽一點，亮一點才有氣氛', lenWhy: '派對可以長一點，更有氣氛' },
    { id: 'wedding', name: '婚禮／紀念日', len: { hand: 2, foot: 2 }, palette: ['#fbf7f0', '#f2b8b0', '#f7a8c4', '#b9a6e0'], main: 1, ring: 1, side: 1, finish: 4, decor: 2, why: '重要的日子用法式與珍珠，乾淨、不會出錯，拍照也好看', lenWhy: '重要的日子，中等長度最好看，拍照時手指也比較修長' },
    { id: 'beach', name: '海邊度假', len: { hand: 2, foot: 1 }, palette: ['#8fd1b5', '#f08a78', '#f6e08a', '#cfe3f3'], main: 0, ring: 2, side: 0, finish: 0, why: '海邊要明亮的顏色', lenWhy: '海邊玩水、做事多，手上不要太長；腳趾甲短一點，穿涼鞋、踩水都方便' },
    { id: 'formal', name: '正式場合', len: { hand: 1, foot: 1 }, palette: ['#c8a58a', '#f2b8b0', '#8f2f3f'], main: 0, ring: 0, side: 0, finish: 0, decor: 0, why: '正式的場合要乾淨、克制，顏色低調', lenWhy: '正式的場合短而整齊最得體' }
];
export const occasionOf = id => OCCASIONS.find(o => o.id === id) || OCCASIONS[1];

// ───── 膚色 ─────
const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const skinTone = hex => { const l = lum(/^#[0-9a-f]{6}$/i.test(hex) ? hex : SKINS[1]); return l > 0.78 ? 'fair' : l > 0.5 ? 'medium' : 'deep'; };
const TONE_PALETTE = { fair: ['#f7a8c4', '#cfe3f3', '#b9a6e0'], medium: ['#f08a78', '#8f2f3f', '#e6c15a'], deep: ['#fbf7f0', '#c8365a', '#e6c15a'] };
const TONE_TEXT = {
    fair: c => `你的膚色白皙，${c}這種清透的色調很襯手，不會搶過你的膚色`,
    medium: c => `你的膚色是溫暖的自然色，${c}和膚色的對比剛好，手指看起來很有精神`,
    deep: c => `你的膚色比較深，${c}和膚色的對比很強，手指會特別有質感`
};
const contrastOk = (a, skin) => Math.abs(lum(a) - lum(skin)) >= 0.1;

// ───── 角色挑款式（沒有 AI 時的備案）─────
const STYLE_SHAPE = ['round', 'squoval', 'square', 'almond', 'stiletto', 'ballerina']; // nails.js 的風格 shape 編號
const shapeName = id => shapeOf(id).name;
// 角色的風格怎麼影響這次的挑選（不提具體的顏色，因為顏色可能被場合或膚色換掉）
const STYLE_WHY = {
    gentle: n => `${n}偏溫柔，所以挑了讓人安心的柔和調子`, cool: n => `${n}冷靜俐落，所以不加多餘的花樣`, lively: n => `${n}很活潑，想看到你的手指亮亮、很有精神的樣子`,
    romantic: n => `${n}偏浪漫，把一點心意特別放在最顯眼的那一根上`, mystic: n => `${n}喜歡有一點神祕感，所以偏重質感與一點點金屬光`, artsy: n => `${n}偏文藝，喜歡像畫一樣有層次的顏色`
};

// 依手型、甲床、場合與角色風格挑甲型：回傳 { id, why }
function chooseShape({ part, styleShape, handType, bedShort, free, occasion }) {
    if (part === 'foot') {
        const id = styleShape === 'round' ? 'round' : 'squoval';
        return { id, why: `腳趾甲偏平、又常被鞋子壓，${shapeName(id)}不容易勾到襪子、也不容易內生` };
    }
    let order, why;
    if (bedShort) { order = ['round', 'squoval', 'oval']; why = '你的甲床偏短，太尖或太長的甲型容易顯得短胖、也容易斷，圓潤一點的最穩'; }
    else if (handType === 'round') { order = ['almond', 'oval', styleShape]; why = '你的手指比較飽滿，往內收的甲型能把手指線條拉長'; }
    else if (handType === 'slim') { order = [styleShape, 'ballerina', 'squoval']; why = '你的手指本來就修長，這個甲型不需要特別拉長，俐落就好看'; }
    else { order = [styleShape, 'oval', 'squoval']; why = `${shapeName(styleShape)}和「${occasion.name}」的場合很搭，也襯你的手型`; }
    const ok = order.find(id => shapeOf(id).minFree <= free) || 'round';
    return { id: ok, why: ok === order[0] ? why : `${why}；不過游離緣不夠長，${shapeName(order[0])}做不出來，先用${shapeName(ok)}` };
}

export function fallbackRecommendation({ part = 'hand', salon, charId = '', personality = '', charName = '角色', userName = '', day = '', stageId = 'friend', occasionId = 'date', skinHex = SKINS[1] } = {}) {
    const style = pickStyle(personality), occ = occasionOf(occasionId), rng = seeded(hashStr(`${charId}|${day}|${part}|${occ.id}|salon`));
    const bases = [0, 1, 2, 3, 4].map(i => baseOf(salon, part, i));
    const bedShort = salon.natural[part].filter(n => n.bed === 0).length >= 3;
    const tone = skinTone(skinHex);
    // 顏色：場合優先，沒有就用角色的風格；挑和膚色有足夠對比的
    const pool = [...(occ.palette || style.palette)].sort(() => rng() - 0.5);
    const base = pool.find(c => contrastOk(c, skinHex)) || TONE_PALETTE[tone][0];
    const accent = pool.find(c => c !== base) || '#fbf7f0';
    // 長度：場合想要的，做不到就減到做得到
    let len = occ.len[part];
    const fits = l => bases.every((b, i) => planDigit(part, b, { shape: 'squoval', len: l, mat: bestMaterial(part, b.bedL, Math.max(1, LENGTHS[part][l].free - b.free)) }).ok);
    while (len > 0 && !fits(len)) len--;
    const free = LENGTHS[part][len].free;
    const sh = chooseShape({ part, styleShape: STYLE_SHAPE[style.shape] || 'squoval', handType: salon.types.hand, bedShort, free, occasion: occ });
    const main = occ.main ?? style.patterns[0], ring = occ.ring ?? style.patterns[1], side = occ.side ?? (style.patterns[2] ?? 0);
    const finish = occ.finish ?? style.finish, ringDecor = occ.decor ?? style.ring, feature = part === 'hand' ? 3 : 0;
    const digits = [0, 1, 2, 3, 4].map(i => ({
        shape: sh.id, len, mat: bestMaterial(part, bases[i].bedL, Math.max(1, free - bases[i].free)), base: style.alt && i % 2 ? accent : base, accent,
        pattern: i === feature ? ring : (part === 'hand' && (i === 0 || i === 4)) ? side : main, finish, decor: i === feature ? ringDecor : 0
    }));
    const design = fitDesign(salon, { v: 2, name: `${charName}替${userName || '你'}挑的${occ.name}款`, part, by: 'char', note: '', digits });
    const plans = plansOf(salon, design), needExt = plans.filter(p => p.need), cut = len < occ.len[part];
    const lengthWhy = `${occ.lenWhy}${needExt.length ? `。你的自然甲不夠長，要用${needExt[0].material.name}接長約 ${needExt[0].ext} mm` : '。用你自己的指甲就做得到，不用延甲'}${cut ? '（原本想再長一點，但你的甲床撐不住，所以收短了）' : ''}`;
    const reasons = { shape: sh.why, length: lengthWhy, color: `${TONE_TEXT[tone](nameColor(base))}。${occ.palette || occ.main !== undefined ? `${occ.why}；` : ''}${(STYLE_WHY[style.id] || STYLE_WHY.gentle)(charName)}` };
    const g = stageGroup(stageId);
    const line = {
        stranger: `（${charName}遞出設計圖，別開視線）「我隨便挑的……你不喜歡就換掉。」`,
        friend: `（${charName}笑著把設計圖遞給你）「我覺得這組很適合${userName || '你'}。${style.poem}」`,
        close: `（${charName}小聲說）「我看了很久……${style.poem}」`,
        lover: `（${charName}牽起你的手，指尖輕輕劃過每一片指甲）「${style.poem}」`
    }[g];
    return { design, reasons, line, note: style.note(charName) };
}

// ───── 角色挑款式（AI）─────
const lengthNames = part => LENGTHS[part].map(l => l.name);
export function buildRecommendPrompt({ charName, userName, part = 'hand', salon, draftText = '', occasionId = 'date', skinName = '', stage, dates, userLook = '', season = '' }) {
    const occ = occasionOf(occasionId);
    return [
        `# 在美甲店替對方挑${PART_NAME[part]}的美甲`,
        `你是「${charName}」，正陪「${userName || '對方'}」在美甲店，你要用自己的眼光替對方挑一組${PART_NAME[part]}的美甲款式，並說明理由。這是你的心意，要貼近你的個性、你們的關係與當天的場合。`,
        `你們的關係：${stage.name}（約會過 ${dates} 次）。${stage.hint}`,
        `場合：${occ.name}（${occ.why}）`,
        skinName ? `對方的膚色：${skinName}。` : '',
        `對方的${PART_NAME[part]}：${naturalText(salon, part)}。`,
        userLook ? `對方現在的外貌與打扮：${userLook}。` : '',
        season ? `現在的季節：${season}。` : '',
        draftText ? `對方目前選的設計（可以參考、修改，也可以完全不同）：${draftText}` : '',
        '',
        '## 規則',
        '- 甲型要配合對方的手型、甲床與場合；長度要做得到：比自然甲長的部分要靠延甲，甲床越短能延長越少，凝膠延長不適合超過約 1 公分，水晶延長最堅固。',
        part === 'foot' ? '- 腳趾甲偏平、常被鞋子壓，尖形與芭蕾形容易斷，建議方圓形、方形或圓形，長度不要太長。' : '- 尖形、芭蕾形、唇膏形的游離緣很長，自然甲做不出來，需要延甲；甲床偏短的人不適合。',
        '',
        '## 可用的選項（只能用這些）',
        `甲型：${SHAPES.map(s => s.name).join('、')}`,
        `長度：${lengthNames(part).join('、')}（越後面越長）；延甲材料：${MATERIALS.map(m => m.name).join('、')}`,
        `花紋：${PATTERNS.join('、')}；質感：${FINISHES.join('、')}；裝飾：${DECORS.join('、')}`,
        `顏色可以用色碼（#rrggbb），或這些名字：${PALETTE.map(p => p.name).join('、')}`,
        '',
        '## 輸出（只輸出 JSON，不要其他文字）',
        `{"name":"設計名稱，8 字內","shape":"甲型","length":"長度","material":"延甲材料（不需要延甲也要填一個）","base":"底色","accent":"配色","pattern":"花紋","finish":"質感","decor":"裝飾","feature":{"base":"","accent":"","pattern":"","finish":"","decor":""},"reasons":{"shape":"為什麼挑這個甲型，40 字內","length":"為什麼是這個長度、要不要延甲，40 字內","color":"為什麼是這個顏色與花紋，40 字內"},"line":"你把設計遞給對方時說的話，50 字內，可以用（）寫動作"}`,
        `feature 是${part === 'hand' ? '無名指' : '大拇趾'}的特別款（可以放特別的心意，例如心形、珍珠）；其他四根用 base 等欄位。描寫保持含蓄。`
    ].filter(Boolean).join('\n');
}

// 模型回的內容 → { design, reasons, line, note }；格式不對回傳 null（呼叫端用備案）
export function parseRecommendation(raw, { part = 'hand', salon } = {}) {
    const o = extractJson(raw);
    if (!o || typeof o !== 'object' || Array.isArray(o) || !o.shape) return null;
    const mat = MATERIALS[matchName(MATERIALS.map(m => m.name), o.material, 1)];
    const len = matchName(lengthNames(part), o.length, defaultLen());
    const look = (x, fb) => ({ base: toHex(x?.base, fb.base), accent: toHex(x?.accent, fb.accent), pattern: matchName(PATTERNS, x?.pattern, fb.pattern), finish: matchName(FINISHES, x?.finish, fb.finish), decor: matchName(DECORS, x?.decor, fb.decor) });
    const main = look(o, { base: '#f2b8b0', accent: '#fbf7f0', pattern: 0, finish: 0, decor: 0 }), feature = o.feature && typeof o.feature === 'object' ? look(o.feature, main) : main;
    const featureAt = part === 'hand' ? 3 : 0;
    const digits = [0, 1, 2, 3, 4].map(i => ({ shape: shapeId(o.shape), len, mat: mat.id, ...(i === featureAt ? feature : main) }));
    const design = fitDesign(salon, { v: 2, name: String(o.name || '').trim().slice(0, 20) || '角色挑的款式', part, by: 'char', digits });
    const r = o.reasons && typeof o.reasons === 'object' ? o.reasons : {};
    const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
    const reasons = { shape: clip(r.shape, 80), length: clip(r.length, 80), color: clip(r.color, 80) };
    if (!reasons.shape && !reasons.length && !reasons.color) return null;
    return { design, reasons, line: clip(o.line, 160), note: '' };
}

// ───── 你自己設計，問角色的意見 ─────
export function buildSalonOpinionPrompt({ charName, userName, design, salon, occasionId = 'date', stage, dates }) {
    const d = sanitizeDesign(design), occ = occasionOf(occasionId);
    return [
        '# 對方問你美甲的意見',
        `「${userName || '對方'}」自己設計了一組${PART_NAME[d.part]}的美甲，場合是${occ.name}，想聽聽你的看法：${describeDesign(d, salon)}`,
        `對方的${PART_NAME[d.part]}：${naturalText(salon, d.part)}。`,
        `你們的關係是${stage.name}（約會過 ${dates} 次）。${stage.hint}`,
        '依你的個性、喜好與你們的關係，說出真心話：喜歡的地方、不確定的地方（甲型適不適合手型與甲床、長度實不實用、顏色配不配膚色與場合），可以給一個小建議，但不要敷衍，也不要每次都說好。',
        '',
        '## 輸出',
        `用（）描寫動作，用「」說話（不超過 80 字）；你是「${charName}」，描寫保持含蓄。`,
        '最後另起一行輸出這個標籤（對方看不到）：<score>1 到 5 的整數，你覺得多適合對方</score>'
    ].join('\n');
}

export function fallbackSalonOpinion({ personality = '', design, salon, charName = '角色', stageId = 'friend', skinHex = SKINS[1] } = {}) {
    const d = sanitizeDesign(design), part = d.part, style = pickStyle(personality), plans = plansOf(salon, d);
    const near = c => Math.min(...style.palette.map(p => Math.hypot(...[1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) - parseInt(p.slice(i, i + 2), 16)))));
    const colorFit = d.digits.filter(x => near(x.base) < 90).length;
    const skinFit = d.digits.filter(x => contrastOk(x.base, skinHex)).length;
    const doable = plans.every(p => p.ok);
    const score = Math.max(2, Math.min(5, 2 + (colorFit >= 3 ? 1 : 0) + (skinFit >= 3 ? 1 : 0) + (doable ? 1 : 0)));
    const g = stageGroup(stageId), liked = score >= 4;
    const best = d.digits.findIndex(x => near(x.base) < 90);
    const spot = best >= 0 ? `${DIGIT_NAMES[part][best]}的${nameColor(d.digits[best].base)}` : `${DIGIT_NAMES[part][part === 'hand' ? 3 : 0]}的設計`;
    const worry = !doable ? '有幾根的長度你的指甲現在做不到' : skinFit < 3 ? '顏色和你的膚色有點太接近了' : '';
    const line = {
        stranger: liked ? `（${charName}看了一眼）「嗯，${spot}不錯。」` : `（${charName}想了想）「還可以吧。${worry ? worry + '。' : '……我不太懂這些。'}」`,
        friend: liked ? `（${charName}湊近看）「${spot}很好看！整組很有你的感覺。」` : `（${charName}歪頭）「好看是好看，不過${worry || '我覺得換個顏色會更適合你'}。」`,
        close: liked ? `（${charName}看著你的指尖，耳根有點紅）「${spot}……很適合你。」` : `（${charName}小聲說）「你選的我都喜歡，只是……${worry || '我更想看你戴別的顏色'}。」`,
        lover: liked ? `（${charName}握著你的手看了很久）「${spot}，我最喜歡這個。你戴什麼都好看，但這組是我的最愛。」` : `（${charName}笑著捏捏你的手指）「好看。不過${worry || '下次，讓我陪你一起挑吧'}，好嗎？」`
    }[g];
    return { line, score };
}
