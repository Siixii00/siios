import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildVisitMessages, givenThisWeek, parseVisit, resolveFavorite, fallbackFavorite, visitRecord, visitMemoryText, visitImportance,
    describeCollection, describeShelf, describeBox, MAX_BUY, MAX_TICKETS
} from '../../js/apps/guzi-guide/char-shop.js';
import { shelfOf, weekKey, DEFAULT_WEEKLY } from '../../js/apps/guzi-guide/data.js';
import { newBox, TICKET_PRICE } from '../../js/apps/guzi-guide/kuji.js';
import { collected } from '../../js/apps/guzi-guide/shop-core.js';

const NOW = new Date(2026, 11, 1).getTime();
const shelf = shelfOf(weekKey(new Date(NOW)));
const shelfIds = shelf.map(i => i.id);
const own = [
    collected({ name: '舊款吧唧', kind: 'badge', finish: 'plain', rarity: 'common', source: 'shop' }, 'c1', NOW, 0),
    collected({ name: '隱藏立牌', kind: 'standee', finish: 'holo', rarity: 'hidden', source: 'kuji', tier: 'A', price: 585 }, 'c1', NOW, 1)
];
const ids = own.map(i => i.id);

test('提示詞：有零用錢、貨架、抽賞、收藏、規則與輸出格式；第一次逛會要求給 profile', () => {
    const state = { balance: 220, weekly: 150, profile: '' };
    const m = buildVisitMessages({ systemPrompt: '你是小明。', charName: '小明', state, shelf, sold: {}, box: newBox(1), collection: own });
    assert.equal(m[0].role, 'system');
    const sys = m[0].content;
    assert.match(sys, /你是小明。/);
    assert.match(sys, /零用錢：\$220/);
    for (const i of shelf) assert.ok(sys.includes(i.id), i.id);
    assert.match(sys, /Last One/);
    assert.match(sys, /隱藏立牌/);
    assert.match(sys, /"profile"/, '沒有 profile 時要求給');
    assert.match(sys, /不要把「用戶」的真實金錢/);
    const withProfile = buildVisitMessages({ charName: '小明', state: { ...state, profile: '節儉的收集家' }, shelf, sold: {}, box: newBox(1), collection: [] });
    assert.doesNotMatch(withProfile[0].content, /"profile"/);
    assert.match(withProfile[0].content, /節儉的收集家/);
    assert.match(withProfile[0].content, /還沒有任何收藏/);
});

test('提示詞：零用錢由月入決定的角色，第一次逛時不再被要求自己決定每週金額', () => {
    const base = { charName: '小明', shelf, sold: {}, box: newBox(1), collection: [] };
    const normal = buildVisitMessages({ ...base, state: { balance: 220, weekly: 150, profile: '' } })[0].content;
    assert.match(normal, /weekly 是你覺得自己每週合理的零用錢（60～400 的整數，依個性與生活習慣），style/);
    const byIncome = buildVisitMessages({ ...base, state: { balance: 220, weekly: 300, weeklyBy: 'income', profile: '' } })[0].content;
    assert.match(byIncome, /你的零用錢已經由月入決定，填 300 就好/);
    assert.ok(byIncome.includes('每週大約補 $300'));
});

test('她給你的零用錢：只算這個角色、這 7 天內、零用錢與紅包（category allowance）', () => {
    const DAY = 86400000;
    const tx = [
        { type: 'receive', amount: 200, desc: 'a', date: NOW - DAY, category: 'allowance', ref: 'c1' },
        { type: 'receive', amount: 300, desc: 'b', date: NOW - 6 * DAY, category: 'allowance', ref: 'c1' },
        { type: 'receive', amount: 500, desc: '超過 7 天', date: NOW - 8 * DAY, category: 'allowance', ref: 'c1' },
        { type: 'receive', amount: 800, desc: '別的角色', date: NOW - DAY, category: 'allowance', ref: 'c2' },
        { type: 'receive', amount: 900, desc: '不是零用錢', date: NOW - DAY, category: 'adjust' },
        { type: 'send', amount: 40, desc: '買谷子', date: NOW - DAY, category: 'guzi', ref: 'c1' }
    ];
    assert.equal(givenThisWeek(tx, 'c1', NOW), 500);
    assert.equal(givenThisWeek(tx, 'c2', NOW), 800);
    assert.equal(givenThisWeek([], 'c1', NOW), 0);
    assert.equal(givenThisWeek(undefined, 'c1', NOW), 0);
});

test('提示詞：這週給過你零用錢才會告訴她，而且不扣她自己的零用錢', () => {
    const base = { charName: '小明', userName: '阿花', state: { balance: 220, weekly: 150, profile: '節儉的收集家' }, shelf, sold: {}, box: newBox(1), collection: [] };
    const told = buildVisitMessages({ ...base, gave: 700 })[0].content;
    assert.match(told, /這 7 天你已經給了「阿花」\$700 的零用錢和紅包/);
    assert.match(told, /不影響你自己的零用錢/);
    assert.match(told, /零用錢：\$220/, '她自己的餘額不變');
    assert.doesNotMatch(buildVisitMessages(base)[0].content, /這 7 天你已經給了/);
});

test('提示詞：專程抽賞時不列貨架', () => {
    const m = buildVisitMessages({ charName: '小明', focus: 'kuji', state: { balance: 100 }, shelf, sold: {}, box: newBox(1), collection: [] });
    assert.doesNotMatch(m[0].content, /## 本週貨架/);
    assert.match(m[0].content, /專程陪用戶去抽賞/);
    assert.match(m[1].content, /抽賞/);
});

test('描述：收藏最稀有的排前面；貨架標出限定剩幾件；抽賞列出剩餘與機率', () => {
    assert.ok(describeCollection(own).indexOf('隱藏立牌') < describeCollection(own).indexOf('舊款吧唧'));
    assert.equal(describeCollection([]), '（還沒有任何收藏）');
    const ltd = shelf.find(i => i.stock);
    assert.match(describeShelf([ltd], { [ltd.id]: 1 }), new RegExp(`只剩 ${ltd.stock - 1} 件`));
    assert.match(describeShelf([ltd], { [ltd.id]: 99 }), /已賣完/);
    const box = describeBox(newBox(1));
    assert.match(box, /剩 40\/40 張/);
    assert.match(box, /A 賞.*剩 1\/1 張（現在抽中機率 2\.5%）/);
    assert.match(describeBox({ ...newBox(1), lastOne: false }), /已經被抽走/);
});

test('parseVisit：正常的回覆完整解析（包在說明文字與 ``` 裡也行）', () => {
    const reply = '好的！\n```json\n' + JSON.stringify({
        mood: '開心', story: '看到限定款就走不動了', buy: [{ id: shelfIds[0], why: '太可愛' }], kuji: { tickets: 2, why: '手癢' },
        favorite: { id: ids[1], why: '最稀有' }, skip: '另一個太貴'
    }) + '\n```';
    const p = parseVisit(reply, { shelfIds, collectionIds: ids });
    assert.equal(p.mood, '開心');
    assert.deepEqual(p.buy, [{ id: shelfIds[0], why: '太可愛' }]);
    assert.equal(p.kuji.tickets, 2);
    assert.deepEqual(p.favorite, { id: ids[1], why: '最稀有' });
    assert.equal(p.skip, '另一個太貴');
    assert.equal(p.profile, null);
});

test('parseVisit：亂寫的欄位被丟掉或夾住，不會讓整個決定作廢', () => {
    const p = parseVisit(JSON.stringify({
        mood: 'x'.repeat(50), story: 'y'.repeat(500),
        buy: [{ id: 'not-on-shelf' }, { id: shelfIds[0] }, { id: shelfIds[0] }, shelfIds[1], { id: shelfIds[2] }, { id: shelfIds[3] }],
        kuji: { tickets: 99 }, favorite: { id: 'nope' }
    }), { shelfIds, collectionIds: ids });
    assert.equal(p.mood.length, 12);
    assert.equal(p.story.length, 120);
    assert.deepEqual(p.buy.map(b => b.id), [shelfIds[0], shelfIds[1]], `最多 ${MAX_BUY} 件、重複與不在貨架上的去掉`);
    assert.equal(p.kuji.tickets, MAX_TICKETS);
    assert.equal(p.favorite, null);
    assert.equal(parseVisit('{"kuji":{"tickets":-4}}', {}).kuji.tickets, 0);
    assert.equal(parseVisit('{"kuji":"3"}', {}).kuji.tickets, 3, 'kuji 直接寫數字也行');
    assert.equal(parseVisit('{"kuji":{"tickets":"abc"}}', {}).kuji.tickets, 0);
    assert.deepEqual(parseVisit('{}', {}).buy, []);
});

test('parseVisit：讀不出來就回傳 null；最愛可以是收藏或這次要買的貨架商品', () => {
    for (const bad of ['', '沒有 JSON', '[1,2,3]', null, undefined]) assert.equal(parseVisit(bad, { shelfIds }), null);
    const p = parseVisit(JSON.stringify({ favorite: { id: shelfIds[0], why: '想要' } }), { shelfIds, collectionIds: [] });
    assert.equal(p.favorite.id, shelfIds[0]);
});

test('parseVisit：第一次逛才收 profile，weekly 夾在合理範圍', () => {
    const reply = JSON.stringify({ profile: { weekly: 9999, style: '愛衝動的收集家' } });
    assert.deepEqual(parseVisit(reply, { hasProfile: false }).profile, { weekly: 400, style: '愛衝動的收集家' });
    assert.equal(parseVisit(reply, { hasProfile: true }).profile, null);
    assert.equal(parseVisit(JSON.stringify({ profile: { weekly: 'x', style: '' } }), { hasProfile: false }).profile.weekly, DEFAULT_WEEKLY);
    assert.equal(parseVisit('{}', { hasProfile: false }).profile, null);
});

test('resolveFavorite：收藏 id 直接對上；商品 id 找剛買的那件（最新的）；找不到回傳 null', () => {
    const bought = [...own, { ...own[0], id: 'new1', ref: 'moon-0' }, { ...own[0], id: 'new2', ref: 'moon-0' }];
    assert.deepEqual(resolveFavorite({ id: ids[0], why: 'a' }, bought), { id: ids[0], why: 'a' });
    assert.deepEqual(resolveFavorite({ id: 'moon-0', why: 'b' }, bought), { id: 'new2', why: 'b' });
    assert.equal(resolveFavorite({ id: 'zzz', why: 'c' }, bought), null);
    assert.equal(resolveFavorite(null, bought), null);
});

test('fallbackFavorite：最稀有的優先；一樣稀有挑市價高的；再一樣挑最新的；沒有收藏回傳 null', () => {
    const a = { id: 'a', rarity: 'rare', price: 50 }, b = { id: 'b', rarity: 'hidden', price: 100 }, c = { id: 'c', rarity: 'hidden', price: 585 };
    assert.equal(fallbackFavorite([a, b, c]).id, 'c');
    assert.equal(fallbackFavorite([a, c, b]).id, 'c', '順序不影響市價高低的比較');
    assert.equal(fallbackFavorite([{ id: 'x', rarity: 'common' }, { id: 'y', rarity: 'common' }]).id, 'y', '都一樣就挑最新的（排在後面）');
    assert.equal(fallbackFavorite([a]).id, 'a');
    assert.equal(fallbackFavorite([]), null);
    assert.equal(fallbackFavorite(undefined), null);
});

test('visitRecord / visitMemoryText / visitImportance：買了、抽了、什麼都沒買三種情況', () => {
    const parsed = { mood: '期待', story: '看一眼就好', skip: '太貴', kuji: { why: '運氣' } };
    const item = { name: '甲款', rarity: 'limited' };
    const rec = visitRecord({ now: NOW, parsed, bought: [{ item, price: 120, why: '喜歡' }], failed: [{ name: '乙款', reason: '零用錢不夠' }], drew: null });
    assert.equal(rec.drew, null);
    assert.equal(rec.bought[0].price, 120);
    assert.equal(rec.failed[0].reason, '零用錢不夠');
    assert.match(visitMemoryText('小明', rec, '甲款'), /小明逛了谷子店：買了「甲款」（\$120）.*最近最愛的收藏是「甲款」/);
    assert.equal(visitImportance(rec), 0.55);

    const drew = { spent: TICKET_PRICE * 2, results: [{ prize: { name: 'A 立牌', tier: 'A', rarity: 'hidden' }, lastOne: { name: 'LO 立牌' } }, { prize: { name: 'F 卡貼', tier: 'F', rarity: 'common' }, lastOne: null }] };
    const rec2 = visitRecord({ now: NOW, parsed, drew });
    assert.equal(rec2.drew.tickets, 2);
    assert.equal(rec2.drew.lastOne, 'LO 立牌');
    const mem = visitMemoryText('小明', rec2);
    assert.match(mem, /抽賞抽了 2 張/);
    assert.match(mem, /Last One 賞「LO 立牌」/);
    assert.equal(visitImportance(rec2), 0.65);

    const nothing = visitRecord({ now: NOW, parsed });
    assert.match(visitMemoryText('小明', nothing), /什麼都沒買（太貴）/);
    assert.equal(visitImportance(nothing), 0.3);
    assert.ok(visitMemoryText('小明', { ...nothing, story: 'x'.repeat(999) }).length <= 300);
});
