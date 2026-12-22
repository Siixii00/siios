import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, KIND_GROUPS } from '../../js/apps/guzi-guide/data.js';
import { aspectOf } from '../../js/apps/guzi-guide/design.js';
import { formOf, sizeMm } from '../../js/apps/guzi-guide/form3d.js';
import { setListing, setBonus, grantBonus, bonusHost, MAX_BONUS } from '../../js/apps/guzi-guide/shop-core.js';
import { buyItem, setSupply, settle, DAY } from '../../js/apps/guzi-guide/shop-orders.js';
import {
    MAX_PACK_ITEMS, PACK_PREFIX, normalizePacks, packPriceRange, savePack, removePack, packListing, packText, buyPack
} from '../../js/apps/guzi-guide/shop-packs.js';
import { describeListings, buildVisitMessages, visitRecord, visitMemoryText } from '../../js/apps/guzi-guide/char-shop.js';
import { detailRows } from '../../js/apps/guzi-guide/album-core.js';

const NOW = new Date(2026, 11, 1, 12).getTime();
const badge = { v: 1, kind: 'badge', finish: 'plain', bg: '#ffffff', layers: [] }; // 成本 20
const standee = { v: 1, kind: 'standee', finish: 'laser', bg: '#ffffff', layers: [] }; // 成本 72
const mk = (id, name, design = badge, over = {}) => ({ id, name, category: '徽章', kind: design.kind, finish: design.finish, source: 'design', design, thumb: 'x', ...over });
const shop = () => [mk(1, '小熊', badge), mk(2, '雲朵', badge), mk(3, '月亮', standee), mk(4, '星星', badge), mk(10, '主件', badge, { listPrice: 40 })];
const mineOf = (items, charId = 'c1') => items.filter(i => i.owner === charId);

test('書籍類商品：設定集、畫集、同人誌在「書籍」分組，比例、3D 外形與尺寸都登記了', () => {
    assert.ok(KIND_GROUPS.includes('書籍'));
    const books = Object.keys(KINDS).filter(k => KINDS[k].group === '書籍').sort();
    assert.deepEqual(books, ['art_book', 'setting_book', 'zine']);
    assert.ok(aspectOf('art_book') > 1, '畫集是橫開本');
    assert.ok(aspectOf('setting_book') < 1 && aspectOf('zine') < 1);
    for (const k of books) {
        assert.equal(formOf(k).type, 'plate', k);
        assert.equal(formOf(k).material, 'paper', k);
        assert.ok(sizeMm(k).long > 100 && sizeMm(k).thick > 0, k);
    }
    assert.ok(formOf('setting_book').depth > formOf('zine').depth, '硬殼書比平裝的厚');
});

// ───── 購入特典 ─────
test('setBonus：存下特典的設計 id（去重、不含自己、字串數字都行），空的就是取消；不改傳入的陣列', () => {
    const items = shop(), before = JSON.stringify(items);
    const r = setBonus(items, 10, ['1', 2, 2, 10]);
    assert.ok(r.ok);
    assert.deepEqual(r.bonus, [1, 2]);
    assert.deepEqual(r.items.find(i => i.id === 10).bonus, [1, 2]);
    assert.equal(JSON.stringify(items), before);
    const off = setBonus(r.items, 10, []);
    assert.ok(off.ok && !('bonus' in off.items.find(i => i.id === 10)));
    assert.deepEqual(off.bonus, []);
});

test('setBonus：找不到、超過上限、已經上架單賣的設計、角色的收藏都不能當特典，並說明原因', () => {
    const items = [...shop(), mk(11, '已上架', badge, { listPrice: 30 }), mk(12, '一', badge), mk(13, '二', badge), { id: 'g1', name: '別人的', owner: 'c1', fromId: 1, design: badge }];
    assert.match(setBonus(items, 99, [1]).reason, /找不到這件設計/);
    assert.match(setBonus(items, 10, [999]).reason, /找不到選的那件特典/);
    assert.match(setBonus(items, 10, ['g1']).reason, /找不到選的那件特典/, '角色的收藏不是你的設計');
    assert.match(setBonus(items, 10, [1, 2, 3, 12]).reason, new RegExp(`最多 ${MAX_BONUS} 件`));
    assert.match(setBonus(items, 10, [11]).reason, /已經上架單賣/);
    assert.ok(setBonus(items, 10, [1, 2, 3]).ok, `剛好 ${MAX_BONUS} 件可以`);
});

test('特典不單賣：有主件附贈它的設計不能單獨上架（下架永遠可以）；拿掉特典之後又可以上架', () => {
    const withBonus = setBonus(shop(), 10, [1, 2]).items;
    assert.equal(bonusHost(withBonus, withBonus.find(i => i.id === 1)).id, 10);
    assert.equal(bonusHost(withBonus, withBonus.find(i => i.id === 3)), undefined);
    const refused = setListing(withBonus, 1, 30);
    assert.ok(!refused.ok);
    assert.match(refused.reason, /「小熊」是「主件」的購入特典，不單賣/);
    assert.ok(setListing(withBonus, 1, null).ok, '下架不受影響');
    assert.ok(setListing(withBonus, 3, 100).ok, '沒被當特典的設計照常上架（立牌成本 72，標價 72～216）');
    const freed = setBonus(withBonus, 10, []).items;
    assert.ok(setListing(freed, 1, 30).ok);
});

test('買有特典的設計（現貨）：主件與特典都進她的收藏，特典標明來源、沒有市價；已經有的特典略過、設計被刪掉的略過', () => {
    const items = setBonus(shop(), 10, [1, 2]).items;
    const r = buyItem(items, [], 10, 'c1', NOW);
    assert.ok(r.ok);
    assert.deepEqual(r.bonus, ['小熊', '雲朵']);
    const got = mineOf(r.items);
    assert.deepEqual(got.map(i => i.name), ['主件', '小熊', '雲朵']);
    assert.equal(got[0].via, undefined, '主件不寫來源');
    assert.equal(got[1].via, '買「主件」附贈的特典');
    assert.equal(got[1].price, undefined, '特典沒有標價');
    assert.deepEqual(got.map(i => i.fromId), [10, 1, 2]);
    assert.equal(r.price, 40, '買的價格還是主件的標價');

    const owns = [...items, { id: 'g9', name: '小熊', owner: 'c1', fromId: 1, source: 'user', design: badge }];
    assert.deepEqual(buyItem(owns, [], 10, 'c1', NOW).bonus, ['雲朵'], '她已經有小熊，就只附贈雲朵');
    assert.deepEqual(mineOf(buyItem(owns, [], 10, 'c1', NOW).items).map(i => i.name), ['小熊', '主件', '雲朵']);

    const dangling = shop().map(i => (i.id === 10 ? { ...i, bonus: [1, 99] } : i));
    assert.deepEqual(buyItem(dangling, [], 10, 'c1', NOW).bonus, ['小熊'], '特典的設計被刪掉了不影響購買');
});

test('買有特典的設計：主件她已經有就買不了，也不會多送特典；沒有特典的設計跟以前一樣', () => {
    const items = setBonus(shop(), 10, [1, 2]).items;
    const once = buyItem(items, [], 10, 'c1', NOW);
    const twice = buyItem(once.items, [], 10, 'c1', NOW);
    assert.ok(!twice.ok);
    assert.match(twice.reason, /已經有這一件/);
    const plain = buyItem(shop(), [], 10, 'c1', NOW);
    assert.ok(plain.ok && !('bonus' in plain) && mineOf(plain.items).length === 1);
});

test('預購有特典的設計：下單時還沒收到，到貨日主件與特典一起到', () => {
    const items = setSupply(setBonus(shop(), 10, [1, 2]).items, 10, { mode: 'preorder', days: 30 }, NOW).items;
    const ordered = buyItem(items, [], 10, 'c1', NOW);
    assert.ok(ordered.ok && ordered.order);
    assert.equal(mineOf(ordered.items).length, 0);
    assert.ok(!('bonus' in ordered));
    const arrived = settle(ordered.items, ordered.orders, NOW + 31 * DAY);
    assert.deepEqual(mineOf(arrived.items).map(i => i.name), ['主件', '小熊', '雲朵']);
    assert.equal(mineOf(arrived.items)[1].via, '買「主件」附贈的特典');
});

test('grantBonus：沒有特典就什麼都不加', () => {
    const items = shop();
    const r = grantBonus(items, items[4], 'c1', NOW);
    assert.equal(r.items, items);
    assert.deepEqual(r.names, []);
});

// ───── 套組 ─────
test('normalizePacks：款數不夠、沒標價的丟掉；名稱整理、款數夾在上限內', () => {
    const list = normalizePacks([
        { id: 'a', name: '  春日  套組 ', itemIds: [1, 2, 3, 4, 5, 6, 7, 8], price: 99.6 },
        { id: 'b', name: 'x', itemIds: [1], price: 10 }, { id: 'c', itemIds: [1, 2] }, null, { itemIds: [1, 2], price: 5 }, { id: 'd', itemIds: [1, 2], price: 30 }
    ]);
    assert.deepEqual(list.map(p => p.id), ['a', 'd']);
    assert.equal(list[0].name, '春日 套組');
    assert.equal(list[0].itemIds.length, MAX_PACK_ITEMS);
    assert.equal(list[0].price, 100);
    assert.equal(list[1].name, '套組');
    assert.deepEqual(normalizePacks('壞掉'), []);
});

test('packPriceRange：整組成本合計的 1～3 倍；不是你的設計或找不到的不算；一件都沒有是 null', () => {
    const items = [...shop(), { id: 'g1', name: '別人的', owner: 'c1', fromId: 1, design: badge }];
    assert.deepEqual(packPriceRange(items, [1, 2]), [40, 120]);
    assert.deepEqual(packPriceRange(items, [1, 3]), [92, 276], '20 + 72');
    assert.deepEqual(packPriceRange(items, [1, 'g1', 999]), [20, 60]);
    assert.equal(packPriceRange(items, ['g1', 999]), null);
});

test('savePack：新增與修改；款數不夠、標價超出範圍、找不到要修改的都不存並說明原因；不改傳入的陣列', () => {
    const items = shop(), packs = [];
    const r = savePack(packs, items, { name: ' 春日套組 ', itemIds: ['1', 2, 2, 3, 'g1'], price: 150 }, NOW); // 20 + 20 + 72 = 112，標價 112～336
    assert.ok(r.ok);
    assert.equal(packs.length, 0);
    assert.deepEqual(r.pack, { id: r.pack.id, name: '春日套組', itemIds: [1, 2, 3], price: 150 });
    assert.ok(r.pack.id && r.packs.length === 1 && r.packs[0] === r.pack);
    assert.match(savePack(packs, items, { name: 'a', itemIds: [1], price: 30 }, NOW).reason, /至少要放 2 件/);
    assert.match(savePack(packs, items, { name: 'a', itemIds: [1, 2], price: 121 }, NOW).reason, /\$40～\$120/);
    assert.match(savePack(packs, items, { name: 'a', itemIds: [1, 2], price: '' }, NOW).reason, /\$40～\$120/);
    assert.match(savePack(packs, items, { id: 'zzz', name: 'a', itemIds: [1, 2], price: 60 }, NOW).reason, /找不到這個套組/);
    const edited = savePack(r.packs, items, { id: r.pack.id, name: '改名', itemIds: [1, 2], price: 60 }, NOW);
    assert.ok(edited.ok && edited.packs.length === 1 && edited.pack.id === r.pack.id && edited.pack.name === '改名');
    assert.deepEqual(removePack(edited.packs, r.pack.id), []);
});

test('buyPack：整組的設計都進她的收藏、標明來源；已經有的略過；一件都沒新增就買不了；id 帶不帶前綴都行', () => {
    const items = shop().map(i => (i.id === 1 ? { ...i, listPrice: 25 } : i));
    const packs = [{ id: 'p1', name: '春日套組', itemIds: [1, 2, 3], price: 100 }];
    const r = buyPack(items, packs, PACK_PREFIX + 'p1', 'c1', NOW);
    assert.ok(r.ok);
    assert.deepEqual(r.got, ['小熊', '雲朵', '月亮']);
    assert.deepEqual(r.item, { name: '春日套組', rarity: 'rare' });
    assert.equal(r.price, 100, '回傳的是套組的標價');
    const got = mineOf(r.items);
    assert.deepEqual(got.map(i => i.price), [25, 20, 72], '每一件的市價：上架價或工藝成本');
    assert.ok(got.every(i => i.via === '買了你的套組「春日套組」' && i.source === 'user'));
    assert.deepEqual(got.map(i => i.fromId), [1, 2, 3]);

    const again = buyPack(r.items, packs, 'p1', 'c1', NOW);
    assert.ok(!again.ok);
    assert.match(again.reason, /已經有這一整組/);
    const partial = buyPack([...items, { id: 'g9', name: '小熊', owner: 'c1', fromId: 1, source: 'user', design: badge }], packs, 'p1', 'c1', NOW);
    assert.deepEqual(partial.got, ['雲朵', '月亮'], '已經有小熊就只收到另外兩件');
    assert.equal(mineOf(buyPack(items, packs, 'p1', 'c2', NOW).items, 'c2').length, 3, '別的角色各買一份');
    assert.equal(items.filter(i => i.owner).length, 0, '不改傳入的陣列');
});

test('buyPack：套組不見了、或裡面的設計都被刪掉了，說明原因', () => {
    const items = shop();
    assert.match(buyPack(items, [], 'pack:nope', 'c1', NOW).reason, /已經不賣了/);
    assert.match(buyPack(items, [{ id: 'p2', name: 'x', itemIds: [98, 99], price: 10 }], 'p2', 'c1', NOW).reason, /都不在了/);
    const half = buyPack(items, [{ id: 'p3', name: 'x', itemIds: [1, 99], price: 10 }], 'p3', 'c1', NOW);
    assert.deepEqual(half.got, ['小熊'], '還找得到的照樣送');
});

test('packListing／packText：給 AI 看的套組——內含哪些、她還缺幾件；id 帶前綴', () => {
    const items = shop();
    const pack = { id: 'p1', name: '春日套組', itemIds: [1, 3, 99], price: 100 };
    const l = packListing(pack, items, 'c1');
    assert.equal(l.id, 'pack:p1');
    assert.equal(l.listPrice, 100);
    assert.deepEqual(l.pack, { count: 2, names: ['小熊（吧唧）', '月亮（立牌）'], left: 2 });
    assert.equal(packText(l.pack), '套組：內含 2 件（小熊（吧唧）、月亮（立牌）），買了整組都會收到');
    const owns = [...items, { id: 'g1', owner: 'c1', fromId: 1 }];
    assert.equal(packListing(pack, owns, 'c1').pack.left, 1);
    assert.match(packText(packListing(pack, owns, 'c1').pack), /你還有 1 件沒有/);
    assert.match(packText({ count: 2, names: ['a', 'b'], left: 0 }), /你已經集滿了/);
});

test('packListing：套組裡的設計被刪到剩不到 2 件，就不成一組（回傳 null，不給角色看）', () => {
    const items = shop().filter(i => i.id !== 3);
    assert.equal(packListing({ id: 'p1', name: 'x', itemIds: [1, 3], price: 100 }, items, 'c1'), null, '剩 1 件');
    assert.equal(packListing({ id: 'p2', name: 'x', itemIds: [98, 99], price: 100 }, items, 'c1'), null, '剩 0 件');
    assert.equal(packListing({ id: 'p3', name: 'x', itemIds: [1, 2, 3], price: 100 }, items, 'c1').pack.count, 2, '剩 2 件還成一組');
});

// ───── 逛店提示詞、紀錄、詳情頁 ─────
test('逛店提示詞：套組與購入特典寫進上架清單；有的時候才多一條規則', () => {
    const items = setBonus(shop(), 10, [1, 2]).items;
    const listings = [
        { ...items.find(i => i.id === 10), bonusNames: ['小熊', '雲朵'] },
        packListing({ id: 'p1', name: '春日套組', itemIds: [3, 4], price: 100 }, items, 'c1')
    ];
    const text = describeListings(listings, []);
    assert.match(text, /- 10｜主件｜標價 \$40｜.*｜購入特典：買了就附贈 「小熊」「雲朵」/);
    assert.match(text, /- pack:p1｜春日套組｜標價 \$100｜套組：內含 2 件（月亮（立牌）、星星（吧唧）），買了整組都會收到/);
    const state = { balance: 100, weekly: 150, profile: '收集家' };
    assert.match(buildVisitMessages({ charName: '小明', state, listings, collection: [] })[0].content, /標了「套組」的是把好幾件設計包成一份/);
    assert.doesNotMatch(buildVisitMessages({ charName: '小明', state, listings: [items[4]], collection: [] })[0].content, /標了「套組」/);
    assert.doesNotMatch(describeListings([items[4]], []), /購入特典/, '沒有 bonusNames 就不寫');
});

test('逛店紀錄與記憶：套組寫「一次收到」，特典寫「附贈特典」', () => {
    const parsed = { mood: '開心', story: '全部帶回家', skip: '' };
    const rec = visitRecord({
        now: NOW, parsed, bought: [
            { item: { name: '春日套組', rarity: 'rare' }, price: 100, why: '成套的', got: ['小熊', '雲朵'] },
            { item: { name: '主件', rarity: 'rare' }, price: 40, why: '', bonus: ['月亮'] },
            { item: { name: '單件', rarity: 'rare' }, price: 20, why: '' }
        ]
    });
    assert.deepEqual(rec.bought[0].got, ['小熊', '雲朵']);
    assert.deepEqual(rec.bought[1].bonus, ['月亮']);
    assert.ok(!('got' in rec.bought[2]) && !('bonus' in rec.bought[2]));
    const memory = visitMemoryText('小明', rec, '', '阿花');
    assert.match(memory, /「春日套組」（標價 \$100，一次收到「小熊」「雲朵」）/);
    assert.match(memory, /「主件」（標價 \$40，附贈特典「月亮」）/);
});

test('圖鑑詳情頁：套組與特典的收藏寫來源；有特典的主件多一列「購入特典」', () => {
    const items = setBonus(shop(), 10, [1, 2]).items;
    const bought = buyItem(items, [], 10, 'c1', NOW).items;
    const nameOf = () => '小明';
    const bonusCopy = mineOf(bought).find(i => i.name === '小熊');
    const rows = detailRows(bonusCopy, { all: bought, nameOf });
    assert.deepEqual(rows.find(r => r[0] === '來源'), ['來源', '小明買「主件」附贈的特典']);
    assert.ok(!rows.some(r => r[0] === '市價'), '特典沒有市價');
    assert.ok(!rows.some(r => r[0] === '購入特典'));
    const packed = buyPack(shop(), [{ id: 'p1', name: '春日套組', itemIds: [1, 2], price: 60 }], 'p1', 'c1', NOW).items;
    assert.deepEqual(detailRows(mineOf(packed)[0], { all: packed, nameOf }).find(r => r[0] === '來源'), ['來源', '小明買了你的套組「春日套組」']);
    const main = detailRows(bought.find(i => i.id === 10), { all: bought, nameOf });
    assert.deepEqual(main.find(r => r[0] === '購入特典'), ['購入特典', '小熊、雲朵（買了就附贈，不單賣）']);
    assert.ok(!detailRows(shop()[0], { all: shop(), nameOf }).some(r => r[0] === '購入特典'));
});
