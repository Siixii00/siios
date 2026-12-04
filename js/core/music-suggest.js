// 請角色幫忙定調性與取名。這會花 token，所以預設完全不呼叫 AI，只有使用者按了按鈕才呼叫一次。
// 這個檔案只有純函式（組提示詞、讀回覆），沒有任何網路請求；呼叫在 apps/music/studio.js 的按鈕裡。
import { extractJson } from './json-extract.js';
import { MODES, TIMBRES, DRUM_STYLES, KEY_NAMES, describeParams } from './music-compose.js';
import { MAX_NAME } from './music-library.js';

const NATURAL = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

// 'A'、'Bb'、'f#'、'Eb 小調' → 0～11（C＝0）；讀不懂回 null
export function parseKey(v) {
    const m = /^\s*([A-Ga-g])\s*([#♯b♭]?)/.exec(String(v ?? ''));
    if (!m) return null;
    return (NATURAL[m[1].toUpperCase()] + ({ '#': 1, '♯': 1, b: -1, '♭': -1 }[m[2]] || 0) + 12) % 12;
}

const idOf = (table, v) => {
    const s = String(v ?? '').trim();
    return Object.keys(table).find(id => id === s.toLowerCase() || table[id].label === s) || null;
};

// 讀回覆：只收讀得懂的欄位（曲名、音階、調、速度、音色、鼓組），其他丟掉；一個都沒有就回 null
export function parseSuggestion(text) {
    const j = extractJson(text);
    if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
    const out = {};
    const title = String(j.title ?? '').replace(/[《》「」『』"“”]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
    if (title) out.title = title;
    const mode = idOf(MODES, j.mode); if (mode) out.mode = mode;
    const key = parseKey(j.key); if (key !== null) out.key = key;
    const bpm = Number(j.bpm); if (Number.isFinite(bpm) && bpm > 0) out.bpm = Math.min(180, Math.max(50, Math.round(bpm)));
    const timbre = idOf(TIMBRES, j.timbre); if (timbre) out.timbre = timbre;
    const drums = idOf(DRUM_STYLES, j.drums); if (drums) out.drums = drums;
    return Object.keys(out).length ? out : null;
}

// 角色的簡短設定（只帶名稱、性格、說話風格，不帶記憶與世界書，省 token）
export function personaOf(character) {
    if (!character?.name) return '你是一位愛音樂的朋友。';
    return [`你是「${character.name}」。`, character.personality && `性格：${String(character.personality).slice(0, 150)}。`, character.speech_style && `說話風格：${String(character.speech_style).slice(0, 100)}。`].filter(Boolean).join('');
}

export function buildSuggestMessages({ persona = '', mood = '', params }) {
    const list = table => Object.entries(table).map(([id, v]) => `${id}（${v.label}）`).join('、');
    const system = `${persona}

你正在幫使用者的作曲室替一首曲子定調性、取名字。只輸出一個 JSON 物件，不要說明、不要程式碼區塊。欄位：
"title": 曲名，繁體中文 12 字內，不加書名號；
"mode": ${list(MODES)} 其中一個；
"key": ${KEY_NAMES.join('、')} 其中一個；
"bpm": 50 到 180 的整數；
"timbre": ${list(TIMBRES)} 其中一個；
"drums": ${list(DRUM_STYLES)} 其中一個。`;
    const user = `${mood ? `想要的感覺：${mood}` : '沒有特別要求，照你的喜好。'}\n目前這首：${describeParams(params)}`;
    return [{ role: 'system', content: system }, { role: 'user', content: user }];
}
