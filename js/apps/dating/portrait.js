// 約會的立繪：只存圖片網址（不存圖片本身，所以不佔空間，也不會讓備份變肥）。
// 每個角色、每個使用者身分有一套預設立繪（一張預設圖，另外可以替幾種表情各設一張）；
// 也可以替某種上衣（制服、浴衣…）另外加一套：像素小人穿上那種上衣時換成那一套。約會時依心情換表情，沒設的表情用該套的預設圖。
// 存檔格式：{ default, happy, …, byTop: { [上衣編號]: { default, happy, … } } }。純函式，不碰 DOM 與資料庫，方便測試。
import { moodEmoji } from './dating-data.js';
import { TOPS } from './pixel.js';

// 表情對應 moodEmoji 的結果（角色回覆裡的 <mood>）；平靜、睏、沒有心情都用預設那張
export const EXPRESSIONS = [
    { key: 'happy', label: '開心', emojis: ['😊', '✨', '🥹'] },
    { key: 'shy', label: '害羞', emojis: ['😳'] },
    { key: 'sad', label: '難過', emojis: ['😢'] },
    { key: 'angry', label: '生氣', emojis: ['😠'] },
    { key: 'surprised', label: '驚訝', emojis: ['😲'] }
];
const KEYS = ['default', ...EXPRESSIONS.map(e => e.key)];
const MAX_URL = 2000;
const MAX_DESC = 60;
// 外貌敘述（AI 看圖寫的一句話，約會時角色只讀這句）：整理空白、60 字內
const cleanDesc = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, MAX_DESC) : '');

export const okUrl = s => typeof s === 'string' && s.length <= MAX_URL && /^https?:\/\/[^\s"'<>]+$/i.test(s);

// 一套立繪：{ default, happy, … } 裡只留合法的網址
function sanitizeSet(raw) {
    const out = {};
    for (const k of KEYS) { const v = typeof raw?.[k] === 'string' ? raw[k].trim() : ''; if (okUrl(v)) out[k] = v; }
    return out;
}

// 整理一個人的立繪：預設那套，加上各種上衣各自的一套（上衣編號要在 TOPS 範圍內，沒有任何合法網址的套不留）
export function sanitizePortrait(raw) {
    const out = sanitizeSet(raw), byTop = {};
    if (raw?.byTop && typeof raw.byTop === 'object') {
        for (const [k, v] of Object.entries(raw.byTop)) {
            const set = sanitizeSet(v);
            if (/^\d+$/.test(k) && Number(k) < TOPS.length && Object.keys(set).length) byTop[Number(k)] = set;
        }
    }
    const body = Object.keys(byTop).length ? { ...out, byTop } : out, desc = cleanDesc(raw?.desc);
    return desc && Object.keys(body).length ? { ...body, desc } : body; // 沒有任何立繪網址，敘述就沒有意義，不留
}

// 整份存檔 { [角色或使用者 id]: 立繪 }
export function sanitizePortraits(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).map(([id, p]) => [id, sanitizePortrait(p)]).filter(([, p]) => Object.keys(p).length));
}

export const expressionOf = mood => EXPRESSIONS.find(e => e.emojis.includes(moodEmoji(mood)))?.key || '';

// 這個心情、這種上衣顯示哪一張：有那種上衣的一套就用那一套（那套裡先找這個表情，再找它的預設），
// 沒有（或那套兩樣都沒有）就用預設那套；都沒有回傳 ''，呼叫端就畫像素小人
export function portraitUrl(entry, mood = '', top = -1) {
    const p = sanitizePortrait(entry), key = expressionOf(mood), set = p.byTop?.[top];
    return (set && (set[key] || set.default)) || p[key] || p.default || '';
}

// 編輯時選要改哪一套：'base' 是預設那套，其餘是上衣編號（字串）
export const setOf = (entry, which) => {
    const { byTop, desc, ...base } = sanitizePortrait(entry); // 敘述不屬於任何一套，不混進網址欄位
    return which === 'base' ? base : byTop?.[which] || {};
};
export function putSet(entry, which, set) {
    const { byTop, ...base } = sanitizePortrait(entry), clean = sanitizeSet(set);
    if (which === 'base') return sanitizePortrait({ ...clean, desc: base.desc, byTop });
    const next = { ...byTop };
    if (Object.keys(clean).length) next[which] = clean; else delete next[which];
    return sanitizePortrait({ ...base, byTop: next });
}
export const portraitDesc = entry => sanitizePortrait(entry).desc || '';
export function putDesc(entry, text) {
    const { desc, ...rest } = sanitizePortrait(entry);
    return sanitizePortrait(cleanDesc(text) ? { ...rest, desc: text } : rest);
}
// 請 AI 看圖時送哪一張：預設那張；沒有預設就找第一張有設的（先表情、再各種上衣的那幾套）
export function describeUrl(entry) {
    const p = sanitizePortrait(entry);
    return p.default || KEYS.map(k => p[k]).find(Boolean) || Object.values(p.byTop || {}).flatMap(s => KEYS.map(k => s[k])).find(Boolean) || '';
}
export function portraitSets(entry) {
    const mark = set => (Object.keys(set).length ? '・已設定' : '');
    return [{ value: 'base', label: `預設（沒有對應的衣服時用）${mark(setOf(entry, 'base'))}` },
        ...TOPS.map((name, i) => ({ value: String(i), label: `穿「${name}」時${mark(setOf(entry, String(i)))}` }))];
}

// 編輯表單：預設加上每種表情，各一個網址欄
export const portraitFields = (entry = {}) => [
    { key: 'default', label: '預設立繪（網址）', value: entry.default || '', placeholder: 'https://…' },
    ...EXPRESSIONS.map(e => ({ key: e.key, label: `${e.label}（可不填）`, value: entry[e.key] || '', placeholder: 'https://…' }))
];

// 表單送出的內容 → { entry: 合法的一套, bad: 填了但不是網址的欄位名稱 }；空白的欄位就是清除
export function parsePortraitForm(form) {
    const entry = {}, bad = [];
    portraitFields().forEach(({ key, label }) => {
        const v = String(form?.[key] ?? '').trim();
        if (!v) return;
        if (okUrl(v)) entry[key] = v; else bad.push(label.replace(/（.*$/, ''));
    });
    return { entry, bad };
}
