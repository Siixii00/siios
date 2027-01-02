// 查手機（雙向）：整理「TA 看得到什麼」、組提示詞、解析 AI 回覆。畫面在 apps/chats/phone-check.js。
import { extractJson } from './json-extract.js';

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const stripTags = s => String(s ?? '').replace(/<[^>]*>/g, '');
const list = (v, max, n) => (Array.isArray(v) ? v : []).map(x => clip(x, n)).filter(Boolean).slice(0, max);

/**
 * 「TA 看我的」：使用者手機裡 TA 翻得到的畫面。沒有內容的不列。
 * 跟 TA 自己的聊天（含 TA 在裡面的群組）不列；角色生成的瀏覽紀錄不算使用者的。
 */
export function myPhoneScreens({ characterId, describe, chats = [], messagesByChat = {}, diary = [], diaryProfiles = [], photoCount = 0, wishlist = [], orders = [], history = [], events = '', activity = '' }) {
    const chatLines = chats
        .filter(c => c.character_id !== characterId && !(c.member_ids || []).includes(characterId))
        .sort((a, b) => (b.last_updated || 0) - (a.last_updated || 0))
        .map(c => {
            const who = c.is_group ? '群組' : (c.character_name || '對方');
            const last = [...(messagesByChat[c.id] || [])].sort((a, b) => a.timestamp - b.timestamp).slice(-3)
                .map(m => `${m.role === 'user' ? '我' : who}：${clip(describe(m), 60)}`);
            return last.length ? `【${who}】${last.join(' / ')}` : '';
        })
        .filter(Boolean).slice(0, 4);
    const diaryLines = [...diary].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 3)
        .map(e => `${diaryProfiles.find(p => p.id === e.writerId)?.name || '我'}：${clip(stripTags(e.content), 100)}`);
    return [
        { key: 'chats', name: '聊天', route: '#/chats', lines: chatLines },
        { key: 'diary', name: '交換日記', route: '#/exchange-diary', lines: diaryLines },
        { key: 'album', name: '相簿', route: '#/album', lines: photoCount ? [`共 ${photoCount} 張照片（看不清楚內容，不要編造照片裡有什麼）`] : [] },
        {
            key: 'shopping', name: '購物', route: '#/taobao', lines: [
                ...wishlist.slice(0, 5).map(w => `想買：${clip(w.name, 40)}${w.note ? `（${clip(w.note, 40)}）` : ''}`),
                ...orders.slice(0, 3).map(o => `外送：${clip(o.restaurant, 30)}（${clip((o.items || []).map(i => i.name).join('、'), 60)}）`)
            ]
        },
        { key: 'browser', name: '瀏覽器', route: '#/chrome', lines: history.filter(h => !h.incognito && !h.charName && h.query).slice(0, 8).map(h => `搜尋：${clip(h.query, 60)}`) },
        { key: 'calendar', name: '行事曆', route: '#/timetree', lines: String(events || '').split('\n').filter(l => l.trim()).slice(0, 6) },
        { key: 'activity', name: '活動紀錄', route: '#/activity', lines: String(activity || '').split('\n').filter(l => l.trim()).slice(0, 10) }
    ].filter(s => s.lines.length);
}

export function buildCheckMessages({ systemPrompt, charName, userName, screens, images = [] }) {
    const content = screens.map(s => `## ${s.key}（${s.name}）\n${s.lines.join('\n')}`).join('\n\n');
    const ask = `手機裡看得到的內容：\n\n${content}\n\n請只輸出 JSON：{"screens":[{"key":"畫面代號","comment":"看到這個畫面時脫口而出的一兩句話"}],"verdict":"看完把手機還回去時對${userName}說的話","taken_back":"如果看到一半手機被拿回去，你會說的一句話"}\n畫面代號只能用上面列出的，照你想看的順序排，每個畫面一次。只根據看得到的內容，不要編造手機裡沒有的事。`;
    return [
        { role: 'system', content: `${systemPrompt}\n\n# 現在的情境\n${userName}把手機交給你，讓你隨便看。你是${charName}，照你的個性翻看。` },
        { role: 'user', content: images.length ? [{ type: 'text', text: ask }, ...images.map(url => ({ type: 'image_url', image_url: { url } }))] : ask }
    ];
}

export function parseCheckScript(text, screens) {
    const json = extractJson(text);
    const seen = new Set();
    const steps = (Array.isArray(json?.screens) ? json.screens : []).flatMap(step => {
        const screen = screens.find(s => s.key === step?.key);
        const comment = clip(step?.comment, 200);
        if (!screen || seen.has(screen.key) || !comment) return [];
        seen.add(screen.key);
        return [{ key: screen.key, name: screen.name, route: screen.route, comment }];
    });
    if (!steps.length) return null;
    return { steps, verdict: clip(json.verdict, 500), takenBack: clip(json.taken_back, 300) };
}

/** 「我看 TA 的」：TA 手機裡有哪些東西 */
export const CHAR_PHONE_SECTIONS = [
    { key: 'chats', name: '聊天', icon: 'chat' },
    { key: 'notes', name: '備忘錄', icon: 'sticky_note_2' },
    { key: 'searches', name: '搜尋紀錄', icon: 'search' },
    { key: 'photos', name: '相簿', icon: 'photo_library' },
    { key: 'songs', name: '歌單', icon: 'music_note' },
    { key: 'schedule', name: '行程', icon: 'event' }
];

export function buildCharPhoneMessages({ systemPrompt, charName, userName, recent }) {
    return [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `最近${userName}跟${charName}的對話：\n${recent || '（還沒聊過）'}\n\n現在${userName}拿起了${charName}的手機。請寫出手機裡實際有的東西，要符合${charName}的個性和生活，也可以看得出${charName}在意${userName}。\n只輸出 JSON：{"lock":"鎖定畫面上的一句話","chats":[{"with":"聊天對象（不是${userName}）","lines":["對象：…","我：…"]}],"notes":["備忘錄"],"searches":["搜尋過的字"],"photos":["照片拍了什麼"],"songs":["歌名 — 歌手"],"schedule":["行程"],"draft":"打好了但沒傳給${userName}的話"}\n每一類 2～5 個，人名與店名用虛構的。` }
    ];
}

export function parseCharPhone(text) {
    const json = extractJson(text);
    if (!json || typeof json !== 'object') return null;
    const phone = {
        lock: clip(json.lock, 80),
        chats: (Array.isArray(json.chats) ? json.chats : [])
            .map(c => ({ with: clip(c?.with, 20), lines: list(c?.lines, 6, 200) }))
            .filter(c => c.with && c.lines.length).slice(0, 5),
        draft: clip(json.draft, 300)
    };
    for (const key of ['notes', 'searches', 'photos', 'songs', 'schedule']) phone[key] = list(json[key], 6, 200);
    return CHAR_PHONE_SECTIONS.some(s => phone[s.key].length) ? phone : null;
}

/** 使用者看過的部分寫成文字，讓角色知道被看到了什麼（草稿在首頁，一定看得到） */
export function charPhoneDigest(phone, opened) {
    const parts = CHAR_PHONE_SECTIONS.filter(s => opened.includes(s.key) && phone[s.key]?.length).map(s => {
        const items = s.key === 'chats' ? phone.chats.map(c => `跟${c.with}：${c.lines.join(' / ')}`) : phone[s.key];
        return `${s.name}：${items.join('；')}`;
    });
    if (phone.draft) parts.push(`沒傳出去的草稿：${phone.draft}`);
    return parts.join('\n');
}
