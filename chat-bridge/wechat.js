// 微信機器人（官方 ClawBot 通道）。要自己去收訊息，所以每分鐘排程一次。
// 協定：https://github.com/Tencent/openclaw-weixin/blob/main/docs/protocol.md
import qrcode from './qrcode.mjs';
import { createBridge, load, store, remove, answer, fail, html } from './core.js';

const ILINK = 'https://ilinkai.weixin.qq.com';
const INFO = { channel_version: '3.0.1/siios', bot_agent: 'SIIOS/0.1' };
const APP_HEADERS = { 'iLink-App-Id': 'bot', 'iLink-App-ClientVersion': String((3 << 16) | 1) };

// 只接受微信自己的主機，憑證不會被導到別的地方
function safeBase(value) {
    const u = new URL(value);
    if (u.protocol !== 'https:' || !(u.hostname.endsWith('.weixin.qq.com') || u.hostname.endsWith('.wechat.com'))) throw new Error('伺服器給了非微信的網址：' + u.origin);
    return u.origin;
}

async function ilink(base, path, { token, body, timeout = 15000 } = {}) {
    const headers = { ...APP_HEADERS };
    if (body) {
        headers['Content-Type'] = 'application/json';
        headers.AuthorizationType = 'ilink_bot_token';
        headers['X-WECHAT-UIN'] = btoa(String(crypto.getRandomValues(new Uint32Array(1))[0]));
        if (token) headers.Authorization = 'Bearer ' + token;
    }
    const res = await fetch(`${base}/ilink/bot/${path}`, { method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body), signal: AbortSignal.timeout(timeout) });
    const text = await res.text();
    if (!res.ok) throw Object.assign(new Error(`${path.split('?')[0]} HTTP ${res.status}`), { status: res.status });
    return JSON.parse(text);
}
// 524 是微信閘道沒有新訊息時的逾時
const idle = e => e.status === 524 || e.name === 'TimeoutError';

async function send(bot, to, context, text) {
    const r = await ilink(bot.base, 'sendmessage', { token: bot.token, body: { base_info: INFO, msg: { from_user_id: '', to_user_id: to, client_id: 'siios-' + crypto.randomUUID(), message_type: 2, message_state: 2, context_token: context, item_list: [{ type: 1, text_item: { text } }] } } });
    if (r.ret) throw new Error(`sendmessage ret=${r.ret} errcode=${r.errcode ?? ''}`);
}

// 一次排程收大約 40 秒
async function poll(env) {
    const bot = await load(env, 'wx_bot');
    if (!bot || Date.now() - ((await load(env, 'wx_lock')) || 0) < 120000) return;
    await store(env, 'wx_lock', Date.now());
    try {
        const state = (await load(env, 'wx_state')) || { offset: '' };
        const until = Date.now() + Number(env.POLL_MS ?? 40000);
        do {
            let r;
            try {
                r = await ilink(bot.base, 'getupdates', { token: bot.token, body: { get_updates_buf: state.offset, base_info: INFO }, timeout: 20000 });
            } catch (e) {
                if (idle(e)) continue;
                throw e;
            }
            if (r.ret || r.errcode) throw new Error(`getupdates ret=${r.ret} errcode=${r.errcode}`);
            if (r.get_updates_buf) state.offset = r.get_updates_buf;
            await store(env, 'wx_state', state); // 先存游標，避免同一則回兩次
            for (const m of r.msgs || []) {
                if (m.message_type !== 1) continue;
                const text = (m.item_list || []).map(i => i.text_item?.text || i.voice_item?.text || '').join('');
                if (!text) continue;
                state.last = { from: m.from_user_id, context: m.context_token, at: Date.now() };
                await store(env, 'wx_state', state);
                // 微信的機器人只跟掃碼的人私聊，不用配對碼
                await store(env, 'owner', m.from_user_id);
                const reply = await answer(env, m.from_user_id, text);
                if (reply) await send(bot, m.from_user_id, m.context_token, reply);
            }
        } while (Date.now() < until);
    } catch (e) {
        await fail(env, e);
    } finally {
        await remove(env, 'wx_lock');
    }
}

async function loginPage(env, q) {
    const r = await ilink(ILINK, 'get_bot_qrcode?bot_type=3', { body: { local_token_list: [] } });
    const qr = qrcode(0, 'M');
    qr.addData(r.qrcode_img_content);
    qr.make();
    await store(env, 'wx_login', { id: r.qrcode, base: ILINK });
    return html(`<h3>用微信掃這個碼</h3>${qr.createSvgTag(6, 12)}<p id="s">等待掃碼…</p>
<input id="c" placeholder="手機顯示數字時填這裡" inputmode="numeric">
<script>(async () => { for (;;) {
  const r = await fetch('/wechat/status?${q}&code=' + encodeURIComponent(document.getElementById('c').value)).then(r => r.json()).catch(() => ({ status: 'wait' }));
  document.getElementById('s').textContent = r.status === 'confirmed' ? '登入成功，回設定頁' : r.status;
  if (r.status === 'confirmed' || r.status === 'expired' || r.error) break;
  await new Promise(f => setTimeout(f, 1500));
} })();</script><p><a href="/?${q}">回設定頁</a></p>`);
}

async function loginStatus(env, url) {
    const login = await load(env, 'wx_login');
    if (!login) return Response.json({ status: '請重新整理頁面', error: true });
    const code = url.searchParams.get('code');
    let r;
    try {
        r = await ilink(login.base, `get_qrcode_status?qrcode=${encodeURIComponent(login.id)}${code ? '&verify_code=' + encodeURIComponent(code) : ''}`, { timeout: 35000 });
    } catch (e) {
        return Response.json({ status: idle(e) ? 'wait' : e.message });
    }
    if (r.status === 'confirmed') {
        await store(env, 'wx_bot', { token: r.bot_token, base: safeBase(r.baseurl || login.base) });
        await store(env, 'wx_state', { offset: '' });
        await remove(env, 'owner');
    } else if (r.status === 'scaned_but_redirect' && r.redirect_host) {
        await store(env, 'wx_login', { id: login.id, base: safeBase('https://' + r.redirect_host) });
    }
    return Response.json({ status: r.status });
}

export default createBridge({
    platform: 'wechat',
    name: '微信',
    fields: [],
    help: (url, keys, q) => `<p><a href="/wechat/login?${q}">掃碼登入微信</a>（不用填任何金鑰）</p>`,
    connected: env => load(env, 'wx_bot'),
    extra: (req, env, url, q) => (url.pathname === '/wechat/login' ? loginPage(env, q) : url.pathname === '/wechat/status' ? loginStatus(env, url) : null),
    async send(env, text) {
        const bot = await load(env, 'wx_bot'), last = (await load(env, 'wx_state'))?.last;
        if (!bot || !last) throw new Error('要先在微信傳一句話給機器人');
        await send(bot, last.from, last.context, `${text}（距你上次傳訊 ${((Date.now() - last.at) / 3600000).toFixed(2)} 小時）`);
    },
    scheduled: poll,
});
