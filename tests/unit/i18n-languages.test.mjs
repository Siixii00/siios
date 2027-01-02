import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANGS, langForNewUser, withReplyLanguage, weekdayHead } from '../../js/core/i18n.js';
import { core as en } from '../../js/i18n/en/index.js';

const NEW = ['ja', 'ko', 'vi', 'th'];
const holes = s => (String(s).match(/\{\d*\}/g) || []).length;

for (const lang of NEW) {
    test(`${lang}：介面對照表和英文收錄一樣的原文，空格數對得上`, async () => {
        const dict = (await import(`../../js/i18n/${lang}/index.js`)).default;
        assert.deepEqual(Object.keys(en).filter(k => !(k in dict)), [], '漏翻');
        assert.deepEqual(Object.keys(dict).filter(k => !(k in en)), [], '多出來的原文');
        const bad = Object.keys(en).filter(k => k in dict && ((!String(dict[k]).trim() && en[k].trim()) || holes(dict[k]) !== holes(en[k])));
        assert.deepEqual(bad, []);
    });
}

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
