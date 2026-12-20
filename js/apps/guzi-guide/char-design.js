// 角色自己設計谷子：提示詞與解析 AI 回覆。純函式，不碰瀏覽器與資料庫。
// AI 給的只是草稿：一律經 normalizeDesign 整理成合法格式（有固定窗的商品，越界的圖層再移進最近的窗）；訂製要花她的零用錢，由 shop-core 檢查。
import { extractJson } from '../../core/json-extract.js';
import { KINDS, FINISHES, selectable } from './data.js';
import { normalizeDesign, fitToWindows, SHAPES, MAX_LAYERS, BASE_SIZE, designCost } from './design.js';
import { slotsOf } from './canvas-render.js';
import { formKinds, isSolid, solidOf } from './form3d.js';
import { MAX_TRACKS } from './disc-core.js';

// 一次設計的版本數
export const VERSIONS = 3;

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

const priceTable = () => Object.entries(KINDS).filter(([id]) => selectable(id)).map(([id, k]) => `${id}（${k.name}）$${k.base}`).join('、');
const finishTable = () => Object.entries(FINISHES).map(([id, f]) => `${id}（${f.name}）×${f.mult}`).join('、');

// 版面固定的種類（拍立得家族、應援扇）：每個位置的圖案中心、scale 上限（無條件捨去，才不會超過那一格）與文字的 y。
// 位置由畫布端的 slotsOf 算出，跟編輯器新增圖層放的位置一樣；其他種類正中央就能印，不必特別交代
const f2 = n => n.toFixed(2);
const layoutLines = () => Object.entries(KINDS).flatMap(([id, k]) => {
    const slots = selectable(id) && slotsOf(id);
    if (!slots) return [];
    const where = slots.map((s, i) => `${slots.length > 1 ? `${i + 1}. ` : ''}圖案中心 (${f2(s.x)}, ${f2(s.y)})${s.fit ? `、scale 不超過 ${Math.floor((s.fit / BASE_SIZE) * 10) / 10}` : ''}、文字 y ${f2(s.ty)}`);
    return [`  - ${id}（${k.name}）：${where.join('　')}`];
});

// 立體實物（扭蛋、亞克力立方、棉花娃娃）與音樂周邊（CD、黑膠、卡帶）多一個 parts：每一種有哪些部位、可以填什麼（顏色或款式），
// 部位表在 form3d.js；音樂周邊再多一個 disc（專輯名、歌手、曲目，印在背面）
const solidLines = () => formKinds().filter(id => isSolid(id) && selectable(id)).map(id => {
    const s = solidOf(id), fields = s.parts.map(p => `"${p.key}":"${p.choices ? p.choices.map(([c]) => c).join('｜') : '#rrggbb'}"`).join(',');
    const disc = s.disc ? `；disc {"name":"專輯名","artist":"歌手","tracks":["曲名",…]}（最多 ${MAX_TRACKS} 首，曲名與專輯名都是你自己編的，只是名字，不是真的音樂）` : '';
    return `  - ${id}（${KINDS[id].name}）：bg 是${s.main.label}；parts {${fields}}＝${s.parts.map(p => p.label).join('、')}${disc}`;
});

// state：{ balance }；hasAvatar：她有沒有設定頭像（沒有的話不能用 avatar 圖層）
// count > 1：一次設計好幾個不同的版本，包在 { "versions": [...] } 裡
export function buildDesignMessages({ systemPrompt = '', charName = '角色', userName = '用戶', state, hasAvatar = false, theme = '', count = 1 }) {
    const rules = [
        '# 設計谷子',
        `你是「${charName}」，想自己設計一件谷子（周邊小物）。這是你自己的創作，用你自己的零用錢訂製（零用錢 $${state.balance}），不是用戶的錢。`,
        '想做什麼由你的個性決定：可以是你自己的興趣、心情、口頭禪，或跟你和用戶之間的回憶有關的紀念；不要是現成作品的角色或圖案。',
        theme ? `這次的靈感提示：${clip(theme, 60)}` : '',
        count > 1 ? `這次要一次設計 ${count} 個不同的版本讓用戶挑：種類、配色與想法至少要有兩項不同，每個版本都要完整，不要只改一點點。` : '',
        '',
        '## 規格',
        `- kind（種類與基本價）：${priceTable()}。`,
        `- finish（工藝與價格倍率）：${finishTable()}。訂製費用 ＝ 種類基本價 × 工藝倍率，不能超過你的零用錢，所以預算少就選便宜的種類或一般工藝。`,
        '- bg：底色，#rrggbb。',
        `- layers：最多 ${MAX_LAYERS} 個圖層（建議 3～7 個），先寫的在下面。座標 x、y 是 0～1 的比例（x 從左、y 從上，0.5 是正中央）；scale 是大小倍率（0.2～4，1 約為畫布寬的 30%）；rot 是旋轉角度（-180～180）；opacity 0.1～1；color 是 #rrggbb。`,
        '  - {"type":"text","text":"最多 12 個字的繁體中文","x":0.5,"y":0.8,"scale":1,"rot":0,"color":"#5b4636"}',
        '  - {"type":"emoji","text":"一到兩個 emoji","x":0.5,"y":0.4,"scale":2}',
        `  - {"type":"shape","shape":"${SHAPES.join('｜')}","x":0.5,"y":0.5,"scale":3,"color":"#f4d9a6","opacity":0.6}（拿來當背景色塊或裝飾）`,
        hasAvatar ? '  - {"type":"avatar","x":0.5,"y":0.45,"scale":2.2}（放上你自己的頭像）' : '  - 你沒有設定頭像，不要用 avatar 圖層。',
        '- 有些種類版面是固定的，只有指定的位置印得到圖（放在別處會被裁掉、看不到，或落在空白處）。選到它們就照下面的位置放，每個位置放一個主圖案或貼圖，不要把一個大圖案放在正中央：',
        ...layoutLines(),
        '- 立體實物與音樂周邊是 3D 的小東西：bg 是它的主色，圖層只印在「臉」或封面上（位置照上面的表）；另外多給 parts 物件決定其他部位的顏色與款式，沒給的用預設值；音樂周邊還要給 disc，背面會自動排成曲目表。其他種類不要給 parts 與 disc：',
        ...solidLines(),
        '- 排版要好看：文字不要蓋住主要圖案、重點在中間、顏色協調；文字與圖案都要在畫布範圍內。',
        '- name：作品名（14 字內）；why：用你的口吻說一句為什麼想做這個（30 字內）。',
        `- 這是虛擬的遊戲，不要把「${userName}」的真實金錢扯進來。`,
        '',
        '## 輸出格式（只輸出 JSON 物件，不要其他文字）',
        count > 1 ? `{"versions":[{"name":"…","why":"…","kind":"badge","finish":"plain","bg":"#fff8f0","layers":[…]}，共 ${count} 個]}`
            : '{"name":"…","why":"…","kind":"badge","finish":"plain","bg":"#fff8f0","layers":[…]}'
    ].filter((l, i, a) => l !== '' || a[i - 1] !== '');
    return [
        { role: 'system', content: [systemPrompt, rules.join('\n')].filter(Boolean).join('\n\n') },
        { role: 'user', content: count > 1 ? `設計 ${count} 個你想做的谷子版本吧。` : '設計一件你想做的谷子吧。' }
    ];
}

// 把一份草稿（已解析的 JSON 物件）整理成 { name, why, design }，一個合法圖層都沒有就回傳 null。
// 沒有頭像卻用了 avatar 圖層會被丟掉；有頭像的 avatar 圖層一律指向這個角色
function fromJson(j, { avatarRef = '', hasAvatar = false } = {}) {
    const layers = (Array.isArray(j.layers) ? j.layers : [])
        .filter(l => l && (l.type !== 'avatar' || hasAvatar) && l.type !== 'image') // 圖片圖層只有使用者能上傳
        .map(l => (l.type === 'avatar' ? { ...l, ref: avatarRef } : l));
    const design = normalizeDesign({ kind: KINDS[j.kind] ? j.kind : 'badge', finish: j.finish, bg: j.bg, parts: j.parts, disc: j.disc, layers });
    const slots = slotsOf(design.kind);
    design.layers = design.layers.map(l => fitToWindows(slots, l));
    if (!design.layers.length) return null;
    return { name: clip(j.name, 14) || '無題', why: clip(j.why, 40), design };
}

// 解析 AI 的草稿。回傳 { name, why, design } 或 null（讀不出來、或一個合法圖層都沒有）
export function parseDesignReply(text, opts = {}) {
    const j = extractJson(text);
    return !j || typeof j !== 'object' || Array.isArray(j) ? null : fromJson(j, opts);
}

// 解析一次設計好幾個版本的回覆：{ versions: [...] }、純陣列、或只給了一份都收；壞掉的版本略過，最多留 max 個
export function parseDesignReplies(text, { max = VERSIONS, ...opts } = {}) {
    const j = extractJson(text);
    const list = Array.isArray(j) ? j : Array.isArray(j?.versions) ? j.versions : j && typeof j === 'object' ? [j] : [];
    return list.map(x => (x && typeof x === 'object' && !Array.isArray(x) ? fromJson(x, opts) : null)).filter(Boolean).slice(0, max);
}

// 訂製費用與是否負擔得起
export const costOf = (design, balance) => ({ price: designCost(design), affordable: designCost(design) <= balance });

// 存成角色記憶的一段話
export const designMemoryText = (charName, name, design, price) =>
    `${charName}自己設計並訂製了谷子「${name}」（${FINISHES[design.finish].name}${KINDS[design.kind].name}，花 $${price}）。`;
