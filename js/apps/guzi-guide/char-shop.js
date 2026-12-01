// 角色逛谷子店：提示詞、解析 AI 的決定、整理成「這次逛店發生了什麼」。純函式，不碰瀏覽器與資料庫。
// 判斷全部交給 AI（依角色的個性、零用錢、心情）；但 AI 只能提議，錢與庫存的限制由 shop-core.js 強制執行。
import { extractJson } from '../../core/json-extract.js';
import { KINDS, FINISHES, RARITIES, rarityRank, stockLeft, clampWeekly, DEFAULT_WEEKLY } from './data.js';
import { boxPrizes, lastOnePrize, remainingTickets } from './kuji.js';
import { WEEK } from '../../core/allowance.js';

export const MAX_BUY = 2;
export const MAX_TICKETS = 5;
export const MAX_VISITS_KEPT = 10;

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

export const FOCUS = {
    any: '想去谷子店隨便逛逛，看到喜歡的可以買，也可以去抽賞。',
    kuji: '今天是專程陪用戶去抽賞的，你只決定要抽幾張（可以是 0 張），不用逛貨架。'
};

// 目前收藏的簡述（給 AI 看；最稀有的排前面，最多 limit 件）
export function describeCollection(items, limit = 12) {
    const list = (items || []).slice().sort((a, b) => rarityRank(b.rarity) - rarityRank(a.rarity)).slice(0, limit);
    if (!list.length) return '（還沒有任何收藏）';
    return list.map(i => `- ${i.id}｜${i.name}｜${RARITIES[i.rarity]?.name || '常見'}${i.price ? `｜市價 $${i.price}` : ''}`).join('\n');
}

export function describeShelf(shelf, sold) {
    return shelf.map(i => {
        const left = stockLeft(i, sold);
        return `- ${i.id}｜${i.name}｜${RARITIES[i.rarity].name}｜${FINISHES[i.finish].name}${KINDS[i.kind].name}｜$${i.price}${left === null ? '' : left === 0 ? '｜已賣完' : `｜限定，只剩 ${left} 件`}`;
    }).join('\n');
}

export function describeBox(box) {
    const rows = boxPrizes(box).map(p => `- ${p.tier} 賞｜${p.name}｜${RARITIES[p.rarity].name}｜剩 ${p.left}/${p.count} 張（現在抽中機率 ${(p.odds * 100).toFixed(1)}%）｜價值約 $${p.price}`);
    const last = lastOnePrize(box);
    return [
        `第 ${box.no} 組「${boxPrizes(box)[0].series}」，一張 $${box.ticket}，剩 ${remainingTickets(box)}/${box.total} 張；每張必中，A 賞最稀有。`,
        ...rows,
        box.lastOne ? `- Last One 賞｜${last.name}｜整組抽完的最後一張才有（誰抽到最後一張就歸誰）` : '- Last One 賞已經被抽走了'
    ].join('\n');
}

// 這 7 天她給了使用者多少零用錢與紅包。資料來自錢包交易紀錄（經濟系統入帳時記了 category 'allowance' 與 ref＝角色 id）
export const givenThisWeek = (transactions, charId, now) =>
    (transactions || []).filter(t => t.category === 'allowance' && t.ref === charId && now - t.date < WEEK).reduce((sum, t) => sum + t.amount, 0);

// 逛店提示詞。state：{ balance, weekly, profile, favorite }；gave：這 7 天她給了使用者的零用錢與紅包（只讓她知道，不影響她自己的零用錢）
export function buildVisitMessages({ systemPrompt = '', charName = '角色', userName = '用戶', focus = 'any', state, shelf, sold, box, collection, recent = [], gave = 0 }) {
    const hasProfile = !!state.profile;
    const rules = [
        '# 逛谷子店',
        `你是「${charName}」，現在在一家虛擬的谷子店（徽章、立牌、掛件、色紙、卡貼、痛包這類周邊）。這是你自己的休閒，用你自己的零用錢，不是用戶的錢。`,
        FOCUS[focus] || FOCUS.any,
        `你的零用錢：$${state.balance}（每週大約補 $${state.weekly || DEFAULT_WEEKLY}，花不完最多存 4 週）。${hasProfile ? `你的花錢個性：${state.profile}。` : ''}${gave > 0 ? `這 7 天你已經給了「${userName}」$${gave} 的零用錢和紅包（那是你送的心意，不影響你自己的零用錢）；要不要因此省著點，看你的個性。` : ''}`,
        recent.length ? `最近幾次逛店：${recent.slice(-3).map(v => clip(v.story, 40)).join('／')}` : '',
        '',
        '## 你目前的收藏（最愛要從這裡挑）',
        describeCollection(collection),
        '',
        focus === 'kuji' ? '' : '## 本週貨架',
        focus === 'kuji' ? '' : describeShelf(shelf, sold),
        focus === 'kuji' ? '' : '',
        '## 抽賞',
        describeBox(box),
        '',
        '## 規則',
        '- 一切依你自己的個性決定：愛不愛買、節不節儉、衝不衝動、喜歡哪一種風格、對稀有款或抽賞有沒有執念；心情好壞也會影響。可以什麼都不買，也可以忍痛放棄；要像這個角色真的會做的選擇，不要每次都花光。',
        `- 不能花超過你的零用錢；買的東西 id 只能從貨架挑，最多 ${MAX_BUY} 件；已經賣完的、隱藏款（只在抽賞裡抽得到）都不能買。`,
        `- 抽賞張數 0～${MAX_TICKETS}，一張 $${box.ticket}，買貨架的錢和抽賞的錢加起來不能超過零用錢。`,
        '- favorite：從「你目前的收藏」挑一件最喜歡的（寫它的 id）；也可以挑你這次打算買的貨架商品 id；完全沒有收藏又沒買才填 null。why 用你的口吻說一句為什麼最愛（25 字內）。',
        '- story：用第一人稱寫這次逛店發生的事，一到兩句（60 字內），要有你的個性；mood：此刻心情的一個詞或短語。',
        '- 每個決定的 why 用你的口吻說一句（25 字內）；skip：看上但沒買的東西與原因（沒有就空字串）。',
        hasProfile ? '' : `- 這是你第一次逛：請順便給 profile：weekly 是你覺得自己每週合理的零用錢（60～400 的整數，依個性與生活習慣${state.weeklyBy === 'income' ? '；你的零用錢已經由月入決定，填 ' + (state.weekly || DEFAULT_WEEKLY) + ' 就好' : ''}），style 是 16 字內的花錢個性。`,
        `- 這是虛擬的遊戲，不要把「${userName}」的真實金錢扯進來。`,
        '',
        '## 輸出格式（只輸出 JSON 物件，不要其他文字）',
        `{"mood":"…","story":"…","buy":[{"id":"貨架商品id","why":"…"}],"kuji":{"tickets":0,"why":"…"},"favorite":{"id":"收藏或商品id","why":"…"},"skip":"…"${hasProfile ? '' : ',"profile":{"weekly":150,"style":"…"}'}}`
    ].filter((l, i, a) => l !== '' || a[i - 1] !== '');
    return [
        { role: 'system', content: [systemPrompt, rules.join('\n')].filter(Boolean).join('\n\n') },
        { role: 'user', content: focus === 'kuji' ? `一起去抽賞吧。（零用錢 $${state.balance}）` : '去谷子店逛逛吧。' }
    ];
}

// 解析 AI 的決定。回傳 null 表示完全讀不出來；不合格的欄位會被丟掉或夾住，不會讓整個決定作廢
export function parseVisit(text, { shelfIds = [], collectionIds = [], hasProfile = true } = {}) {
    const j = extractJson(text);
    if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
    const shelf = new Set(shelfIds), own = new Set(collectionIds), seen = new Set();
    const buy = [];
    for (const b of Array.isArray(j.buy) ? j.buy : []) {
        const id = String(b?.id ?? b ?? '');
        if (!shelf.has(id) || seen.has(id)) continue;
        seen.add(id);
        buy.push({ id, why: clip(b?.why, 40) });
        if (buy.length >= MAX_BUY) break;
    }
    const t = Math.floor(Number(j.kuji?.tickets ?? j.kuji));
    const favId = String(j.favorite?.id ?? '');
    const favorite = (own.has(favId) || shelf.has(favId)) && favId ? { id: favId, why: clip(j.favorite?.why, 40) } : null;
    const p = !hasProfile && j.profile && typeof j.profile === 'object' ? { weekly: clampWeekly(j.profile.weekly), style: clip(j.profile.style, 24) } : null;
    return {
        mood: clip(j.mood, 12), story: clip(j.story, 120),
        buy, kuji: { tickets: Number.isFinite(t) ? Math.min(MAX_TICKETS, Math.max(0, t)) : 0, why: clip(j.kuji?.why, 40) },
        favorite, skip: clip(j.skip, 60), profile: p
    };
}

// 把「商品 id」的最愛換成收藏裡的實際項目（剛買的那件）：先找 id 對上的收藏，再找 ref 對上的最新一件
export function resolveFavorite(favorite, items) {
    if (!favorite) return null;
    const hit = items.find(i => i.id === favorite.id) || items.slice().reverse().find(i => i.ref === favorite.id);
    return hit ? { id: hit.id, why: favorite.why } : null;
}

// AI 的最愛無法成立（填了沒買到的商品）、而角色其實已經有收藏時的後備：最稀有的；一樣稀有就挑市價高的；再一樣挑最新的
export function fallbackFavorite(items) {
    let best = null;
    (items || []).forEach((i, idx) => {
        const key = [rarityRank(i.rarity), i.price || 0, idx];
        if (!best || key[0] > best.key[0] || (key[0] === best.key[0] && (key[1] > best.key[1] || (key[1] === best.key[1] && key[2] > best.key[2])))) best = { key, item: i };
    });
    return best ? { id: best.item.id, why: '' } : null;
}

// 這次逛店的紀錄（存在角色狀態裡，畫面會顯示）
export function visitRecord({ now, parsed, bought = [], failed = [], drew = null }) {
    return {
        at: now, mood: parsed.mood, story: parsed.story, skip: parsed.skip,
        bought: bought.map(b => ({ name: b.item.name, price: b.price, rarity: b.item.rarity, why: b.why })),
        failed: failed.map(f => ({ name: f.name, reason: f.reason })),
        drew: drew && drew.results.length ? {
            tickets: drew.results.length, spent: drew.spent, why: parsed.kuji.why,
            prizes: drew.results.map(r => ({ name: r.prize.name, tier: r.prize.tier, rarity: r.prize.rarity })),
            lastOne: drew.results.find(r => r.lastOne)?.lastOne?.name || null
        } : null
    };
}

// 存成角色記憶的一段話（之後聊天、約會、Discord 都會用到）
export function visitMemoryText(charName, v, favoriteName = '') {
    const parts = [];
    if (v.bought.length) parts.push(`買了${v.bought.map(b => `「${b.name}」（$${b.price}）`).join('、')}`);
    if (v.drew) parts.push(`抽賞抽了 ${v.drew.tickets} 張（花 $${v.drew.spent}），抽到 ${v.drew.prizes.map(p => `${p.tier} 賞`).join('、')}${v.drew.lastOne ? `，還拿到 Last One 賞「${v.drew.lastOne}」` : ''}`);
    if (!parts.length) parts.push(v.skip ? `什麼都沒買（${v.skip}）` : '只是逛逛，什麼都沒買');
    return `${charName}逛了谷子店：${parts.join('；')}。${v.story ? '心裡想的是：' + v.story : ''}${favoriteName ? `最近最愛的收藏是「${favoriteName}」。` : ''}`.slice(0, 300);
}

// 記憶的重要度：抽到隱藏款或買了限定款最高
export function visitImportance(v) {
    const ranks = [...v.bought.map(b => rarityRank(b.rarity)), ...(v.drew?.prizes || []).map(p => rarityRank(p.rarity))];
    const top = ranks.length ? Math.max(...ranks) : -1;
    return top >= 3 ? 0.65 : top === 2 ? 0.55 : top >= 0 ? 0.45 : 0.3;
}
