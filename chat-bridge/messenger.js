// 臉書 Messenger 機器人。只能在對方上次傳訊後 24 小時內發訊息。
import { createBridge, config, load, answer, hmac, same, denied, ok, later, postJson } from './core.js';

const send = (cfg, to, text) => postJson('https://graph.facebook.com/me/messages', { recipient: { id: to }, messaging_type: 'RESPONSE', message: { text: text.slice(0, 2000) } }, { Authorization: 'Bearer ' + cfg.fb_token });

export default createBridge({
    platform: 'messenger',
    name: '臉書 Messenger',
    fields: [['fb_verify', 'Verify token（自己想一串字，臉書後台填一樣的）'], ['fb_secret', 'App secret', true], ['fb_token', '粉絲專頁 access token', true]],
    help: (url, keys) => `<p>Webhook 網址：<code>${url.origin}/webhook</code>（訂閱 messages）</p><p>配對碼：<b>${keys.code}</b>（用你自己的臉書傳給粉絲專頁）</p>`,
    async webhook(req, env, ctx, url) {
        const cfg = await config(env);
        if (req.method === 'GET') {
            const q = url.searchParams;
            return cfg.fb_verify && q.get('hub.verify_token') === cfg.fb_verify ? new Response(q.get('hub.challenge')) : new Response('forbidden', { status: 403 });
        }
        const body = await req.text();
        const sign = cfg.fb_secret ? 'sha256=' + [...(await hmac(cfg.fb_secret, body))].map(b => b.toString(16).padStart(2, '0')).join('') : '';
        if (!sign || !same(sign, req.headers.get('x-hub-signature-256') || '')) return denied();
        for (const m of (JSON.parse(body).entry || []).flatMap(e => e.messaging || [])) {
            if (!m.message?.text || m.message.is_echo) continue;
            later(env, ctx, async () => {
                const reply = await answer(env, m.sender.id, m.message.text);
                if (reply) await send(cfg, m.sender.id, reply);
            });
        }
        return ok();
    },
    send: async (env, text) => send(await config(env), await load(env, 'owner'), text),
});
