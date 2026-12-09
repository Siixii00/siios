import test from 'node:test';
import assert from 'node:assert/strict';
import {
    MAX_SERIES, SORTS, PAGE_SIZE, seriesOf, filterItems, sortItems, pageOf, seriesList, rarityCounts, seriesProgress, statsOfChar, statsOfMine, setSeries, detailRows
} from '../../js/apps/guzi-guide/album-core.js';

const NOW = new Date(2026, 11, 4, 12).getTime();
const DAY = 86400000;
const design = { v: 1, kind: 'badge', finish: 'plain', bg: '#fff', layers: [], desc: '戴貓耳的月亮' };
const mine = (id, name, over = {}) => ({ id, name, category: '徽章', kind: 'badge', finish: 'plain', source: 'design', design, addedAt: new Date(2026, 10, 1).toISOString(), ...over });
const copy = (id, name, fromId, owner = 'c1', over = {}) => ({ id, name, category: '徽章', kind: 'badge', finish: 'plain', rarity: 'rare', source: 'user', owner, fromId, price: 40, addedAt: new Date(2026, 11, 2).toISOString(), ...over });

const all = [
    mine(1, '小熊', { series: '春日' }), mine(2, '雲朵', { series: '春日' }), mine(3, '月亮', { series: '夜晚', listPrice: 60 }), mine(4, '星星'),
    { id: 'm1', name: '手動收藏', category: '其他', addedAt: 'x' },
    copy('g1', '小熊', 1), copy('g2', '雲朵', 2, 'c1', { rarity: 'limited', price: 90, serial: { no: 7, of: 50 } }), copy('g3', '月亮', 3, 'c1', { rarity: 'hidden', price: 50 }),
    copy('g4', '小熊', 1, 'c2'), copy('g5', '星星', 4, 'c1', { price: 20 })
];
const myItems = all.filter(i => !i.owner), c1 = all.filter(i => i.owner === 'c1');

test('seriesOf：自己的看自己設的；角色的看她買的那件原設計；找不到原設計就是沒有', () => {
    assert.equal(seriesOf(all[0], all), '春日');
    assert.equal(seriesOf(all[3], all), '');
    assert.equal(seriesOf(all.find(i => i.id === 'g1'), all), '春日', '角色那份跟著原設計走');
    assert.equal(seriesOf(all.find(i => i.id === 'g5'), all), '', '原設計沒有系列');
    assert.equal(seriesOf(copy('x', 'x', 999), all), '', '原設計被刪掉了');
    assert.equal(seriesOf({ id: 'y', owner: 'c1' }, all), '', '角色自己訂製的沒有 fromId');
    assert.equal(seriesOf(null, all), '');
    const renamed = all.map(i => (i.id === 1 ? { ...i, series: '夏日' } : i));
    assert.equal(seriesOf(all.find(i => i.id === 'g1'), renamed), '夏日', '你改了系列，她的收藏也跟著變');
});

test('pageOf：清單一次畫 PAGE_SIZE 件，rest 是後面還沒畫的；不改傳入的陣列', () => {
    const list = Array.from({ length: 120 }, (_, i) => i);
    assert.equal(PAGE_SIZE, 50);
    const first = pageOf(list);
    assert.deepEqual([first.items.length, first.items[0], first.items[49], first.rest], [50, 0, 49, 70]);
    const second = pageOf(list, 50);
    assert.deepEqual([second.items.length, second.items[0], second.rest], [50, 50, 20]);
    assert.deepEqual([pageOf(list, 100).items.length, pageOf(list, 100).rest], [20, 0], '最後一批比較少，沒有剩下');
    assert.deepEqual(pageOf(list, 120), { items: [], rest: 0 });
    assert.deepEqual(pageOf([], 0), { items: [], rest: 0 });
    assert.deepEqual(pageOf([1, 2, 3], 0, 3), { items: [1, 2, 3], rest: 0 }, '剛好一整批：不需要「再顯示」');
    assert.equal(list.length, 120);
});

test('filterItems：名稱、系列、敘述都能搜（不分大小寫）；分類、稀有度、系列可以篩；「all」或沒給就不篩', () => {
    const names = f => filterItems(c1, f, all).map(i => i.id);
    assert.equal(names({}).length, 4);
    assert.deepEqual(names({ query: '小熊' }), ['g1']);
    assert.deepEqual(names({ query: '  春日 ' }), ['g1', 'g2'], '搜系列名也找得到');
    assert.deepEqual(filterItems(myItems, { query: '貓耳' }, all).map(i => i.id), [1, 2, 3, 4], '搜敘述');
    assert.deepEqual(filterItems([mine(9, 'Moon Cat')], { query: 'moon' }, all).length, 1);
    assert.deepEqual(names({ rarity: 'limited' }), ['g2']);
    assert.deepEqual(names({ rarity: 'rare' }), ['g1', 'g5']);
    assert.deepEqual(filterItems(myItems, { rarity: 'common' }, all).length, 5, '自己的沒有稀有度就是常見');
    assert.deepEqual(names({ series: '夜晚' }), ['g3']);
    assert.deepEqual(names({ category: '徽章', rarity: 'all', series: 'all', query: '' }).length, 4);
    assert.deepEqual(filterItems(myItems, { category: '其他' }, all).map(i => i.id), ['m1']);
    assert.deepEqual(names({ series: '春日', rarity: 'limited', query: '雲' }), ['g2'], '條件一起算');
    assert.deepEqual(names({ query: '沒有這個' }), []);
});

test('sortItems：最新（後加的在前）、最舊、名稱、稀有度（再比價格）、價格；不改傳入的陣列', () => {
    const ids = s => sortItems(c1, s).map(i => i.id);
    assert.deepEqual(ids('new'), ['g5', 'g3', 'g2', 'g1']);
    assert.deepEqual(ids('old'), ['g1', 'g2', 'g3', 'g5']);
    assert.deepEqual(ids(), ['g5', 'g3', 'g2', 'g1'], '沒指定就是最新');
    assert.deepEqual(ids('rarity'), ['g3', 'g2', 'g1', 'g5'], '隱藏 > 限定 > 稀有（同稀有度價格高的在前）');
    assert.deepEqual(ids('price'), ['g2', 'g3', 'g1', 'g5']);
    assert.deepEqual(sortItems(c1, 'name').map(i => i.name), ['小熊', '月亮', '星星', '雲朵'].sort((a, b) => a.localeCompare(b, 'zh-Hant')));
    assert.deepEqual(c1.map(i => i.id), ['g1', 'g2', 'g3', 'g5']);
    assert.deepEqual(sortItems(myItems, 'price').map(i => i.id)[0], 3, '自己的用標價比');
    assert.ok(SORTS.every(([id]) => Array.isArray(sortItems(c1, id))));
});

test('seriesList／rarityCounts：這批收藏裡有哪些系列、哪些稀有度各幾件', () => {
    assert.deepEqual(seriesList(myItems, all), [{ name: '夜晚', count: 1 }, { name: '春日', count: 2 }].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant')));
    assert.deepEqual(seriesList(c1, all).map(s => [s.name, s.count]).sort(), [['夜晚', 1], ['春日', 2]].sort());
    assert.deepEqual(seriesList([mine(9, 'x')], all), []);
    assert.deepEqual(rarityCounts(c1).map(r => [r.id, r.name, r.count]), [['rare', '稀有', 2], ['limited', '限定', 1], ['hidden', '隱藏', 1]]);
    assert.deepEqual(rarityCounts(myItems).map(r => [r.id, r.count]), [['common', 5]], '沒有稀有度算常見');
    assert.deepEqual(rarityCounts([]), []);
});

test('seriesProgress：你的每個系列她收集了幾件（同一件買兩次只算一件）；一件都沒有的不列；完成度高的在前', () => {
    assert.deepEqual(seriesProgress(c1, all), [{ name: '夜晚', have: 1, total: 1 }, { name: '春日', have: 2, total: 2 }].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant')));
    const c2 = all.filter(i => i.owner === 'c2');
    assert.deepEqual(seriesProgress(c2, all), [{ name: '春日', have: 1, total: 2 }]);
    const dup = [...c2, copy('g9', '小熊', 1, 'c2')];
    assert.deepEqual(seriesProgress(dup, all), [{ name: '春日', have: 1, total: 2 }], '買兩次小熊還是 1 件');
    assert.deepEqual(seriesProgress([], all), []);
    const order = seriesProgress([copy('a', 'a', 1, 'c3'), ...c1.filter(i => i.fromId === 3)], all);
    assert.deepEqual(order.map(s => s.name), ['夜晚', '春日'], '夜晚 1/1 完成度比春日 1/2 高');
});

test('收藏很多時：篩選、系列清單、系列進度的結果，跟逐件用 seriesOf 算的一模一樣（含找不到原設計、沒有 fromId、重複 id）', () => {
    let seed = 7;
    const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    const designs = Array.from({ length: 60 }, (_, i) => mine(i + 1, `設計${i}`, rnd(3) ? { series: `系列${rnd(9)}` } : {}));
    designs.push(mine(7, '同 id 的後一件', { series: '後來的' })); // 重複 id：seriesOf 取第一件
    const big = [...designs];
    ['c1', 'c2'].forEach(c => { for (let i = 0; i < 80; i++) big.push(copy(`${c}-${i}`, `設計${i}`, rnd(12) === 0 ? 999 : rnd(12) === 0 ? undefined : rnd(61) + 1, c, { rarity: ['rare', 'limited'][rnd(2)] })); });
    const items = big.filter(i => i.owner === 'c1');

    const expectFilter = f => items.filter(i => (f.series === undefined || seriesOf(i, big) === f.series) && (!f.query || [i.name, seriesOf(i, big)].some(t => t.toLowerCase().includes(f.query)))).map(i => i.id);
    for (const f of [{ series: '系列3' }, { series: '後來的' }, { query: '系列1' }, { query: '設計1' }, { series: '系列0', query: '設計' }]) {
        assert.deepEqual(filterItems(items, f, big).map(i => i.id), expectFilter(f), JSON.stringify(f));
    }
    assert.ok(expectFilter({ series: '系列3' }).length > 0, '測資本身要有東西可比');

    const count = new Map();
    for (const i of items) { const s = seriesOf(i, big); if (s) count.set(s, (count.get(s) || 0) + 1); }
    assert.deepEqual(seriesList(items, big).map(s => [s.name, s.count]), [...count].sort((a, b) => a[0].localeCompare(b[0], 'zh-Hant')));

    const total = new Map();
    for (const i of big) if (!i.owner && i.series) total.set(i.series, (total.get(i.series) || 0) + 1);
    const expectProgress = [...total].map(([name, n]) => ({ name, have: new Set(items.filter(i => seriesOf(i, big) === name && i.fromId != null).map(i => String(i.fromId))).size, total: n }))
        .filter(s => s.have > 0).sort((a, b) => b.have / b.total - a.have / a.total || a.name.localeCompare(b.name, 'zh-Hant'));
    assert.ok(expectProgress.length > 3);
    assert.deepEqual(seriesProgress(items, big), expectProgress);
    assert.deepEqual(statsOfChar(items, big).series, expectProgress);
});

test('statsOfChar／statsOfMine：件數、稀有度、總市價、編號與幸運號、系列；你的：自己設計、上架、被收藏', () => {
    const s = statsOfChar(c1, all);
    assert.equal(s.count, 4);
    assert.equal(s.worth, 40 + 90 + 50 + 20);
    assert.deepEqual([s.numbered, s.lucky], [1, 1], 'No.7 是幸運號');
    assert.equal(s.rarity.length, 3);
    assert.equal(s.series.length, 2);
    assert.deepEqual(statsOfChar([{ id: 'x', owner: 'c1', serial: { no: 3, of: 50 } }, { id: 'y', owner: 'c1' }], all), { count: 2, rarity: [{ id: 'common', name: '常見', count: 2 }], worth: 0, numbered: 1, lucky: 0, series: [] });
    const m = statsOfMine(myItems, all);
    assert.deepEqual([m.count, m.designs, m.listed, m.collected], [5, 4, 1, 5], '五件裡 4 件有設計稿、1 件上架（月亮）、被角色收藏了 5 份');
    assert.deepEqual(m.series.map(x => x.name).sort(), ['夜晚', '春日'].sort());
    assert.deepEqual(statsOfMine([], all).collected, 0);
});

test('setSeries：只能改自己的收藏；整理空白、夾在上限內；空字串清掉；不改傳入的陣列', () => {
    const r = setSeries(all, 4, '  夏日   祭 ');
    assert.ok(r.ok);
    assert.equal(r.series, '夏日 祭');
    assert.equal(r.items.find(i => i.id === 4).series, '夏日 祭');
    assert.equal(all.find(i => i.id === 4).series, undefined);
    assert.equal(setSeries(all, 4, 'x'.repeat(40)).series.length, MAX_SERIES);
    const cleared = setSeries(all, 1, '');
    assert.ok(cleared.ok);
    assert.ok(!('series' in cleared.items.find(i => i.id === 1)));
    assert.equal(all.find(i => i.id === 1).series, '春日');
    assert.ok(!('series' in setSeries(all, 1, '   ').items.find(i => i.id === 1)));
    assert.equal(setSeries(all, '4', '字串 id').ok, true);
    assert.match(setSeries(all, 'g1', '角色的').reason, /找不到/);
    assert.match(setSeries(all, 999, 'x').reason, /找不到/);
    assert.equal(setSeries(all, 1, '夏日').items.find(i => i.id === 'g1').series, undefined, '角色那份不存系列');
});

test('setSeries：一次改好幾件（給一串 id）——只改自己的收藏，找不到的與角色的略過，count 是實際改到幾件', () => {
    const r = setSeries(all, [3, 4, 'g1', 999], '夏日');
    assert.ok(r.ok);
    assert.deepEqual([r.count, r.series], [2, '夏日']);
    assert.deepEqual(r.items.filter(i => i.series === '夏日').map(i => i.id), [3, 4]);
    assert.equal(r.items.find(i => i.id === 'g1').series, undefined, '角色那份不存系列');
    assert.equal(r.items.find(i => i.id === 1).series, '春日', '沒選到的不動');
    assert.equal(all.find(i => i.id === 3).series, '夜晚', '不改傳入的陣列');
    const cleared = setSeries(all, [1, 2], '');
    assert.equal(cleared.count, 2);
    assert.ok(!('series' in cleared.items.find(i => i.id === 1)) && !('series' in cleared.items.find(i => i.id === 2)));
    assert.equal(cleared.items.find(i => i.id === 3).series, '夜晚');
    assert.equal(setSeries(all, ['4', 'm1'], '字串 id').count, 2, '字串的 id 也認得');
    assert.match(setSeries(all, ['g1', 999], 'x').reason, /找不到/, '一件都沒選到');
    assert.match(setSeries(all, [], 'x').reason, /找不到/, '沒選任何一件');
    assert.equal(setSeries(all, 4, '單一 id').count, 1, '單一 id 還是可以');
    assert.equal(setSeries(all, [1, 1, 2], 'x').count, 2, '同一個 id 寫兩次只算一件');
});

const nameOf = id => ({ c1: '小晴', c2: '阿理' }[id] || '角色');
const rows = (item, opts = {}) => Object.fromEntries(detailRows(item, { all, nameOf, now: NOW, ...opts }));

test('detailRows：角色的收藏——種類、稀有度、市價、編號與幸運號、系列、來源、入手時間', () => {
    const r = rows(all.find(i => i.id === 'g2'));
    assert.deepEqual(r, { 種類: '一般吧唧', 稀有度: '限定', 市價: '$90', 編號: 'No.07/50・幸運號 ✨', 系列: '春日', 來源: '小晴買了你的設計', 入手: '2026/12/2' });
    const plain = rows(all.find(i => i.id === 'g1'));
    assert.ok(!('編號' in plain) && !('二手行情' in plain));
    assert.equal(rows({ ...copy('z', 'z', 1), source: 'design', fromId: undefined }).來源, '小晴自己設計、訂製');
    assert.equal(rows({ id: 'z', owner: 'c2', name: 'z', category: '其他' }).來源, '阿理的收藏');
    assert.equal(rows({ id: 'z', owner: 'c2', name: 'z', category: '其他' }).種類, '其他', '手動新增的沒有種類就顯示分類');
});

test('detailRows：二手行情只有同擔模式才列；你的設計列標價、供貨、買家、敘述', () => {
    const hid = all.find(i => i.id === 'g3');
    assert.ok(!('二手行情' in rows(hid)));
    assert.match(rows(hid, { fans: true }).二手行情, /^約 \$\d+（[\d.]+ 倍；只是行情，不能買賣）$/);
    const bear = rows(all[0]);
    assert.deepEqual([bear.標價, bear.來源, bear.系列, bear.敘述], ['還沒上架', '你自己設計', '春日', '戴貓耳的月亮']);
    assert.equal(bear.買家, '小晴、阿理', '買過的角色');
    assert.ok(!('供貨' in bear), '還沒上架就沒有供貨');
    const moon = rows(all[2]);
    assert.deepEqual([moon.標價, moon.供貨, moon.買家], ['$60（上架中）', '現貨', '小晴']);
    assert.equal(rows(all[3]).買家, '小晴', '星星被小晴收藏');
    assert.equal(rows(mine(8, 'x')).買家, '還沒人買');
    assert.deepEqual(rows({ id: 'm1', name: '手動', category: '其他', source: 'user-added' }).來源, '你自己新增');
    assert.ok(!('標價' in rows({ id: 'm1', name: '手動', category: '其他' })), '手動新增的沒有設計稿，不談標價');
});

test('detailRows：預購中的設計寫到貨日與已訂、同擔搶走幾份；預購中的訂單在買家裡標「預購中」', () => {
    const until = NOW + 30 * DAY, d = new Date(until);
    const item = mine(21, '預購品', { listPrice: 60, preorder: { days: 30, limit: 10, start: NOW, until, missed: [] } });
    const orders = [{ id: 'o1', itemId: 21, itemName: '預購品', charId: 'c1', at: NOW }, { id: 'o2', itemId: 21, itemName: '預購品', charId: 'c2', at: NOW, arrivedAt: NOW }];
    const r = Object.fromEntries(detailRows(item, { all: [...all, item], nameOf, orders, now: NOW }));
    assert.equal(r.供貨, `預購・${d.getMonth() + 1}/${d.getDate()} 到貨・已訂 1/10`);
    assert.equal(r.買家, '小晴（預購中）', '已經到貨的訂單不算在等的；到貨後買家是看收藏裡的那份');
    const fans = Object.fromEntries(detailRows(item, { all: [...all, item], nameOf, orders, now: NOW + 3 * 3600000, fans: true }));
    assert.match(fans.供貨, /已訂 \d+\/10（同擔 \d+）/);
    assert.equal(Object.fromEntries(detailRows(item, { all, nameOf, orders, now: until })).供貨, '現貨', '到貨日到了就是現貨');
});
