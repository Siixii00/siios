// 痛櫃：周邊的統計與篩選（純函式）。
// 一件：{ id, oshi（推的 id，沒分類是 ''）, name, photo, price, qty, date（'YYYY-MM-DD' 或 ''）, status: 'own' | 'want', note }
const count = g => Math.max(1, Number(g.qty) || 1);
const cost = g => (Number(g.price) || 0) * count(g);

export function shelfStats(goods) {
    const own = goods.filter(g => g.status !== 'want');
    const want = goods.filter(g => g.status === 'want');
    const sum = (list, fn) => list.reduce((n, g) => n + fn(g), 0);
    return { kinds: own.length, pieces: sum(own, count), spent: sum(own, cost), wanted: want.length, wantedCost: sum(want, cost) };
}

export function filterGoods(goods, { oshi = 'all', status = 'own', query = '' } = {}) {
    const q = query.trim().toLowerCase();
    return goods.filter(g => (oshi === 'all' || g.oshi === oshi)
        && (status === 'want' ? g.status === 'want' : g.status !== 'want')
        && (!q || `${g.name} ${g.note || ''}`.toLowerCase().includes(q)));
}

// 某一年入手的（只算持有、有填日期的）
export function yearSummary(goods, year) {
    const list = goods.filter(g => g.status !== 'want' && String(g.date || '').startsWith(`${year}-`));
    const { pieces, spent } = shelfStats(list);
    return { year, pieces, spent, goods: list };
}
