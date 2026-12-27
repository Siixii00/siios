// 防止重複：聊天室回覆送給模型的 frequency_penalty／presence_penalty，0＝不送。
// Discord 機器人（scripts/discord-bot-worker.js）是單一檔案，有自己的一份，預設值要一致。
export const DEFAULT_FREQUENCY_PENALTY = 0.3; // 照出現次數累加，調太高連中文的「的、了」都會被壓掉
export const DEFAULT_PRESENCE_PENALTY = 0.5;

export function penaltyParams(settings = {}) {
    const params = {
        frequency_penalty: Number(settings.frequency_penalty ?? DEFAULT_FREQUENCY_PENALTY),
        presence_penalty: Number(settings.presence_penalty ?? DEFAULT_PRESENCE_PENALTY)
    };
    for (const key of Object.keys(params)) if (!params[key]) delete params[key];
    return params;
}

const rejected = new Set(); // 不收 penalty 的「網址＋模型」，這次開著 App 期間不再帶（少花一次請求）

// 送出聊天請求。有些服務或模型不收 penalty（回 400／422）：拿掉重送，不讓對話失敗。
export async function postChat(url, headers, body) {
    const send = b => fetch(url, { method: 'POST', headers, body: JSON.stringify(b) });
    const { frequency_penalty, presence_penalty, ...plain } = body;
    if (frequency_penalty === undefined && presence_penalty === undefined) return send(body);
    const key = url + ' ' + body.model;
    if (rejected.has(key)) return send(plain);
    const response = await send(body);
    if (response.status !== 400 && response.status !== 422) return response;
    const retry = await send(plain);
    if (retry.ok) rejected.add(key);
    return retry;
}
