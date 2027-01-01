// 設定 → 語音通話：選 Fish 時要講得出怎麼拿金鑰、怎麼用
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TTS_PROVIDERS, STT_PROVIDERS } from '../../js/core/voice-services.js';

const KEY_PAGE = 'https://fish.audio/app/developers/get-started/';

test('Fish 的金鑰連結直接到建立金鑰的頁面', () => {
    assert.equal(TTS_PROVIDERS.fish.link, KEY_PAGE);
    assert.equal(STT_PROVIDERS.fish.link, KEY_PAGE);
});

test('Fish 朗讀有三步使用引導，每一步四種語言都有翻譯', () => {
    const steps = TTS_PROVIDERS.fish.steps || [];
    assert.equal(steps.length, 3);
    assert.match(steps.join(''), /Create API key/);
    assert.match(steps[2], /試聽預設聲音/);
    assert.match(steps[2], /儲存/);
    for (const lang of ['en', 'ja', 'ko', 'vi']) {
        const table = readFileSync(new URL(`../../js/i18n/${lang}/chat-messages.js`, import.meta.url), 'utf8');
        for (const step of steps) assert.ok(table.includes(step), `${lang} 缺翻譯：${step}`);
    }
});

test('設定頁會把引導步驟畫出來', () => {
    const page = readFileSync(new URL('../../js/apps/settings/voice-call-settings.js', import.meta.url), 'utf8');
    assert.match(page, /\.steps\b/);
});
