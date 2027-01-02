import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { makeTranslator, makeSimplifier, langForNewUser, withReplyLanguage, appName, weekdayHead } from '../../js/core/i18n.js';

const tr = makeTranslator({
    '返回': 'Back',
    '外送': 'Delivery',
    '餘額 {}': 'Balance {}',
    '{}尚未開放': '{} is locked',
    '{}月{}日': '{2}/{1}',
    '下一次：{} {}。': 'Next: {} {}.'
});

test('整段比對才換；前後空白留著；沒收錄的、沒有中文的都不動', () => {
    assert.equal(tr('返回'), 'Back');
    assert.equal(tr(' 返回\n'), ' Back\n');
    assert.equal(tr('返回首頁'), null);
    assert.equal(tr('Back'), null);
    assert.equal(tr(''), null);
});

test('有空格的句型：值照填，值本身是收錄的詞也一起翻；可以指定順序', () => {
    assert.equal(tr('餘額 $300'), 'Balance $300');
    assert.equal(tr('外送尚未開放'), 'Delivery is locked');
    assert.equal(tr('12月25日'), '25/12');
    assert.equal(tr('下一次：1/3 流星雨。'), 'Next: 1/3 流星雨.');
});

test('句型裡的括號、問號當一般文字', () => {
    const t = makeTranslator({ '刪除「{}」？(無法復原)': 'Delete "{}"? (cannot be undone)' });
    assert.equal(t('刪除「小夜」？(無法復原)'), 'Delete "小夜"? (cannot be undone)');
});

test('新使用者的預設語言看裝置', () => {
    for (const l of ['zh-TW', 'zh', 'zh-Hant-HK']) assert.equal(langForNewUser(l), 'zh', l);
    for (const l of ['en-US', 'fr-FR', '', undefined]) assert.equal(langForNewUser(l), l ? 'en' : 'zh', String(l));
});

test('AI 回覆語言：英文介面才加要求，不改到原本的訊息', () => {
    const msgs = [{ role: 'system', content: 'S' }, { role: 'user', content: '嗨' }];
    assert.equal(withReplyLanguage(msgs, 'zh'), msgs);
    const en = withReplyLanguage(msgs, 'en');
    assert.equal(msgs[1].content, '嗨');
    assert.equal(en.length, 2);
    assert.ok(en[1].content.startsWith('嗨') && /English/.test(en[1].content) && /JSON/.test(en[1].content));
    // 圖片訊息（content 是陣列）
    const img = withReplyLanguage([{ role: 'user', content: [{ type: 'text', text: 'a' }] }], 'en');
    assert.equal(img[0].content.length, 2);
    assert.ok(/English/.test(img[0].content[1].text));
    // 沒有使用者訊息：補一則系統訊息
    const sys = withReplyLanguage([{ role: 'system', content: 'S' }], 'en');
    assert.equal(sys.length, 2);
    assert.equal(sys[1].role, 'system');
});

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const jsFiles = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'vendor' ? [] : jsFiles(path.join(dir, e.name))) : e.name.endsWith('.js') ? [path.join(dir, e.name)] : []);

test('每個打 AI 的地方都有套回覆語言', () => {
    // onboarding.js 那支是「測試連接」，只要 1 個 token，不需要
    const skip = ['onboarding.js'];
    const bad = [];
    for (const f of jsFiles(path.join(root, 'js'))) {
        if (skip.includes(path.basename(f))) continue;
        const src = fs.readFileSync(f, 'utf8');
        const calls = (src.match(/fetch\([^\n]*chat\/completions/g) || []).length;
        if (!calls) continue;
        const wrapped = (src.match(/messages:\s*withReplyLanguage\(/g) || []).length;
        if (wrapped < calls) bad.push(`${path.relative(root, f)}（${wrapped}/${calls}）`);
    }
    assert.deepEqual(bad, []);
});

test('英文版使用說明和中文版對得上：條目、步驟數、常見問題、部署問答', async () => {
    const { englishHelp, chineseHelp, EN } = await import('../../js/apps/help/help-data-en.js');
    const zh = chineseHelp();
    assert.deepEqual(Object.keys(EN.entries).sort(), zh.ENTRIES.map(e => e.id).sort());
    const en = englishHelp();
    assert.equal(en.QUICK_START.length, zh.QUICK_START.length);
    assert.equal(en.FAQ.length, zh.FAQ.length);
    zh.ENTRIES.forEach((e, i) => {
        assert.equal(en.ENTRIES[i].how.length, e.how.length, e.id + ' how');
        assert.equal(en.ENTRIES[i].tips.length, (e.tips || []).length, e.id + ' tips');
        assert.ok(en.ENTRIES[i].name && en.ENTRIES[i].what, e.id);
    });
    zh.CATEGORIES.forEach(c => assert.ok(EN.categories[c.id], c.id));
    zh.DEPLOY_QUIZ.options.forEach((o, i) => assert.equal(en.DEPLOY_QUIZ.options[i].steps.length, o.steps.length, o.id));
});

test('英文版第一次開啟畫面和中文版同樣的段落', async () => {
    const zh = await import('../../js/core/legal-text.js');
    const en = await import('../../js/core/legal-text-en.js');
    assert.equal(en.DISCLAIMER.sections.length, zh.DISCLAIMER.sections.length);
    assert.equal(en.FIRST_RUN_NOTICE.items.length, zh.FIRST_RUN_NOTICE.items.length);
});

test('AO3 的生成語言由它自己的選單決定，介面語言不蓋過去', () => {
    const src = fs.readFileSync(new URL('../../js/apps/ao3/index.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const calls = src.match(/messages: withReplyLanguage\(\[[\s\S]*?\][^)]*\)/g);
    assert.equal(calls.length, 2);
    for (const c of calls) assert.match(c, /\], 'zh'\)$/);
});

const simplify = () => makeSimplifier(createRequire(import.meta.url)('../../js/vendor/opencc-t2cn.js'));

test('簡體介面：新使用者依裝置語言分繁簡', () => {
    for (const l of ['zh-CN', 'zh-SG', 'zh-MY', 'zh-Hans', 'zh-Hans-HK']) assert.equal(langForNewUser(l), 'zh-Hans', l);
    for (const l of ['zh-TW', 'zh-HK', 'zh-MO', 'zh-Hant-CN', 'zh', '']) assert.equal(langForNewUser(l), 'zh', l);
});

test('簡體轉換用大陸用語，沒有中文的字不動', () => {
    const tr = simplify();
    assert.equal(tr('設定裡的軟體與伺服器'), '设置里的软件与服务器');
    assert.equal(tr('帳號、暱稱、轉帳、儲值'), '账号、昵称、转账、充值');
    assert.equal(tr('貼上文字、張貼文章、當機器人'), '粘贴文字、张贴文章、当机器人'); // 修正表不可以跨詞誤傷
    assert.equal(tr('影片'), '视频');
    assert.equal(tr('选文件、粘贴文字'), null); // 本來就是簡體的不再轉
    assert.equal(tr('Settings'), null);
});

test('簡體轉換轉兩次結果不變（畫面監看不會一直改）', async () => {
    const tr = simplify();
    const { chineseHelp } = await import('../../js/apps/help/help-data-en.js');
    const legal = await import('../../js/core/legal-text.js');
    const all = JSON.stringify([chineseHelp(), legal.DISCLAIMER, legal.FIRST_RUN_NOTICE]).split('","');
    for (const s of all) { const once = tr(s) ?? s; assert.equal(tr(once) ?? once, once, s.slice(0, 40)); }
});

test('簡體介面：送給 AI 的請求要求用簡體回覆', () => {
    const out = withReplyLanguage([{ role: 'user', content: '你好' }], 'zh-Hans');
    assert.match(out[0].content, /回复语言：简体中文/);
    assert.match(out[0].content, /其他语言时照用户的/);
});

test('中文介面的 App 名稱顯示中文，其他語言照原名', () => {
    for (const [en, zh] of [['Chats', '聊天'], ['World Info', '世界書'], ['Settings', '設定'], ['Memory', '記憶'], ['Bubble', '氣泡']]) {
        assert.equal(appName(en, 'zh'), zh);
        assert.equal(appName(en, 'zh-Hans'), zh); // 簡體再由翻譯器轉一次
        assert.equal(appName(en, 'en'), en);
        assert.equal(appName(en, 'ja'), en);
    }
    assert.equal(appName('Twitter', 'zh'), 'Twitter');
    assert.equal(appName('toString', 'zh'), 'toString');
});

test('固定字很少的句型：緊貼中文的空格只收沒有中文或查得到的內容', () => {
    const t = makeTranslator({ '現在{}': 'Now {}', '購買{}': 'Buy {}', '玉米': 'Corn', '{}說：「{}」': '{} says: “{}”', '作者：{}': 'Author: {}', '{}的衣櫥': '{}’s wardrobe' });
    assert.equal(t('購買玉米'), 'Buy Corn');
    assert.equal(t('現在10:30'), 'Now 10:30');
    assert.equal(t('現在幾點了？'), null);
    assert.equal(t('購買了很多東西'), null);
    assert.equal(t('他說：「我喜歡你」'), null);
    // 沒有緊貼中文字、或固定字夠多的句型照舊（裡面可以是人名）
    assert.equal(t('作者：小明'), 'Author: 小明');
    assert.equal(t('阿樹的衣櫥'), '阿樹’s wardrobe');
});

test('前面是圖示的詞：拿掉圖示查得到就翻，圖示留著', () => {
    const t = makeTranslator({ '咖哩雞飯': 'Chicken curry rice', '（我做了{}）': '(I made {})' });
    assert.equal(t('🍛咖哩雞飯'), '🍛Chicken curry rice');
    assert.equal(t('⚙️ 咖哩雞飯'), '⚙️ Chicken curry rice');
    assert.equal(t('（我做了🍛咖哩雞飯）'), '(I made 🍛Chicken curry rice)');
    assert.equal(t('🍛沒收錄的菜'), null);
});

test('星期表頭的「日」在英文介面寫 Sun，其他語言照舊', () => {
    assert.equal(weekdayHead('日', 'en'), 'Sun');
    assert.equal(weekdayHead('一', 'en'), '一');
    for (const lang of ['zh', 'zh-Hans']) assert.equal(weekdayHead('日', lang), '日');
});

test('星期表頭：日韓越整週都用自己的字，各個行事曆每一格都經過它', () => {
    const week = lang => [...'日一二三四五六'].map(w => weekdayHead(w, lang)).join(' ');
    assert.equal(week('ja'), '日 月 火 水 木 金 土');
    assert.equal(week('ko'), '일 월 화 수 목 금 토');
    assert.equal(week('vi'), 'CN T2 T3 T4 T5 T6 T7');
    for (const app of ['health', 'exchange-diary']) {
        const src = readFileSync(new URL(`../../js/apps/${app}/index.js`, import.meta.url), 'utf8');
        assert.doesNotMatch(src, />[一二三四五六]<\//, app);
    }
});

test('交換日記的頭像只放名字第一個字，不拿去翻譯（「小多」的「小」不能變成字級的「小」）', () => {
    const src = readFileSync(new URL('../../js/apps/exchange-diary/index.js', import.meta.url), 'utf8');
    const tags = src.match(/<span class="diary-(?:writer|entry)-avatar"[^\n]*?">/g) || [];
    assert.ok(tags.length >= 4);
    assert.deepEqual(tags.filter(t => !t.includes('data-no-i18n')), []);
});

test('{n} 只收數字：量詞句型不會撞到一般句子', () => {
    const tr = makeTranslator({ '{n} 天': '{} days', '{n}-{n} 分': '{}-{} min', '{n}年 {n}月': '{1}-{2}' });
    assert.equal(tr('30 天'), '30 days');
    assert.equal(tr('25-35 分'), '25-35 min');
    assert.equal(tr('2026年 12月'), '2026-12');
    assert.equal(tr('預設保留 30 天'), null);
    assert.equal(tr('那是很美好的一 天'), null);
});

test('繁體介面不用「TA」；簡體介面這幾句照舊是 TA', () => {
    const tr = simplify();
    for (const [zh, hans] of [['交給他', '交给 TA'], ['請他點評', '请 TA 点评'], ['坐到他旁邊', '坐到 TA 旁边'], ['看他的手機（看完可以告訴他），或讓他看你的手機——他會翻', '看 TA 的手机（看完可以告诉 TA），或让 TA 看你的手机——TA 会翻'], ['約會過，他就會每週給你零用錢', '约会过，TA 就会每周给你零用钱']]) assert.equal(tr(zh), hans, zh);
});
