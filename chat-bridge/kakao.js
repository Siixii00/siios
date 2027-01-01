// KakaoTalk 頻道聊天機器人。只能你先傳、角色才回（主動訊息要付費且需事業者認證）。
import { createBridge, ids, answer, same, denied, later, postJson } from './core.js';

const text = t => ({ version: '2.0', template: { outputs: [{ simpleText: { text: t.slice(0, 1000) } }] } });

export default createBridge({
    platform: 'kakao',
    name: 'KakaoTalk',
    fields: [],
    help: (url, keys) => `<p>Skill 網址：<code>${url.origin}/webhook/${keys.secret}</code><br>接 AI 的區塊要打開 Callback。</p><p>配對碼：<b>${keys.code}</b>（在頻道聊天室傳給機器人）</p>`,
    async webhook(req, env, ctx, url) {
        if (!same('/webhook/' + (await ids(env)).secret, url.pathname)) return denied();
        const r = (await req.json()).userRequest || {};
        const callback = r.callbackUrl ? new URL(r.callbackUrl) : null;
        // 沒開 Callback 時只有 5 秒，AI 通常來不及
        if (!callback || callback.protocol !== 'https:' || !callback.hostname.endsWith('.kakao.com')) return Response.json(text('（請在 Kakao 後台把這個區塊的 Callback 打開）'));
        later(env, ctx, async () => {
            const reply = await answer(env, r.user?.id, r.utterance || '');
            await postJson(callback.href, text(reply || '（尚未配對）'));
        });
        return Response.json({ version: '2.0', useCallback: true });
    },
});
