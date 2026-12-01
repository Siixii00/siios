import test from 'node:test';
import assert from 'node:assert/strict';
import {
    INCOME_MAX, CATEGORIES, normalizeIncome, normalizeOccupation, monthKey, needsPlan, makePlan, fitAllocation, parsePlan, defaultAllocation,
    planWithAI, hobbyWeekly, planRows, buildPlanMessages, describeIncome, incomePromptFor, incomeMemoryText
} from '../../js/core/char-income.js';
import { MEMORY_SOURCE_IDS } from '../../js/core/memory-sources.js';

const NOV = new Date(2026, 10, 15, 12).getTime();
const DEC = new Date(2026, 11, 1, 9).getTime();
const sum = a => Object.values(a).reduce((s, v) => s + v, 0);
const good = { alloc: { rent: 14000, food: 9000, transport: 2000, hobby: 4000, savings: 10000, gifts: 3000, other: 3000 }, story: '這個月想多存一點。' };

test('月入設定：空白與不合法 = 不使用（null）；0 是沒有收入；上限夾住；四捨五入', () => {
    for (const v of [null, undefined, '', 'abc', -1, NaN, Infinity]) assert.equal(normalizeIncome(v), null, String(v));
    assert.equal(normalizeIncome(0), 0);
    assert.equal(normalizeIncome('0'), 0);
    assert.equal(normalizeIncome('45000'), 45000);
    assert.equal(normalizeIncome(45000.6), 45001);
    assert.equal(normalizeIncome(1e15), INCOME_MAX);
    assert.equal(normalizeOccupation('  插畫家\n  接案  '), '插畫家 接案');
    assert.equal(normalizeOccupation('字'.repeat(80)).length, 30);
});

test('分配一定合法：加總剛好等於月入、沒有負數、超過就等比例縮小、不足的歸雜項備用', () => {
    const exact = fitAllocation(good.alloc, 45000);
    assert.deepEqual(exact, good.alloc);
    assert.equal(sum(exact), 45000);

    const over = fitAllocation({ rent: 40000, food: 40000, hobby: 20000 }, 50000);
    assert.equal(sum(over), 50000);
    assert.ok(over.rent === over.food && over.rent > over.hobby);
    assert.ok(Object.values(over).every(v => Number.isInteger(v) && v >= 0));

    const under = fitAllocation({ rent: 10000 }, 30000);
    assert.equal(under.rent, 10000);
    assert.equal(under.other, 20000);
    assert.equal(sum(under), 30000);

    const dirty = fitAllocation({ rent: -500, food: '12,000', hobby: 'abc', savings: 3000.9, gifts: null, bogus: 99999 }, 20000);
    assert.equal(dirty.rent, 0);
    assert.equal(dirty.food, 12000);
    assert.equal(dirty.hobby, 0);
    assert.equal(dirty.savings, 3000);
    assert.ok(!('bogus' in dirty));
    assert.equal(sum(dirty), 20000);
});

test('壞掉的分配：全部是 0、不是物件、月入不合法 → null', () => {
    assert.equal(fitAllocation({ rent: 0, food: -5 }, 10000), null);
    assert.equal(fitAllocation({}, 10000), null);
    assert.equal(fitAllocation(null, 10000), null);
    assert.equal(fitAllocation('rent', 10000), null);
    assert.equal(fitAllocation(good.alloc, 0), null);
    assert.equal(fitAllocation(good.alloc, -1), null);
});

test('解析 AI 回覆：JSON 前後有說明、包在程式碼區塊、欄位攤平都讀得出來；story 會截短', () => {
    const body = JSON.stringify(good);
    assert.deepEqual(parsePlan('好的：\n```json\n' + body + '\n```\n以上。', 45000).alloc, good.alloc);
    assert.equal(parsePlan(body, 45000).story, good.story);
    assert.deepEqual(parsePlan(JSON.stringify(good.alloc), 45000).alloc, good.alloc, '沒有包 alloc 也行');
    assert.equal(parsePlan(JSON.stringify({ ...good, story: 'a'.repeat(500) }), 45000).story.length, 120);
    for (const bad of ['', '我不知道', '[1,2,3]', '{"story":"只有故事"}', '{"alloc":"很多"}', null, undefined]) assert.equal(parsePlan(bad, 45000), null, String(bad));
});

test('預設比例：加總剛好等於月入，每一項合法（小月入、奇怪的數字也一樣）', () => {
    for (const income of [1, 7, 999, 12345, 45000, INCOME_MAX]) {
        const a = defaultAllocation(income);
        assert.equal(sum(a), income, String(income));
        assert.ok(Object.values(a).every(v => Number.isInteger(v) && v >= 0));
        assert.deepEqual(Object.keys(a), CATEGORIES.map(c => c.id));
    }
});

test('planWithAI：第一次讀得出來就用；第一次壞掉會再試一次；兩次都壞用預設比例', async () => {
    let calls = 0;
    const ok = await planWithAI({ income: 45000, now: DEC, complete: async () => { calls++; return JSON.stringify(good); } });
    assert.equal(calls, 1);
    assert.equal(ok.source, 'ai');
    assert.deepEqual(ok.alloc, good.alloc);
    assert.equal(ok.month, '2026-12');
    assert.equal(ok.income, 45000);

    const replies = ['抱歉我不能這樣做', JSON.stringify(good)];
    const retry = await planWithAI({ income: 45000, now: DEC, complete: async () => replies.shift() });
    assert.equal(retry.source, 'ai');
    assert.equal(replies.length, 0);

    calls = 0;
    const broken = await planWithAI({ income: 45000, now: DEC, complete: async () => { calls++; return '{"alloc":{"rent":-1,"food":0}}'; } });
    assert.equal(calls, 2);
    assert.equal(broken.source, 'default');
    assert.equal(sum(broken.alloc), 45000);
    assert.equal(broken.story, '');
});

test('planWithAI：AI 呼叫本身失敗（網路、額度）要丟出去，不能悄悄存成預設', async () => {
    await assert.rejects(planWithAI({ income: 45000, complete: async () => { throw new Error('429'); } }), /429/);
});

test('跨月結算：同一個月不重做；下個月、月入改了、還沒有計畫才要；沒設月入永遠不用；隔很多個月只算現在這個月', () => {
    const nov = makePlan({ income: 45000, ...good, now: NOV });
    assert.equal(nov.month, '2026-11');
    assert.equal(needsPlan(45000, nov, NOV + 3 * 86400000), false);
    assert.equal(needsPlan(45000, nov, DEC), true, '跨月');
    assert.equal(needsPlan(50000, nov, NOV), true, '月入改了');
    assert.equal(needsPlan(45000, undefined, NOV), true, '還沒有計畫');
    assert.equal(needsPlan(null, undefined, NOV), false, '沒設月入');
    assert.equal(needsPlan(null, nov, DEC), false);
    assert.equal(needsPlan(45000, nov, new Date(2027, 5, 1).getTime()), true);
    assert.equal(monthKey(new Date(2026, 0, 31, 23, 59).getTime()), '2026-01');
    assert.equal(monthKey(new Date(2026, 1, 1, 0, 0).getTime()), '2026-02');
    // 12 月 → 隔年 1 月
    assert.equal(needsPlan(45000, makePlan({ income: 45000, ...good, now: new Date(2026, 11, 31).getTime() }), new Date(2027, 0, 1).getTime()), true);
});

test('月入為 0：沒有可分配的錢（不用 AI），提示詞只說明沒有固定收入', () => {
    const none = makePlan({ income: 0, source: 'none', now: DEC });
    assert.equal(none.alloc, null);
    assert.equal(needsPlan(0, none, DEC), false);
    assert.deepEqual(planRows(none), []);
    const text = describeIncome({ name: '小明', monthly_income: 0 }, none, DEC);
    assert.match(text, /沒有固定收入/);
    assert.doesNotMatch(text, /月入約/);
    assert.equal(hobbyWeekly(0), 0);
    assert.match(incomeMemoryText('小明', none), /沒有固定收入/);
});

test('沒設月入：提示詞是空字串、沒有任何痕跡（舊角色不變）', () => {
    for (const c of [{ id: 'a', name: '甲' }, { id: 'a', name: '甲', monthly_income: null }, { id: 'a', name: '甲', monthly_income: '' }, { id: 'a', name: '甲', monthly_income: 'abc' }, { id: 'a', name: '甲', occupation: '插畫家' }]) {
        assert.equal(describeIncome(c, undefined, DEC), '', JSON.stringify(c));
        assert.equal(incomePromptFor({ a: makePlan({ income: 45000, ...good, now: DEC }) }, c, DEC), '');
    }
    assert.equal(incomePromptFor({}, null, DEC), '');
});

test('給 AI 的背景：有這個月的分配就帶出各項與角色的話；舊的月份或月入對不上就只說月入；0 的項目不列', () => {
    const char = { id: 'a', name: '小明', monthly_income: 45000, occupation: '插畫家' };
    const plans = { a: makePlan({ income: 45000, alloc: { ...good.alloc, rent: 0, other: 17000 }, story: good.story, now: DEC }) };
    const t = incomePromptFor(plans, char, DEC);
    assert.match(t, /小明的經濟狀況/);
    assert.match(t, /職業／處境：插畫家/);
    assert.match(t, /月入約 \$45,000（這是你自己的錢，不是用戶的）/);
    assert.match(t, /興趣娛樂 \$4,000/);
    assert.doesNotMatch(t, /房租水電/);
    assert.match(t, /這個月想多存一點/);
    assert.match(t, /不要向用戶要錢/);

    const stale = incomePromptFor({ a: makePlan({ income: 45000, ...good, now: NOV }) }, char, DEC);
    assert.match(stale, /月入約 \$45,000/);
    assert.doesNotMatch(stale, /這個月的安排/);
    const changed = incomePromptFor(plans, { ...char, monthly_income: 60000 }, DEC);
    assert.match(changed, /月入約 \$60,000/);
    assert.doesNotMatch(changed, /這個月的安排/);
});

test('分配的提示詞：說明月入、關係階段、每週給用戶的零用錢、全部類別、規則與輸出格式', () => {
    const m = buildPlanMessages({ systemPrompt: '你是小明。', charName: '小明', userName: '阿花', income: 45000, occupation: '插畫家', stage: '交往中', giftWeekly: 750, now: DEC });
    assert.equal(m[0].role, 'system');
    const s = m[0].content;
    assert.match(s, /你是小明。/);
    assert.match(s, /2026 年 12 月，你的月入是 \$45,000/);
    assert.match(s, /交往中/);
    assert.match(s, /每週會固定給「阿花」零用錢，約 \$750/);
    for (const c of CATEGORIES) assert.ok(s.includes(c.id) && s.includes(c.name), c.id);
    assert.match(s, /加總要剛好等於月入 45000/);
    assert.match(s, /不要把「阿花」的真實金錢/);
    assert.match(s, /"alloc":\{"rent":0/);
    const bare = buildPlanMessages({ charName: '小明', income: 100, now: DEC })[0].content;
    assert.doesNotMatch(bare, /固定給/);
    assert.match(bare, /依你的角色設定推測/);
});

test('谷子零用錢換算與畫面用的列：興趣娛樂的三分之一 ÷ 4.33 週；只列有金額的、比例加起來是 100%', () => {
    assert.equal(hobbyWeekly(4000), 308);
    assert.equal(hobbyWeekly(2500), 192);
    assert.equal(hobbyWeekly(-5), 0);
    assert.ok(hobbyWeekly(4000) < 400 && hobbyWeekly(10000) > 400, '一般的月入不會全部頂到谷子店的上限 400');
    const rows = planRows(makePlan({ income: 45000, ...good, now: DEC }));
    assert.equal(rows.length, 7);
    assert.ok(Math.abs(rows.reduce((s, r) => s + r.ratio, 0) - 1) < 1e-9);
    assert.deepEqual(planRows(null), []);
});

test('記憶：說清楚是誰、哪個月、多少錢、怎麼安排；來源已登記', () => {
    const t = incomeMemoryText('小明', makePlan({ income: 45000, ...good, now: DEC }));
    assert.match(t, /^小明12 月月入約 \$45,000/);
    assert.match(t, /房租水電 \$14,000/);
    assert.match(t, /小明說：「這個月想多存一點。」/);
    assert.ok(t.length <= 300);
    assert.equal(incomeMemoryText('小明', null), '');
    assert.ok(MEMORY_SOURCE_IDS.includes('income'));
});
