import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    CAFE_MENU, RESTAURANT_MENU, MARKET_MENU, GROCERY, RECIPES, TASTES, recipeNeeds, canCook, missingFor, cook, addToPantry, sanitizePantry, tvGuide,
    tasteScore, recommend, fallbackReaction, buildRecommendPrompt, parsePicks, buildReactPrompt, parseReaction, total, orderText
} from '../../js/apps/dating/menus.js';
import { CLASSICS, classicsFor, weekKey, toItem, tagsOf, parseTmdb, loadNowShowing, TICKET } from '../../js/apps/dating/movies.js';
import { STAGES } from '../../js/apps/dating/dating-data.js';

const KNOWN_TAGS = new Set(Object.values(TASTES).flatMap(t => [...t.like, ...t.dislike]).concat(['熱', '濃郁', '鹹', '海鮮', '素', '冰', '酥脆', '肉', '辣', '甜', '清淡', '可愛', '輕鬆', '知識']));
const style = id => ({ id, name: id });

test('菜單與食材：id 不重複、有價格、有分類、標籤都是認得的', () => {
    for (const menu of [CAFE_MENU, RESTAURANT_MENU, MARKET_MENU, GROCERY]) {
        assert.equal(new Set(menu.map(i => i.id)).size, menu.length);
        for (const it of menu) { assert.ok(it.name && it.icon && it.group && it.price > 0, it.id); for (const t of it.tags) assert.ok(KNOWN_TAGS.has(t), `${it.id}:${t}`); }
    }
    assert.ok(RESTAURANT_MENU.length >= 14 && new Set(RESTAURANT_MENU.map(i => i.group)).size >= 5);
    for (const it of [...CAFE_MENU, ...RESTAURANT_MENU, ...MARKET_MENU]) assert.ok(['cup', 'bowl', 'plate', 'cake', 'skewer'].includes(it.look.kind), it.id);
});

test('食譜：用到的食材超市都有；缺什麼、做完剩什麼', () => {
    for (const r of RECIPES) for (const id of Object.keys(r.needs)) assert.ok(GROCERY.some(g => g.id === id), `${r.id} 需要 ${id}`);
    const tomatoEgg = RECIPES.find(r => r.id === 'tomatoegg');
    assert.deepEqual(recipeNeeds(tomatoEgg).map(x => `${x.name}×${x.n}`), ['番茄×1', '雞蛋×2']);
    assert.equal(canCook(tomatoEgg, { tomato: 1, egg: 2 }), true);
    assert.equal(canCook(tomatoEgg, { tomato: 1, egg: 1 }), false);
    assert.deepEqual(missingFor(tomatoEgg, { tomato: 1, egg: 1 }), ['雞蛋×1']);
    assert.deepEqual(missingFor(tomatoEgg, {}), ['番茄×1', '雞蛋×2']);
    assert.deepEqual(cook({ tomato: 2, egg: 2, rice: 1 }, tomatoEgg), { tomato: 1, rice: 1 });
    assert.deepEqual(addToPantry({ egg: 1 }, { egg: 2, tomato: 1, nope: 5, rice: 0 }), { egg: 3, tomato: 1 });
    assert.deepEqual(sanitizePantry({ egg: 2, nope: 3, rice: -1, tomato: 1.5, potato: 500 }), { egg: 2, potato: 99 });
    assert.deepEqual(sanitizePantry(undefined), {});
});

test('電視節目表：同一天同一時段固定、換時段會換、都是虛構的節目名', () => {
    const a = tvGuide('2026-01-01', 'night');
    assert.deepEqual(a, tvGuide('2026-01-01', 'night'));
    assert.equal(a.length, 5);
    assert.equal(new Set(a.map(p => p.group)).size, 5);
    assert.notDeepEqual(a.map(p => p.name), tvGuide('2026-01-01', 'morning').map(p => p.name));
    for (const p of a) assert.ok(/^《.+》$/.test(p.name) && p.tags.length && p.price === 0);
});

test('口味：喜歡的標籤加分、不喜歡的扣分，結果在 -1 到 1 之間', () => {
    const sweet = CAFE_MENU.find(i => i.id === 'tiramisu'), spicy = MARKET_MENU.find(i => i.id === 'tofu');
    assert.ok(tasteScore([sweet], style('romantic')) > 0.25);
    assert.ok(tasteScore([spicy], style('gentle')) < -0.25);
    assert.ok(tasteScore([spicy], style('lively')) > 0.25);
    assert.equal(tasteScore([], style('gentle')), 0);
    assert.equal(tasteScore([{ tags: [] }], style('gentle')), 0);
    for (const id of Object.keys(TASTES)) for (const it of RESTAURANT_MENU) { const s = tasteScore([it], style(id)); assert.ok(s >= -1 && s <= 1); }
});

test('沒有 AI 時角色推薦：口味合的優先、分類盡量不重複、同一天固定、不重複', () => {
    const picks = recommend(RESTAURANT_MENU, style('lively'), 3, { charId: 'c1', day: '2026-01-01' });
    assert.equal(picks.length, 3);
    assert.equal(new Set(picks.map(p => p.id)).size, 3);
    assert.equal(new Set(picks.map(p => p.group)).size, 3);
    assert.deepEqual(picks, recommend(RESTAURANT_MENU, style('lively'), 3, { charId: 'c1', day: '2026-01-01' }));
    const gentle = recommend(RESTAURANT_MENU, style('gentle'), 4, { charId: 'c1', day: 'd' });
    assert.ok(gentle.every(p => !p.tags.includes('辣')), '溫柔的人不會推薦辣的');
    assert.equal(recommend(MARKET_MENU, style('cool'), 99, { charId: 'x' }).length, MARKET_MENU.length);
});

test('你替角色選了東西，角色的反應：喜歡、不愛、普通；依關係階段', () => {
    const likes = fallbackReaction({ items: [CAFE_MENU.find(i => i.id === 'tiramisu')], style: style('romantic'), charName: '小夜', stageId: 'friend' });
    const hates = fallbackReaction({ items: [MARKET_MENU.find(i => i.id === 'tofu')], style: style('gentle'), charName: '小夜', stageId: 'friend' });
    assert.equal(likes.delta, 2);
    assert.equal(hates.delta, 0);
    assert.ok(likes.text.includes('小夜') && likes.text.includes('提拉米蘇'));
    const lines = new Set(['stranger', 'friend', 'close', 'lover', 'engaged'].map(id => fallbackReaction({ items: [CAFE_MENU[0]], style: style('gentle'), charName: '小夜', stageId: id }).text));
    assert.equal(lines.size, 4);
    assert.equal(total([CAFE_MENU[0], CAFE_MENU[1]]), 210);
    assert.equal(orderText([CAFE_MENU[0], CAFE_MENU[6]]), '☕拿鐵、🍰提拉米蘇');
});

test('請角色推薦：提示詞有清單與標籤；解析編號、名字、數量上限；格式不對退回名字', () => {
    const items = RESTAURANT_MENU.slice(0, 6);
    const p = buildRecommendPrompt({ charName: '小夜', userName: '阿明', what: '點餐', items, n: 2, stage: STAGES[2], affection: 55, scene: '餐廳' });
    for (const w of ['小夜', '阿明', '1. 清爽生菜沙拉', '好感度 55/100', '<picks>', '共 2 個']) assert.ok(p.includes(w), w);
    const r = parsePicks('（翻著菜單）「這兩個不錯。」\n<picks>3, 5, 5, 99</picks>', items, 2);
    assert.deepEqual(r.items.map(i => i.id), [items[2].id, items[4].id]);
    assert.equal(r.line, '（翻著菜單）「這兩個不錯。」');
    assert.deepEqual(parsePicks('我推薦炸物拼盤', items, 2).items.map(i => i.name), ['炸物拼盤']);
    assert.deepEqual(parsePicks('隨便', items, 2).items, []);
    assert.equal(parsePicks('好<picks>1', items, 2).line, '好', '被截斷的標籤連數字一起清掉');
    const q = buildReactPrompt({ charName: '小夜', userName: '阿明', what: '點餐', items: [items[0]], stage: STAGES[1], affection: 30, forChar: true });
    assert.ok(q.includes('替你') && q.includes('<affection>'));
    assert.deepEqual(parseReaction('「好吃」<affection>9</affection>'), { line: '「好吃」', delta: 3 });
    assert.equal(parseReaction('「嗯」<affection>-5</affection>').delta, -1);
    assert.equal(parseReaction('沒標籤').delta, null);
});

test('電影節目單：每週輪換 6 部、同一週固定；轉成選單的一項；有票價', () => {
    assert.equal(new Set(CLASSICS.map(m => m.id)).size, CLASSICS.length);
    for (const m of CLASSICS) assert.ok(m.title && m.year && m.genres.length && m.synopsis, m.id);
    const wk = new Date(2026, 5, 3), same = new Date(2026, 5, 7), next = new Date(2026, 5, 8); // 6/3 週三、6/7 週日同一週；6/8 週一換新的一週
    assert.equal(weekKey(wk), weekKey(same));
    assert.notEqual(weekKey(wk), weekKey(next));
    const a = classicsFor(wk);
    assert.equal(a.length, 6);
    assert.equal(new Set(a.map(m => m.id)).size, 6);
    assert.deepEqual(a, classicsFor(same));
    assert.notDeepEqual(a.map(m => m.id), classicsFor(next).map(m => m.id));
    const it = toItem(CLASSICS[0]);
    assert.deepEqual([it.name, it.price, it.icon], ['《龍貓》', TICKET, '🎬']);
    assert.ok(it.desc.includes('1988') && it.desc.includes('86 分鐘'));
    assert.deepEqual(tagsOf(['動畫', '愛情']), ['動畫', '浪漫', '愛情']);
    assert.deepEqual(tagsOf(['不存在']), []);
});

test('接真實片單（TMDB）：解析回應；沒金鑰用經典片單；有金鑰抓一次、一週內用快取；失敗退回經典', async () => {
    const json = { results: [{ id: 1, title: '某部新片', release_date: '2026-05-01', genre_ids: [10749, 35, 99999], vote_average: 7.84, overview: '一段\n很長的簡介'.repeat(30) }, { id: 2 }, null] };
    const list = parseTmdb(json);
    assert.equal(list.length, 1);
    assert.deepEqual([list[0].id, list[0].title, list[0].year, list[0].genres], ['tmdb-1', '某部新片', 2026, ['愛情', '喜劇']]);
    assert.ok(list[0].synopsis.length <= 70 && !list[0].synopsis.includes('\n'));
    assert.deepEqual(parseTmdb({}), []);

    const store = {}; const db = { get: async k => store[k], set: async (k, v) => { store[k] = v; } };
    const now = new Date(2026, 5, 3);
    assert.equal((await loadNowShowing({ db, now, fetchImpl: async () => { throw new Error('不該被呼叫'); } })).source, 'classics');

    store.tmdb_api_key = '  abc123  ';
    let calls = 0, url = '';
    const fetchImpl = async u => { calls++; url = u; return { ok: true, json: async () => json }; };
    const first = await loadNowShowing({ db, now, fetchImpl });
    assert.equal(first.source, 'tmdb');
    assert.equal(first.list[0].name, '《某部新片》');
    assert.ok(url.includes('api_key=abc123') && url.includes('language=zh-TW') && url.includes('now_playing'));
    assert.equal((await loadNowShowing({ db, now: new Date(2026, 5, 6), fetchImpl })).source, 'tmdb');
    assert.equal(calls, 1, '一週內用快取');
    await loadNowShowing({ db, now: new Date(2026, 5, 20), fetchImpl });
    assert.equal(calls, 2, '超過一週重新抓');
    store.tmdb_api_key = 'other';
    await loadNowShowing({ db, now: new Date(2026, 5, 20), fetchImpl });
    assert.equal(calls, 3, '換了金鑰就重新抓');

    const bad = await loadNowShowing({ db: { get: async k => (k === 'tmdb_api_key' ? 'k' : undefined), set: async () => {} }, now, fetchImpl: async () => ({ ok: false, status: 401 }) });
    assert.equal(bad.source, 'classics');
    assert.match(bad.error, /401/);
    assert.equal(bad.list.length, 6);
    const empty = await loadNowShowing({ db: { get: async k => (k === 'tmdb_api_key' ? 'k' : undefined), set: async () => {} }, now, fetchImpl: async () => ({ ok: true, json: async () => ({ results: [] }) }) });
    assert.equal(empty.source, 'classics');
});
