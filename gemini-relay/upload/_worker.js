// SIIOS 的 Gemini 轉接。SIIOS 固定把聊天送到「網址/v1/chat/completions」，
// 但 Google 的 OpenAI 相容路徑是「/v1beta/openai/chat/completions」，直接填 Google 的網址會打到不存在的路徑。
// 這個轉接主要做一件事：把 SIIOS 的路徑換成 Google 的路徑（另外把 Google 包在陣列裡的錯誤拆開，SIIOS 才讀得到原因）。只轉兩個路徑、只讓指定的網頁用；不記錄、不保存任何對話內容或金鑰。
// 整個轉接就是這一個檔案：直接上傳就能用，不需要設定任何東西。
const UPSTREAM = 'https://generativelanguage.googleapis.com/v1beta/openai';
const ROUTES = {
    '/v1/chat/completions': { method: 'POST', upstream: '/chat/completions' },
    '/v1/models': { method: 'GET', upstream: '/models' }
};
// 允許使用的網頁（SIIOS 的網址）。用自己的網址時改這一行，或在後台加環境變數 ALLOWED_ORIGINS（多個用逗號分隔）。
const DEFAULT_ORIGINS = 'https://siixii00.github.io';

// Google 的模型清單 id 可能帶 "models/" 前綴，但聊天時要填的是不帶前綴的名稱（例如 gemini-2.5-flash）；去掉前綴，清單裡選到的名稱才能直接用。
function stripModelPrefix(text) {
    try {
        const json = JSON.parse(text);
        if (!Array.isArray(json.data)) return text;
        json.data = json.data.map(m => ({ ...m, id: String(m.id).replace(/^models\//, '') }));
        return JSON.stringify(json);
    } catch {
        return text;
    }
}

// Google 的聊天錯誤常包在陣列裡：[{"error":{"message":…}}]。SIIOS 只讀物件的 error.message，不拆掉就只看到「API 錯誤: 400」；
// 拆掉那層陣列，畫面上才看得到原因（金鑰錯、額度用完等）。其他格式原樣回去。
function unwrapErrorArray(text) {
    try {
        const json = JSON.parse(text);
        if (Array.isArray(json) && json[0] && json[0].error) return JSON.stringify({ error: json[0].error });
    } catch { /* 不是 JSON 就原樣回去 */ }
    return text;
}

export default {
    async fetch(request, env) {
        const path = new URL(request.url).pathname;
        // 用瀏覽器打開網址時看得到的訊息，確認部署成功
        if (path === '/' && request.method === 'GET') {
            return new Response('SIIOS Gemini relay OK', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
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

        const route = ROUTES[path];
        if (!route || route.method !== request.method) return new Response('Not found', { status: 404, headers: cors });

        // 只帶金鑰和內容類型過去，其他瀏覽器標頭不轉
        const headers = {};
        for (const name of ['Authorization', 'Content-Type']) {
            const value = request.headers.get(name);
            if (value) headers[name] = value;
        }
        const res = await fetch(UPSTREAM + route.upstream, {
            method: request.method,
            headers,
            body: request.method === 'POST' ? await request.arrayBuffer() : undefined
        });
        // 狀態碼照舊；錯誤內容要讓 App 看得到原因（金鑰錯、額度不足等），所以只拆掉 Google 包在外面的陣列
        let body = res.body;
        if (!res.ok) body = unwrapErrorArray(await res.text());
        else if (path === '/v1/models') body = stripModelPrefix(await res.text());
        return new Response(body, {
            status: res.status,
            headers: { ...cors, 'Content-Type': res.headers.get('Content-Type') || 'application/json' }
        });
    }
};
