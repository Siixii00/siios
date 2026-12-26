// 語音通話的純邏輯：聲音 ID、念出來前的清理、偵測說完、給 AI 的內容、通話紀錄。

/** 貼 ID 或聲音頁面的網址都可以；找不到 32 碼就回空字串（＝用 Fish 預設聲音） */
export const extractVoiceId = input => String(input || '').match(/[0-9a-f]{32}/i)?.[0].toLowerCase() || '';

/** 念出來之前拿掉（動作）、*動作*、Markdown 符號和表情符號 */
export function speakable(text) {
    return String(text || '')
        .replace(/（[^（）]*）|\([^()]*\)|【[^【】]*】/g, '')
        .replace(/\*\*([^*]*)\*\*/g, '')
        .replace(/\*[^*]*\*/g, '')
        .replace(/[*_#`>]/g, '')
        .replace(/[\p{Extended_Pictographic}️‍]/gu, '')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * 每隔一小段丟一次音量（RMS）與時間：'none' 還沒講、'speaking' 在講、'done' 講完了。
 * 門檻會跟著環境噪音往上調；短短一聲（咳嗽、碰撞）不算。
 */
export function createSilenceDetector({ threshold = 0.015, silenceMs = 1200, minSpeechMs = 300 } = {}) {
    let start = null, last = null, floor = 0.004;
    return {
        push(rms, time) {
            if (rms >= Math.max(threshold, floor * 3)) {
                if (start === null) start = time;
                last = time;
                return 'speaking';
            }
            floor = floor * 0.95 + rms * 0.05;
            if (start === null) return 'none';
            if (time - last < silenceMs) return 'speaking';
            if (last - start >= minSpeechMs) return 'done';
            start = null;
            return 'none';
        }
    };
}

const RULES = `【現在是語音通話】
你們正在用電話講話，你的回覆會直接唸出來給對方聽。
用口語、短句回答，一次 1～3 句。
不要寫動作或表情描寫、不要用括號、星號、表情符號或 Markdown，只寫你嘴巴說出來的話。`;

/** history：最近的聊天（{role, content}）；turns：這通電話目前講過的話 */
export function buildCallMessages({ systemPrompt, history = [], turns = [] }) {
    return [
        { role: 'system', content: `${systemPrompt}\n\n${RULES}` },
        ...history.slice(-20),
        ...(turns.length ? turns : [{ role: 'user', content: '（電話接通了，你接起來說第一句。）' }])
    ];
}

export function formatDuration(seconds) {
    const m = Math.floor(seconds / 60), s = seconds % 60;
    return m ? `${m} 分 ${s} 秒` : `${s} 秒`;
}

/** 掛斷後留在聊天室的卡片；使用者一句都沒講就不留 */
export function callRecord({ charName, userName, turns, seconds }) {
    if (!turns.some(t => t.role === 'user')) return null;
    const text = turns.map(t => `${t.role === 'user' ? userName : charName}：${t.content}`).join('\n').slice(-4000);
    return { content: '語音通話', meta: { title: '語音通話', desc: formatDuration(seconds), text } };
}
