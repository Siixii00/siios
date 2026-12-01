// 角色自己設計谷子：提示詞與解析 AI 回覆。純函式，不碰瀏覽器與資料庫。
// AI 給的只是草稿：一律經 normalizeDesign 整理成合法格式；訂製要花她的零用錢，由 shop-core 檢查。
import { extractJson } from '../../core/json-extract.js';
import { KINDS, FINISHES } from './data.js';
import { normalizeDesign, SHAPES, MAX_LAYERS, designCost } from './design.js';

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

const priceTable = () => Object.entries(KINDS).map(([id, k]) => `${id}（${k.name}）$${k.base}`).join('、');
const finishTable = () => Object.entries(FINISHES).map(([id, f]) => `${id}（${f.name}）×${f.mult}`).join('、');

// state：{ balance }；hasAvatar：她有沒有設定頭像（沒有的話不能用 avatar 圖層）
export function buildDesignMessages({ systemPrompt = '', charName = '角色', userName = '用戶', state, hasAvatar = false, theme = '' }) {
    const rules = [
        '# 設計谷子',
        `你是「${charName}」，想自己設計一件谷子（周邊小物）。這是你自己的創作，用你自己的零用錢訂製（零用錢 $${state.balance}），不是用戶的錢。`,
        '想做什麼由你的個性決定：可以是你自己的興趣、心情、口頭禪，或跟你和用戶之間的回憶有關的紀念；不要是現成作品的角色或圖案。',
        theme ? `這次的靈感提示：${clip(theme, 60)}` : '',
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
        '- 排版要好看：文字不要蓋住主要圖案、重點在中間、顏色協調；文字與圖案都要在畫布範圍內。',
        '- name：作品名（14 字內）；why：用你的口吻說一句為什麼想做這個（30 字內）。',
        `- 這是虛擬的遊戲，不要把「${userName}」的真實金錢扯進來。`,
        '',
        '## 輸出格式（只輸出 JSON 物件，不要其他文字）',
        '{"name":"…","why":"…","kind":"badge","finish":"plain","bg":"#fff8f0","layers":[…]}'
    ].filter((l, i, a) => l !== '' || a[i - 1] !== '');
    return [
        { role: 'system', content: [systemPrompt, rules.join('\n')].filter(Boolean).join('\n\n') },
        { role: 'user', content: '設計一件你想做的谷子吧。' }
    ];
}

// 解析 AI 的草稿。回傳 { name, why, design } 或 null（讀不出來、或一個合法圖層都沒有）。
// 沒有頭像卻用了 avatar 圖層會被丟掉；有頭像的 avatar 圖層一律指向這個角色
export function parseDesignReply(text, { avatarRef = '', hasAvatar = false } = {}) {
    const j = extractJson(text);
    if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
    const layers = (Array.isArray(j.layers) ? j.layers : [])
        .filter(l => l && (l.type !== 'avatar' || hasAvatar) && l.type !== 'image') // 圖片圖層只有使用者能上傳
        .map(l => (l.type === 'avatar' ? { ...l, ref: avatarRef } : l));
    const design = normalizeDesign({ kind: KINDS[j.kind] ? j.kind : 'badge', finish: j.finish, bg: j.bg, layers });
    if (!design.layers.length) return null;
    return { name: clip(j.name, 14) || '無題', why: clip(j.why, 40), design };
}

// 訂製費用與是否負擔得起
export const costOf = (design, balance) => ({ price: designCost(design), affordable: designCost(design) <= balance });

// 存成角色記憶的一段話
export const designMemoryText = (charName, name, design, price) =>
    `${charName}自己設計並訂製了谷子「${name}」（${FINISHES[design.finish].name}${KINDS[design.kind].name}，花 $${price}）。`;
