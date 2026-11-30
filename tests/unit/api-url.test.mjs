import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeApiBase } from '../../js/core/api-url.js';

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
