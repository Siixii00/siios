// SIIOS 的 Cloudflare Workers AI 轉接。SIIOS 固定把聊天送到「網址/v1/chat/completions」、模型清單抓「網址/v1/models」，
// 但 Cloudflare 的路徑要帶帳號 ID（/accounts/帳號ID/ai/v1/…），模型清單也在別的路徑，而且 Cloudflare 的 API 不允許網頁直接呼叫。
// 這個轉接只做路徑對換：「你的轉接網址/帳號ID/v1/…」→ Cloudflare 對應的路徑。只轉兩個路徑、只讓指定的網頁用；
// 不記錄、不保存任何對話內容或權杖（權杖由 SIIOS 的 API Key 欄位帶來，原封不動交給 Cloudflare）。
// 整個轉接就是這一個檔案：直接上傳就能用，不需要設定任何東西。
const API = 'https://api.cloudflare.com/client/v4/accounts';
// 允許使用的網頁（SIIOS 的網址）。用自己的網址時改這一行，或在後台加環境變數 ALLOWED_ORIGINS（多個用逗號分隔）。
const DEFAULT_ORIGINS = 'https://siixii00.github.io';
// /帳號ID（32 碼英數字）/v1/chat/completions 或 /帳號ID/v1/models
const ROUTE = /^\/([0-9a-f]{32})\/v1\/(chat\/completions|models)$/i;

// Cloudflare 的模型清單是 { result: [{ name: '@cf/meta/…', … }] }，換成 SIIOS 讀得懂的 OpenAI 格式；格式不對就原樣回去。
function toOpenAiModels(text) {
    try {
        const json = JSON.parse(text);
        if (!Array.isArray(json.result)) return text;
        const data = json.result.filter(m => m && typeof m.name === 'string').map(m => ({ id: m.name, object: 'model', owned_by: 'cloudflare' }));
        return JSON.stringify({ object: 'list', data });
    } catch {
        return text;
    }
}

// Cloudflare 的錯誤是 { errors: [{ code, message }] }，SIIOS 讀的是 { error: { message } }；換過去，畫面上才看得到原因（權杖錯、額度用完等）。
function toOpenAiError(text) {
    try {
        const json = JSON.parse(text);
        const first = !json.error && Array.isArray(json.errors) ? json.errors[0] : null;
        if (first && first.message) return JSON.stringify({ error: { message: String(first.message), code: first.code } });
    } catch { /* 不是 JSON 就原樣回去 */ }
    return text;
}

export default {
    async fetch(request, env) {
        const url = new URL(request.url);
        // 用瀏覽器打開網址時看得到的訊息，確認部署成功
        if (url.pathname === '/' && request.method === 'GET') {
            return new Response('SIIOS Workers AI relay OK', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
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

        const match = ROUTE.exec(url.pathname);
        const isChat = match?.[2].toLowerCase() === 'chat/completions';
        if (!match || (isChat ? request.method !== 'POST' : request.method !== 'GET')) return new Response('Not found', { status: 404, headers: cors });

        const account = match[1];
        const upstream = isChat
            ? `${API}/${account}/ai/v1/chat/completions`
            : `${API}/${account}/ai/models/search?task=${encodeURIComponent('Text Generation')}&per_page=100`;

        // 只帶權杖和內容類型過去，其他瀏覽器標頭不轉
        const headers = {};
        for (const name of ['Authorization', 'Content-Type']) {
            const value = request.headers.get(name);
            if (value) headers[name] = value;
        }
        const res = await fetch(upstream, {
            method: request.method,
            headers,
            body: isChat ? await request.arrayBuffer() : undefined
        });

        // 聊天成功：內容（含串流）原樣回去。其餘（模型清單、各種錯誤）要換格式，狀態碼照舊。
        if (isChat && res.ok) {
            return new Response(res.body, { status: res.status, headers: { ...cors, 'Content-Type': res.headers.get('Content-Type') || 'application/json' } });
        }
        const text = await res.text();
        const body = res.ok ? toOpenAiModels(text) : toOpenAiError(text);
        return new Response(body, { status: res.status, headers: { ...cors, 'Content-Type': res.headers.get('Content-Type') || 'application/json' } });
    }
};
