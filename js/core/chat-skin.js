// 聊天裝扮：氣泡、背景、標題列、輸入列的外觀，加上使用者自己寫的 CSS。純函式（可在 node 測試）。
// 這些樣式會用分享碼傳給別人，所以 CSS 只作用在聊天室裡、不能連到外面：擋掉追蹤、跑出聊天室、假訊息。
import { splitTop } from './appearance-css.js';

export const SKIN_COLORS = ['chatBg', 'leftBg', 'leftText', 'rightBg', 'rightText', 'headerBg', 'headerText', 'inputBg', 'inputText'];
export const MAX_SKIN_CSS = 20000;
export const MAX_DECOR_TEXT = 12; // 別人分享的樣式，引號裡最多放幾個字
export const SHARE_PREFIX = 'SIIOSKIN1:';
const HEX = /^#[0-9a-fA-F]{6}$/;
const BG_IMAGE = /^data:image\/[a-z+.-]+;base64,[A-Za-z0-9+/=]+$/;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const oneOf = (v, list) => (list.includes(v) ? v : '');

// '' 或 null = 沒指定，跟著目前的聊天主題
export function normalizeSkin(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const noRadius = r.radius === null || r.radius === undefined || r.radius === '' || !Number.isFinite(Number(r.radius));
    const skin = {
        id: typeof r.id === 'string' ? r.id.slice(0, 40) : '',
        name: (typeof r.name === 'string' ? r.name.trim() : '').slice(0, 30),
        source: ['import', 'library'].includes(r.source) ? r.source : 'own', // 不是自己做的一律用嚴格規則；library＝從書庫取得，不能再分享
        bgImage: typeof r.bgImage === 'string' && BG_IMAGE.test(r.bgImage) ? r.bgImage : '',
        bgTile: !!r.bgTile,
        bgTone: oneOf(r.bgTone, ['light', 'dark']),
        author: r.source === 'library' && typeof r.author === 'string' ? r.author.trim().slice(0, 40) : '', // 作者筆名只認書庫給的
        radius: noRadius ? null : clamp(Math.round(Number(r.radius)), 0, 28),
        tail: oneOf(r.tail, ['tri', 'corner', 'none']),
        borderWidth: clamp(Math.round(Number(r.borderWidth)) || 0, 0, 4),
        borderColor: HEX.test(r.borderColor) ? r.borderColor : '',
        shadow: oneOf(r.shadow, ['none', 'soft', 'pop']),
        avatar: oneOf(r.avatar, ['circle', 'rounded', 'square', 'hide']),
        myFont: !!r.myFont,
        css: typeof r.css === 'string' ? r.css.slice(0, MAX_SKIN_CSS) : ''
    };
    for (const k of SKIN_COLORS) skin[k] = HEX.test(r[k]) ? r[k] : '';
    return skin;
}

// ───── CSS 的檢查與限定範圍 ─────

// data: 圖片的 url() 可以用；裡面不能有引號、括號、大括號、反斜線、空白
const DATA_URL = /url\(\s*(["']?)data:image\/[a-z+.-]+[;,][^"'(){}\\\s]*\1\s*\)/gi;
const FORBIDDEN = [
    [/\\/, '不能用反斜線（表情符號直接貼上就好）'],
    [/\/\*/, '註解沒有結束'],
    [/url\s*\(/i, '不能連到外部圖片，url() 只能放 data: 圖片'],
    [/image(-set)?\s*\(|cross-fade\s*\(|\bsrc\s*\(|element\s*\(|paint\s*\(/i, '不能用會載入外部檔案的函式'],
    [/\/\//, '不能放網址'],
    [/@import|@font-face|@namespace|@charset|@document/i, '不能用 @import、@font-face 這類規則'],
    [/expression\s*\(|javascript\s*:|-moz-binding|behavior\s*:/i, '不能放程式'],
    [/</, '不能放 < 符號']
];

// 切成最上層的區塊 [{ head, body }]。引號、括號裡藏大括號的寫法直接回傳錯誤，確保我們看到的結構和瀏覽器一樣
function parseBlocks(css) {
    const blocks = [], stack = [];
    let depth = 0, quote = '', from = 0, open = -1, head = '';
    for (let i = 0; i < css.length; i++) {
        const c = css[i];
        if (quote) {
            if (c === quote) quote = '';
            else if (c === '{' || c === '}' || c === '\n') return { error: '引號裡不能有大括號或換行' };
            continue;
        }
        if (c === '"' || c === "'") quote = c;
        else if (c === '(' || c === '[') stack.push(c === '(' ? ')' : ']');
        else if (c === ')' || c === ']') { if (stack.pop() !== c) return { error: '括號沒有成對' }; }
        else if (c === '{' || c === '}') {
            if (stack.length) return { error: '括號沒有成對' };
            if (c === '{') {
                if (!depth) { head = css.slice(from, i).trim(); open = i; }
                depth++;
            } else {
                if (!depth) return { error: '多了一個 }' };
                if (!--depth) { blocks.push({ head, body: css.slice(open + 1, i) }); from = i + 1; }
            }
        } else if (c === ';' && !depth && !stack.length) return { error: '規則外面不能放分號' };
    }
    if (quote) return { error: '引號沒有結束' };
    if (stack.length) return { error: '括號沒有成對' };
    if (depth) return { error: `少了 ${depth} 個 }` };
    if (css.slice(from).trim()) return { error: '有一段寫法缺少 { }' };
    return { blocks };
}

const ROOM = /^\.kakao-chat-bg(?![\w-])/; // 指聊天室本身
// 開頭是 ~ 或 +（或聊天室本身後面接 ~ +）會選到聊天室外面的東西
function escapesRoom(selector) {
    if (/^[~+]/.test(selector)) return true;
    if (!ROOM.test(selector)) return false;
    const rest = selector.replace(ROOM, '');
    let depth = 0, i = 0;
    for (; i < rest.length; i++) {
        if (rest[i] === '(' || rest[i] === '[') depth++;
        else if (rest[i] === ')' || rest[i] === ']') depth--;
        else if (!depth && /[\s>~+]/.test(rest[i])) break;
    }
    return /^\s*[~+]/.test(rest.slice(i));
}

const DECLARATION = /(?:"[^"]*"|'[^']*'|[^;"'])+/g;
const TEXT_SAFE = /^(font|font-family|grid-template|grid-template-areas)$/;
// 別人分享的樣式：除了字型和格線名稱，引號裡只能放很短的裝飾字（不然可以用 ::after 寫假訊息騙人輸入金鑰）
function longText(body) {
    for (const decl of body.match(DECLARATION) || []) {
        const colon = decl.indexOf(':');
        if (colon < 0) continue;
        const prop = decl.slice(0, colon).trim().toLowerCase(), value = decl.slice(colon + 1);
        if (TEXT_SAFE.test(prop)) continue;
        const text = (value.match(/"[^"]*"|'[^']*'/g) || []).map(s => s.slice(1, -1)).join('');
        if ([...text].length > MAX_DECOR_TEXT || (prop === 'content' && /var\s*\(/i.test(value))) return true;
    }
    return false;
}

const KEYFRAME_STEP = /^(from|to|\d+(\.\d+)?%)(\s*,\s*(from|to|\d+(\.\d+)?%))*$/i;
const GROUP_RULE = /^@(media|supports|container)\b/i;

function checkRules(css, untrusted, keyframes = false) {
    const { blocks, error } = parseBlocks(css);
    if (error) return error;
    for (const { head, body } of blocks) {
        if (!head) return '有一個 { 前面沒有寫要套用在哪裡';
        if (head.startsWith('@')) {
            const frames = /^@(-webkit-)?keyframes\s+[\w-]+$/i.test(head);
            if (keyframes || (!frames && !GROUP_RULE.test(head))) return '只支援 @media、@supports、@container、@keyframes';
            const inner = checkRules(body, untrusted, frames);
            if (inner) return inner;
            continue;
        }
        if (body.includes('{')) return '大括號裡不能再放大括號';
        if (keyframes ? !KEYFRAME_STEP.test(head) : splitTop(head).some(escapesRoom)) return keyframes ? '@keyframes 裡只能寫 from、to、百分比' : '不能選到聊天室外面（開頭的 ~ 或 +）';
        if (untrusted && longText(body)) return `分享來的樣式，引號裡最多 ${MAX_DECOR_TEXT} 個字`;
    }
    return '';
}

// 通過就回傳 { ok, css }，css 是拿掉註解後、實際會套用的內容
export function checkSkinCss(input, { untrusted = false } = {}) {
    const raw = String(input ?? '');
    if (raw.length > MAX_SKIN_CSS) return { ok: false, error: `CSS 太長（最多 ${MAX_SKIN_CSS} 字）` };
    const css = raw.replace(/\/\*[\s\S]*?\*\//g, ' ');
    const rest = css.replace(DATA_URL, ' ');
    const hit = FORBIDDEN.find(([re]) => re.test(rest));
    if (hit) return { ok: false, error: hit[1] };
    if (untrusted && /data:/i.test(css)) return { ok: false, error: '分享來的樣式不能帶圖片（data:）' };
    const error = checkRules(css, untrusted);
    return error ? { ok: false, error } : { ok: true, css };
}

// 把（已通過檢查的）CSS 每個選擇器限定在 scope 裡
export function scopeSkinCss(css, scope) {
    const one = s => (ROOM.test(s) ? s.replace(ROOM, scope) : `${scope} ${s}`);
    return (parseBlocks(css).blocks || []).map(({ head, body }) => {
        if (GROUP_RULE.test(head)) return `${head} {\n${scopeSkinCss(body, scope)}\n}`;
        if (head.startsWith('@')) return `${head} {${body}}`;
        return `${splitTop(head).map(one).join(', ')} {${body}}`;
    }).join('\n');
}

// ───── 產生樣式 ─────

const VARS = { chatBg: '--kakao-chat-bg', leftBg: '--kakao-bubble-left-bg', leftText: '--kakao-bubble-left-text', rightBg: '--kakao-bubble-right-bg', rightText: '--kakao-bubble-right-text', inputBg: '--kakao-input-bg', inputText: '--kakao-input-text' };
const SHADOWS = { none: 'none', soft: '0 4px 14px rgba(0, 0, 0, 0.14)', pop: '3px 3px 0 rgba(0, 0, 0, 0.35)' };
const AVATARS = { circle: '50%', rounded: '12px', square: '0' };
const NOT_ICON = ':not(i):not(.material-icons):not(.material-symbols-outlined):not([class^="fa"]):not([class*=" fa-"])';

export function skinCss(raw, scope) {
    const s = normalizeSkin(raw);
    const rules = [];
    const at = sel => sel.split(', ').map(x => `${scope} ${x}`).join(', ');
    const bubbles = '.kakao-bubble-left, .kakao-bubble-right';

    const vars = Object.entries(VARS).filter(([k]) => s[k]).map(([k, v]) => `${v}: ${s[k]}`);
    if (vars.length) rules.push(`${scope} { ${vars.join('; ')}; }`);
    if (s.bgImage) rules.push(`${scope} { background-image: url("${s.bgImage}") !important; background-repeat: ${s.bgTile ? 'repeat' : 'no-repeat'} !important; background-size: ${s.bgTile ? '260px auto' : 'cover'} !important; background-position: center !important; }`);
    if (s.headerBg) rules.push(`${at('.kakao-header, .kakao-chat-input-area')} { background: ${s.headerBg} !important; }`);
    if (s.headerText) rules.push(`${at('.kakao-header, .kakao-header h1, .kakao-header button, .kakao-chat-input-area button:not(.kakao-send-btn)')} { color: ${s.headerText} !important; }`);
    if (s.radius !== null) rules.push(`${at(bubbles)} { border-radius: ${s.radius}px !important; }`);
    if (s.tail === 'none' || s.tail === 'corner') rules.push(`${at('.kakao-bubble-left::after, .kakao-bubble-right::after')} { display: none !important; }`);
    if (s.tail === 'corner') rules.push(`${at('.kakao-bubble-left')} { border-top-left-radius: 4px !important; }\n${at('.kakao-bubble-right')} { border-top-right-radius: 4px !important; }`);
    if (s.borderWidth) {
        rules.push(`${at(bubbles)} { border: ${s.borderWidth}px solid ${s.borderColor || 'rgba(0, 0, 0, 0.6)'}; }`);
        rules.push(`${at('.kakao-bubble-left::after')} { left: -${8 + s.borderWidth}px; }\n${at('.kakao-bubble-right::after')} { right: -${8 + s.borderWidth}px; }`);
    }
    if (s.shadow) rules.push(`${at(bubbles)} { box-shadow: ${SHADOWS[s.shadow]} !important; }`);
    if (s.avatar === 'hide') rules.push(`${at('.kakao-message-avatar')} { display: none !important; }`);
    else if (s.avatar) rules.push(`${at('.kakao-message-avatar')} { border-radius: ${AVATARS[s.avatar]} !important; }`);
    if (s.myFont) rules.push(`${scope}, ${scope} :where(*${NOT_ICON}) { font-family: "SxUserFont", "Noto Sans TC", sans-serif !important; }`);

    const own = checkSkinCss(s.css, { untrusted: s.source !== 'own' });
    if (own.ok && own.css.trim()) rules.push(scopeSkinCss(own.css, scope));

    // 保護：裝飾用的 ::before／::after 點得穿；返回鈕所在的標題列不會被藏掉或蓋住
    rules.push(`${scope}::before, ${scope}::after, ${scope} *::before, ${scope} *::after { pointer-events: none !important; }`);
    rules.push(`#app ${scope} .kakao-header { display: flex !important; visibility: visible !important; opacity: 1 !important; transform: none !important; top: 0 !important; z-index: 60 !important; pointer-events: auto !important; }`);
    // 訊息區自己一層、輸入列固定層級：裡面的東西調再高的 z-index 也蓋不過標題列
    rules.push(`#app ${scope} > main { isolation: isolate !important; }`);
    rules.push(`#app ${scope} > .kakao-chat-input-area { z-index: 50 !important; }`);
    // 桌面模式的底部面板是 z-index 10（shared.css），標題列不能比它高
    rules.push(`body.desktop-mode #app ${scope} .kakao-header { z-index: 10 !important; }\nbody.desktop-mode #app ${scope} > .kakao-chat-input-area { z-index: 9 !important; }`);
    rules.push(`#app ${scope} .kakao-header button:first-child { display: flex !important; visibility: visible !important; opacity: 1 !important; transform: none !important; pointer-events: auto !important; }`);
    return rules.join('\n');
}

// 聊天室底色偏深還是偏淺（名字、日期要用白字還是黑字）；'' = 跟主題
export function skinTone(raw) {
    const s = normalizeSkin(raw);
    if (s.bgImage) return s.bgTone;
    if (!s.chatBg) return '';
    const [r, g, b] = [1, 3, 5].map(i => parseInt(s.chatBg.slice(i, i + 2), 16));
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.4 ? 'dark' : 'light';
}

// ───── 分享碼（不帶背景圖） ─────

// 分享出去的部分：不帶 id、來源、背景圖
export function shareFields(raw) {
    const { id, source, author, bgImage, bgTile, bgTone, ...rest } = normalizeSkin(raw);
    return rest;
}
export function encodeShare(raw) {
    const rest = shareFields(raw);
    let bin = '';
    for (const byte of new TextEncoder().encode(JSON.stringify(rest))) bin += String.fromCharCode(byte);
    return SHARE_PREFIX + btoa(bin);
}

export function decodeShare(text) {
    const t = String(text || '').trim();
    if (!t.startsWith(SHARE_PREFIX)) return { ok: false, error: '這不是聊天裝扮的分享碼（開頭是 SIIOSKIN1:）' };
    let obj = null;
    try {
        if (t.length <= 200000) obj = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.slice(SHARE_PREFIX.length).replace(/\s+/g, '')), c => c.charCodeAt(0))));
    } catch { /* 下面統一回報 */ }
    if (!obj || typeof obj !== 'object') return { ok: false, error: '分享碼不完整或被改過' };
    const checked = checkSkinCss(obj.css, { untrusted: true });
    if (!checked.ok) return { ok: false, error: '裡面的 CSS 不能用：' + checked.error };
    return { ok: true, skin: { ...normalizeSkin(obj), id: '', bgImage: '', source: 'import', author: '' } };
}
