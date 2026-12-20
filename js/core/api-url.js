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

// OpenRouter 這類轉接服務出錯時，真正的原因放在 error.metadata（供應商名稱、錯誤類型、供應商說的原話）；
// 只讀 error.message 會變成一句「Provider returned error」，看不出是忙線、限流還是請求被拒絕。
function providerDetail(status, metadata) {
    if (!metadata || typeof metadata !== 'object') return '';
    let raw = metadata.raw;
    if (raw && typeof raw === 'object') raw = JSON.stringify(raw);
    raw = String(raw ?? '').trim();
    if (raw.length > 200) raw = raw.slice(0, 200) + '…';
    const fields = [
        metadata.error_type,
        metadata.provider_name && `供應商：${metadata.provider_name}`,
        metadata.provider_code && `代碼：${metadata.provider_code}`,
        raw && `原因：${raw}`
    ].filter(Boolean);
    return fields.length ? ['HTTP ' + status, ...fields].join('，') : '';
}

// 錯誤訊息：有供應商詳細原因（metadata）就接在服務原話後面；服務回 401／403 時，白話提示放最前面、其餘放括號裡；其他狀態維持服務原話
export function apiErrorMessage(apiUrl, status, message, metadata) {
    const detail = providerDetail(status, metadata);
    const text = detail ? `${message}（${detail}）` : message;
    const hint = authHint(apiUrl, status);
    return hint ? `${hint}（服務回覆：${text}）` : text;
}
