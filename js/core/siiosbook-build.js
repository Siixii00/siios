// 書庫網頁的後台匯入用（admin.html，一般作者頁不收任何檔案）：把別的格式（SillyTavern 角色卡 JSON／PNG、各種世界書檔案）整理成資源包的卡與條目。純函式。
// 圖片一律不帶（資源包不放任何圖片）：PNG 角色卡的圖、頭像都會丟掉，並回報丟了幾張。
import { parseImport } from './importers/parse.js';
import { parseWorldbookText } from './worldbook-parser.js';

const TARGETS = ['global', 'keyword', 'theater'];
const toEntries = list => list.filter(e => TARGETS.includes(e.target)).map(e => ({
    name: e.name, content: e.content, keywords: e.keywords || [], target: e.target, priority: e.priority, enabled: e.enabled !== false
}));

// SillyTavern 角色卡附帶的 character_book（{ entries: [...] }）→ 資源包的條目
export const entriesFromJson = (book, fileName = '') => toEntries(parseWorldbookText(JSON.stringify(book), { fileName }).entries);

// parseTavernCard 的解析結果 → 資源包裡的一張卡（不帶頭像與系統提示類的額外指令）
export function cardFromDraft(draft, id) {
    return {
        id, name: draft.name, description: draft.description || '', personality: draft.personality || '', scenario: draft.scenario || '',
        first_message: draft.first_message || '', tags: draft.tags || [], creator: draft.creator || '', creator_notes: draft.creator_notes || '',
        book: draft.book ? { entries: entriesFromJson(draft.book, draft.name) } : null
    };
}

// 編輯器匯入檔案：回傳 { cards, entries, notes, imagesDropped }。nextCardId 每次呼叫給一個新的卡 id（c1、c2…）
export function importForEditor({ name = '', text = '', bytes = null }, nextCardId) {
    const out = { cards: [], entries: [], notes: [], imagesDropped: 0 };
    const parsed = parseImport({ name, text, bytes });
    if (parsed.characters.length) {
        for (const d of parsed.characters) {
            if (d.avatar) out.imagesDropped++;
            if (d.extra?.system_prompt || d.extra?.post_history || d.extra?.depth_prompt) out.notes.push(`「${d.name}」附帶的系統提示／後置指令不會放進資源包`);
            out.cards.push(cardFromDraft(d, nextCardId()));
        }
        return out;
    }
    if (bytes) { out.notes.push(parsed.warnings?.[0] || '這個檔案不是角色卡'); return out; }
    const wb = parseWorldbookText(text, { fileName: name });
    out.entries = toEntries(wb.entries);
    if (!out.entries.length) out.notes.push(wb.warnings?.[0] || '認不得這個檔案的內容');
    return out;
}
