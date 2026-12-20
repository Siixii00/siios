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

test('錯誤訊息：服務附上供應商的詳細原因（error.metadata）時，狀態碼、類型、供應商與原因都要顯示', () => {
    const m = apiErrorMessage('https://openrouter.ai/api', 502, 'Provider returned error', { error_type: 'provider_unavailable', provider_name: 'Venice', provider_code: 'upstream_down', raw: '{"error":"model overloaded"}' });
    assert.match(m, /^Provider returned error（/);
    for (const part of ['HTTP 502', 'provider_unavailable', '供應商：Venice', 'upstream_down', 'model overloaded']) assert.ok(m.includes(part), part + ' 不在：' + m);
});

test('錯誤訊息：raw 是物件時轉成文字；太長的原因截短', () => {
    assert.ok(apiErrorMessage('https://x.test', 429, 'Provider returned error', { raw: { error: { message: 'slow down' } } }).includes('slow down'));
    const long = apiErrorMessage('https://x.test', 502, 'Provider returned error', { raw: 'a'.repeat(1000) });
    assert.ok(long.length < 400, '長度 ' + long.length);
    assert.ok(long.includes('…'));
});

test('錯誤訊息：沒有 metadata、或 metadata 裡沒有可用欄位時，維持原本的訊息', () => {
    assert.equal(apiErrorMessage('https://x.test', 502, 'Provider returned error'), 'Provider returned error');
    assert.equal(apiErrorMessage('https://x.test', 502, 'Provider returned error', {}), 'Provider returned error');
    assert.equal(apiErrorMessage('https://x.test', 502, 'Provider returned error', null), 'Provider returned error');
});

test('錯誤訊息：401 又附 metadata 時，白話提示在最前面，詳細原因跟在服務原話後面', () => {
    const m = apiErrorMessage('https://openrouter.ai/api', 401, 'No auth', { error_type: 'authentication_error' });
    assert.match(m, /^金鑰被拒絕了/);
    assert.ok(m.includes('服務回覆：No auth（HTTP 401，authentication_error）'), m);
});
