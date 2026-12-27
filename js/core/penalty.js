// 防止重複：聊天室回覆送給模型的 frequency_penalty／presence_penalty，0＝不送。
// Discord 機器人（scripts/discord-bot-worker.js）是單一檔案，有自己的一份，預設值要一致。
export const DEFAULT_FREQUENCY_PENALTY = 0.1; // 照出現次數累加，調太高長回覆裡的標點和「的、了」都會被壓掉
export const DEFAULT_PRESENCE_PENALTY = 0.5;

// 讀出設定時整理：存成 null＝沒調過；0.3 是舊預設（v418 按過一次「儲存」就會寫進去），沒有新版記號時當成沒調過
export function cleanStoredPenalties(settings) {
    if (settings.frequency_penalty === 0.3 && !settings.penalty_default_v2) delete settings.frequency_penalty;
    for (const key of ['frequency_penalty', 'presence_penalty']) if (settings[key] === null) delete settings[key];
    return settings;
}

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
