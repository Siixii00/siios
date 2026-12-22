// 角色逛「使用者的谷子小店」：提示詞、解析 AI 的決定、整理成「這次逛店發生了什麼」。純函式，不碰瀏覽器與資料庫。
// 判斷全部交給 AI（依角色的個性、心情、她和使用者的關係）；但 AI 只能提議，能不能買由 shop-core.js 決定。
// 使用者與角色之間不涉及金錢：她買你的設計不用付錢，標價只是讓她判斷喜歡的程度。
import { extractJson } from '../../core/json-extract.js';
import { RARITIES, rarityRank, clampWeekly, DEFAULT_WEEKLY } from './data.js';
import { describeDesign } from './design.js';
import { WEEK } from '../../core/allowance.js';
import { MAX_NOTE } from './shop-keeper.js';
import { MAX_COMMENT, MAX_STARS, starsText } from './shop-board.js';
import { supplyText, serialText, isLucky, DAY } from './shop-orders.js';
import { boxText, marketOf } from './shop-fans.js';
import { packText } from './shop-packs.js';

export const MAX_BUY = 2;
export const MAX_VISITS_KEPT = 10;

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// 目前收藏的簡述（給 AI 看；最稀有的排前面，最多 limit 件）
// fans：同擔模式開著的話，被炒高的收藏也寫上二手行情
export function describeCollection(items, limit = 12, fans = false) {
    const list = (items || []).slice().sort((a, b) => rarityRank(b.rarity) - rarityRank(a.rarity)).slice(0, limit);
    if (!list.length) return '（還沒有任何收藏）';
    return list.map(i => {
        const m = fans && marketOf(i);
        return `- ${i.id}｜${i.name}｜${RARITIES[i.rarity]?.name || '常見'}${i.price ? `｜市價 $${i.price}` : ''}${i.serial ? `｜${serialText(i.serial)}${isLucky(i.serial) ? '（幸運號）' : ''}` : ''}${m ? `｜二手行情約 $${m.price}` : ''}`;
    }).join('\n');
}

// 上架中的設計（給 AI 看）：id、名稱、標價、設計的內容；她已經有的標出來（ownedIds 是她收藏裡每一件來自哪個設計）
export function describeListings(listings, ownedIds = []) {
    const own = new Set(ownedIds.map(String));
    return (listings || []).map(i => `- ${i.id}｜${i.name}｜標價 $${i.listPrice}｜${i.pack ? packText(i.pack) : i.box ? boxText(i.box) : describeDesign(i.design)}${i.bonusNames?.length ? `｜購入特典：買了就附贈 ${i.bonusNames.map(n => `「${n}」`).join('')}` : ''}${i.supply ? '｜' + supplyText(i.supply) : ''}${own.has(String(i.id)) ? '｜你已經有了' : ''}`).join('\n');
}

// 這 7 天她給了使用者多少零用錢與紅包。資料來自錢包交易紀錄（經濟系統入帳時記了 category 'allowance' 與 ref＝角色 id）
export const givenThisWeek = (transactions, charId, now) =>
    (transactions || []).filter(t => t.category === 'allowance' && t.ref === charId && now - t.date < WEEK).reduce((sum, t) => sum + t.amount, 0);

// 看店的人（給 AI 看）。keeper：{ mode: 'npc', name, persona, line } 或 { mode: 'self' }；counter：{ heard, waiting, canLeave }（本人看店時）。
// NPC 的台詞是固定的一句（不呼叫 AI 寫）；本人看店時角色可以在櫃檯留話，你的回覆與她還沒被回的留言都要讓她知道
export function keeperSection(keeper, counter, userName = '用戶') {
    if (!keeper) return [];
    if (keeper.mode === 'npc') return ['## 看店的人', `店裡看店的是店員「${keeper.name}」（個性：${keeper.persona}）。你一進門，她對你說：「${keeper.line}」`, '你可以在 story 裡自然地帶到她（不必每次提）；她的台詞只有這一句，不要替她另外編台詞。', ''];
    const out = ['## 看店的人', `今天看店的是「${userName}」本人，他不一定在線。`];
    if (counter?.canLeave) out.push('你可以在櫃檯留一句話給他（想問的、想說的、對作品的感想），他上線時會回覆你；不必每次都留。');
    (counter?.heard || []).forEach(n => out.push(`你上次的留言「${clip(n.text, MAX_NOTE)}」，他回覆了：「${clip(n.reply, 80)}」`));
    if (counter?.waiting?.length) out.push(`你之前留的話他還沒回：${counter.waiting.map(n => `「${clip(n.text, MAX_NOTE)}」`).join('')}（不要重複問同一件事）`);
    return [...out, ''];
}

// 顧客留言板（給 AI 看）。board：{ mine（她最近留過的幾則）, heard（你回覆了、她還不知道的）}；都沒有就不加這一段（怎麼留言的規則還是在「## 規則」）
export function boardSection(board, userName = '用戶') {
    if (!board || !(board.mine?.length || board.heard?.length)) return [];
    const one = c => `《${c.itemName || '整間店'}》${starsText(c.stars)}「${clip(c.text, MAX_COMMENT)}」`;
    const out = ['## 顧客留言板'];
    if (board.mine?.length) out.push(`你最近在留言板留過：${board.mine.map(one).join('；')}（不要重複同樣的話）`);
    (board.heard || []).forEach(c => out.push(`看店的「${userName}」回覆了你的留言 ${one(c)}：「${clip(c.reply, 80)}」`));
    return [...out, ''];
}

// 逛店提示詞。state：{ balance, weekly, profile }；listings：使用者上架的設計；
// gave：這 7 天她給了使用者的零用錢與紅包（只是讓她知道，不影響她自己的零用錢）
export function buildVisitMessages({ systemPrompt = '', charName = '角色', userName = '用戶', state, listings, collection, recent = [], gave = 0, keeper = null, counter = null, board = null, fans = false }) {
    const hasProfile = !!state.profile;
    const ownedIds = (collection || []).map(i => i.fromId).filter(id => id != null);
    const canNote = keeper?.mode === 'self' && !!counter?.canLeave; // 本人看店、而且還沒回的留言沒滿，她才能留話
    const rules = [
        `# 逛「${userName}」的谷子小店`,
        `你是「${charName}」。${userName} 自己設計了一些谷子（徽章、立牌、掛件、色紙、卡貼、痛包這類周邊小物），上架在他的小店裡；你來逛逛，看看有沒有想帶回家的。`,
        `這是遊戲裡的心意：你買「${userName}」的設計不用付錢，也不會扣你的零用錢；標價只是讓你判斷這件值不值得、你有多喜歡。`,
        `你的零用錢：$${state.balance}（每週大約補 $${state.weekly || DEFAULT_WEEKLY}，花不完最多存 4 週；這筆錢只用在訂製自己設計的谷子，逛這家小店不花）。${hasProfile ? `你的花錢個性：${state.profile}。` : ''}${gave > 0 ? `這 7 天你已經給了「${userName}」$${gave} 的零用錢和紅包（那是你送的心意，不影響你自己的零用錢）。` : ''}`,
        recent.length ? `最近幾次逛店：${recent.slice(-3).map(v => clip(v.story, 40)).join('／')}` : '',
        '',
        '## 你目前的收藏（最愛要從這裡挑）',
        describeCollection(collection, 12, fans),
        '',
        '## 小店上架中的設計',
        describeListings(listings, ownedIds),
        '',
        ...keeperSection(keeper, counter, userName),
        ...boardSection(board, userName),
        '## 規則',
        '- 設計的內容只依上面的文字判斷；標了「沒有敘述」的圖片你看不到，不要編造它畫的是什麼，也不要因為看不到就說它不好看。',
        `- 一切依你自己的個性決定：喜不喜歡這個人的作品、喜歡哪種風格或工藝、想不想支持他；心情好壞也會影響。可以什麼都不買，也可以多買一點；要像這個角色真的會做的選擇，不要每次都買。`,
        `- 買的東西 id 只能從「小店上架中的設計」挑，最多 ${MAX_BUY} 件；標了「你已經有了」的不能再買。`,
        '- favorite：從「你目前的收藏」挑一件最喜歡的（寫它的 id）；也可以挑你這次打算買的設計 id；完全沒有收藏又沒買才填 null。why 用你的口吻說一句為什麼最愛（25 字內）。',
        '- story：用第一人稱寫這次逛店發生的事，一到兩句（60 字內），要有你的個性；mood：此刻心情的一個詞或短語。',
        '- 每個決定的 why 用你的口吻說一句（25 字內）；skip：看了但沒買的東西與原因（沒有就空字串）。',
        canNote ? `- note：想在櫃檯留給「${userName}」的一句話（${MAX_NOTE} 字內）；沒有想說的就填空字串，不必每次都留。` : '',
        (listings || []).some(i => i.supply) ? '- 標了「預購」的設計：下單後要等到到貨日才會收到（是現實的日子，不是遊戲裡假的）；要不要等、等不等得起，依你的個性決定——等太久可以不買，也可以買了之後在 story 或 why 裡說說你對等待的想法。標了「已額滿」的不能買，標了「你已經訂了」的不能再訂。' : '',
        (listings || []).some(i => i.pack || i.bonusNames?.length) ? '- 標了「套組」的是把好幾件設計包成一份，買了整組都會收到（不是抽的）；標了「購入特典」的設計，買了就會連附贈的設計一起收到，不用另外買。想要附贈的那件，就買主件。' : '',
        fans ? '- 這家店有一群「同擔」（模擬的粉絲，不是真人）：限量預購常被他們搶光（看標示的已訂份數）；盲盒要拆了才知道抽到哪一款，想要隱藏款就得多抽；賣完的限量品在二手市場會被炒高價（只是行情，這裡不能買賣）；限量品到貨會有編號。要不要搶、要不要抽、在不在意編號與行情，依你的個性決定。' : '',
        board ? `- comment：店裡有「顧客留言板」，不管有沒有買，你都可以留一則：給 1～${MAX_STARS} 顆星、寫一句話（${MAX_COMMENT} 字內）。理性的人可能寫看法、不買的理由，覺得風格不合也可以直說（用你的口吻、對事不對人）；id 填你評論的上架設計 id，評論整間店就填空字串。沒有想留就填 null，不必每次都留。` : '',
        hasProfile ? '' : `- 這是你第一次逛：請順便給 profile：weekly 是你覺得自己每週合理的零用錢（60～400 的整數，依個性與生活習慣${state.weeklyBy === 'income' ? '；你的零用錢已經由月入決定，填 ' + (state.weekly || DEFAULT_WEEKLY) + ' 就好' : ''}），style 是 16 字內的花錢個性。`,
        `- 這是虛擬的遊戲，不要把「${userName}」的真實金錢扯進來。`,
        '',
        '## 輸出格式（只輸出 JSON 物件，不要其他文字）',
        `{"mood":"…","story":"…","buy":[{"id":"上架設計的id","why":"…"}],"favorite":{"id":"收藏或設計的id","why":"…"},"skip":"…"${board ? ',"comment":{"id":"…","stars":4,"text":"…"}' : ''}${canNote ? ',"note":"…"' : ''}${hasProfile ? '' : ',"profile":{"weekly":150,"style":"…"}'}}`
    ].filter((l, i, a) => l !== '' || a[i - 1] !== '');
    return [
        { role: 'system', content: [systemPrompt, rules.join('\n')].filter(Boolean).join('\n\n') },
        { role: 'user', content: `去逛逛「${userName}」的谷子小店吧。` }
    ];
}

// 解析 AI 的決定。回傳 null 表示完全讀不出來；不合格的欄位會被丟掉或夾住，不會讓整個決定作廢
// 留言板的留言：星等 1～5、一句話都要有才算；id 不是上架中的設計就當成對整間店留言
function parseComment(c, open) {
    if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
    const stars = Math.round(Number(c.stars)), text = clip(c.text, MAX_COMMENT);
    if (!(stars >= 1) || !text) return null;
    const id = String(c.id ?? '');
    return { id: open.has(id) ? id : '', stars: Math.min(stars, MAX_STARS), text };
}

export function parseVisit(text, { listingIds = [], collectionIds = [], hasProfile = true, allowNote = false, allowComment = false } = {}) {
    const j = extractJson(text);
    if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
    const open = new Set(listingIds.map(String)), own = new Set(collectionIds.map(String)), seen = new Set();
    const buy = [];
    for (const b of Array.isArray(j.buy) ? j.buy : []) {
        const id = String(b?.id ?? b ?? '');
        if (!open.has(id) || seen.has(id)) continue;
        seen.add(id);
        buy.push({ id, why: clip(b?.why, 40) });
        if (buy.length >= MAX_BUY) break;
    }
    const favId = String(j.favorite?.id ?? '');
    const favorite = favId && (own.has(favId) || open.has(favId)) ? { id: favId, why: clip(j.favorite?.why, 40) } : null;
    const p = !hasProfile && j.profile && typeof j.profile === 'object' ? { weekly: clampWeekly(j.profile.weekly), style: clip(j.profile.style, 24) } : null;
    return { mood: clip(j.mood, 12), story: clip(j.story, 120), buy, favorite, skip: clip(j.skip, 60), profile: p, note: allowNote ? clip(j.note, MAX_NOTE) : '', comment: allowComment ? parseComment(j.comment, open) : null };
}

// 把「設計的 id」的最愛換成收藏裡的實際項目（剛買的那份）：先找 id 對上的收藏，再找 fromId 對上的最新一份
export function resolveFavorite(favorite, items) {
    if (!favorite) return null;
    const id = String(favorite.id);
    const hit = items.find(i => String(i.id) === id) || items.slice().reverse().find(i => i.fromId != null && String(i.fromId) === id);
    return hit ? { id: hit.id, why: favorite.why } : null;
}

// AI 的最愛無法成立（填了沒買到的設計）、而角色其實已經有收藏時的後備：最稀有的；一樣稀有就挑市價高的；再一樣挑最新的
export function fallbackFavorite(items) {
    let best = null;
    (items || []).forEach((i, idx) => {
        const key = [rarityRank(i.rarity), i.price || 0, idx];
        if (!best || key[0] > best.key[0] || (key[0] === best.key[0] && (key[1] > best.key[1] || (key[1] === best.key[1] && key[2] > best.key[2])))) best = { key, item: i };
    });
    return best ? { id: best.item.id, why: '' } : null;
}

// 這次逛店的紀錄（存在角色狀態裡，畫面會顯示）
// keeper：NPC 看店時進門說的話 { name, line }；heard：這次她才知道的你的回覆（櫃檯留言）；parsed.note：她這次在櫃檯留的話；
// comment：她這次在留言板留的 { name（評論的設計，整間店是空字串）, stars, text }
export function visitRecord({ now, parsed, bought = [], failed = [], keeper = null, heard = [], comment = null }) {
    return {
        at: now, mood: parsed.mood, story: parsed.story, skip: parsed.skip,
        bought: bought.map(b => ({ name: b.item.name, price: b.price, rarity: b.item.rarity, why: b.why, ...(b.until ? { until: b.until } : {}), ...(b.drew ? { drew: b.drew } : {}), ...(b.got ? { got: b.got } : {}), ...(b.bonus ? { bonus: b.bonus } : {}) })),
        failed: failed.map(f => ({ name: f.name, reason: f.reason })),
        ...(keeper ? { keeper: { name: keeper.name, line: keeper.line } } : {}),
        ...(parsed.note ? { note: parsed.note } : {}),
        ...(heard.length ? { heard: heard.map(h => ({ text: h.text, reply: h.reply })) } : {}),
        ...(comment ? { comment } : {})
    };
}

// 存成角色記憶的一段話（之後聊天、約會、Discord 都會用到）
export function visitMemoryText(charName, v, favoriteName = '', userName = '用戶') {
    const parts = [];
    if (v.bought.length) parts.push(`${v.bought.every(b => b.until) ? '預購了' : '買了'}${userName}設計的${v.bought.map(b => `「${b.name}」（標價 $${b.price}${b.until ? `，預購，約 ${Math.max(1, Math.round((b.until - v.at) / DAY))} 天後到貨` : ''}${b.drew ? `，抽到「${b.drew.name}」${b.drew.hidden ? '（隱藏款）' : ''}` : ''}${b.got ? `，一次收到${b.got.map(n => `「${n}」`).join('')}` : ''}${b.bonus ? `，附贈特典${b.bonus.map(n => `「${n}」`).join('')}` : ''}）`).join('、')}`);
    else parts.push(v.skip ? `什麼都沒買（${v.skip}）` : '只是逛逛，什麼都沒買');
    const talk = `${v.heard?.length ? `${userName}回了她上次在櫃檯的留言：「${v.heard.map(h => h.reply).join('」「')}」。` : ''}${v.note ? `她在櫃檯留言給${userName}：「${v.note}」。` : ''}${v.comment ? `她在留言板給${v.comment.name ? `「${v.comment.name}」` : '小店'}留了 ${v.comment.stars} 顆星：「${v.comment.text}」。` : ''}`;
    return `${charName}逛了${userName}的谷子小店：${parts.join('；')}。${talk}${v.story ? '心裡想的是：' + v.story : ''}${favoriteName ? `最近最愛的收藏是「${favoriteName}」。` : ''}`.slice(0, 300);
}

// 記憶的重要度：買了你的設計比較重要
export const visitImportance = v => (v.bought.length ? 0.6 : 0.3);
