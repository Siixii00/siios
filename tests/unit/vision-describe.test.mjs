import test from 'node:test';
import assert from 'node:assert/strict';
import { visionMode, describeMessages, parseDescription, callVisionApi, NoVisionError } from '../../js/core/vision-describe.js';

const AUX = { vision_api_url: 'https://v.example.com/v1/', vision_api_key: 'k', vision_api_model: 'tiny-vl' };
const MAIN = { vision_enabled: true, api_url: 'https://a.example.com', api_key: 'k' };

test('visionMode：有輔助看圖 API 用輔助；沒有但聊天模型看得到圖用聊天；都沒有是看不到', () => {
    assert.equal(visionMode({ ...AUX, ...MAIN }), 'aux', '兩個都有，優先用輔助的（便宜）');
    assert.equal(visionMode(MAIN), 'main');
    assert.equal(visionMode(AUX), 'aux');
    assert.equal(visionMode({}), 'none');
    assert.equal(visionMode(), 'none');
    assert.equal(visionMode({ vision_enabled: true }), 'none', '開了圖片理解但沒填聊天 API，也看不到');
    assert.equal(visionMode({ vision_api_url: 'https://v.example.com', vision_api_key: 'k' }), 'none', '輔助看圖 API 少了模型名稱就不算');
    assert.equal(visionMode({ api_url: 'https://a.example.com', api_key: 'k' }), 'none', '沒開「模型支援圖片輸入」就當看不到');
});

test('describeMessages：要求一句繁體中文，圖用 image_url 送出', () => {
    const [sys, user] = describeMessages('data:image/png;base64,AAAA');
    assert.match(sys.content, /繁體中文/);
    assert.equal(user.content.find(p => p.type === 'image_url').image_url.url, 'data:image/png;base64,AAAA');
});

test('parseDescription：去掉引號與換行、夾在上限內', () => {
    assert.equal(parseDescription('「戴著貓耳的月亮，\n粉色背景」'), '戴著貓耳的月亮， 粉色背景');
    assert.equal(parseDescription('"a moon"'), 'a moon');
    assert.equal(parseDescription('字'.repeat(100)).length, 60);
    assert.equal(parseDescription(null), '');
});

test('callVisionApi：網址補上 /v1/chat/completions（多的斜線與 /v1 先去掉），帶金鑰與模型，回傳文字', async () => {
    let seen;
    const fetchImpl = async (url, init) => { seen = { url, init, body: JSON.parse(init.body) }; return new Response(JSON.stringify({ choices: [{ message: { content: '一隻小熊' } }] }), { status: 200 }); };
    const text = await callVisionApi(AUX, describeMessages('data:image/png;base64,AAAA'), fetchImpl);
    assert.equal(text, '一隻小熊');
    assert.equal(seen.url, 'https://v.example.com/v1/chat/completions');
    assert.equal(seen.init.headers.Authorization, 'Bearer k');
    assert.equal(seen.body.model, 'tiny-vl');
    assert.equal(seen.body.stream, false);
    assert.ok(seen.body.max_tokens <= 200, '敘述只要一句，不要讓它寫很長');
});

test('callVisionApi：內容是分段陣列也讀得出來；空內容、錯誤回應都丟出看得懂的錯', async () => {
    const reply = (status, body) => async () => new Response(JSON.stringify(body), { status });
    assert.equal(await callVisionApi(AUX, [], reply(200, { choices: [{ message: { content: [{ type: 'text', text: '月' }, { type: 'text', text: '亮' }] } }] })), '月亮');
    await assert.rejects(callVisionApi(AUX, [], reply(200, { choices: [{ message: { content: '  ' } }] })), /沒有回傳內容/);
    await assert.rejects(callVisionApi(AUX, [], reply(401, { error: { message: 'bad key' } })), /bad key/);
    await assert.rejects(callVisionApi(AUX, [], reply(500, {})), /500/);
});

test('NoVisionError 的訊息教使用者怎麼辦（自己寫，或接輔助看圖 API）', () => {
    const e = new NoVisionError();
    assert.equal(e.code, 'no_vision');
    assert.match(e.message, /自己寫/);
    assert.match(e.message, /輔助看圖 API/);
});
