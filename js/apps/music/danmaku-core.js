// 音樂 App 彈幕的文字處理（純函式，沒有 DOM，可以單獨測試）

// 沒選角色、或角色的話還沒生成／生成失敗時用的通用句子
export const GENERIC_COMMENTS = ['這首歌不錯呢！', '旋律很棒', '節奏感很好', '喜歡這種風格', '讓人放鬆'];

const MAX_LINES = 5;
const MAX_LEN = 30;

// 把 AI 回的幾行話整理成彈幕：去掉編號與引號，丟掉空行與太長的，最多 5 句
export function parseComments(text) {
    if (typeof text !== 'string') return [];
    return text.split(/\r?\n/)
        .map(line => line.replace(/^\s*(?:[-*•]|\d+[.)、:：])\s*/, '').replace(/^["「『]+|["」』]+$/g, '').trim())
        .filter(line => line && line.length <= MAX_LEN)
        .slice(0, MAX_LINES);
}
