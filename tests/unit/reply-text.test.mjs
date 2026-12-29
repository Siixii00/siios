import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { replyText } from '../../js/core/api-response.js';

const JS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../js');

test('replyText：取正文並拿掉思考過程', () => {
    assert.equal(replyText({ choices: [{ message: { content: '<thinking>想一下</thinking>晚安' } }] }), '晚安');
    assert.equal(replyText({ choices: [{ message: { content: [{ type: 'text', text: '<!-- ECoT -->晚安' }] } }] }), '晚安');
    assert.equal(replyText({ choices: [] }), '');
    assert.equal(replyText(null), '');
});

// 直接讀 message.content 就會把思考過程原樣顯示出來（LOFTER 出過事）：一律用 replyText／contentOf
test('沒有任何功能直接讀模型回覆的原文', () => {
    const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
    const raw = /choices\??\.?\[0\]\??\.(message|delta)\??\.content/;
    const found = walk(JS).filter(f => f.endsWith('.js') && !f.endsWith('api-response.js'))
        .flatMap(f => fs.readFileSync(f, 'utf8').split('\n').map((line, i) => (raw.test(line) ? `${path.relative(JS, f)}:${i + 1}` : '')).filter(Boolean));
    assert.deepEqual(found, []);
});
