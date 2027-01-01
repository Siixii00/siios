// LINE 機器人。回覆免費；主動訊息每月有免費則數。
import { createBridge, config, load, answer, hmac, same, denied, ok, later, postJson } from './core.js';

const api = (cfg, path, body) => postJson('https://api.line.me/v2/bot/message/' + path, body, { Authorization: 'Bearer ' + cfg.line_token });
const message = text => [{ type: 'text', text: text.slice(0, 5000) }];

export default createBridge({
    platform: 'line',
    name: 'LINE',
    fields: [['line_secret', 'Channel secret', true], ['line_token', 'Channel access token', true]],
    help: (url, keys) => `<p>Webhook 網址：<code>${url.origin}/webhook</code></p><p>配對碼：<b>${keys.code}</b>（用你自己的 LINE 傳給機器人）</p>`,
    async webhook(req, env, ctx) {
        const cfg = await config(env), body = await req.text();
        const sign = cfg.line_secret ? btoa(String.fromCharCode(...(await hmac(cfg.line_secret, body)))) : '';
        if (!sign || !same(sign, req.headers.get('x-line-signature') || '')) return denied();
        for (const e of JSON.parse(body).events || []) {
            if (e.type !== 'message' || e.message?.type !== 'text' || e.source?.type !== 'user') continue;
            later(env, ctx, async () => {
                const reply = await answer(env, e.source.userId, e.message.text);
                if (reply) await api(cfg, 'reply', { replyToken: e.replyToken, messages: message(reply) });
            });
        }
        return ok();
    },
    send: async (env, text) => api(await config(env), 'push', { to: await load(env, 'owner'), messages: message(text) }),
});
