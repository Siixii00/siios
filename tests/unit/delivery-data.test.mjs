import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESTAURANTS } from '../../js/apps/delivery/restaurants.js';
import { SERVICES, guessServices, serviceLink, sanitizeChoice } from '../../js/apps/delivery/services.js';

test('虛擬餐廳很多、編號不重複、每家菜單夠多、價格是正整數', () => {
    assert.ok(RESTAURANTS.length >= 20, `只有 ${RESTAURANTS.length} 家`);
    assert.equal(new Set(RESTAURANTS.map(r => r.id)).size, RESTAURANTS.length);
    assert.equal(new Set(RESTAURANTS.map(r => r.name)).size, RESTAURANTS.length);
    for (const r of RESTAURANTS) {
        assert.ok(r.menu.length >= 5 || ['r1', 'r2', 'r3'].includes(r.id), r.name);
        assert.ok(r.menu.every(m => m.name && Number.isInteger(m.price) && m.price > 0), r.name);
        assert.equal(new Set(r.menu.map(m => m.name)).size, r.menu.length, r.name);
        assert.match(r.time, /^\d+-\d+$/, r.name);
    }
});

test('原本三家的編號和菜色還在（存著的購物車才對得上）', () => {
    const by = id => RESTAURANTS.find(r => r.id === id);
    for (const [id, names] of [['r1', ['宮保雞丁', '麻婆豆腐', '炒飯']], ['r2', ['綜合壽司', '鮭魚刺身']], ['r3', ['義大利麵', '披薩']]]) {
        for (const n of names) assert.ok(by(id).menu.some(m => m.name === n), `${id} ${n}`);
    }
    assert.equal(by('r1').menu.find(m => m.name === '宮保雞丁').price, 120);
});

test('真實外送服務：網址都是 https，猜測只回存在的服務', () => {
    assert.ok(SERVICES.length >= 10);
    assert.equal(new Set(SERVICES.map(s => s.id)).size, SERVICES.length);
    const ids = new Set(SERVICES.map(s => s.id));
    for (const zone of ['Asia/Taipei', 'Asia/Hong_Kong', 'Asia/Singapore', 'Asia/Kuala_Lumpur', 'Asia/Tokyo', 'Asia/Seoul', 'Asia/Shanghai', 'Asia/Bangkok', 'Asia/Kolkata', 'Europe/London', 'Europe/Paris', 'Europe/Helsinki', 'America/New_York', 'Australia/Sydney', 'Antarctica/Troll', '', undefined]) {
        const got = guessServices(zone);
        assert.ok(got.length >= 1, String(zone));
        for (const g of got) {
            assert.ok(ids.has(g.id), g.id);
            assert.match(g.url, /^https:\/\//);
        }
    }
    assert.deepEqual(guessServices('Europe/London').map(g => g.id), ['ubereats', 'deliveroo', 'justeat']);
    assert.ok(!guessServices('Asia/Singapore').some(g => g.id === 'deliveroo'), 'Deliveroo 已經退出');
    assert.ok(!guessServices('Asia/Bangkok').some(g => g.id === 'foodpanda'), 'foodpanda 已經退出');
    assert.ok(!guessServices('Asia/Tokyo').some(g => g.id === 'wolt'), 'Wolt 已經退出');
});

test('連結：Uber Eats 帶搜尋字，其他開官網；有分站的用分站', () => {
    const uber = SERVICES.find(s => s.id === 'ubereats');
    assert.equal(serviceLink(uber, ' 拉麵 & 餃子 '), 'https://www.ubereats.com/search?q=' + encodeURIComponent('拉麵 & 餃子'));
    assert.equal(serviceLink(uber, ''), 'https://www.ubereats.com/');
    const panda = guessServices('Asia/Hong_Kong').find(s => s.id === 'foodpanda');
    assert.equal(serviceLink(panda, '拉麵'), 'https://www.foodpanda.hk/');
});

test('使用者挑的服務：只留認得的；沒挑過＝用猜的', () => {
    assert.deepEqual(sanitizeChoice(['wolt', '亂寫', 'wolt', 'swiggy']), ['wolt', 'swiggy']);
    assert.equal(sanitizeChoice(undefined), null);
    assert.equal(sanitizeChoice([]), null);
});
