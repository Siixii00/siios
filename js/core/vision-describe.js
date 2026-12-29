// 看圖：把一張圖變成一句文字敘述，讓只讀文字的 AI 也「知道」圖畫了什麼。
// 三種情況：有設定「輔助看圖 API」（可以選便宜的視覺模型）就用它；沒有，但聊天用的模型支援圖片輸入（設定裡的「圖片理解」開著）就用聊天 API；
// 都沒有就做不到，請使用者自己寫敘述。只有按了「幫我產生」才會呼叫，不會自動花錢；結果存成文字，之後角色只讀文字。
// 純函式的部分不碰瀏覽器，可以在 Node 裡測試；碰設定與聊天 API 的兩個函式用到才載入。
import { normalizeApiBase } from './api-url.js';
import { replyText } from './api-response.js';

export class NoVisionError extends Error {
    constructor() {
        super('你的 AI 看不到圖片：請自己寫一句敘述，或到「設定 → API 設定」接一個輔助看圖 API');
        this.code = 'no_vision';
    }
}

// 設定（SettingsDB 的全部鍵）→ 'aux'（輔助看圖 API）、'main'（聊天 API 看得到圖）、'none'（看不到）
export function visionMode(s = {}) {
    if (s.vision_api_url && s.vision_api_key && s.vision_api_model) return 'aux';
    if (s.vision_enabled && s.api_url && s.api_key) return 'main';
    return 'none';
}

export const describeMessages = src => [
    { role: 'system', content: '你替只讀得懂文字的人描述圖片。用繁體中文一句話（40 字內）說出畫面的主體、顏色與風格，直接說內容，不要加引號或前言。' },
    { role: 'user', content: [{ type: 'text', text: '請描述這張圖。' }, { type: 'image_url', image_url: { url: src } }] }
];

export const parseDescription = (text, max = 60) =>
    String(text ?? '').replace(/\s+/g, ' ').replace(/^["「『\s]+|["」』\s]+$/g, '').slice(0, max);

// 呼叫輔助看圖 API（OpenAI 相容）。cfg 是設定；fetchImpl 方便測試時換掉
export async function callVisionApi(cfg, messages, fetchImpl = fetch) {
    const res = await fetchImpl(`${normalizeApiBase(cfg.vision_api_url)}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.vision_api_key}` },
        body: JSON.stringify({ model: cfg.vision_api_model, messages, temperature: 0.3, max_tokens: 150, stream: false }),
        signal: AbortSignal.timeout?.(40000)
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error?.message || `看圖 API 錯誤：${res.status}`);
    const c = replyText(await res.json());
    const text = Array.isArray(c) ? c.map(p => p?.text || '').join('') : c;
    if (!String(text || '').trim()) throw new Error('看圖 API 沒有回傳內容');
    return text;
}

export async function getVisionMode() {
    const { default: APIClient } = await import('../api.js');
    return visionMode(await APIClient.getSettings());
}

// src 是圖片的 data URL（或 AI 服務抓得到的網址）。回傳一句敘述；看不到圖時丟 NoVisionError
export async function describeImage(src) {
    const { default: APIClient } = await import('../api.js');
    const s = await APIClient.getSettings(), mode = visionMode(s);
    if (mode === 'none') throw new NoVisionError();
    const messages = describeMessages(src);
    const text = mode === 'aux' ? await callVisionApi(s, messages) : await APIClient.complete(messages, { maxTokens: 150, temperature: 0.3 });
    const out = parseDescription(text);
    if (!out) throw new Error('AI 沒有寫出敘述，再試一次看看');
    return out;
}
