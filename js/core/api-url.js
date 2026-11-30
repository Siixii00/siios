// API 網址只要「主機」那一段：程式會自己接上 /v1/chat/completions。
// 使用者常多打一個斜線，或貼成已經帶 /v1 的網址（官方文件的寫法），這兩種都會打到不存在的路徑（//v1/... 或 /v1/v1/...）。
export function normalizeApiBase(url) {
    return String(url ?? '').trim().replace(/\/+$/, '').replace(/\/v1$/i, '').replace(/\/+$/, '');
}
