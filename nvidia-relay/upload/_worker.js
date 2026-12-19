// SIIOS 的 NVIDIA 轉接。NVIDIA（integrate.api.nvidia.com）只允許自家網站（build.nvidia.com）從瀏覽器呼叫，
// SIIOS 直接連會被瀏覽器擋掉；這個轉接放在中間，把 SIIOS 的請求原封不動轉給 NVIDIA（路徑本來就一樣：/v1/chat/completions、/v1/models）。
// 另外 NVIDIA 的錯誤有好幾種格式（{status,title,detail}、純文字…），SIIOS 只讀 error.message，
// 看不到原因、只剩「API 錯誤: 400」；轉接把它們統一換成 error.message，畫面上才看得到 NVIDIA 說的原因。
// 只轉兩個路徑、只讓指定的網頁用；不記錄、不保存任何對話內容或金鑰。
// 整個轉接就是這一個檔案：直接上傳就能用，不需要設定任何東西。
const UPSTREAM = 'https://integrate.api.nvidia.com';
const ROUTES = {
    '/v1/chat/completions': 'POST',
    '/v1/models': 'GET'
};
// 允許使用的網頁（SIIOS 的網址）。用自己的網址時改這一行，或在後台加環境變數 ALLOWED_ORIGINS（多個用逗號分隔）。
const DEFAULT_ORIGINS = 'https://siixii00.github.io';

// detail 可能是字串，也可能是驗證錯誤的陣列（[{ loc: [...], msg: '...' }]）
function describeDetail(detail) {
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) {
        const parts = detail.map(d => (d && typeof d === 'object' ? [Array.isArray(d.loc) ? d.loc.join('.') : '', d.msg || d.message || ''].filter(Boolean).join('：') : String(d))).filter(Boolean);
        return parts.join('；');
    }
    return '';
}

// 已經是 { error: { message } } 就原樣；{ status, title, detail }、{ detail }、{ message }、純文字都換成 { error: { message } }。
function toOpenAiError(text, status) {
    let message = '';
    let type = 'api_error';
    try {
        const json = JSON.parse(text);
        if (json && typeof json === 'object') {
            if (json.error && (typeof json.error === 'string' || json.error.message)) {
                return typeof json.error === 'string' ? JSON.stringify({ error: { message: json.error, type, code: status } }) : text;
            }
            message = describeDetail(json.detail) || (typeof json.message === 'string' ? json.message : '') || (typeof json.title === 'string' ? json.title : '');
            if (typeof json.title === 'string') type = json.title;
        }
    } catch {
        message = String(text || '').trim().slice(0, 500);
    }
    return JSON.stringify({ error: { message: message || `NVIDIA 回了 HTTP ${status}，沒有說明原因`, type, code: status } });
}

export default {
    async fetch(request, env) {
        const path = new URL(request.url).pathname;
        // 用瀏覽器打開網址時看得到的訊息，確認部署成功
        if (path === '/' && request.method === 'GET') {
            return new Response('SIIOS NVIDIA relay OK', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
        }

        const origin = request.headers.get('Origin') || '';
        const allowed = String(env.ALLOWED_ORIGINS || DEFAULT_ORIGINS).split(',').map(s => s.trim()).filter(Boolean);
        if (!allowed.includes(origin)) return new Response('Forbidden', { status: 403 });

        const cors = {
            'Access-Control-Allow-Origin': origin,
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Authorization, Content-Type',
            'Access-Control-Max-Age': '86400',
            'Vary': 'Origin'
        };
        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

        if (ROUTES[path] !== request.method) return new Response('Not found', { status: 404, headers: cors });

        // 只帶金鑰和內容類型過去，其他瀏覽器標頭不轉
        const headers = {};
        for (const name of ['Authorization', 'Content-Type']) {
            const value = request.headers.get(name);
            if (value) headers[name] = value;
        }
        const res = await fetch(UPSTREAM + path, {
            method: request.method,
            headers,
            body: request.method === 'POST' ? await request.arrayBuffer() : undefined
        });

        // 成功：內容（含串流）原樣回去。失敗：狀態碼照舊，錯誤內容統一成 error.message。
        if (res.ok) {
            return new Response(res.body, { status: res.status, headers: { ...cors, 'Content-Type': res.headers.get('Content-Type') || 'application/json' } });
        }
        return new Response(toOpenAiError(await res.text(), res.status), { status: res.status, headers: { ...cors, 'Content-Type': 'application/json' } });
    }
};
