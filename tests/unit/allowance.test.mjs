import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, WEEK, WEEKLY_CAP, MAX_PERIODS, STAGE_WEEKLY, INCOME_TIERS, incomeMult, weeklyFor, isEligible, emptyState, paidInWeek, capLeft, plan, claim, lineFor } from '../../js/core/allowance.js';
import { detectOccasions } from '../../js/core/gift-ideas.js';

const T0 = Date.UTC(2026, 11, 1, 12, 0);
const char = (id, stageId, lastDate, extra = {}) => ({ id, name: id, stageId, lastDate, occasions: [], ...extra });

test('只有曖昧以上才有零用錢，金額依階段', () => {
    assert.equal(weeklyFor('stranger'), 0);
    assert.equal(weeklyFor('friend'), 0);
    assert.equal(weeklyFor('close'), 200);
    assert.equal(weeklyFor('lover'), 500);
    assert.equal(weeklyFor('married'), 800);
});

test('最近 14 天內有約會才有資格（不是手動設成已婚就能領）', () => {
    assert.equal(isEligible(char('a', 'married', null), T0), false);
    assert.equal(isEligible(char('a', 'married', T0 - 15 * DAY), T0), false);
    assert.equal(isEligible(char('a', 'married', T0 - 13 * DAY), T0), true);
    assert.equal(isEligible(char('a', 'friend', T0 - DAY), T0), false);
});

test('第一次符合資格先開始計時，滿一週才有第一筆', () => {
    const c = [char('a', 'lover', T0 - DAY)];
    let r = plan(c, emptyState(), T0);
    assert.equal(r.items.length, 0);
    assert.equal(r.state.next.a, T0 + WEEK);
    assert.equal(plan(c, r.state, T0 + WEEK - 1000).items.length, 0);
    r = plan([char('a', 'lover', T0 + 5 * DAY)], r.state, T0 + WEEK);
    assert.equal(r.items.length, 1);
    assert.equal(r.items[0].amount, 500);
});

test('收下之後下一週再來；很久沒開最多補 2 週並重新計時', () => {
    const c = [char('a', 'lover', T0)];
    let st = plan(c, emptyState(), T0).state;
    let now = T0 + WEEK + DAY;
    let r = plan(c, st, now);
    let got = claim(r.state, r.items[0], now);
    assert.equal(got.amount, 500);
    assert.equal(plan(c, got.state, now).items.length, 0);
    assert.equal(got.state.next.a, T0 + 2 * WEEK);
    // 隔了 6 週才回來：最多補 2 週
    now = T0 + 8 * WEEK;
    const c2 = [char('a', 'lover', now - DAY)];
    r = plan(c2, got.state, now);
    assert.equal(r.items[0].periods, MAX_PERIODS);
    assert.equal(r.items[0].amount, 500 * MAX_PERIODS);
    got = claim(r.state, r.items[0], now);
    assert.equal(got.state.next.a, now + WEEK);
});

test('沒有資格之後計時清掉，重新符合要再等一週', () => {
    let st = plan([char('a', 'lover', T0)], emptyState(), T0).state;
    st = plan([char('a', 'lover', T0 - 30 * DAY)], st, T0 + 2 * WEEK).state;
    assert.equal(st.next.a, undefined);
});

test('全部角色合計每 7 天有上限：多開角色也賺不到更多', () => {
    const chars = Array.from({ length: 12 }, (_, i) => char('c' + i, 'married', T0));
    let st = plan(chars, emptyState(), T0).state;
    const now = T0 + WEEK;
    let r = plan(chars.map(c => ({ ...c, lastDate: now })), st, now), total = 0, refused = 0;
    for (const item of r.items) {
        try { const g = claim(st, item, now); st = g.state; total += g.amount; } catch { refused++; }
    }
    assert.ok(total <= WEEKLY_CAP, String(total));
    assert.ok(refused > 0);
    assert.equal(capLeft(st, now), WEEKLY_CAP - total);
    // 7 天後額度恢復
    assert.equal(paidInWeek(st, now + WEEK), 0);
});

test('額度不夠的那筆留著，過幾天可以再收', () => {
    let st = { ...emptyState(), paid: [{ at: T0, amount: 2400 }] };
    const item = { id: 'a:x', kind: 'allowance', charId: 'x', amount: 500, periods: 1 };
    assert.throws(() => claim(st, item, T0 + DAY), /只剩 100/);
    assert.equal(claim(st, item, T0 + WEEK + DAY).amount, 500);
});

test('紅包：生日 ×2、紀念日 ×1.5、節日 ×1，只能收一次、當天起 3 天內有效', () => {
    const now = new Date(2026, 11, 25, 10).getTime(); // 聖誕節當天
    const occasions = detectOccasions({ now: new Date(now), userBirthday: '2000-12-24', anniversaryDate: null });
    const c = char('a', 'lover', now - DAY, { occasions });
    let r = plan([c], { ...emptyState(), next: { a: now + WEEK } }, now);
    const xmas = r.items.find(i => i.label === '聖誕節'), bday = r.items.find(i => i.label === '你的生日');
    assert.equal(xmas.amount, 500);
    assert.equal(bday.amount, 1000); // 昨天（12/24）是生日，還在 3 天內
    const got = claim(r.state, bday, now);
    r = plan([c], got.state, now);
    assert.ok(!r.items.some(i => i.id === bday.id));
    // 4 天後過期
    const later = now + 4 * DAY;
    const occ2 = detectOccasions({ now: new Date(later), userBirthday: '2000-12-24' });
    assert.ok(!plan([char('a', 'lover', later - DAY, { occasions: occ2 })], emptyState(), later).items.some(i => i.kind === 'envelope' && i.label === '你的生日'));
});

test('數字檢查：每週零用錢加紅包的上限，遠小於打工與農場', () => {
    assert.ok(WEEKLY_CAP / 7 < 400, '一天平均不到 $400');
    assert.ok(Math.max(...Object.values(STAGE_WEEKLY)) * 2 < WEEKLY_CAP);
    assert.ok(lineFor('allowance', 1).length > 0 && lineFor('envelope', 7).length > 0);
});

import { allowanceMemoryText, allowanceImportance } from '../../js/core/allowance.js';
import { MEMORY_SOURCE_IDS } from '../../js/core/memory-sources.js';

test('零用錢與紅包的記憶：說清楚是誰、什麼場合、多少錢；紅包比零用錢重要；記憶來源已登記', () => {
    const a = { kind: 'allowance', name: '小栗', label: '這週的零用錢', amount: 500 };
    const e = { kind: 'envelope', name: '小栗', label: '你的生日', amount: 1000 };
    assert.equal(allowanceMemoryText(a), '小栗給了用戶「這週的零用錢」$500。');
    assert.equal(allowanceMemoryText(e), '小栗在「你的生日」給了用戶一個 $1,000 的紅包。');
    assert.ok(allowanceImportance(e) > allowanceImportance(a));
    assert.ok(MEMORY_SOURCE_IDS.includes('allowance'));
});

test('角色月入高，給你的零用錢與紅包多一點；沒設或不夠高完全不變', () => {
    for (const income of [undefined, null, 0, 45000, 59999]) assert.equal(weeklyFor('lover', income), 500, String(income));
    assert.equal(weeklyFor('lover', 60000), 625);
    assert.equal(weeklyFor('lover', 119999), 625);
    assert.equal(weeklyFor('lover', 120000), 750);
    assert.equal(weeklyFor('married', 10000000), 1200);
    assert.equal(weeklyFor('friend', 10000000), 0, '沒到曖昧還是沒有');
    assert.equal(incomeMult('abc'), 1);
    assert.deepEqual(INCOME_TIERS.map(t => t[1]), [1.5, 1.25]);
});

test('月入的倍率不會讓錢收不下來：最大的紅包與補 2 週的零用錢都小於每週上限，倍率也不能再乘過頭', () => {
    const top = weeklyFor('married', 1e9);
    assert.ok(top * 2 <= WEEKLY_CAP, String(top * 2));
        // 每週上限不變，所以多開高月入角色也不會賺更多
    const chars = Array.from({ length: 6 }, (_, i) => char('r' + i, 'married', T0, { income: 500000 }));
    let st = plan(chars, emptyState(), T0).state;
    const now = T0 + WEEK;
    const r = plan(chars.map(c => ({ ...c, lastDate: now })), st, now);
    assert.equal(r.items[0].amount, 1200);
    let total = 0;
    for (const item of r.items) { try { const g = claim(st, item, now); st = g.state; total += g.amount; } catch { /* 額度滿了 */ } }
    assert.ok(total <= WEEKLY_CAP, String(total));
    assert.ok(total >= WEEKLY_CAP - 1200, '至少收到接近上限');
});

test('月入的倍率也算在紅包上；沒設月入的角色紅包金額照舊', () => {
    const now = new Date(2026, 11, 25, 10).getTime();
    const occasions = detectOccasions({ now: new Date(now), userBirthday: '2000-12-24', anniversaryDate: null });
    const rich = plan([char('a', 'lover', now - DAY, { occasions, income: 130000 })], { ...emptyState(), next: { a: now + WEEK } }, now).items;
    assert.equal(rich.find(i => i.label === '聖誕節').amount, 750);
    assert.equal(rich.find(i => i.label === '你的生日').amount, 1500);
    const plain = plan([char('a', 'lover', now - DAY, { occasions, income: null })], { ...emptyState(), next: { a: now + WEEK } }, now).items;
    assert.equal(plain.find(i => i.label === '聖誕節').amount, 500);
    assert.equal(plain.find(i => i.label === '你的生日').amount, 1000);
});

test('月入高的角色每週的零用錢也用倍率計算（含補算的週數）', () => {
    const c = [char('a', 'lover', T0, { income: 80000 })];
    const st = plan(c, emptyState(), T0).state;
    const items = plan([char('a', 'lover', T0 + 7 * DAY, { income: 80000 })], st, T0 + 3 * WEEK).items;
    assert.equal(items[0].amount, 625 * MAX_PERIODS);
});
