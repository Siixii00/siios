import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RECIPES, CATEGORIES, filterRecipes, todayPick, sampleRecipes, parsePick } from '../../js/apps/daily-recipe/recipes.js';

test('內建食譜很多、名稱不重複、每道都有分類、食材、步驟', () => {
    assert.ok(RECIPES.length >= 150, `只有 ${RECIPES.length} 道`);
    assert.equal(new Set(RECIPES.map(r => r.name)).size, RECIPES.length);
    for (const r of RECIPES) {
        assert.ok(CATEGORIES.includes(r.category), `${r.name} 的分類 ${r.category}`);
        assert.match(r.time, /^\d+ 分鐘$/, r.name);
        assert.ok(['簡單', '中等', '費工'].includes(r.difficulty), r.name);
        assert.ok(r.ingredients.length >= 2 && r.ingredients.every(Boolean), `${r.name} 食材`);
        assert.ok(r.steps.length >= 2 && r.steps.every(Boolean), `${r.name} 步驟`);
    }
    for (const c of CATEGORIES) assert.ok(RECIPES.filter(r => r.category === c).length >= 8, `${c} 太少`);
    for (const name of ['番茄炒蛋', '義大利麵', '味噌湯', '蛋炒飯', '蔥油拌麵', '馬鈴薯燉肉', '涼拌小黃瓜', '薑燒豬肉', '日式厚蛋燒', '南瓜濃湯']) assert.ok(RECIPES.some(r => r.name === name), `原本的 ${name} 不見了`);
});

test('搜尋：名稱或食材，多個詞要全部符合；可以限定分類', () => {
    assert.ok(filterRecipes(RECIPES, { query: '番茄炒蛋' }).some(r => r.name === '番茄炒蛋'));
    const both = filterRecipes(RECIPES, { query: '雞蛋 番茄' });
    assert.ok(both.length > 0);
    assert.ok(both.every(r => [r.name, ...r.ingredients].join(' ').includes('雞蛋') && [r.name, ...r.ingredients].join(' ').includes('番茄')));
    assert.ok(filterRecipes(RECIPES, { category: '湯品' }).every(r => r.category === '湯品'));
    assert.equal(filterRecipes(RECIPES, { query: '沒有這種食材' }).length, 0);
    assert.equal(filterRecipes(RECIPES, {}).length, RECIPES.length);
});

test('今日推薦：同一天同一個角色固定，換角色或換天會換', () => {
    const day = new Date(2026, 11, 25);
    assert.equal(todayPick(RECIPES, day, 'c1').name, todayPick(RECIPES, day, 'c1').name);
    const names = new Set(['c1', 'c2', 'c3', 'c4'].map(id => todayPick(RECIPES, day, id).name));
    assert.ok(names.size > 1);
    const days = new Set([1, 2, 3, 4].map(d => todayPick(RECIPES, new Date(2026, 11, d), 'c1').name));
    assert.ok(days.size > 1);
});

test('給 AI 挑的清單：不超過數量、不重複', () => {
    const s = sampleRecipes(RECIPES, 40, () => 0.42);
    assert.equal(s.length, 40);
    assert.equal(new Set(s).size, 40);
    assert.equal(sampleRecipes(RECIPES.slice(0, 3), 40).length, 3);
});

test('AI 的回答要是清單裡的菜才算', () => {
    const list = RECIPES.slice(0, 5);
    const ok = parsePick(`好的 {"name":"${list[2].name}","line":"吃這個吧"}`, list);
    assert.equal(ok.recipe, list[2]);
    assert.equal(ok.line, '吃這個吧');
    assert.equal(parsePick('{"name":"清單外的菜","line":"x"}', list), null);
    assert.equal(parsePick('不是 JSON', list), null);
});
