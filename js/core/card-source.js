// 匯入進來的角色卡（別人的）：記錄來源與原作者，並且不能再匯出或分享。
// 鎖和來源是同一件事：角色身上有 card_source 就是「匯入的卡」。沒有這個欄位的（使用者自己建的、只用名字建出來的聊天角色）完全不受影響。
// 規則文字在這裡集中，匯入畫面、Char 設定頁、說明與使用條款都用同一份用語。

import { isTavernCard } from './importers/parse.js';

export const CONSENT_LABEL = '這張卡是我自己的，或已取得作者同意';
export const RULE_SHORT = '請不要照搬別人的角色卡：匯入前要取得作者同意。匯入進來的角色卡會標示來源與原作者，而且不能匯出或分享。';
export const LOCK_NOTE = '依規則，匯入的角色卡不能匯出或分享。';
export const NO_ST_CARD = '這裡不匯入 SillyTavern（酒館）角色卡。如果這其實是你自己的人設，把文字貼上來可以當使用者人設匯入。';

// 匯入畫面用：解析器仍然認得酒館卡（才講得出原因；書庫後台另外用同一個解析器），但 App 不收
export const refuseTavernCards = parsed => /^tavern-card/.test(parsed?.format) ? { ...parsed, characters: [], warnings: [NO_ST_CARD] } : parsed;
// 世界書匯入用：拿整張酒館卡的 JSON 當世界書匯入也不收（Lorebook 最外層有 entries，不算角色卡）
export function isTavernCardText(text) {
    let json;
    try { json = JSON.parse(String(text || '').replace(/^\uFEFF/, '')); } catch (_) { return false; }
    return !!json && typeof json === 'object' && !json.entries && isTavernCard(json);
}

const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

const KIND_LABEL = {
    'tavern-card': 'SillyTavern 角色卡（JSON）',
    'tavern-card-png': 'SillyTavern 角色卡（PNG）',
    'ai-character': '貼上的文字（AI 整理）',
    'siios-package': 'SIIOS 資源包'
};

// 匯入當下要存的來源紀錄。draft 是解析結果；file 是檔名；format 是解析出的格式代號
// 從 SIIOS 資源包匯入的卡：給 pkg（{ id, revision, author }）與 cardId，記下是哪個包的哪張卡（之後補匯入附帶的世界書、檢查是不是匯入過用）
export function buildCardSource(draft, { file = '', format = '', now = Date.now(), pkg = null, cardId = '' } = {}) {
    if (pkg) {
        return {
            kind: 'siios-package', package_id: pkg.id, card_id: cardId, creator: clip(draft?.creator || pkg.author, 100), version: String(pkg.revision ?? ''),
            file: '', imported_at: now, consent: 'self-or-authorized'
        };
    }
    return {
        kind: draft?.origin === 'sillytavern' ? (format === 'tavern-card-png' ? 'tavern-card-png' : 'tavern-card') : 'ai-character',
        creator: clip(draft?.creator, 100),
        version: clip(draft?.character_version, 40),
        file: clip(file, 120),
        imported_at: now,
        consent: 'self-or-authorized' // 使用者勾了「我自己的，或已取得作者同意」；這裡無法驗證，只是留下紀錄
    };
}

// 匯入的角色卡（鎖定）。只看 card_source：舊資料沒有這個欄位，不會被誤鎖
export const isImportedCard = char => !!char && typeof char.card_source === 'object' && char.card_source !== null;

// 能不能匯出／分享。目前 App 沒有「匯出單張角色卡」的功能；任何會把角色內容送出 App 的新功能都應該先問這個
export const canExportCharacter = char => !isImportedCard(char);

const pad = n => String(n).padStart(2, '0');
const dateOf = ms => { const d = new Date(ms); return Number.isFinite(d.getTime()) ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : ''; };

// 顯示用的幾行：[{ label, value }]
export function sourceLines(char) {
    if (!isImportedCard(char)) return [];
    const s = char.card_source;
    return [
        { label: '來源', value: KIND_LABEL[s.kind] || '匯入的角色卡' },
        { label: '原作者', value: s.creator || '（卡片沒有註明）' },
        s.version ? { label: '卡片版本', value: s.version } : null,
        s.file ? { label: '檔案', value: s.file } : null,
        s.imported_at ? { label: '匯入時間', value: dateOf(s.imported_at) } : null
    ].filter(Boolean);
}

// 列表上的一行小標記
export const sourceBadge = char => isImportedCard(char) ? `匯入的角色卡${char.card_source.creator ? ' · ' + char.card_source.creator : ''}` : '';
