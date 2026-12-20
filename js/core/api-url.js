// API 網址只要「主機」那一段：程式會自己接上 /v1/chat/completions。
// 使用者常多打一個斜線，或貼成已經帶 /v1 的網址（官方文件的寫法），這兩種都會打到不存在的路徑（//v1/... 或 /v1/v1/...）。
export function normalizeApiBase(url) {
    return String(url ?? '').trim().replace(/\/+$/, '').replace(/\/v1$/i, '').replace(/\/+$/, '');
}

// API 金鑰前後不能有空白：從手機貼上常帶一個空格或換行，金鑰前面多一個空格時，OpenRouter 會回「Missing Authentication header」，看起來像沒填。
export function normalizeApiKey(key) {
    return String(key ?? '').trim();
}

// 服務回 401／403（金鑰被拒絕）時，接在錯誤訊息後面的白話提示；其他狀態回空字串。OpenRouter 的金鑰有固定開頭，順便說明。
export function authHint(apiUrl, status) {
    if (status !== 401 && status !== 403) return '';
    const openRouter = /(^|\/\/|\.)openrouter\.ai(\/|$)/i.test(String(apiUrl ?? '').trim());
    return '金鑰被拒絕了：請確認金鑰是這個服務的，前後沒有空格' + (openRouter ? '（OpenRouter 的金鑰以 sk-or-v1- 開頭）' : '') + '。';
}

// 錯誤訊息：服務回 401／403 時，白話提示放前面、服務原話放括號裡；其他狀態維持服務原話
export function apiErrorMessage(apiUrl, status, message) {
    const hint = authHint(apiUrl, status);
    return hint ? `${hint}（服務回覆：${message}）` : message;
}
