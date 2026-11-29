// 使用者自己的配色：底色、文字色（強調色用原本的「主題色」）。純函式（可在 node 測試）。
// 約會、宅家、農場的介面不再各自寫死顏色，而是讀 --sx-* 變數；使用者沒選的就沒有變數，各 App 用自己原本的顏色。
// 這些變數也可以在自訂 CSS 裡直接寫（甚至只在某個 App 底下覆蓋），例如 body[data-app="farm"] { --sx-accent: #d33; }
import { hexToRgb } from './appearance-colors.js';

// 一鍵套用的配色組合：主題色 + 底色 + 文字色（只是起點，套用後三個顏色都能再單獨改）
export const PALETTES = [
    { id: 'wa', name: '和風', color: '#B4503F', bg: '#F6F1E7', ink: '#2A2622' },
    { id: 'sakura', name: '櫻', color: '#D9608A', bg: '#FCEFF2', ink: '#5A2A3A' },
    { id: 'matcha', name: '抹茶', color: '#5E8C4A', bg: '#EDF2E3', ink: '#2F3A25' },
    { id: 'sea', name: '海', color: '#3E7CB1', bg: '#E8F1F7', ink: '#1F3447' },
    { id: 'night', name: '夜', color: '#E0A458', bg: '#24211E', ink: '#EFE8DA' }
];

const hex2 = n => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0');
const toHex = ({ r, g, b }) => '#' + hex2(r) + hex2(g) + hex2(b);

// a 和 b 兩個顏色混在一起，t 是 b 的比例（0～1）
export function mixHex(a, b, t) {
    const x = hexToRgb(a), y = hexToRgb(b);
    if (!x || !y) return a;
    return toHex({ r: x.r + (y.r - x.r) * t, g: x.g + (y.g - x.g) * t, b: x.b + (y.b - x.b) * t });
}

export function lightness(hex) {
    const c = hexToRgb(hex);
    return c ? (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255 : 0.5;
}

const DARK_INK = '#2A2622', LIGHT_INK = '#EFE8DA';
// 這個底色上讀得清楚的字色
export const readableInk = bg => (lightness(bg) > 0.5 ? DARK_INK : LIGHT_INK);

const rgba = (hex, a) => { const c = hexToRgb(hex); return `rgba(${c.r}, ${c.g}, ${c.b}, ${a})`; };

// 要寫進 :root 的 --sx-* 宣告。accent、bg、ink 都可以是空的（空的就不產生變數，各 App 用自己原本的顏色）
export function paletteVars({ accent, bg, ink } = {}) {
    const out = [];
    const base = bg || '#FFFFFF';
    if (bg) {
        const text = ink || readableInk(bg);
        out.push(`--sx-bg: ${bg}`, `--sx-bg-deep: ${mixHex(bg, text, 0.08)}`, `--sx-card: ${mixHex(bg, '#FFFFFF', lightness(bg) > 0.5 ? 0.55 : 0.07)}`);
        if (!ink) out.push(...inkVars(text));
    }
    if (ink) out.push(...inkVars(ink));
    if (accent) out.push(`--sx-accent: ${accent}`, `--sx-accent-soft: ${mixHex(accent, base, 0.78)}`, `--sx-on-accent: ${lightness(accent) > 0.62 ? DARK_INK : '#FFFFFF'}`);
    return out;
}

// 整段要放進頁面的 CSS：:root 的 --sx-* 變數，加上這三個 App 的標題列（用的是 iOS 共用變數，不是 --sx-*）改成跟著使用者的配色。什麼都沒指定就回傳空字串
export function paletteCss(p = {}) {
    const vars = paletteVars(p);
    if (!vars.length) return '';
    const head = [];
    if (p.bg) head.push('--ios-nav-bg: var(--sx-bg)');
    if (p.bg || p.ink) head.push('--ios-border: var(--sx-line)', '--ios-text: var(--sx-ink)');
    if (p.accent) head.push('--ios-blue: var(--sx-accent)');
    const rules = [`:root { ${vars.join('; ')}; }`];
    if (head.length) rules.push(`:is(.dating-app, .home-app, .farm-app) { ${head.join('; ')}; }`);
    return rules.join('\n');
}

const inkVars = ink => [`--sx-ink: ${ink}`, `--sx-ink-soft: ${rgba(ink, 0.68)}`, `--sx-line: ${rgba(ink, 0.14)}`];
