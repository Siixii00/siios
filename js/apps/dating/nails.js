// 美甲設計：整套的形狀與長度，五根手指各自的底色、花紋、質感、裝飾。
// 也包含「角色依個性替你挑」與「問角色意見」要用的提示詞、解析與備用內容。純資料與文字，不碰 DOM。
import { hashStr } from './pixel.js';
import { stageGroup } from './wardrobe.js';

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
    const exact = list.indexOf(s);
    if (exact >= 0) return exact;
    const part = list.findIndex(x => s.includes(x) || x.includes(s));
    return part >= 0 ? part : d;
}
// 顏色接受色碼或調色盤裡的名字
const toHex = (v, d) => isHex(v) ? v.toLowerCase() : (PALETTE.find(p => String(v ?? '').includes(p.name))?.hex || d);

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

// ───── 文字描述（存下來，也送給模型）─────
export function describeFinger(f, i) {
    const pattern = f.pattern === 0 ? '' : f.pattern === 1 ? `，${nameColor(f.accent)}法式邊` : f.pattern === 2 ? `，向指尖漸層成${nameColor(f.accent)}` : `，${nameColor(f.accent)}${PATTERNS[f.pattern]}`;
    return `${FINGERS[i]}：${FINISHES[f.finish]}${nameColor(f.base)}底${pattern}${f.decor ? `，鑲${DECORS[f.decor]}` : ''}`;
}
export function describeNails(d) {
    const x = sanitizeDesign(d);
    return `${SHAPES[x.shape]}${LENGTHS[x.length]}甲；${x.fingers.map(describeFinger).join('；')}${x.note ? `（設計想法：${x.note}）` : ''}`;
}
// 畫在真的手指上時看的步驟：[底色, 花紋, 質感與裝飾]
export function paintSteps(f) {
    const base = `${nameColor(f.base)}（${f.base}）`;
    const pat = f.pattern === 0 ? '純色，不加花紋' : `${PATTERNS[f.pattern]}・${nameColor(f.accent)}（${f.accent}）`;
    return [`底色 ${base}`, pat, `${FINISHES[f.finish]}${f.decor ? `・${DECORS[f.decor]}` : ''}`];
}

// ───── 收藏 ─────
export const MAX_DESIGNS = 20;
export function sanitizeNailLib(raw) {
    const designs = (Array.isArray(raw?.designs) ? raw.designs : []).slice(0, MAX_DESIGNS).map(sanitizeDesign).filter(d => d.id);
    return { designs, current: designs.some(d => d.id === raw?.current) ? raw.current : '' };
}
export const newDesignId = () => 'n' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);

// 目前戴的這一組，在小人手上的指甲顏色：中指的底色
export const nailColorOf = d => d ? sanitizeDesign(d).fingers[2].base : '';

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
    const text = String(personality);
    let best = STYLES[0], hits = 0;
    for (const s of STYLES) {
        const n = (text.match(new RegExp(s.keys.source, 'g')) || []).length;
        if (n > hits) { hits = n; best = s; }
    }
    return best;
}

// 沒有 AI 時：依個性挑一個風格，同一天固定。無名指是「戒指指」，放主題圖案和裝飾
export function fallbackDesign({ charId = '', personality = '', charName = '角色', userName = '', day = '', stageId = 'friend' } = {}) {
    const style = pickStyle(personality), rng = seeded(hashStr(`${charId}|${day}|nails`));
    const [c1, c2, c3] = style.palette.length ? [...style.palette].sort(() => rng() - 0.5) : style.palette;
    const fingers = FINGERS.map((_, i) => ({
        base: style.alt && i % 2 ? c2 : c1, accent: c3,
        pattern: i === 3 ? style.patterns[1] : (i === 0 || i === 4) ? (style.patterns[2] ?? 0) : style.patterns[0],
        finish: style.finish, decor: i === 3 ? style.ring : 0
    }));
    const g = stageGroup(stageId);
    const line = {
        stranger: `（${charName}遞出設計圖，別開視線）「我隨便挑的……你不喜歡就換掉。」`,
        friend: `（${charName}笑著把設計圖遞給你）「我覺得這組很適合${userName || '你'}。${style.poem}」`,
        close: `（${charName}小聲說）「我看了很久……${style.poem}」`,
        lover: `（${charName}牽起你的手，指尖輕輕劃過每一片指甲）「${style.poem}」`
    }[g];
    return { design: sanitizeDesign({ name: `${charName}替${userName || '你'}挑的${style.name}款`, shape: style.shape, length: 1, by: 'char', note: style.note(charName), fingers }), note: style.note(charName), line };
}

export function buildNailPrompt({ charName, userName, personality = '', stage, affection, userLook = '', season = '' }) {
    return [
        '# 替對方挑美甲',
        `你是「${charName}」。你要用你自己的眼光，替「${userName || '對方'}」設計一套適合的美甲，這是你送給對方的心意，要浪漫、貼近你的個性。`,
        personality ? `你的個性：${String(personality).slice(0, 300)}` : '',
        `你們的關係：${stage.name}（好感度 ${affection}/100）。${stage.hint}`,
        userLook ? `對方現在的外貌與打扮：${userLook}。` : '',
        season ? `現在的季節與時間：${season}。` : '',
        '',
        '## 可用的選項（只能用這些）',
        `形狀：${SHAPES.join('、')}；長度：${LENGTHS.join('、')}`,
        `花紋：${PATTERNS.join('、')}；質感：${FINISHES.join('、')}；裝飾：${DECORS.join('、')}`,
        `顏色可以用色碼（#rrggbb），或這些名字：${PALETTE.map(p => p.name).join('、')}`,
        '',
        '## 輸出（只輸出 JSON，不要其他文字）',
        '{"name":"設計名稱，8 字內","shape":"形狀","length":"長度","fingers":[五個物件，依序是拇指、食指、中指、無名指、小指，每個是 {"base":"底色","accent":"配色","pattern":"花紋","finish":"質感","decor":"裝飾"}],"note":"你為什麼這樣挑，60 字內，要浪漫、有你的個性","line":"你把設計遞給對方時說的話，50 字內，可以用（）寫動作"}',
        '無名指可以放特別的心意（例如心形、珍珠）。描寫保持含蓄。'
    ].filter(Boolean).join('\n');
}

// 模型回的 JSON → 設計；格式不對回傳 null
export function parseNailDesign(raw) {
    const text = String(raw ?? '').replace(/```[a-z]*/gi, '');
    const m = /\{[\s\S]*\}/.exec(text);
    if (!m) return null;
    let o;
    try { o = JSON.parse(m[0]); } catch { return null; }
    if (!o || !Array.isArray(o.fingers) || o.fingers.length < 5) return null;
    const fingers = o.fingers.slice(0, 5).map(f => ({
        base: toHex(f?.base, '#f2b8b0'), accent: toHex(f?.accent, '#fbf7f0'),
        pattern: matchName(PATTERNS, f?.pattern), finish: matchName(FINISHES, f?.finish), decor: matchName(DECORS, f?.decor)
    }));
    const note = String(o.note ?? '').slice(0, 120);
    const design = sanitizeDesign({ name: o.name, shape: matchName(SHAPES, o.shape, 3), length: matchName(LENGTHS, o.length, 1), by: 'char', note, fingers });
    return { design, note, line: String(o.line ?? '').slice(0, 160) };
}

// ───── 你自己設計，問角色的意見 ─────
export function buildOpinionPrompt({ charName, userName, designText, stage, affection }) {
    return [
        '# 對方問你美甲的意見',
        `「${userName || '對方'}」自己設計了一套美甲，想聽聽你的看法：${designText}`,
        `你們的關係是${stage.name}（好感度 ${affection}/100）。${stage.hint}`,
        '依你的個性、喜好與你們的關係，說出真心話：喜歡的地方、不確定的地方，可以給一個小建議，但不要敷衍，也不要每次都說好。',
        '',
        '## 輸出',
        `用（）描寫動作，用「」說話（不超過 80 字）；你是「${charName}」，描寫保持含蓄。`,
        '最後另起一行輸出兩個標籤（對方看不到）：<score>1 到 5 的整數，你覺得多適合對方</score>、<affection>-1 到 2 的整數，這次聊天讓你們的關係進展多少</affection>'
    ].join('\n');
}

export function parseOpinion(raw) {
    const text = String(raw ?? '');
    const s = /<score>\s*(\d+)\s*<\/score>/i.exec(text), a = /<affection>\s*([+-]?\d+)\s*<\/affection>/i.exec(text);
    const line = text.replace(/<(score|affection|mood)>[\s\S]*?<\/\1>/gi, '').replace(/<\/?(score|affection)>?\s*[+-]?\d*/gi, '').replace(/\n{3,}/g, '\n\n').trim();
    return { line, score: s ? Math.max(1, Math.min(5, Number(s[1]))) : null, delta: a ? Math.max(-1, Math.min(2, Number(a[1]))) : null };
}

// 沒有 AI 時：看你的配色和角色個性合不合，給一個分數與一句評語
export function fallbackOpinion({ personality = '', design, charName = '角色', stageId = 'friend' } = {}) {
    const d = sanitizeDesign(design), style = pickStyle(personality);
    const near = c => Math.min(...style.palette.map(p => Math.hypot(...rgb(c).map((v, i) => v - rgb(p)[i]))));
    const fit = d.fingers.reduce((n, f) => n + (near(f.base) < 90 ? 1 : 0), 0); // 有幾根手指的底色接近角色喜歡的色系
    const score = Math.max(2, Math.min(5, 2 + Math.round(fit * 0.6)));
    const g = stageGroup(stageId);
    const liked = score >= 4;
    const best = d.fingers.findIndex(f => near(f.base) < 90);
    const spot = best >= 0 ? `${FINGERS[best]}的${nameColor(d.fingers[best].base)}` : `${FINGERS[3]}的設計`;
    const line = {
        stranger: liked ? `（${charName}看了一眼）「嗯，${spot}不錯。」` : `（${charName}想了想）「還可以吧。……我不太懂這些。」`,
        friend: liked ? `（${charName}湊近看）「${spot}很好看！整組很有你的感覺。」` : `（${charName}歪頭）「嗯……好看是好看，不過我覺得換個顏色會更適合你。」`,
        close: liked ? `（${charName}看著你的指尖，耳根有點紅）「${spot}……很適合你。」` : `（${charName}小聲說）「你選的我都喜歡，只是……我更想看你戴別的顏色。」`,
        lover: liked ? `（${charName}握著你的手看了很久）「${spot}，我最喜歡這個。你戴什麼都好看，但這組是我的最愛。」` : `（${charName}笑著捏捏你的手指）「好看。不過下次，讓我陪你一起挑吧？」`
    }[g];
    return { line, score, delta: liked ? 1 : 0 };
}
