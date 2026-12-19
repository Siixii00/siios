import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAT_PRESETS, findChatPreset } from '../../js/core/chat-presets.js';
import { normalizeApiBase } from '../../js/core/api-url.js';

test('每個捷徑都有完整欄位、id 不重複', () => {
    assert.ok(CHAT_PRESETS.length >= 4);
    const ids = new Set();
    for (const p of CHAT_PRESETS) {
        for (const key of ['id', 'name', 'keyHint', 'note', 'link']) assert.ok(typeof p[key] === 'string' && p[key], `${p.id} 缺 ${key}`);
        assert.equal(typeof p.url, 'string', `${p.id} url 要是字串（要自己填網址的就留空字串）`);
        assert.equal(typeof p.model, 'string', `${p.id} model 要是字串（沒核對過的就留空字串）`);
        assert.match(p.link, /^https:\/\//);
        assert.ok(!ids.has(p.id), `重複的 id：${p.id}`);
        ids.add(p.id);
    }
});

test('填的網址只到主機那一段：SIIOS 會自己接 /v1/chat/completions，不能已經帶 /v1 或結尾斜線', () => {
    for (const p of CHAT_PRESETS.filter(x => x.url)) {
        assert.match(p.url, /^https:\/\//);
        assert.equal(normalizeApiBase(p.url), p.url, `${p.id} 的網址會被改寫，代表寫得不對`);
        assert.ok(!p.url.endsWith('/v1'));
    }
});

test('新手首選排第一個，而且網址與模型都填好', () => {
    const first = CHAT_PRESETS[0];
    assert.equal(first.id, 'hf-qwen4');
    assert.equal(first.url, 'https://apathy-exe-qwen4-35b-a3b.hf.space');
    assert.equal(first.model, 'qwen4-35b-a3b');
    assert.match(first.note, /個人 Space/, '要寫清楚這是別人的個人服務');
    assert.match(first.note, /金鑰也可能一併送過去/, '要提醒金鑰也會送到對方的伺服器，並建議用專門的金鑰');
});

test('要用自己轉接的服務不預填網址，並說明要先部署', () => {
    for (const id of ['gemini-relay', 'workers-ai-relay', 'nvidia-relay', 'ollama-relay']) {
        const p = findChatPreset(id);
        assert.equal(p.url, '');
        assert.match(p.note, /部署/);
        assert.match(p.link, /github\.com\/Siixii00\/siios\/blob\/main\/(gemini|workers-ai|nvidia|ollama)-relay\/README\.md$/);
    }
});

test('NVIDIA：說明瀏覽器不能直連、要部署轉接，並把官方網址寫在說明裡', () => {
    const p = findChatPreset('nvidia-relay');
    assert.equal(p.url, '');
    assert.match(p.note, /https:\/\/integrate\.api\.nvidia\.com/);
    assert.match(p.note, /build\.nvidia\.com/);
    assert.match(p.note, /轉接/);
    assert.match(p.keyHint, /nvapi-/);
});

test('findChatPreset：找不到回傳 null', () => {
    assert.equal(findChatPreset('groq').url, 'https://api.groq.com/openai');
    assert.equal(findChatPreset('groq').model, 'openai/gpt-oss-20b');
    assert.equal(findChatPreset('nope'), null);
    assert.equal(findChatPreset(''), null);
});
