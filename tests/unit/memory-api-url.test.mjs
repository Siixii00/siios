import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeFakeDb, loadMemorySystem } from './_memory-harness.mjs';

// 記憶消化 API 的網址跟聊天 API 一樣：只要「主機」那一段，程式自己接 /v1/chat/completions。
// 貼成官方文件的寫法（帶 /v1）或多打斜線，以前會打到 /v1/v1/... 或 //v1/... 然後 404（記憶永遠消化不了）。
async function load() {
    globalThis.__fakeMemoryDb = makeFakeDb();
    return loadMemorySystem();
}

test('memorySettingsFrom：記憶 API 網址去掉空白、結尾斜線與 /v1，消化與分類兩處都一樣', async () => {
    const { memorySettingsFrom } = await load();
    for (const raw of ['https://api.openai.com/v1', 'https://api.openai.com/v1/', ' https://api.openai.com/ ', 'https://api.openai.com//']) {
        const s = memorySettingsFrom({ memory_api_url: raw, memory_api_key: 'k', api_url: 'https://main.example' });
        assert.equal(s.digest.api_url, 'https://api.openai.com', raw);
        assert.equal(s.classifier.api_url, 'https://api.openai.com', raw);
        assert.equal(s.digest.dedicated, true, raw);
    }
});

test('memorySettingsFrom：沒填專用網址（或只有空白）就用聊天 API，且不算專用', async () => {
    const { memorySettingsFrom } = await load();
    for (const raw of [undefined, '', '   ']) {
        const s = memorySettingsFrom({ memory_api_url: raw, memory_api_key: 'k', api_url: 'https://main.example/v1' });
        assert.equal(s.digest.api_url, 'https://main.example', String(raw));
        assert.equal(s.classifier.api_url, 'https://main.example', String(raw));
        assert.equal(s.digest.dedicated, false, String(raw));
    }
});

test('記憶消化：網址填成帶 /v1 的寫法，實際請求打到 /v1/chat/completions（不是 /v1/v1/...）', async () => {
    const db = makeFakeDb();
    globalThis.__fakeMemoryDb = db;
    const { MemorySystem, memorySettingsFrom } = await loadMemorySystem();
    const ms = new MemorySystem({ ...memorySettingsFrom({ memory_api_url: 'https://api.test/v1/', memory_api_key: 'k', memory_model: 'cheap' }), embedding: null });
    await db.MemoryDB.create({ character_id: 'c1', source_app: 'farm', content: '農場的一件事', importance: 0.3, timestamp: 1 });
    const urls = [];
    const real = globalThis.fetch;
    globalThis.fetch = async (url) => {
        urls.push(url);
        return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '[]' } }] }) };
    };
    try { await ms.digestPending(); } finally { globalThis.fetch = real; }
    assert.equal(urls.length, 1);
    assert.equal(urls[0], 'https://api.test/v1/chat/completions');
});
