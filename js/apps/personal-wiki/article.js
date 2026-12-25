// 角色 Wiki 條目的排版資料（維基百科式版面用的純函式）：目次、資訊框、分類、修訂時間。不碰 DOM 與資料庫。

const TYPE_LABELS = {
    character: '角色', 'chat-log': '聊天紀錄', 'social-log': '社交紀錄', 'char-wiki': '角色自己寫的條目', topic: '主題', note: '筆記'
};

export function plainText(html) {
    return String(html || '')
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
        .trim();
}

// 比對標題時忽略開頭的圖示與符號（聊天紀錄頁的標題帶 💬，內文大標題沒有）
const bare = s => plainText(s).replace(/^[^\p{L}\p{N}]+/u, '').trim();

export function isTitleHeading(block, title) {
    return block?.type === 'heading1' && bare(block.content) === bare(title);
}

// 目次：大標題與中標題是第一層、小標題是第二層；和條目標題重複的大標題不列
export function tocFromBlocks(blocks, title) {
    const out = [];
    let major = 0, minor = 0;
    (blocks || []).forEach((b, i) => {
        if (!['heading1', 'heading2', 'heading3'].includes(b.type)) return;
        if (i === 0 && isTitleHeading(b, title)) return;
        const text = plainText(b.content);
        if (!text) return;
        const level = b.type === 'heading3' && major > 0 ? 2 : 1;
        if (level === 1) { major++; minor = 0; } else minor++;
        out.push({ id: b.id, level, number: level === 1 ? String(major) : `${major}.${minor}`, text });
    });
    return out;
}

const WEEK = '日一二三四五六';
const two = n => String(n).padStart(2, '0');
const dateText = d => `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;

export function formatRevision(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    return `${dateText(d)}（週${WEEK[d.getDay()]}）${two(d.getHours())}:${two(d.getMinutes())}`;
}

// 條目開頭的導言：角色頁用同步時產生的「描述」那一條；其他頁面的第一段就是導言，不另外加
export function leadText(record) {
    if (record?.page_type !== 'character') return '';
    for (const b of record.blocks || []) {
        const m = plainText(b.content).match(/^描述[:：]\s*(.+)$/s);
        if (m) return m[1];
    }
    return '';
}

export function typeLabel(record) {
    return TYPE_LABELS[record?.page_type] || '';
}

// 資訊框的欄位。records：全部頁面（數這個角色有幾篇紀錄、條目用）
export function infoboxRows(record, { records = [], charName = '' } = {}) {
    const rows = [['類型', typeLabel(record)]];
    if (record.page_type === 'char-wiki') {
        if (charName) rows.push(['作者', charName]);
        if (record.tags?.[1]) rows.push(['分類', record.tags[1]]);
    }
    if (record.page_type === 'character') {
        const count = type => records.filter(r => r.character_id === record.character_id && r.page_type === type).length;
        if (count('chat-log')) rows.push(['聊天紀錄', `${count('chat-log')} 篇`]);
        if (count('char-wiki')) rows.push(['自己寫的條目', `${count('char-wiki')} 篇`]);
    }
    if (record.created_at) rows.push(['建立', dateText(new Date(record.created_at))]);
    if (record.updated_at) rows.push(['最後修訂', dateText(new Date(record.updated_at))]);
    return rows.filter(([, v]) => v);
}

export function categoriesOf(record, charName) {
    return [...new Set([typeLabel(record), charName, ...(record?.tags || [])].filter(Boolean))];
}
