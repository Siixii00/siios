import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { modelPrompt } from '../../js/core/model-identity.js';

const src = f => readFileSync(fileURLToPath(new URL('../../' + f, import.meta.url)), 'utf8');

test('被問是什麼模型時照 API 設定裡選的回答，不能自己編', () => {
    const p = modelPrompt('gemini-2.5-flash');
    assert.ok(p.includes('「gemini-2.5-flash」'));
    assert.match(p, /不要自己編/);
});

test('API 設定沒有選模型時，說不知道', () => {
    for (const m of ['', undefined, '   ']) {
        const p = modelPrompt(m);
        assert.match(p, /不知道/);
        assert.ok(!p.includes('「'));
    }
});

test('聊天室與各 App 都帶這一句', () => {
    assert.match(src('js/api.js'), /modelPrompt\(settings\.model\)/);
    assert.match(src('js/core/app-context-builder.js'), /modelPrompt\(/);
});
