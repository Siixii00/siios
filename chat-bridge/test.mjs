// node --test test.mjs　　假的 D1 和假的平台伺服器，不碰任何真服務
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import line from './line.js';
import messenger from './messenger.js';
import telegram from './telegram.js';
import kakao from './kakao.js';
import wechat from './wechat.js';

function makeEnv() {
    const kv = new Map(), log = [];
    const DB = { prepare: sql => { let a = []; const st = {
        bind: (...x) => ((a = x), st),
        run: async () => {
            if (sql.startsWith('INSERT INTO kv')) kv.set(a[0], a[1]);
            else if (sql.startsWith('DELETE FROM kv')) kv.delete(a[0]);
            else if (sql.startsWith('INSERT INTO log')) log.push({ id: a[0], at: a[1], user: a[2], reply: a[3] });
            else if (sql.startsWith('DELETE FROM log')) log.length = 0;
        },
        first: async () => (kv.has(a[0]) ? { v: kv.get(a[0]) } : null),
        all: async () => ({ results: sql.includes('at > ?') ? log.filter(r => r.at > a[0]) : [...log].reverse().slice(0, a[0]) }),
    }; return st; } };
    return { DB, ACCESS_KEY: 'k', POLL_MS: 0, kv, log };
}

const calls = [];
let ilinkMsgs = [];
globalThis.fetch = async (url, opt = {}) => {
    const u = String(url);
    calls.push({ url: u, body: opt.body ? JSON.parse(opt.body) : null, auth: opt.headers?.Authorization });
    if (u.endsWith('/models')) return new Response(JSON.stringify({ data: [{ id: 'm-b' }, { id: 'm-a' }] }));
    const json = o => new Response(JSON.stringify(o));
    if (u.includes('/chat/completions')) return json({ choices: [{ message: { content: '角色回覆' } }] });
    if (u.includes('getupdates')) { const msgs = ilinkMsgs; ilinkMsgs = []; return msgs.length ? json({ ret: 0, get_updates_buf: 'c1', msgs }) : new Response('', { status: 524 }); }
    if (u.includes('get_bot_qrcode')) return json({ qrcode: 'q1', qrcode_img_content: 'https://example.invalid/qr' });
    if (u.includes('get_qrcode_status')) return json({ status: 'confirmed', bot_token: 'tok', baseurl: 'https://ilinkai.wechat.com' });
    return json({ ret: 0, ok: true });
};
const sentTo = part => calls.filter(c => c.url.includes(part));

async function call(w, env, path, init) {
    const waits = [];
    const res = await w.fetch(new Request('https://w.test' + path, init), env, { waitUntil: p => waits.push(p) });
    const text = await res.text();
    await Promise.all(waits);
    return { status: res.status, text, headers: res.headers };
}
const post = (w, env, path, body, headers = {}) => call(w, env, path, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
const auth = { authorization: 'Bearer k' };
const BUNDLE = {
    character: { id: 'c1', name: '小依', personality: '溫柔黏人', scenario: '住在一起' },
    user: { name: '阿星', personality: '夜貓子' },
    entries: [
        { name: '常駐', content: '世界是海上城市', priority: 'front' },
        { name: '貓', content: '家裡的貓叫麻糬', keys: ['貓'], priority: 'middle' },
        { name: '禁詞', content: '寶子', forbidden: true, priority: 'front' },
    ],
    memories: [{ content: '上週一起看了海', importance: 0.9 }],
};

async function setup(w, fields = {}) {
    calls.length = 0;
    const env = makeEnv();
    await post(w, env, '/save?key=k', new URLSearchParams({ api_url: 'https://ai.test/v1/', api_key: 'sk-secret', model: 'm', ...fields }).toString());
    await post(w, env, '/sync/bundle', BUNDLE, auth);
    return env;
}
const pairCode = async (w, env) => (await call(w, env, '/?key=k')).text.match(/配對碼：<b>(\d{6})<\/b>/)[1];
const LINE = { line_secret: 'ls', line_token: 'line-token' };
const lineSay = (env, text, { user = 'U1', secret = 'ls', type = 'user' } = {}) => {
    const body = JSON.stringify({ events: [{ type: 'message', replyToken: 'rt', source: { type, userId: user }, message: { type: 'text', text } }] });
    return post(line, env, '/webhook', body, { 'x-line-signature': createHmac('sha256', secret).update(body).digest('base64') });
};

test('設定頁和同步都要密碼；已存的金鑰不回顯', async () => {
    const env = await setup(line, LINE);
    assert.equal((await call(line, env, '/')).status, 401);
    assert.equal((await post(line, env, '/sync/bundle', BUNDLE)).status, 401);
    assert.equal((await call(line, env, '/sync/export')).status, 401);
    const page = (await call(line, env, '/?key=k')).text;
    assert.ok(!page.includes('sk-secret') && !page.includes('line-token'));
    assert.ok(page.includes('已設定') && page.includes('小依'));
    const pre = await call(line, env, '/sync/bundle', { method: 'OPTIONS' });
    assert.match(pre.headers.get('access-control-allow-headers'), /Authorization/i);
});

test('LINE：陌生人不花額度；配對後帶角色卡、面具、世界書、記憶回覆', async () => {
    const env = await setup(line, LINE);
    assert.equal((await lineSay(env, 'hi', { secret: 'wrong' })).status, 401);
    await lineSay(env, '嗨');
    assert.equal(calls.length, 0);
    await lineSay(env, await pairCode(line, env));
    assert.match(sentTo('/message/reply')[0].body.messages[0].text, /配對成功/);
    await lineSay(env, '在嗎');
    const ai = sentTo('/chat/completions')[0];
    assert.equal(ai.url, 'https://ai.test/v1/chat/completions');
    const system = ai.body.messages[0].content;
    for (const part of ['小依', '溫柔黏人', '住在一起', '阿星', '夜貓子', '世界是海上城市', '寶子', '上週一起看了海']) assert.ok(system.includes(part), part);
    assert.ok(!system.includes('麻糬'), '沒提到關鍵字就不帶');
    assert.equal(ai.body.messages.at(-1).content, '在嗎');
    await lineSay(env, '貓呢');
    const second = sentTo('/chat/completions')[1].body.messages;
    assert.ok(second[0].content.includes('麻糬'));
    assert.deepEqual(second.slice(1, 3), [{ role: 'user', content: '在嗎' }, { role: 'assistant', content: '角色回覆' }]);
    await lineSay(env, '群組訊息', { type: 'group' });
    await lineSay(env, '別人', { user: 'U2' });
    assert.equal(sentTo('/chat/completions').length, 2);
});

test('聊過的內容可以拉回 SIIOS；主動訊息也算在內', async () => {
    const env = await setup(line, LINE);
    await lineSay(env, await pairCode(line, env));
    await lineSay(env, '在嗎');
    const r = JSON.parse((await call(line, env, '/sync/export?since=0', { headers: auth })).text);
    assert.equal(r.platform, 'line');
    assert.equal(r.characterId, 'c1');
    assert.deepEqual([r.items[0].user, r.items[0].reply], ['在嗎', '角色回覆']);
    const after = JSON.parse((await call(line, env, '/sync/export?since=' + r.items[0].at, { headers: auth })).text);
    assert.equal(after.items.length, 0);
    await call(line, env, '/send?key=k');
    assert.equal(sentTo('/message/push')[0].body.to, 'U1');
});

test('臉書：驗證網址、簽章、回覆', async () => {
    const env = await setup(messenger, { fb_secret: 'fs', fb_token: 'ft', fb_verify: 'fv' });
    assert.equal((await call(messenger, env, '/webhook?hub.mode=subscribe&hub.verify_token=fv&hub.challenge=123')).text, '123');
    assert.equal((await call(messenger, env, '/webhook?hub.verify_token=no&hub.challenge=123')).status, 403);
    const say = (text, secret = 'fs') => {
        const body = JSON.stringify({ entry: [{ messaging: [{ sender: { id: 'F1' }, message: { text } }] }] });
        return post(messenger, env, '/webhook', body, { 'x-hub-signature-256': 'sha256=' + createHmac('sha256', secret).update(body).digest('hex') });
    };
    assert.equal((await say('hi', 'wrong')).status, 401);
    await say(await pairCode(messenger, env));
    await say('在嗎');
    const sent = sentTo('/me/messages').at(-1).body;
    assert.deepEqual([sent.recipient.id, sent.message.text], ['F1', '角色回覆']);
});

test('Telegram：儲存時註冊 webhook、驗證密鑰、回覆', async () => {
    const env = await setup(telegram, { tg_token: 'tt' });
    const hook = sentTo('setWebhook')[0].body;
    assert.equal(hook.url, 'https://w.test/webhook');
    const say = (text, secret = hook.secret_token) => post(telegram, env, '/webhook', { message: { chat: { id: 7, type: 'private' }, text } }, { 'x-telegram-bot-api-secret-token': secret });
    assert.equal((await say('hi', 'wrong')).status, 401);
    await say(await pairCode(telegram, env));
    await say('在嗎');
    assert.equal(sentTo('/sendMessage').at(-1).body.text, '角色回覆');
});

test('KakaoTalk：先回稍後回覆，再打 callback；網址要帶密鑰', async () => {
    const env = await setup(kakao);
    const path = (await call(kakao, env, '/?key=k')).text.match(/\/webhook\/[a-f0-9]+/)[0];
    const req = text => ({ userRequest: { utterance: text, user: { id: 'K1' }, callbackUrl: 'https://bot-api.kakao.com/cb/1' } });
    assert.equal((await post(kakao, env, '/webhook/bad', req('hi'))).status, 401);
    await post(kakao, env, path, req(await pairCode(kakao, env)));
    calls.length = 0;
    const first = await post(kakao, env, path, req('在嗎'));
    assert.deepEqual(JSON.parse(first.text), { version: '2.0', useCallback: true });
    assert.equal(sentTo('bot-api.kakao.com')[0].body.template.outputs[0].simpleText.text, '角色回覆');
});

test('微信：掃碼登入後排程收訊回覆', async () => {
    const env = await setup(wechat);
    assert.match((await call(wechat, env, '/wechat/login?key=k')).text, /<svg/);
    assert.match((await call(wechat, env, '/wechat/status?key=k')).text, /confirmed/);
    ilinkMsgs = [{ message_type: 1, from_user_id: 'W1', context_token: 'ctx', item_list: [{ type: 1, text_item: { text: '在嗎' } }] }];
    let p;
    wechat.scheduled({}, env, { waitUntil: x => (p = x) });
    await p;
    const out = sentTo('sendmessage').at(-1);
    assert.equal(out.url, 'https://ilinkai.wechat.com/ilink/bot/sendmessage');
    assert.equal(out.body.msg.item_list[0].text_item.text, '角色回覆');
    assert.equal(JSON.parse(env.kv.get('wx_state')).offset, 'c1');
    assert.equal(env.kv.has('wx_lock'), false);
    assert.equal(env.kv.has('err'), false);
    await call(wechat, env, '/send?key=k');
    assert.match(sentTo('sendmessage').at(-1).body.msg.item_list[0].text_item.text, /主動測試/);
});

test('設定頁可以拉取模型清單：用剛打的或已存的金鑰，已存金鑰不送到別的網址', async () => {
    const env = await setup(line, LINE);
    assert.match((await call(line, env, '/?key=k')).text, /拉取模型/);
    const models = async body => JSON.parse((await post(line, env, '/models?key=k', body)).text);
    calls.length = 0;
    assert.deepEqual(await models({ api_url: 'https://new.test', api_key: 'sk-new' }), { success: true, models: ['m-a', 'm-b'] });
    assert.deepEqual([calls[0].url, calls[0].auth], ['https://new.test/v1/models', 'Bearer sk-new']);
    await models({ api_url: 'https://ai.test/v1/', api_key: '' });
    assert.equal(calls.at(-1).auth, 'Bearer sk-secret');
    calls.length = 0;
    assert.equal((await models({ api_url: 'https://evil.test', api_key: '' })).success, false);
    assert.equal(calls.length, 0);
    assert.equal((await post(line, env, '/models', { api_url: 'https://ai.test/v1/' })).status, 401);
});
