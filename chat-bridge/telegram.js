// Telegram 機器人。
import { createBridge, config, load, ids, answer, same, denied, ok, later, postJson } from './core.js';

const api = (cfg, method, body) => postJson(`https://api.telegram.org/bot${cfg.tg_token}/${method}`, body);

export default createBridge({
    platform: 'telegram',
    name: 'Telegram',
    fields: [['tg_token', 'Bot token（向 @BotFather 申請）', true]],
    help: (url, keys) => `<p>填好 token 按儲存就會自動接上。</p><p>配對碼：<b>${keys.code}</b>（用你自己的 Telegram 傳給機器人）</p>`,
    async onSave(env, url, form) {
        if (!form.get('tg_token')?.trim()) return;
        const r = await api(await config(env), 'setWebhook', { url: url.origin + '/webhook', secret_token: (await ids(env)).secret, allowed_updates: ['message'] });
        if (!r.ok) throw new Error('Telegram 不接受這個 token');
    },
    async webhook(req, env, ctx) {
        const cfg = await config(env);
        if (!cfg.tg_token || !same((await ids(env)).secret, req.headers.get('x-telegram-bot-api-secret-token') || '')) return denied();
        const m = (await req.json()).message;
        if (m?.text && m.chat?.type === 'private') {
            later(env, ctx, async () => {
                const reply = await answer(env, String(m.chat.id), m.text);
                if (reply) await api(cfg, 'sendMessage', { chat_id: m.chat.id, text: reply.slice(0, 4096) });
            });
        }
        return ok();
    },
    send: async (env, text) => api(await config(env), 'sendMessage', { chat_id: await load(env, 'owner'), text }),
});
