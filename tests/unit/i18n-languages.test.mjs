import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANGS, langForNewUser, withReplyLanguage, weekdayHead, makeTranslator } from '../../js/core/i18n.js';
import enAll, { core as en } from '../../js/i18n/en/index.js';
import { POEMS, ROW_TEXTS, LUCKY, LABELS } from '../../js/core/omikuji.js';

const NEW = ['ja', 'ko', 'vi', 'th'];
const holes = s => (String(s).match(/\{\d*\}/g) || []).length;
// 御神籤畫在卡片上的內建文字：只有泰文版翻了（英文版照原樣顯示中文）
const SLIP_TEXTS = [...Object.values(POEMS).flat(2), ...Object.values(ROW_TEXTS).flat(2), ...LUCKY, ...LABELS, '幸運物'];

for (const lang of NEW) {
    test(`${lang}：介面對照表收齊英文的第一階段，多收的原文英文也要有，空格數對得上`, async () => {
        const dict = (await import(`../../js/i18n/${lang}/index.js`)).default;
        assert.deepEqual(Object.keys(en).filter(k => !(k in dict)), [], '漏翻');
        assert.deepEqual(Object.keys(dict).filter(k => !(k in enAll) && !SLIP_TEXTS.includes(k)), [], '多出來的原文');
        const bad = Object.keys(dict).filter(k => k in enAll && ((!String(dict[k]).trim() && enAll[k].trim()) || holes(dict[k]) !== holes(enAll[k])));
        assert.deepEqual(bad, []);
    });
}

// 2027-01-02 韓文介面回報還是中文的畫面：農場、約會、番茄鐘、音樂、Char 設定的「月入與花費」
const REPORTED = [
    '☀️ 晴天', '還沒有動物，點下方「牧場商店」買一隻吧', '點空地種下 🍅番茄（$20）；成熟後點一下收成', '施肥 $30', '全部收成', '牧場商店', '像素素材：Kenney.nl（CC0）',
    '從聊天室匯入', '今天想去哪？', '神秘的角色', '初識', '約會 0 次 · 還沒約會過', '出發約會',
    '專注', '短休', '開始後將定時送上鼓勵', 'AI 夥伴',
    '匯入歌單', '尚未播放', '播放佇列', '-- 選擇角色 --', '種子作曲', 'C 大調 · 109 BPM · 合成器 · 1:28', 'C大調 #7670', 'C#藍調 #5980', '要結束這場約會嗎？\n會替你們整理一份回憶，並記錄約會次數。',
    '這個月還沒有分配。設定好 API 之後，下次開 App 會自動分配，也可以按下面的「重新分配」。', '重新分配'
];

test('日韓越泰：回報過還是中文的畫面有翻到', async () => {
    for (const lang of NEW) {
        const tr = makeTranslator((await import(`../../js/i18n/${lang}/index.js`)).default);
        assert.deepEqual(REPORTED.filter(text => tr(text) === null), [], lang);
    }
});

// 2027-01-02 推特串要用的 11 個 App（先補泰文，再補韓日越）
const APP_PAGES = [
    '通話', '晴朗', '下個月', '蔥花蛋餅', '蛋打散加蔥花和鹽', '交易紀錄', '綜合壽司', '讀取檔案失敗', '貼紙', '客廳', '累計班數', '臺中'
];

test('日韓越泰：推特串要用的那些 App 畫面和御神籤內建文字有翻到', async () => {
    for (const lang of NEW) {
        const tr = makeTranslator((await import(`../../js/i18n/${lang}/index.js`)).default);
        assert.deepEqual([...APP_PAGES, ...SLIP_TEXTS].filter(text => tr(text) === null), [], lang);
    }
});

test('日韓越泰收錄同一批原文', async () => {
    const [ja, ko, vi, th] = await Promise.all(NEW.map(async lang => Object.keys((await import(`../../js/i18n/${lang}/index.js`)).default).sort()));
    assert.deepEqual(ko, ja, 'ko');
    assert.deepEqual(vi, ja, 'vi');
    assert.deepEqual(th, ja, 'th');
});

test('語言選單和新使用者的預設語言', () => {
    assert.deepEqual(LANGS.map(([id]) => id), ['zh', 'zh-Hans', 'en', 'ja', 'ko', 'vi', 'th']);
    for (const [device, lang] of [['ja-JP', 'ja'], ['ja', 'ja'], ['ko-KR', 'ko'], ['vi-VN', 'vi'], ['th-TH', 'th'], ['th', 'th'], ['fr-FR', 'en'], ['zh-TW', 'zh'], ['zh-CN', 'zh-Hans']]) {
        assert.equal(langForNewUser(device), lang, device);
    }
});

test('日韓越介面：AI 也用那個語言回覆', () => {
    for (const [lang, name] of [['ja', 'Japanese'], ['ko', 'Korean'], ['vi', 'Vietnamese'], ['th', 'Thai']]) {
        const [message] = withReplyLanguage([{ role: 'user', content: '嗨' }], lang);
        assert.ok(message.content.includes(name), lang);
        assert.ok(message.content.includes('JSON'), lang);
    }
});

test('日韓越的使用說明和中文版對得上：條目、步驟數、常見問題、部署問答', async () => {
    const { chineseHelp } = await import('../../js/apps/help/help-data-en.js');
    const zh = chineseHelp();
    for (const lang of NEW) {
        const { help, NOTE } = await (await import('../../js/apps/help/help-lang.js')).loadHelp(lang);
        assert.ok(NOTE.length > 20, lang);
        assert.equal(help.QUICK_START.length, zh.QUICK_START.length, lang);
        assert.deepEqual(help.CATEGORIES.map(c => c.id), zh.CATEGORIES.map(c => c.id), lang);
        assert.ok(help.CATEGORIES.every(c => c.name), lang);
        assert.equal(help.ENTRIES.length, zh.ENTRIES.length, lang);
        help.ENTRIES.forEach((e, i) => {
            const z = zh.ENTRIES[i];
            assert.ok(e.name && e.what, `${lang} ${z.id}`);
            assert.equal(e.how.length, z.how.length, `${lang} ${z.id} 步驟數`);
            assert.equal((e.tips || []).length, (z.tips || []).length, `${lang} ${z.id} 提示數`);
        });
        assert.equal(help.FAQ.length, zh.FAQ.length, lang);
        assert.ok(help.DEPLOY_QUIZ.question, lang);
        help.DEPLOY_QUIZ.options.forEach((o, i) => {
            const z = zh.DEPLOY_QUIZ.options[i];
            assert.ok(o.label && o.need, `${lang} ${z.id}`);
            assert.equal(o.steps.length, z.steps.length, `${lang} ${z.id} 步驟數`);
            assert.equal(Boolean(o.open), Boolean(z.open), `${lang} ${z.id}`);
        });
    }
});

test('日韓越：語音辨識和內建聲音用那個語言', async () => {
    const { transcribeSpeech, SPEECH_LANG } = await import('../../js/core/voice-services.js');
    assert.deepEqual([SPEECH_LANG.ja, SPEECH_LANG.ko, SPEECH_LANG.vi, SPEECH_LANG.th], ['ja-JP', 'ko-KR', 'vi-VN', 'th-TH']);
    const blob = new Blob(['a'], { type: 'audio/webm' });
    for (const lang of ['ja', 'ko', 'vi', 'th']) {
        let sent;
        const fetchImpl = async (url, opts) => { sent = { url, body: opts.body }; return new Response(JSON.stringify({ text: 'x', DisplayText: 'x' })); };
        await transcribeSpeech('groq', blob, { groqKey: 'k' }, { lang, fetchImpl });
        assert.equal(sent.body.get('language'), lang);
        assert.equal(sent.body.get('prompt'), null, '不能提示它是中文');
        await transcribeSpeech('azure', blob, { azureKey: 'k', azureRegion: 'eastasia' }, { lang, fetchImpl });
        assert.ok(sent.url.includes('language=' + SPEECH_LANG[lang]), sent.url);
    }
});

test('泰文：行事曆星期表頭', () => {
    assert.equal('日一二三四五六'.split('').map(w => weekdayHead(w, 'th')).join(' '), 'อา จ อ พ พฤ ศ ส');
});

test('越南文：記憶一律 ký ức；通話、購物那些分頁的「紀錄」是歷史，不是最高紀錄', async () => {
    const vi = (await import('../../js/i18n/vi/index.js')).default;
    assert.equal(vi['紀錄'], 'Lịch sử');
    assert.deepEqual(Object.values(vi).filter(v => /trí nhớ/i.test(v)), []);
});
