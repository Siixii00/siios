// 約會的立繪：只存圖片網址（不存圖片本身，所以不佔空間，也不會讓備份變肥）。
// 每個角色、每個使用者身分有一張預設立繪，另外可以替幾種表情各設一張；約會時依心情換圖，沒設的表情用預設那張。
// 純函式，不碰 DOM 與資料庫，方便測試。
import { moodEmoji } from './dating-data.js';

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

export const okUrl = s => typeof s === 'string' && s.length <= MAX_URL && /^https?:\/\/[^\s"'<>]+$/i.test(s);

// 整理一個人的立繪：{ default, happy, … } 裡只留合法的網址
export function sanitizePortrait(raw) {
    const out = {};
    for (const k of KEYS) { const v = typeof raw?.[k] === 'string' ? raw[k].trim() : ''; if (okUrl(v)) out[k] = v; }
    return out;
}

// 整份存檔 { [角色或使用者 id]: 立繪 }
export function sanitizePortraits(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).map(([id, p]) => [id, sanitizePortrait(p)]).filter(([, p]) => Object.keys(p).length));
}

export const expressionOf = mood => EXPRESSIONS.find(e => e.emojis.includes(moodEmoji(mood)))?.key || '';

// 這個心情要顯示哪一張；沒有（連預設都沒有）回傳 ''，呼叫端就畫像素小人
export function portraitUrl(entry, mood = '') {
    const p = sanitizePortrait(entry);
    return p[expressionOf(mood)] || p.default || '';
}

// 編輯表單：預設加上每種表情，各一個網址欄
export const portraitFields = (entry = {}) => [
    { key: 'default', label: '預設立繪（網址）', value: entry.default || '', placeholder: 'https://…' },
    ...EXPRESSIONS.map(e => ({ key: e.key, label: `${e.label}（可不填）`, value: entry[e.key] || '', placeholder: 'https://…' }))
];

// 表單送出的內容 → { entry: 合法的立繪, bad: 填了但不是網址的欄位名稱 }；空白的欄位就是清除
export function parsePortraitForm(form) {
    const entry = {}, bad = [];
    portraitFields().forEach(({ key, label }) => {
        const v = String(form?.[key] ?? '').trim();
        if (!v) return;
        if (okUrl(v)) entry[key] = v; else bad.push(label.replace(/（.*$/, ''));
    });
    return { entry, bad };
}
