// 角色去逛「使用者的谷子小店」（需要瀏覽器與 AI）：組提示詞 → 讓 AI 決定買不買 → 經 shop-core 的規則執行
// → 存成逛店紀錄與角色記憶。判斷全部交給 AI；沒有設定 API 時不能逛。不涉及金錢。
import { CharactersDB } from '../../db.js';
import APIClient from '../../api.js';
import { buildAppContext } from '../../core/app-context-builder.js';
import { getTransactions } from '../../core/wallet.js';
import { saveInteractionMemory } from '../../core/memory-saver.js';
import { listingsOf } from './shop-core.js';
import { loadItems, loadCharMap, charStateOf, sellTo, patchChar, loadShop, loadNotes, leaveCounterNote, markNotesHeard, advanceKeeperLine, loadBoard, postComment, markCommentsHeard, loadOrders, settleOrders, loadBoxes, loadPacks } from './store.js';
import { boxListing } from './shop-fans.js';
import { packListing } from './shop-packs.js';
import { supplyOf, arrivalMemoryText, regretMemoryText } from './shop-orders.js';
import { recentOf } from './shop-board.js';
import { isOpen, statusText, keeperGreeting, canLeaveNote, waitingOf, heardBy } from './shop-keeper.js';
import { buildVisitMessages, givenThisWeek, parseVisit, resolveFavorite, fallbackFavorite, visitRecord, visitMemoryText, visitImportance, MAX_VISITS_KEPT } from './char-shop.js';

export class NoApiError extends Error {
    constructor() { super('還沒設定 AI：到「設定 → API 設定」填好之後，角色才能自己逛店'); this.code = 'no_api'; }
}

export class ShopClosedError extends Error {
    constructor(status) { super(`現在${status}`); this.code = 'closed'; }
}

// 回傳 { record, favoriteName }。店休時直接丟 ShopClosedError，不呼叫 AI
export async function runVisit(charId, now = Date.now()) {
    const shop = await loadShop();
    if (!isOpen(shop, now)) throw new ShopClosedError(statusText(shop, now));
    const settings = await APIClient.getSettings();
    if (!settings.api_url || !settings.api_key) throw new NoApiError();
    const char = await CharactersDB.getById(charId);
    if (!char) throw new Error('找不到角色');

    await settleShop(now).catch(() => {}); // 到貨日到了的預購先到貨，她才不會再訂一次
    const [items, map, orders] = [await loadItems(), await loadCharMap(), await loadOrders()];
    const fans = shop.fans.on; // 同擔模式：限量預購會被搶光、有盲盒、有二手行情與編號
    const boxes = fans ? await loadBoxes() : [];
    // 預購中的設計帶著到貨日與額滿的狀況給她看；有購入特典的帶著特典的名字；套組與盲盒跟一般設計一起上架（id 有 pack:、box: 前綴）
    const packs = await loadPacks();
    const designName = id => items.find(d => !d.owner && String(d.id) === String(id))?.name;
    const open = [
        ...listingsOf(items).map(i => ({ ...i, supply: supplyOf(i, orders, charId, now, fans), bonusNames: (i.bonus || []).map(designName).filter(Boolean) })),
        ...packs.map(p => packListing(p, items, charId)).filter(Boolean), ...boxes.map(b => boxListing(b, items, charId))
    ];
    if (!open.length) throw new Error('店裡還沒有上架的谷子：先到「設計」做一個存進圖鑑，再到「我的店」上架');
    const state = charStateOf(map, charId, now);
    const collection = items.filter(i => i.owner === charId);
    const ctx = await buildAppContext({ characterId: charId, userMessage: '去逛谷子小店' });
    const userName = ctx.user?.name || '用戶';
    const greeting = keeperGreeting(shop); // NPC 看店：進門說的話（固定台詞，不呼叫 AI）；看店的是你自己時是 null
    const notes = greeting ? [] : await loadNotes();
    const heard = heardBy(notes, charId); // 你回了她、她還不知道的留言
    const board = await loadBoard();
    const heardComments = heardBy(board, charId); // 你在留言板回覆了她、她還不知道的
    const messages = buildVisitMessages({
        systemPrompt: ctx.systemPrompt, charName: char.name, userName,
        state, listings: open, collection, recent: state.visits || [],
        gave: givenThisWeek(await getTransactions(), charId, now),
        keeper: greeting ? { mode: 'npc', ...greeting } : { mode: 'self' },
        counter: greeting ? null : { heard, waiting: waitingOf(notes, charId), canLeave: canLeaveNote(notes) },
        board: { mine: recentOf(board, charId), heard: heardComments },
        fans
    });

    let parsed = null;
    for (let attempt = 0; attempt < 2 && !parsed; attempt++) {
        const text = await APIClient.complete(messages, { temperature: 0.9, maxTokens: 800 });
        parsed = parseVisit(text, { listingIds: open.map(i => String(i.id)), collectionIds: collection.map(i => i.id), hasProfile: !!state.profile, allowNote: !greeting && canLeaveNote(notes), allowComment: true });
    }
    if (!parsed) throw new Error('這次沒有決定好，再試一次看看');

    // 執行：已經有的、剛被下架的，shop-core 會拒絕，記在 failed 裡
    const bought = [], failed = [];
    for (const b of parsed.buy) {
        const r = await sellTo(charId, b.id, now);
        // 盲盒：紀錄裡寫的是盲盒的名字（買了「春日盲盒」→ 抽到「小熊」），不是抽到的那款
        if (r.ok) bought.push({ item: r.drew ? { name: open.find(i => String(i.id) === b.id)?.name || r.item.name, rarity: r.item.rarity } : r.item, price: r.price, why: b.why, until: r.until, drew: r.drew, got: r.got, bonus: r.bonus });
        else failed.push({ name: open.find(i => String(i.id) === b.id)?.name || '設計', reason: r.reason });
    }

    const mine = (await loadItems()).filter(i => i.owner === charId);
    const fav = resolveFavorite(parsed.favorite, mine) || (mine.some(i => i.id === state.favoriteId) ? null : fallbackFavorite(mine));
    // NPC 看店：下次說下一句；看店的是你自己：她的留言放上櫃檯，她已經知道你的回覆了
    if (greeting) await advanceKeeperLine();
    else {
        if (parsed.note) await leaveCounterNote(charId, parsed.note, now);
        if (heard.length) await markNotesHeard(heard.map(n => n.id));
    }
    // 留言板：她的留言（沒買也可以留）放上去，她已經知道你的回覆了
    const commentItem = parsed.comment?.id ? open.find(i => String(i.id) === parsed.comment.id) : null;
    const comment = parsed.comment && { name: commentItem?.name || '', stars: parsed.comment.stars, text: parsed.comment.text };
    if (comment) await postComment({ charId, itemId: commentItem?.id ?? null, itemName: comment.name, stars: comment.stars, text: comment.text }, now);
    if (heardComments.length) await markCommentsHeard(heardComments.map(c => c.id));
    const record = visitRecord({ now, parsed, bought, failed, keeper: greeting, heard, comment });
    await patchChar(charId, cur => ({
        visits: [...(cur.visits || []), record].slice(-MAX_VISITS_KEPT),
        ...(fav ? { favoriteId: fav.id, favoriteWhy: fav.why } : {}),
        // 設了月入的角色，每週零用錢由月入的「興趣娛樂」換算（weeklyBy），不採用 AI 這裡自己填的數字
        ...(parsed.profile && !cur.profile ? { profile: parsed.profile.style || '隨性的收集家', ...(cur.weeklyBy === 'income' ? {} : { weekly: parsed.profile.weekly }) } : {})
    }), now);

    const favoriteName = mine.find(i => i.id === (fav?.id || state.favoriteId))?.name || '';
    saveInteractionMemory({
        characterId: charId, sourceApp: 'guzi-guide', sourceType: 'interaction', sourceSubtype: 'shopping',
        content: visitMemoryText(char.name, record, favoriteName, userName), importance: visitImportance(record)
    }).catch(() => {});
    return { record, favoriteName };
}

// 整理預購（打開谷子圖鑑、逛店前各做一次）：到貨日到了的預購把設計放進下過單的角色收藏；想訂卻額滿的角色，到貨時在留言板留「來不及買」。
// 到貨與留言的話都是固定的（不呼叫 AI）。回傳 { arrivals, regrets }；沒有變動時兩個都是空的
export async function settleShop(now = Date.now()) {
    const r = await settleOrders(now);
    if (!r.arrivals.length && !r.regrets.length) return r;
    const nameOf = async id => (await CharactersDB.getById(id))?.name || '角色';
    const userOf = async id => (await buildAppContext({ characterId: id, userMessage: '谷子到貨' }).catch(() => null))?.user?.name || '用戶';
    const remember = (charId, content, importance) => saveInteractionMemory({
        characterId: charId, sourceApp: 'guzi-guide', sourceType: 'interaction', sourceSubtype: 'shopping', content, importance
    }).catch(() => {});
    for (const a of r.arrivals) remember(a.order.charId, arrivalMemoryText(await nameOf(a.order.charId), a.order.itemName, a.reaction, await userOf(a.order.charId)), 0.5);
    for (const g of r.regrets) {
        await postComment({ charId: g.charId, itemId: g.itemId, itemName: g.itemName, stars: 5, text: g.text }, now);
        remember(g.charId, regretMemoryText(await nameOf(g.charId), g.itemName, g.text, await userOf(g.charId)), 0.5);
    }
    return r;
}
