// SIIOS 的 Ollama 雲端轉接。ollama.com 不回跨網域許可，瀏覽器裡的 SIIOS 不能直接呼叫它，所以放一個轉接在中間。
// 只轉兩個路徑、只讓指定的網頁用；不記錄、不保存任何對話內容或金鑰。
// 整個轉接就是這一個檔案：直接上傳就能用，不需要設定任何東西。
const UPSTREAM = 'https://ollama.com';
const ROUTES = { '/v1/chat/completions': 'POST', '/v1/models': 'GET' };
// 允許使用的網頁（SIIOS 的網址）。用自己的網址時改這一行，或在後台加環境變數 ALLOWED_ORIGINS（多個用逗號分隔）。
const DEFAULT_ORIGINS = 'https://siixii00.github.io';

export default {
    async fetch(request, env) {
        const path = new URL(request.url).pathname;
        // 用瀏覽器打開網址時看得到的訊息，確認部署成功
        if (path === '/' && request.method === 'GET') {
            return new Response('SIIOS Ollama relay OK', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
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
        // 狀態碼和錯誤內容原樣回去，App 才看得到原因（金鑰錯、額度不足等）
        return new Response(res.body, {
            status: res.status,
            headers: { ...cors, 'Content-Type': res.headers.get('Content-Type') || 'application/json' }
        });
    }
};
