// 棉花窩與碎碎念：串文整理、給 AI 的提示詞、解析回覆（純函式）
import { extractArray } from './json-extract.js';

const clip = (s, n) => String(s || '').trim().slice(0, n);

// 扁平的貼文清單 → 樹：主文新到舊，回覆舊到新；原文已經不在的回覆不顯示
export function buildThreads(posts) {
    const nodes = new Map(posts.map(p => [p.id, { ...p, replies: [] }]));
    const roots = [];
    for (const node of nodes.values()) {
        if (!node.parentId) roots.push(node);
        else nodes.get(node.parentId)?.replies.push(node);
    }
    for (const node of nodes.values()) node.replies.sort((a, b) => a.at - b.at);
    return roots.sort((a, b) => b.at - a.at);
}

export function removeWithReplies(posts, id) {
    const gone = new Set([id]);
    for (let grew = true; grew;) {
        grew = false;
        for (const p of posts) if (gone.has(p.parentId) && !gone.has(p.id)) { gone.add(p.id); grew = true; }
    }
    return posts.filter(p => !gone.has(p.id));
}

export function pickSpeakers(characters, n = 3, random = Math.random) {
    const pool = [...characters];
    const out = [];
    while (pool.length && out.length < n) out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
    return out;
}

const cast = characters => characters.map(c => [
    `【${c.name}】`,
    c.personality && `個性：${clip(c.personality, 300)}`,
    c.background && `背景：${clip(c.background, 300)}`,
    c.userName && `認識使用者，稱呼對方「${c.userName}」`
].filter(Boolean).join('\n')).join('\n\n');

const PLACE = {
    murmur: '一個寫短短心情的串文版面（像 Threads）',
    plush: '一個分享棉花娃娃日常的小社群'
};
const system = (characters, kind) => ({
    role: 'system',
    content: `你要分別扮演下面的角色，在${PLACE[kind]}上說話。每個人照自己的個性與口氣，像真的在打字，簡短自然，不寫旁白。\n\n${cast(characters)}`
});

// 請角色回覆一則貼文。thread 是前面的對話（[{ name, text }]）
export function commentMessages({ characters, text, kind = 'murmur', author = '使用者', dollName = '', photoText = '', thread = [] }) {
    const lines = [`${author}發了一則貼文：`, clip(text, 500) || '（沒有寫字）'];
    if (dollName) lines.push(`照片裡的娃娃叫「${dollName}」。`);
    if (kind === 'plush') lines.push(photoText ? `照片內容：${photoText}` : '你看不到照片，不要編造照片裡的細節，只回應文字和娃娃的名字。');
    if (thread.length) lines.push('底下的對話：', ...thread.map(t => `${t.name}：${clip(t.text, 200)}`));
    lines.push('', '請每個角色各回一則（50 字內）。只回 JSON 陣列：[{"name":"角色名","text":"回覆內容"}]');
    return [system(characters, kind), { role: 'user', content: lines.join('\n') }];
}

// 請角色自己發文
export function postMessages({ characters, kind = 'murmur', recent = [] }) {
    const ask = kind === 'plush'
        ? '請每個角色各分享一則自己和自己那隻娃娃的日常（80 字內），並幫娃娃取名。只回 JSON 陣列：[{"name":"角色名","doll":"娃娃名字","text":"貼文內容"}]'
        : '請每個角色各發一則現在想到的事（80 字內），生活、心情、碎念都可以。只回 JSON 陣列：[{"name":"角色名","text":"貼文內容"}]';
    const before = recent.length ? `最近版面上已經有這些，不要重複：\n${recent.map(t => `- ${clip(t, 60)}`).join('\n')}\n\n` : '';
    return [system(characters, kind), { role: 'user', content: before + ask }];
}

export function parseSpeakers(reply, characters) {
    const byName = new Map(characters.map(c => [c.name, c]));
    return extractArray(reply).flatMap(item => {
        const c = byName.get(String(item?.name || '').trim());
        const text = clip(item?.text, 300);
        return c && text ? [{ charId: c.id, name: c.name, text, doll: clip(item.doll, 20) }] : [];
    });
}
