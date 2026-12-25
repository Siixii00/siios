import { fold, foldRe } from '../../core/zh-fold.js';
// 美甲的共用資料：花紋、質感、裝飾、調色盤，顏色與名字的轉換，角色的風格（依個性挑色與花紋），解析角色回的意見。
// 舊版（五根手指、一種甲型）的設計格式也還留在這裡，用來把舊的收藏轉成新版（見 nail-salon.js）。純資料與文字，不碰 DOM。

export const FINGERS = ['拇指', '食指', '中指', '無名指', '小指'];
export const SHAPES = ['圓形', '方圓形', '方形', '杏仁形', '尖形', '芭蕾形'];
export const LENGTHS = ['短', '中', '長'];
export const FINISHES = ['光澤', '霧面', '貓眼', '鏡面', '珠光', '透膚'];
export const PATTERNS = ['純色', '法式', '漸層', '條紋', '圓點', '星星', '愛心', '花朵', '大理石', '格紋', '蕾絲', '閃粉'];
export const DECORS = ['無', '水鑽', '珍珠', '鉚釘', '蝴蝶結', '金箔'];
export const PALETTE = [
    { name: '裸粉', hex: '#f2b8b0' }, { name: '奶茶', hex: '#c8a58a' }, { name: '純白', hex: '#fbf7f0' }, { name: '牛奶藍', hex: '#cfe3f3' },
    { name: '薄荷', hex: '#8fd1b5' }, { name: '嫩黃', hex: '#f6e08a' }, { name: '櫻花粉', hex: '#f7a8c4' }, { name: '珊瑚', hex: '#f08a78' },
    { name: '酒紅', hex: '#8f2f3f' }, { name: '玫瑰紅', hex: '#c8365a' }, { name: '薰衣草', hex: '#b9a6e0' }, { name: '星空藍', hex: '#4a5a9a' },
    { name: '墨黑', hex: '#2b2830' }, { name: '焦糖', hex: '#a8683a' }, { name: '橄欖綠', hex: '#6b7a45' }, { name: '香檳金', hex: '#e6c15a' }, { name: '銀灰', hex: '#b8bcc4' }
];

export const seeded = seed => {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

const isHex = s => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

// 任何顏色說成一個名字：很接近調色盤的就直接用，否則說「接近 ○○」（模型看不到圖，只看得到這些字）
export function nameColor(hex) {
    if (!isHex(hex)) return '';
    const a = rgb(hex);
    let best = PALETTE[0], bd = Infinity;
    for (const p of PALETTE) { const b = rgb(p.hex), d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (d < bd) { bd = d; best = p; } }
    return bd < 30 ? best.name : `接近${best.name}的顏色`;
}

// 數字或名字都接受（模型可能回「杏仁」、「杏仁形」或 3）；對不上就用預設
export function matchName(list, v, d = 0) {
    if (Number.isInteger(v) && v >= 0 && v < list.length) return v;
    const s = String(v ?? '').trim();
    if (!s) return d;
    const want = fold(s), names = list.map(x => fold(x));
    const exact = names.indexOf(want);
    if (exact >= 0) return exact;
    const part = names.findIndex(x => want.includes(x) || x.includes(want));
    return part >= 0 ? part : d;
}
// 顏色接受色碼或調色盤裡的名字
export const toHex = (v, d) => isHex(v) ? v.toLowerCase() : (PALETTE.find(p => fold(v).includes(fold(p.name)))?.hex || d);

export const defaultFinger = () => ({ base: '#f2b8b0', accent: '#fbf7f0', pattern: 0, finish: 0, decor: 0 });
export const defaultDesign = () => ({ id: '', name: '我的美甲', shape: 3, length: 1, by: 'me', note: '', fingers: FINGERS.map(defaultFinger) });

export function sanitizeDesign(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const clamp = (list, v, d) => Number.isInteger(v) && v >= 0 && v < list.length ? v : d;
    const fingers = FINGERS.map((_, i) => {
        const f = src.fingers?.[i] || {}, d = defaultFinger();
        return { base: toHex(f.base, d.base), accent: toHex(f.accent, d.accent), pattern: clamp(PATTERNS, f.pattern, 0), finish: clamp(FINISHES, f.finish, 0), decor: clamp(DECORS, f.decor, 0) };
    });
    return {
        id: typeof src.id === 'string' ? src.id.slice(0, 40) : '',
        name: String(src.name ?? '').trim().slice(0, 20) || '我的美甲',
        shape: clamp(SHAPES, src.shape, 3), length: clamp(LENGTHS, src.length, 1),
        by: src.by === 'char' ? 'char' : 'me', note: String(src.note ?? '').slice(0, 200), fingers
    };
}

// ───── 設計的 id ─────
export const newDesignId = () => 'n' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);

// ───── 角色依個性挑 ─────
// patterns：[主花紋, 無名指的花紋, 拇指與小指的花紋（沒有就是純色）]；ring：無名指的「戒指指」要加的裝飾
const STYLES = [
    { id: 'gentle', name: '溫柔', keys: /溫柔|體貼|善良|治癒|細心|害羞|內向|安靜|柔和|暖/, palette: ['#f2b8b0', '#f7a8c4', '#fbf7f0'], patterns: [0, 1, 0], finish: 4, ring: 2, shape: 1,
        note: n => `${n}選了柔和的裸粉與珍珠，像你身上那種讓人安心的氣質。`, poem: '這個顏色很像你笑起來的樣子。' },
    { id: 'cool', name: '冷靜', keys: /冷靜|冷淡|理性|沉穩|高冷|俐落|嚴謹|冷/, palette: ['#fbf7f0', '#2b2830', '#b8bcc4'], patterns: [0, 1, 0], finish: 3, ring: 0, shape: 2,
        note: n => `${n}覺得不用太花俏，乾淨的線條就很適合你。`, poem: '不用太花俏，你的手本來就很好看。' },
    { id: 'lively', name: '活潑', keys: /活潑|開朗|陽光|熱情|外向|愛玩|調皮|元氣|愛笑/, palette: ['#f6e08a', '#f08a78', '#8fd1b5'], patterns: [4, 5, 11], finish: 0, ring: 1, shape: 0, alt: true,
        note: n => `${n}想看你的手指亮亮的、很有精神的樣子。`, poem: '你滑手機的時候，我就想看到這些亮亮的小東西。' },
    { id: 'romantic', name: '浪漫', keys: /浪漫|深情|癡情|佔有|甜|愛意|戀愛/, palette: ['#c8365a', '#f7a8c4', '#fbf7f0'], patterns: [6, 7, 10], finish: 0, ring: 2, shape: 3,
        note: n => `${n}把愛心和玫瑰色都放進來了，特別是無名指。`, poem: '無名指留給我，好嗎？我先替它留好位置。' },
    { id: 'mystic', name: '神秘', keys: /神秘|腹黑|危險|成熟|優雅|性感|霸道|黑暗|強勢/, palette: ['#8f2f3f', '#2b2830', '#e6c15a'], patterns: [2, 8, 1], finish: 3, ring: 5, shape: 4,
        note: n => `${n}選了深一點的酒紅，再用金箔收尾。`, poem: '深一點的顏色，只想讓我看見。' },
    { id: 'artsy', name: '文藝', keys: /文藝|藝術|憂鬱|才華|詩|畫|作家|音樂|安靜/, palette: ['#b9a6e0', '#cfe3f3', '#c8a58a'], patterns: [8, 2, 10], finish: 4, ring: 2, shape: 5,
        note: n => `${n}把你說過的那片傍晚的天空，畫在你的指尖上。`, poem: '像你上次說過的那片傍晚的天空。' }
];
export function pickStyle(personality = '') {
    const text = fold(personality);
    let best = STYLES[0], hits = 0;
    for (const s of STYLES) {
        const n = (text.match(foldRe(new RegExp(s.keys.source, 'g'))) || []).length;
        if (n > hits) { hits = n; best = s; }
    }
    return best;
}

// ───── 角色的意見（解析模型回的分數與台詞）─────
export function parseOpinion(raw) {
    const text = String(raw ?? '');
    const s = /<score>\s*(\d+)\s*<\/score>/i.exec(text);
    const line = text.replace(/<(score|mood)>[\s\S]*?<\/\1>/gi, '').replace(/<\/?score>?\s*\d*/gi, '').replace(/\n{3,}/g, '\n\n').trim();
    return { line, score: s ? Math.max(1, Math.min(5, Number(s[1]))) : null };
}
