// 角色自己寫 Wiki 的純邏輯（不碰資料庫與 AI）：什麼時候該寫、先寫哪一類、怎麼問 AI、怎麼把回答變成 Wiki 區塊。
// 流程與存取在 char-wiki-store.js，接線在 char-wiki-live.js。
import { createBlock } from '../apps/personal-wiki/templates.js';

export const EVERY_MIN = 10, EVERY_MAX = 200, EVERY_DEFAULT = 30;
export const CAP_MIN = 1, CAP_MAX = 10, CAP_DEFAULT = 3;
export const MAX_TRIES = 2;       // 同一個角色一天最多試幾次（失敗也算），避免壞掉的 API 一直被打
const TITLE_MAX = 40, BODY_MIN = 30, BLOCKS_MAX = 120, PAGES_IN_PROMPT = 40;
const DIALOGUE_BUDGET = 6000, LINE_MAX = 240;

export const CATEGORIES = [
    { id: 'self', label: '角色自己', icon: '🧑', ask: '寫關於「你自己」的條目：個性、成長經歷、喜好與厭惡、口頭禪、身邊重要的人與事（挑一個還沒寫過的面向）' },
    { id: 'you', label: '眼中的你', icon: '💞', ask: '寫關於「{user}」的條目，從你的角度：你觀察到的習慣、喜好、在意的事，以及相處時你的感受' },
    { id: 'story', label: '一起經歷', icon: '📖', ask: '寫你們「一起經歷的事」：發生過的事件、約定、紀念日、你記得的細節，照時間或主題整理' },
    { id: 'world', label: '世界與人物', icon: '🌏', ask: '寫你所在「世界裡的人事物」：常去的地方、認識的人、組織、規則或傳聞，像同人 wiki 的條目' }
];

const clampInt = (v, lo, hi, dflt) => {
    if (v == null || v === '') return dflt;
    const n = Math.floor(Number(v));
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};

// 設定一律先整理再用：總開關只有明確的 true 才算開；數字限制在範圍內；只留明確打勾的角色
export function normalizeConfig(raw) {
    const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const chars = {};
    if (r.chars && typeof r.chars === 'object') for (const [id, v] of Object.entries(r.chars)) if (v === true) chars[id] = true;
    return { enabled: r.enabled === true, every: clampInt(r.every, EVERY_MIN, EVERY_MAX, EVERY_DEFAULT), dailyCap: clampInt(r.dailyCap, CAP_MIN, CAP_MAX, CAP_DEFAULT), chars };
}

// state：{ day, runs, tries: { [角色 id]: 次數 } }。不是今天的狀態就當作全部歸零
export function dueNow({ cfg, state, charId, count, day }) {
    const s = state && state.day === day ? state : { runs: 0, tries: {} };
    if (!cfg.enabled) return 'off';
    if (!cfg.chars[charId]) return 'char_off';
    if (count < cfg.every) return 'few';
    if ((s.runs || 0) >= cfg.dailyCap) return 'cap';
    if ((s.tries?.[charId] || 0) >= MAX_TRIES) return 'tries';
    return 'ok';
}

export const pageCategory = record => CATEGORIES.find(c => Array.isArray(record?.tags) && record.tags.includes(c.label))?.id ?? null;

// 這次寫哪一類：篇數最少的；一樣多就輪到最久沒寫的（四類都沒有時從「角色自己」開始）
export function nextCategory(pages) {
    const stat = Object.fromEntries(CATEGORIES.map(c => [c.id, { n: 0, last: 0 }]));
    for (const p of pages || []) {
        const id = pageCategory(p);
        if (id) { stat[id].n++; stat[id].last = Math.max(stat[id].last, p.updated_at || 0); }
    }
    return [...CATEGORIES].sort((a, b) => stat[a.id].n - stat[b.id].n || stat[a.id].last - stat[b.id].last)[0].id;
}

// recent：這段新的對話（從舊到新）；existing：這個角色已經寫過的頁面。對話從最新的往回取，直到用完預算
export function buildMessages({ systemPrompt, charName, userName, category, recent, existing }) {
    const cat = CATEGORIES.find(c => c.id === category) || CATEGORIES[0];
    const lines = [];
    let used = 0;
    for (const m of [...(recent || [])].reverse()) {
        const text = String(m.content || '').replace(/\s+/g, ' ').trim();
        if (!text) continue;
        const line = (m.role === 'user' ? userName : charName) + '：' + (text.length > LINE_MAX ? text.slice(0, LINE_MAX) + '…' : text);
        if (used + line.length > DIALOGUE_BUDGET) break;
        lines.unshift(line);
        used += line.length;
    }
    const titles = (existing || []).slice(-PAGES_IN_PROMPT).map(p => `- ${p.title}（${CATEGORIES.find(c => c.id === pageCategory(p))?.label || ''}）`);
    const system = `${systemPrompt || ''}\n\n【現在的任務】你是「${charName}」。你要在自己的 Wiki（像同人維基或個人百科）裡親手寫一篇條目。用你自己的口吻、第一人稱；內容只能來自你的設定、記憶與你們實際聊過的事，不要編造這些裡面沒有的事實；可以有感情，但要像條目，不要像在聊天。`.trim();
    const user = [
        `這是你和「${userName}」最近的對話（從舊到新）：`,
        lines.join('\n') || '（沒有新的對話）',
        '',
        titles.length ? `你的 Wiki 已經寫過這些條目：\n${titles.join('\n')}\n要寫新的主題，不要重複；如果想補充某一篇，標題寫成一模一樣，我會用新版取代舊版。\n` : '',
        `這次請寫一篇「${cat.label}」類的條目：${cat.ask.replace('{user}', userName)}。`,
        '',
        '格式：第一行只寫標題（不要加符號，也不要寫「標題：」），空一行後接內文。內文可以用 ## 小標、- 條列、1. 編號、> 引言，約 300～600 字。不要寫前言或結語，不要用程式碼區塊。'
    ].filter(x => x !== '').join('\n');
    return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

// AI 的回答 → { title, body }；不像條目（沒標題、標題太長、內文太短）回 null
export function parseEntry(text) {
    if (typeof text !== 'string') return null;
    const t = text.replace(/\r/g, '').trim().replace(/^```[a-z]*\n?/i, '').replace(/\n?```$/, '').trim();
    const lines = t.split('\n');
    let i = 0;
    while (i < lines.length && !lines[i].trim()) i++;
    if (i >= lines.length) return null;
    const title = lines[i].trim().replace(/^#+\s*/, '').replace(/^(?:標題|标题)\s*[:：]\s*/, '').replace(/^\*\*(.*)\*\*$/, '$1').replace(/^[「『《"“](.*)[」』》"”]$/, '$1').trim();
    const body = lines.slice(i + 1).join('\n').trim();
    if (!title || title.length > TITLE_MAX || body.length < BODY_MIN) return null;
    return { title, body };
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

// 內文 → Wiki 區塊（Wiki 的區塊內容是 HTML，所以 AI 寫的字一律先跳脫）；最後署名
export function toBlocks(body, { charName, day }) {
    const blocks = [];
    for (const raw of String(body || '').split('\n')) {
        if (blocks.length >= BLOCKS_MAX) break;
        const line = raw.trim();
        if (!line) continue;
        let m;
        if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) blocks.push(createBlock('divider', ''));
        else if ((m = line.match(/^#{3,}\s+(.*)$/))) blocks.push(createBlock('heading3', inline(m[1])));
        else if ((m = line.match(/^#{1,2}\s+(.*)$/))) blocks.push(createBlock('heading2', inline(m[1])));
        else if ((m = line.match(/^[-*•]\s+(.*)$/))) blocks.push(createBlock('bulleted-list', inline(m[1])));
        else if ((m = line.match(/^\d+[.)、]\s*(.*)$/))) blocks.push(createBlock('numbered-list', inline(m[1])));
        else if ((m = line.match(/^>\s?(.*)$/))) blocks.push(createBlock('quote', inline(m[1])));
        else blocks.push(createBlock('text', inline(line)));
    }
    blocks.push(createBlock('quote', `✍️ ${esc(charName)} 自己寫的 · ${day}`));
    return blocks;
}

// 交給 WikiRecordsDB.create 的資料（只用資料庫會保留的欄位；類別記在標籤上）
export function pageData({ char, category, title, blocks, parentId }) {
    return {
        page_type: 'char-wiki', title, character_id: char.id, source_type: 'char-ai', confidence: 'INFERRED',
        blocks, tags: ['角色自己寫', category.label], icon: category.icon, parent_id: parentId || null
    };
}
