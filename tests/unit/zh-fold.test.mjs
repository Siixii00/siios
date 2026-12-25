import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fold } from '../../js/core/zh-fold.js';
import { extractDislikes, sameThing } from '../../js/core/dislikes.js';
import { isAgeRestricted } from '../../js/core/age-restricted.js';

test('沒有載入轉換檔（繁體、英文介面）時照原樣比對', () => {
    assert.equal(fold('討厭香菜'), '討厭香菜');
    assert.deepEqual(extractDislikes('我討厭香菜').phrases, ['香菜']);
});

test('年齡限制：簡體商品名也擋得住，酒器不誤擋', () => {
    for (const name of ['红酒礼盒', '鸡尾酒组合', '香槟', '龙舌兰', '保险套', '润滑液']) assert.equal(isAgeRestricted(name), true, name);
    for (const name of ['开瓶器', '酒柜', '红酒杯']) assert.equal(isAgeRestricted(name), false, name);
});

test('簡體介面：打簡體也抓得到討厭的事，存的是原本打的字', () => {
    globalThis.OpenCC = createRequire(import.meta.url)('../../js/vendor/opencc-t2cn.js'); // 瀏覽器版由 i18n.js 載入後掛在全域
    assert.equal(fold('討厭'), '讨厌');
    assert.deepEqual(extractDislikes('我超讨厌香菜').phrases, ['香菜']);
    assert.deepEqual(extractDislikes('我很怕虫子').phrases, ['虫子']);
    assert.deepEqual(extractDislikes('你讨厌香菜吗？').phrases, []);
    assert.deepEqual(extractDislikes('我超討厭內臟').phrases, ['內臟']);
    assert.equal(sameThing('吃内脏', '吃內臟'), true);
});

// ───── 其他比對的地方 ─────
const loadSC = () => { globalThis.OpenCC ||= createRequire(import.meta.url)('../../js/vendor/opencc-t2cn.js'); };

test('AI 用簡體回覆：劇場的標題與簡介讀得到', async () => {
    const { parseScript } = await import('../../js/apps/theater/script.js');
    const r = parseScript('标题：雨夜\n简介：一把伞\n<div>hi</div>');
    assert.equal(r.title, '雨夜');
    assert.equal(r.desc, '一把伞');
});

test('AI 用簡體回覆：角色 Wiki 的「标题：」會拿掉', async () => {
    const { parseEntry } = await import('../../js/core/char-wiki.js');
    assert.equal(parseEntry('标题：旧书店\n' + '那天我们走进巷口的旧书店。'.repeat(5)).title, '旧书店');
});

test('AI 用簡體回覆：心情圖示、設計選項、顏色名稱認得出來', async () => {
    loadSC();
    const { moodEmoji } = await import('../../js/apps/dating/dating-data.js');
    const { matchName, toHex, nameColor } = await import('../../js/apps/dating/nails.js');
    assert.equal(moodEmoji('难过'), '😢');
    assert.equal(moodEmoji('不开心'), '😢');
    assert.equal(moodEmoji('开心'), '😊');
    assert.equal(matchName(['拇指', '食指', '中指', '無名指'], '无名指'), 3);
    const hex = ['#f2b8b0', '#c8365a', '#8fd1b5', '#b9a6e0', '#cfe3f3', '#e6c15a', '#2b2830', '#fbf7f0'].find(h => fold(nameColor(h)) !== nameColor(h) && !nameColor(h).startsWith('接近'));
    assert.ok(hex, '調色盤裡要有繁簡不同的顏色名才測得到');
    assert.equal(toHex(fold(nameColor(hex)), '#000000'), hex);
});

test('AI 用簡體回覆：投資產業、記憶領域、食譜推薦對得上', async () => {
    loadSC();
    const { sectorName } = await import('../../js/apps/invest/world-events.js');
    const { parseDigestResponse } = await import('../../js/core/memory-system/digest.js');
    const { MemoryClassifier } = await import('../../js/core/memory-system/memory-classifier.js');
    const { parsePick } = await import('../../js/apps/daily-recipe/recipes.js');
    assert.equal(sectorName('半导体'), '半導體');
    assert.equal(sectorName('房地产'), undefined);
    assert.equal(parseDigestResponse('[{"i":0,"summary":"喜欢安静","domain":"内心"}]', 1).get(0).domain, '內心');
    const real = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: '{"memory_type":"plan","domain":"人际"}' } }] }) });
    try { assert.equal((await new MemoryClassifier('https://api.example.test', 'k', 'm').classify('和朋友约好了')).domain, '人際'); }
    finally { globalThis.fetch = real; }
    assert.equal(parsePick('{"name":"卤肉饭","line":"吃这个"}', [{ name: '滷肉飯' }])?.recipe.name, '滷肉飯');
});

test('打簡體：記憶的情緒、感官、時間地點、分類都比對得到', async () => {
    loadSC();
    const { EmotionTagger } = await import('../../js/core/memory-system/emotion-tagger.js');
    const { SensoryExtractor } = await import('../../js/core/memory-system/sensory-extractor.js');
    const { SpatiotemporalTagger } = await import('../../js/core/memory-system/spatiotemporal-tagger.js');
    const { MemoryClassifier } = await import('../../js/core/memory-system/memory-classifier.js');
    assert.ok(new EmotionTagger().tag('我爱你').emotions.length > 0);
    assert.ok(Object.values(new SensoryExtractor().extract('我看见了彩虹')).flat().includes('我看见'), '抓到的片段存原本打的字');
    const st = new SpatiotemporalTagger();
    assert.equal(st.extractRelativeTime('上周去过'), 'last_week');
    assert.ok(st.extractEnvironment('好热闹')?.includes('crowded'));
    const c = new MemoryClassifier('', '', '');
    assert.equal(c._classifyWithKeywords('这个计划下个月开始').memory_type, 'plan');
    assert.equal(c._classifyWithKeywords('要记得带伞').memory_type, 'plan');
});

test('打簡體：約會的關係與美甲風格判斷得出來', async () => {
    loadSC();
    const { detectRelationHint } = await import('../../js/apps/dating/dating-data.js');
    const { pickStyle } = await import('../../js/apps/dating/nails.js');
    const hint = text => detectRelationHint({ charName: '小夜', sources: [{ kind: 'card', text }] });
    assert.equal(hint('他们已经结婚三年了')?.stageId, 'married');
    assert.equal(hint('他们还没结婚'), null);
    assert.equal(pickStyle('冷静理性').id, 'cool');
});

test('匯入世界書：簡體的「关键词：」那一行認得（不分介面語言）', async () => {
    const { parseWorldbookText } = await import('../../js/core/worldbook-parser.js');
    const r = parseWorldbookText('# 猫\n关键词：猫咪, 喵\n喜欢晒太阳');
    assert.deepEqual(r.entries[0].keywords, ['猫咪', '喵']);
});
