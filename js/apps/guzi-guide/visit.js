// 角色去谷子店逛一趟（需要瀏覽器與 AI）：組提示詞 → 讓 AI 決定 → 經 shop-core 的規則執行（花不超過零用錢）
// → 存成逛店紀錄與角色記憶。判斷全部交給 AI；沒有設定 API 時不能逛。
import { CharactersDB } from '../../db.js';
import APIClient from '../../api.js';
import { buildAppContext } from '../../core/app-context-builder.js';
import { getTransactions } from '../../core/wallet.js';
import { saveInteractionMemory } from '../../core/memory-saver.js';
import { shelfOf, itemById } from './data.js';
import { loadItems, loadShop, loadCharMap, charStateOf, buyFor, kujiFor, patchChar } from './store.js';
import { buildVisitMessages, givenThisWeek, parseVisit, resolveFavorite, fallbackFavorite, visitRecord, visitMemoryText, visitImportance, MAX_VISITS_KEPT } from './char-shop.js';

export class NoApiError extends Error {
    constructor() { super('還沒設定 AI：到「設定 → API 設定」填好之後，角色才能自己逛店'); this.code = 'no_api'; }
}

// focus：'any' 隨便逛逛（可買、可抽）、'kuji' 專程抽賞。回傳 { record, favoriteName }
export async function runVisit(charId, focus = 'any', now = Date.now()) {
    const settings = await APIClient.getSettings();
    if (!settings.api_url || !settings.api_key) throw new NoApiError();
    const char = await CharactersDB.getById(charId);
    if (!char) throw new Error('找不到角色');

    const [items, shop, map] = [await loadItems(), await loadShop(now), await loadCharMap()];
    const state = charStateOf(map, charId, now);
    const shelf = shelfOf(shop.week);
    const collection = items.filter(i => i.owner === charId);
    const ctx = await buildAppContext({ characterId: charId, userMessage: '去谷子店逛逛' });
    const messages = buildVisitMessages({
        systemPrompt: ctx.systemPrompt, charName: char.name, userName: ctx.user?.name || '用戶', focus,
        state, shelf, sold: shop.sold, box: shop.box, collection, recent: state.visits || [],
        gave: givenThisWeek(await getTransactions(), charId, now)
    });

    let parsed = null;
    for (let attempt = 0; attempt < 2 && !parsed; attempt++) {
        const text = await APIClient.complete(messages, { temperature: 0.9, maxTokens: 800 });
        parsed = parseVisit(text, { shelfIds: shelf.map(i => i.id), collectionIds: collection.map(i => i.id), hasProfile: !!state.profile });
    }
    if (!parsed) throw new Error('這次沒有決定好，再試一次看看');

    // 執行：先買貨架的，再抽賞；超過零用錢或庫存的，shop-core 會拒絕，記在 failed 裡
    const bought = [], failed = [];
    if (focus !== 'kuji') {
        for (const b of parsed.buy) {
            const r = await buyFor(charId, b.id, now);
            if (r.ok) bought.push({ item: r.item, price: r.price, why: b.why });
            else failed.push({ name: itemById(b.id)?.name || '商品', reason: r.reason });
        }
    }
    let drew = null;
    if (parsed.kuji.tickets > 0) {
        const r = await kujiFor(charId, parsed.kuji.tickets, Math.random, now);
        if (r.ok) drew = r;
        else failed.push({ name: '抽賞', reason: r.reason });
    }

    const mine = (await loadItems()).filter(i => i.owner === charId);
    const fav = resolveFavorite(parsed.favorite, mine) || (mine.some(i => i.id === state.favoriteId) ? null : fallbackFavorite(mine));
    const record = visitRecord({ now, parsed, bought, failed, drew });
    await patchChar(charId, cur => ({
        visits: [...(cur.visits || []), record].slice(-MAX_VISITS_KEPT),
        ...(fav ? { favoriteId: fav.id, favoriteWhy: fav.why } : {}),
        // 設了月入的角色，每週零用錢由月入的「興趣娛樂」換算（weeklyBy），不採用 AI 這裡自己填的數字
        ...(parsed.profile && !cur.profile ? { profile: parsed.profile.style || '隨性的收集家', ...(cur.weeklyBy === 'income' ? {} : { weekly: parsed.profile.weekly }) } : {})
    }), now);

    const favoriteName = mine.find(i => i.id === (fav?.id || state.favoriteId))?.name || '';
    saveInteractionMemory({
        characterId: charId, sourceApp: 'guzi-guide', sourceType: 'interaction', sourceSubtype: 'shopping',
        content: visitMemoryText(char.name, record, favoriteName), importance: visitImportance(record)
    }).catch(() => {});
    return { record, favoriteName };
}
