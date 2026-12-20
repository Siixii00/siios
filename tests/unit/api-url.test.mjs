import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeApiBase, normalizeApiKey, authHint, apiErrorMessage } from '../../js/core/api-url.js';

test('API 網址：標準寫法原樣保留', () => {
    assert.equal(normalizeApiBase('https://api.openai.com'), 'https://api.openai.com');
    assert.equal(normalizeApiBase('http://localhost:11434'), 'http://localhost:11434');
});

test('API 網址：多打的空白與斜線去掉（否則實際請求會打到 //v1/chat/completions 而 404）', () => {
    assert.equal(normalizeApiBase(' https://api.openai.com/ '), 'https://api.openai.com');
    assert.equal(normalizeApiBase('https://api.openai.com///'), 'https://api.openai.com');
});

test('API 網址：貼成已帶 /v1 的寫法也能用（程式會自己接 /v1，否則會變成 /v1/v1/...）', () => {
    assert.equal(normalizeApiBase('https://api.openai.com/v1'), 'https://api.openai.com');
    assert.equal(normalizeApiBase('https://api.openai.com/v1/'), 'https://api.openai.com');
    assert.equal(normalizeApiBase('https://gateway.example.com/openai/v1'), 'https://gateway.example.com/openai');
});

test('API 網址：只處理結尾的 /v1，路徑中間或其他版本不動；空值回空字串', () => {
    assert.equal(normalizeApiBase('https://host/v1/proxy'), 'https://host/v1/proxy');
    assert.equal(normalizeApiBase('https://host/v10'), 'https://host/v10');
    assert.equal(normalizeApiBase(''), '');
    assert.equal(normalizeApiBase(undefined), '');
    assert.equal(normalizeApiBase(null), '');
});

test('API 金鑰：前後的空白與換行去掉（手機貼上常帶空格；金鑰前面多一個空格，OpenRouter 會回「Missing Authentication header」）', () => {
    assert.equal(normalizeApiKey('sk-or-v1-abc'), 'sk-or-v1-abc');
    assert.equal(normalizeApiKey(' sk-or-v1-abc'), 'sk-or-v1-abc');
    assert.equal(normalizeApiKey('sk-or-v1-abc \n'), 'sk-or-v1-abc');
    assert.equal(normalizeApiKey('\u00a0sk-abc\u00a0'), 'sk-abc');
});

test('API 金鑰：中間的字不動；空值回空字串', () => {
    assert.equal(normalizeApiKey('sk abc'), 'sk abc');
    assert.equal(normalizeApiKey(''), '');
    assert.equal(normalizeApiKey(undefined), '');
    assert.equal(normalizeApiKey(null), '');
});

test('金鑰被拒絕的提示：401、403 才有；請對方檢查是不是這個服務的金鑰、前後有沒有空格', () => {
    for (const status of [401, 403]) {
        const hint = authHint('https://api.openai.com', status);
        assert.match(hint, /金鑰/);
        assert.match(hint, /空格/);
    }
    for (const status of [200, 400, 404, 429, 500]) assert.equal(authHint('https://api.openai.com', status), '');
});

test('金鑰被拒絕的提示：OpenRouter 另外說明金鑰要 sk-or-v1- 開頭，其他服務不提', () => {
    assert.match(authHint('https://openrouter.ai/api', 401), /sk-or-v1-/);
    assert.match(authHint('https://OpenRouter.ai/api/', 401), /sk-or-v1-/);
    assert.doesNotMatch(authHint('https://api.groq.com/openai', 401), /sk-or-v1-/);
    assert.doesNotMatch(authHint('', 401), /sk-or-v1-/);
    assert.doesNotMatch(authHint(undefined, 401), /sk-or-v1-/);
});

test('錯誤訊息：401／403 在服務原話前面加白話提示，其他狀態維持原話', () => {
    const m = apiErrorMessage('https://openrouter.ai/api', 401, 'Missing Authentication header');
    assert.match(m, /^金鑰被拒絕了/);
    assert.match(m, /sk-or-v1-/);
    assert.match(m, /服務回覆：Missing Authentication header/);
    assert.equal(apiErrorMessage('https://api.openai.com', 429, 'Rate limit'), 'Rate limit');
    assert.equal(apiErrorMessage('https://api.openai.com', 500, 'API 錯誤: 500'), 'API 錯誤: 500');
});
