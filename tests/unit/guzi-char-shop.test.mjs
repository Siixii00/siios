import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildVisitMessages, givenThisWeek, parseVisit, resolveFavorite, fallbackFavorite, visitRecord, visitMemoryText, visitImportance,
    describeCollection, describeListings, MAX_BUY
} from '../../js/apps/guzi-guide/char-shop.js';
import { DEFAULT_WEEKLY } from '../../js/apps/guzi-guide/data.js';
import { MAX_NOTE } from '../../js/apps/guzi-guide/shop-keeper.js';
import { MAX_COMMENT } from '../../js/apps/guzi-guide/shop-board.js';

const NOW = new Date(2026, 11, 1).getTime();
const design = { v: 1, kind: 'standee', finish: 'laser', bg: '#ffffff', layers: [{ id: 'l1', type: 'text', text: '早安', x: 0.5, y: 0.5, scale: 1, rot: 0, opacity: 1, color: '#5b4636' }] };
const listings = [
    { id: 101, name: '月白茶會', design, listPrice: 150 },
    { id: 102, name: '雲朵郵局', design: { ...design, kind: 'badge', finish: 'plain', layers: [] }, listPrice: 40 },
    { id: 103, name: '深海書店', design: { ...design, kind: 'card' }, listPrice: 30 }
];
const listingIds = listings.map(i => String(i.id));
const own = [
    { id: 'g1', name: '舊款吧唧', rarity: 'common', source: 'design' },
    { id: 'g2', name: '你設計的立牌', rarity: 'rare', price: 150, fromId: 101, source: 'user' }
];
const ids = own.map(i => i.id);

test('提示詞：列出上架的設計（id、標價、內容）、收藏、規則與輸出格式；已經有的標出來；第一次逛會要求給 profile', () => {
    const state = { balance: 220, weekly: 150, profile: '' };
    const m = buildVisitMessages({ systemPrompt: '你是小明。', charName: '小明', userName: '阿花', state, listings, collection: own });
    assert.equal(m[0].role, 'system');
    const sys = m[0].content;
    assert.match(sys, /你是小明。/);
    assert.match(sys, /阿花/);
    for (const i of listings) assert.ok(sys.includes(`- ${i.id}｜${i.name}｜標價 $${i.listPrice}`), i.name);
    assert.match(sys, /文字「早安」/, '設計的內容也要讓她看得到');
    assert.match(sys, /101｜月白茶會｜標價 \$150｜.*你已經有了/, '她已經買過的標出來');
    assert.doesNotMatch(sys, /102｜雲朵郵局｜標價 \$40｜.*你已經有了/);
    assert.match(sys, /舊款吧唧/);
    assert.match(sys, /不用付錢/);
    assert.match(sys, /"profile"/, '沒有 profile 時要求給');
    assert.doesNotMatch(sys, /抽賞|Last One|貨架/, '貨架與抽賞已經拿掉了');
    assert.match(sys, /不要把「阿花」的真實金錢/);
    assert.equal(m[1].role, 'user');
    const withProfile = buildVisitMessages({ charName: '小明', state: { ...state, profile: '節儉的收集家' }, listings, collection: [] });
    assert.doesNotMatch(withProfile[0].content, /"profile"/);
    assert.match(withProfile[0].content, /節儉的收集家/);
    assert.match(withProfile[0].content, /還沒有任何收藏/);
});

test('提示詞：零用錢由月入決定的角色，第一次逛時不再被要求自己決定每週金額', () => {
    const base = { charName: '小明', listings, collection: [] };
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
        { type: 'receive', amount: 900, desc: '不是零用錢', date: NOW - DAY, category: 'adjust' }
    ];
    assert.equal(givenThisWeek(tx, 'c1', NOW), 500);
    assert.equal(givenThisWeek(tx, 'c2', NOW), 800);
    assert.equal(givenThisWeek([], 'c1', NOW), 0);
    assert.equal(givenThisWeek(undefined, 'c1', NOW), 0);
});

test('提示詞：這週給過你零用錢才會告訴她，而且不扣她自己的零用錢', () => {
    const base = { charName: '小明', userName: '阿花', state: { balance: 220, weekly: 150, profile: '節儉的收集家' }, listings, collection: [] };
    const told = buildVisitMessages({ ...base, gave: 700 })[0].content;
    assert.match(told, /這 7 天你已經給了「阿花」\$700 的零用錢和紅包/);
    assert.match(told, /不影響你自己的零用錢/);
    assert.match(told, /零用錢：\$220/, '她自己的餘額不變');
    assert.doesNotMatch(buildVisitMessages(base)[0].content, /這 7 天你已經給了/);
    // 逛小店不花錢：提示詞不能叫她為了省錢而不買，並要說清楚零用錢是訂製自己設計的谷子用的
    assert.doesNotMatch(told, /省著點/);
    assert.match(told, /訂製自己設計的谷子，逛這家小店不花/);
});

test('描述：收藏最稀有的排前面；上架的設計列出標價與內容，已經有的標出來', () => {
    const rare = describeCollection(own);
    assert.ok(rare.indexOf('你設計的立牌') < rare.indexOf('舊款吧唧'));
    assert.equal(describeCollection([]), '（還沒有任何收藏）');
    const text = describeListings(listings, [101]);
    assert.match(text, /101｜月白茶會｜標價 \$150｜鐳射立牌，1 個圖層，文字「早安」｜你已經有了/);
    assert.match(text, /102｜雲朵郵局｜標價 \$40｜一般吧唧，0 個圖層$/m);
    assert.equal(describeListings([]), '');
});

test('parseVisit：正常的回覆完整解析（包在說明文字與 ``` 裡也行；id 寫成數字也行）', () => {
    const reply = '好的！\n```json\n' + JSON.stringify({
        mood: '開心', story: '看到你設計的立牌就走不動了', buy: [{ id: 101, why: '太可愛' }],
        favorite: { id: ids[1], why: '最喜歡' }, skip: '另一個沒那麼喜歡'
    }) + '\n```';
    const p = parseVisit(reply, { listingIds, collectionIds: ids });
    assert.equal(p.mood, '開心');
    assert.deepEqual(p.buy, [{ id: '101', why: '太可愛' }]);
    assert.deepEqual(p.favorite, { id: ids[1], why: '最喜歡' });
    assert.equal(p.skip, '另一個沒那麼喜歡');
    assert.equal(p.profile, null);
    assert.ok(!('kuji' in p), '抽賞已經拿掉了');
});

test('parseVisit：亂寫的欄位被丟掉或夾住，不會讓整個決定作廢', () => {
    const p = parseVisit(JSON.stringify({
        mood: 'x'.repeat(50), story: 'y'.repeat(500),
        buy: [{ id: 'not-listed' }, { id: '101' }, { id: 101 }, 102, { id: '103' }],
        favorite: { id: 'nope' }
    }), { listingIds, collectionIds: ids });
    assert.equal(p.mood.length, 12);
    assert.equal(p.story.length, 120);
    assert.deepEqual(p.buy.map(b => b.id), ['101', '102'], `最多 ${MAX_BUY} 件、重複與沒上架的去掉`);
    assert.equal(p.favorite, null);
    assert.deepEqual(parseVisit('{}', {}).buy, []);
});

test('parseVisit：讀不出來就回傳 null；最愛可以是收藏或這次要買的上架設計', () => {
    for (const bad of ['', '沒有 JSON', '[1,2,3]', null, undefined]) assert.equal(parseVisit(bad, { listingIds }), null);
    const p = parseVisit(JSON.stringify({ favorite: { id: 101, why: '想要' } }), { listingIds, collectionIds: [] });
    assert.equal(p.favorite.id, '101');
});

test('parseVisit：第一次逛才收 profile，weekly 夾在合理範圍', () => {
    const reply = JSON.stringify({ profile: { weekly: 9999, style: '愛衝動的收集家' } });
    assert.deepEqual(parseVisit(reply, { hasProfile: false }).profile, { weekly: 400, style: '愛衝動的收集家' });
    assert.equal(parseVisit(reply, { hasProfile: true }).profile, null);
    assert.equal(parseVisit(JSON.stringify({ profile: { weekly: 'x', style: '' } }), { hasProfile: false }).profile.weekly, DEFAULT_WEEKLY);
    assert.equal(parseVisit('{}', { hasProfile: false }).profile, null);
});

test('resolveFavorite：收藏 id 直接對上；設計的 id 找她剛買的那份（最新的）；找不到回傳 null', () => {
    const bought = [...own, { id: 'new1', fromId: 103 }, { id: 'new2', fromId: 103 }];
    assert.deepEqual(resolveFavorite({ id: 'g1', why: 'a' }, bought), { id: 'g1', why: 'a' });
    assert.deepEqual(resolveFavorite({ id: '103', why: 'b' }, bought), { id: 'new2', why: 'b' }, '字串與數字 id 都對得上');
    assert.deepEqual(resolveFavorite({ id: 101, why: 'c' }, bought), { id: 'g2', why: 'c' });
    assert.equal(resolveFavorite({ id: 'zzz', why: 'd' }, bought), null);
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

test('visitRecord / visitMemoryText / visitImportance：買了、買不到、什麼都沒買', () => {
    const parsed = { mood: '期待', story: '看一眼就好', skip: '另一件沒那麼喜歡' };
    const item = { name: '月白茶會', rarity: 'rare' };
    const rec = visitRecord({ now: NOW, parsed, bought: [{ item, price: 150, why: '喜歡' }], failed: [{ name: '雲朵郵局', reason: '她已經有這一件了' }] });
    assert.equal(rec.at, NOW);
    assert.deepEqual(rec.bought, [{ name: '月白茶會', price: 150, rarity: 'rare', why: '喜歡' }]);
    assert.deepEqual(rec.failed, [{ name: '雲朵郵局', reason: '她已經有這一件了' }]);
    assert.ok(!('drew' in rec));
    assert.match(visitMemoryText('小明', rec, '月白茶會', '阿花'), /小明逛了阿花的谷子小店：買了阿花設計的「月白茶會」（標價 \$150）.*最近最愛的收藏是「月白茶會」/);
    assert.match(visitMemoryText('小明', rec), /逛了用戶的谷子小店/);
    assert.equal(visitImportance(rec), 0.6);

    const nothing = visitRecord({ now: NOW, parsed });
    assert.match(visitMemoryText('小明', nothing), /什麼都沒買（另一件沒那麼喜歡）/);
    assert.match(visitMemoryText('小明', { ...nothing, skip: '' }), /只是逛逛，什麼都沒買/);
    assert.equal(visitImportance(nothing), 0.3);
    assert.ok(visitMemoryText('小明', { ...nothing, story: 'x'.repeat(999) }).length <= 300);
});

const askedBase = { charName: '小明', userName: '阿花', state: { balance: 220, weekly: 150, profile: '節儉的收集家' }, listings, collection: [] };

test('提示詞：NPC 看店——告訴她店員是誰、進門說了什麼，不問她要不要留言', () => {
    const sys = buildVisitMessages({ ...askedBase, keeper: { mode: 'npc', name: '小雪', persona: '溫柔', line: '歡迎光臨，慢慢看沒關係。' }, counter: null })[0].content;
    assert.match(sys, /## 看店的人/);
    assert.match(sys, /店員「小雪」（個性：溫柔）/);
    assert.match(sys, /對你說：「歡迎光臨，慢慢看沒關係。」/);
    assert.match(sys, /不要替她另外編台詞/);
    assert.doesNotMatch(sys, /"note"|櫃檯/, 'NPC 看店沒有留言這回事');
    assert.doesNotMatch(buildVisitMessages(askedBase)[0].content, /看店的人/, '沒給 keeper 就跟以前一樣');
});

test('提示詞：本人看店——可以在櫃檯留話；你的回覆與沒被回的留言要讓她知道；留言滿了就不能再留', () => {
    const counter = { canLeave: true, heard: [{ text: '這個掛件有現貨嗎？', reply: '有喔，剛補貨' }], waiting: [{ text: '第二個問題' }] };
    const sys = buildVisitMessages({ ...askedBase, keeper: { mode: 'self' }, counter })[0].content;
    assert.match(sys, /今天看店的是「阿花」本人/);
    assert.match(sys, /你可以在櫃檯留一句話給他/);
    assert.match(sys, /你上次的留言「這個掛件有現貨嗎？」，他回覆了：「有喔，剛補貨」/);
    assert.match(sys, /你之前留的話他還沒回：「第二個問題」（不要重複問同一件事）/);
    assert.match(sys, /- note：想在櫃檯留給「阿花」的一句話/);
    assert.match(sys, /"skip":"…","note":"…"/, '輸出格式多一個 note');
    const full = buildVisitMessages({ ...askedBase, keeper: { mode: 'self' }, counter: { ...counter, canLeave: false } })[0].content;
    assert.doesNotMatch(full, /"note"|- note：|你可以在櫃檯留一句話/, '滿了就不問');
    assert.match(full, /他回覆了/, '但回覆還是要讓她知道');
    const first = buildVisitMessages({ ...askedBase, keeper: { mode: 'self' }, counter: { canLeave: true, heard: [], waiting: [] } })[0].content;
    assert.doesNotMatch(first, /他回覆了|還沒回/);
});

test('parseVisit：只有允許留言時才收 note，夾在字數上限內', () => {
    const reply = JSON.stringify({ story: '逛逛', note: '  這個有現貨嗎？  ' });
    assert.equal(parseVisit(reply, { allowNote: true }).note, '這個有現貨嗎？');
    assert.equal(parseVisit(reply, {}).note, '', 'NPC 看店或留言滿了：就算 AI 亂寫也不收');
    assert.equal(parseVisit(JSON.stringify({ note: 'n'.repeat(200) }), { allowNote: true }).note.length, MAX_NOTE);
    assert.equal(parseVisit('{}', { allowNote: true }).note, '');
});

test('visitRecord / visitMemoryText：記下店員說的話、她的留言、她收到的回覆；沒有這些就跟以前一樣', () => {
    const parsed = { mood: '期待', story: '看一眼就好', skip: '', note: '有現貨嗎？' };
    const rec = visitRecord({
        now: NOW, parsed, keeper: { name: '小雪', persona: '溫柔', line: '歡迎光臨' },
        heard: [{ id: 'n1', charId: 'c1', text: '舊問題', reply: '有喔', at: 1 }]
    });
    assert.deepEqual(rec.keeper, { name: '小雪', line: '歡迎光臨' });
    assert.equal(rec.note, '有現貨嗎？');
    assert.deepEqual(rec.heard, [{ text: '舊問題', reply: '有喔' }]);
    const memory = visitMemoryText('小明', rec, '', '阿花');
    assert.match(memory, /阿花回了她上次在櫃檯的留言：「有喔」/);
    assert.match(memory, /她在櫃檯留言給阿花：「有現貨嗎？」/);
    assert.ok(memory.length <= 300);
    const plain = visitRecord({ now: NOW, parsed: { mood: '', story: '', skip: '', note: '' } });
    assert.deepEqual(Object.keys(plain).sort(), ['at', 'bought', 'failed', 'mood', 'skip', 'story']);
    assert.doesNotMatch(visitMemoryText('小明', plain), /櫃檯/);
});

test('提示詞：留言板——說明可以怎麼留（沒買也行、可以直說不喜歡），輸出格式多一個 comment；沒給 board 就跟以前一樣', () => {
    const sys = buildVisitMessages({ ...askedBase, board: { mine: [], heard: [] } })[0].content;
    assert.match(sys, /- comment：店裡有「顧客留言板」，不管有沒有買/);
    assert.match(sys, /1～5 顆星/);
    assert.match(sys, /覺得風格不合也可以直說/);
    assert.match(sys, /整間店就填空字串/);
    assert.match(sys, /"skip":"…","comment":\{"id":"…","stars":4,"text":"…"\}/);
    assert.doesNotMatch(sys, /## 顧客留言板/, '還沒留過、也沒人回覆就不用多這一段');
    const none = buildVisitMessages(askedBase)[0].content;
    assert.doesNotMatch(none, /comment|留言板/);
});

test('提示詞：她最近留過的留言與你的回覆都要讓她知道', () => {
    const board = {
        mine: [{ itemName: '月白茶會', stars: 4, text: '色調很舒服' }, { itemName: '', stars: 2, text: '整體風格不太合' }],
        heard: [{ itemName: '月白茶會', stars: 4, text: '色調很舒服', reply: '謝謝你喜歡！' }]
    };
    const sys = buildVisitMessages({ ...askedBase, board })[0].content;
    assert.match(sys, /## 顧客留言板/);
    assert.match(sys, /你最近在留言板留過：《月白茶會》★★★★☆「色調很舒服」；《整間店》★★☆☆☆「整體風格不太合」（不要重複同樣的話）/);
    assert.match(sys, /看店的「阿花」回覆了你的留言 《月白茶會》★★★★☆「色調很舒服」：「謝謝你喜歡！」/);
    const onlyHeard = buildVisitMessages({ ...askedBase, board: { mine: [], heard: board.heard } })[0].content;
    assert.doesNotMatch(onlyHeard, /你最近在留言板留過/);
    assert.match(onlyHeard, /回覆了你的留言/);
});

test('parseVisit：留言板的留言——要有星等與內容；id 不是上架設計就當成整間店；星等夾在 1～5；沒開放就不收', () => {
    const ask = c => JSON.stringify({ story: 'x', comment: c });
    const ok = parseVisit(ask({ id: 101, stars: 4, text: '  色調很舒服  ' }), { listingIds, allowComment: true }).comment;
    assert.deepEqual(ok, { id: '101', stars: 4, text: '色調很舒服' });
    assert.deepEqual(parseVisit(ask({ id: 'not-listed', stars: 2, text: '風格不合' }), { listingIds, allowComment: true }).comment, { id: '', stars: 2, text: '風格不合' });
    assert.deepEqual(parseVisit(ask({ id: '', stars: 3, text: '整間店' }), { listingIds, allowComment: true }).comment, { id: '', stars: 3, text: '整間店' });
    assert.equal(parseVisit(ask({ id: '101', stars: 9, text: '太滿' }), { listingIds, allowComment: true }).comment.stars, 5);
    assert.equal(parseVisit(ask({ id: '101', stars: 3.6, text: '四捨五入' }), { listingIds, allowComment: true }).comment.stars, 4);
    assert.equal(parseVisit(ask({ id: '101', stars: 3, text: 'x'.repeat(200) }), { listingIds, allowComment: true }).comment.text.length, MAX_COMMENT);
    for (const bad of [null, '字串', [], 5, {}, { stars: 0, text: '零顆' }, { stars: 'x', text: '亂寫' }, { stars: 3, text: '  ' }, { stars: 3 }, { text: '沒星等' }]) {
        assert.equal(parseVisit(ask(bad), { listingIds, allowComment: true }).comment, null, JSON.stringify(bad));
    }
    assert.equal(parseVisit('{"story":"x"}', { listingIds, allowComment: true }).comment, null);
    assert.equal(parseVisit(ask({ id: '101', stars: 4, text: '好' }), { listingIds }).comment, null, '沒開放留言板就不收');
});

test('visitRecord / visitMemoryText：留言板的留言記在逛店紀錄與角色記憶裡', () => {
    const parsed = { mood: '期待', story: '看一眼就好', skip: '' };
    const rec = visitRecord({ now: NOW, parsed, comment: { name: '月白茶會', stars: 4, text: '色調很舒服' } });
    assert.deepEqual(rec.comment, { name: '月白茶會', stars: 4, text: '色調很舒服' });
    assert.match(visitMemoryText('小明', rec, '', '阿花'), /她在留言板給「月白茶會」留了 4 顆星：「色調很舒服」/);
    const whole = visitRecord({ now: NOW, parsed, comment: { name: '', stars: 2, text: '風格不太合' } });
    assert.match(visitMemoryText('小明', whole), /她在留言板給小店留了 2 顆星：「風格不太合」/);
    assert.ok(!('comment' in visitRecord({ now: NOW, parsed })));
    assert.ok(!('comment' in visitRecord({ now: NOW, parsed, comment: null })));
    assert.ok(visitMemoryText('小明', { ...rec, story: 'x'.repeat(999) }).length <= 300);
});

const UNTIL = NOW + 30 * 86400000;
const withSupply = (supply) => listings.map(i => (i.id === 101 ? { ...i, supply } : i));

test('提示詞：預購中的設計寫明到貨日、限量與已訂、你訂了沒；現貨不多寫；有預購才加預購的規則', () => {
    const d = new Date(UNTIL), md = `${d.getMonth() + 1}/${d.getDate()}`;
    const text = describeListings(withSupply({ until: UNTIL, left: 30, limit: 5, ordered: 2, full: false, mine: false }));
    assert.match(text, new RegExp(`101｜月白茶會｜標價 \\$150｜鐳射立牌，1 個圖層，文字「早安」｜預購：${md} 到貨（約 30 天後，限量 5 份、已訂 2 份）$`, 'm'));
    assert.match(text, /102｜雲朵郵局｜標價 \$40｜一般吧唧，0 個圖層$/m, '現貨的跟以前一樣');
    assert.match(describeListings(withSupply({ until: UNTIL, left: 30, limit: 1, ordered: 1, full: true, mine: false })), /已額滿不能再訂/);
    assert.match(describeListings(withSupply({ until: UNTIL, left: 30, limit: null, ordered: 1, full: false, mine: true }), [101]), /你已經訂了｜你已經有了|你已經訂了.*你已經有了/);

    const sys = buildVisitMessages({ ...askedBase, listings: withSupply({ until: UNTIL, left: 30, limit: null, ordered: 0, full: false, mine: false }) })[0].content;
    assert.match(sys, /- 標了「預購」的設計：下單後要等到到貨日才會收到（是現實的日子/);
    assert.match(sys, /等太久可以不買/);
    assert.match(sys, /標了「已額滿」的不能買/);
    assert.doesNotMatch(buildVisitMessages(askedBase)[0].content, /預購/, '沒有預購的設計就不多這一條，提示詞跟以前一樣');
});

test('visitRecord / visitMemoryText：預購的記下到貨日；記憶說「預購了」並寫約幾天後到貨', () => {
    const parsed = { mood: '期待', story: '等得起', skip: '' };
    const rec = visitRecord({ now: NOW, parsed, bought: [{ item: { name: '月白茶會', rarity: 'rare' }, price: 150, why: '想要', until: UNTIL }, { item: { name: '雲朵郵局', rarity: 'rare' }, price: 40, why: '' }] });
    assert.equal(rec.bought[0].until, UNTIL);
    assert.ok(!('until' in rec.bought[1]), '現貨的不帶 until');
    assert.match(visitMemoryText('小明', rec, '', '阿花'), /買了阿花設計的「月白茶會」（標價 \$150，預購，約 30 天後到貨）、「雲朵郵局」（標價 \$40）/);
    const only = visitRecord({ now: NOW, parsed, bought: [{ item: { name: '月白茶會', rarity: 'rare' }, price: 150, why: '', until: UNTIL }] });
    assert.match(visitMemoryText('小明', only, '', '阿花'), /小明逛了阿花的谷子小店：預購了阿花設計的「月白茶會」/);
    assert.equal(visitImportance(only), 0.6);
});

test('提示詞：同擔模式——說明同擔、盲盒、二手行情與編號；盲盒寫內含款數與隱藏款；沒開就跟以前一樣', () => {
    const box = { id: 'box:b1', name: '春日盲盒', listPrice: 60, box: { count: 3, hidden: true, left: 3 } };
    const sys = buildVisitMessages({ ...askedBase, listings: [...listings, box], fans: true })[0].content;
    assert.match(sys, /^- box:b1｜春日盲盒｜標價 \$60｜盲盒：內含 3 款（含隱藏款），拆開才知道抽到哪一款$/m);
    assert.match(sys, /- 這家店有一群「同擔」（模擬的粉絲，不是真人）/);
    assert.match(sys, /想要隱藏款就得多抽/);
    assert.match(sys, /二手市場會被炒高價（只是行情，這裡不能買賣）/);
    assert.match(sys, /^- 101｜月白茶會｜標價 \$150｜鐳射立牌/m, '一般的設計還是照常列出');
    const off = buildVisitMessages({ ...askedBase, listings })[0].content;
    assert.doesNotMatch(off, /同擔|盲盒|二手/);
    assert.match(describeListings([box]), /盲盒：內含 3 款/);
    assert.match(describeListings([{ ...box, box: { count: 3, hidden: false, left: 0 } }]), /你已經集滿了/);
});

test('describeCollection：限量品的編號與幸運號照常寫；二手行情只有同擔模式才寫', () => {
    const things = [
        { id: 'g1', name: '限量徽章', rarity: 'limited', price: 40, serial: { no: 37, of: 100 } },
        { id: 'g2', name: '幸運徽章', rarity: 'limited', price: 40, serial: { no: 1, of: 100 } },
        { id: 'g3', name: '隱藏款', rarity: 'hidden', price: 50, owner: 'c1' },
        { id: 'g4', name: '一般', rarity: 'rare', price: 30 }
    ];
    const plain = describeCollection(things);
    assert.match(plain, /^- g1｜限量徽章｜限定｜市價 \$40｜No\.037\/100$/m);
    assert.match(plain, /^- g2｜幸運徽章｜限定｜市價 \$40｜No\.001\/100（幸運號）$/m);
    assert.match(plain, /^- g3｜隱藏款｜隱藏｜市價 \$50$/m, '沒開同擔：沒有行情');
    assert.doesNotMatch(plain, /二手行情/);
    const fans = describeCollection(things, 12, true);
    assert.match(fans, /^- g3｜隱藏款｜隱藏｜市價 \$50｜二手行情約 \$\d+$/m);
    assert.match(fans, /^- g4｜一般｜稀有｜市價 \$30$/m, '一般的沒有行情');
    assert.doesNotMatch(fans.split('\n').find(l => l.includes('g4')), /二手/);
});

test('visitRecord / visitMemoryText：盲盒抽到哪一款記在逛店紀錄與角色記憶裡', () => {
    const parsed = { mood: '期待', story: '抽盲盒', skip: '' };
    const rec = visitRecord({ now: NOW, parsed, bought: [{ item: { name: '月白茶會', rarity: 'hidden' }, price: 60, why: '想抽隱藏款', drew: { name: '月白茶會', hidden: true } }, { item: { name: '雲朵郵局', rarity: 'rare' }, price: 40, why: '' }] });
    assert.deepEqual(rec.bought[0].drew, { name: '月白茶會', hidden: true });
    assert.ok(!('drew' in rec.bought[1]));
    assert.match(visitMemoryText('小明', rec, '', '阿花'), /（標價 \$60，抽到「月白茶會」（隱藏款））/);
    const normal = visitRecord({ now: NOW, parsed, bought: [{ item: { name: '小熊', rarity: 'rare' }, price: 60, why: '', drew: { name: '小熊', hidden: false } }] });
    assert.match(visitMemoryText('小明', normal, '', '阿花'), /（標價 \$60，抽到「小熊」）/);
});
