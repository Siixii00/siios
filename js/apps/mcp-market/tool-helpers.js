// 神秘門生成的 Worker 裡，需要比較多程式的工具（Notion、Google Drive）的函式。
// 這些函式會用 toString() 原封不動放進使用者的 Worker，所以只能用 Worker 與 node 都有的東西（fetch、crypto、TextEncoder…），
// 不能引用這個檔案裡的其他變數；也因為這樣，node 單元測試可以直接呼叫它們（tests/unit/mcp-tools.test.mjs）。

// 建立 Notion 頁面：標題欄位的名稱不一定叫 Title（中文版 Notion 是「名稱」），所以先讀資料庫找出標題欄位；
// 資料庫裡有「多選」欄位才寫標籤；內容照段落切成區塊（Notion 單一文字最多 2000 字、一次最多 100 個區塊）
export async function createNotionPage(env, args) {
    if (!env.NOTION_API_KEY || !env.NOTION_DATABASE_ID) {
        return { success: false, error: '尚未設定 NOTION_API_KEY 或 NOTION_DATABASE_ID（Cloudflare → Worker → 設定 → 變數和密碼）' };
    }
    const headers = {
        'Authorization': 'Bearer ' + String(env.NOTION_API_KEY).trim(),
        'Content-Type': 'application/json',
        'Notion-Version': '2022-06-28'
    };
    const rawId = String(env.NOTION_DATABASE_ID).trim();
    const databaseId = (rawId.replace(/-/g, '').match(/[0-9a-f]{32}/i) || [rawId])[0];
    const notionError = (data, fallback) => {
        const msg = data && data.message ? data.message : fallback;
        if (data && data.code === 'unauthorized') return 'Notion 金鑰無效：重新複製整合的「內部整合密鑰」（' + msg + '）';
        if (data && (data.code === 'object_not_found' || data.code === 'validation_error')) return msg + '。常見原因：資料庫 ID 貼錯，或還沒把資料庫「連結」給你的整合（資料庫右上角 … → 連結 → 選你的整合）';
        return msg;
    };
    try {
        const dbRes = await fetch('https://api.notion.com/v1/databases/' + databaseId, { headers });
        const db = await dbRes.json();
        if (!dbRes.ok) return { success: false, error: notionError(db, 'Notion 讀取資料庫失敗') };
        const props = db.properties || {};
        const titleKey = Object.keys(props).find(k => props[k].type === 'title');
        if (!titleKey) return { success: false, error: '這個資料庫沒有標題欄位' };
        const properties = { [titleKey]: { title: [{ text: { content: String(args.title || '').slice(0, 2000) } }] } };
        const tags = Array.isArray(args.tags) ? args.tags.filter(Boolean) : [];
        const tagKey = Object.keys(props).find(k => props[k].type === 'multi_select');
        if (tags.length && tagKey) properties[tagKey] = { multi_select: tags.map(name => ({ name: String(name) })) };

        const children = [];
        for (const para of String(args.content || '').split(/\n+/).filter(p => p.trim())) {
            for (let i = 0; i < para.length; i += 2000) {
                children.push({ object: 'block', type: 'paragraph', paragraph: { rich_text: [{ type: 'text', text: { content: para.slice(i, i + 2000) } }] } });
            }
        }
        const res = await fetch('https://api.notion.com/v1/pages', {
            method: 'POST',
            headers,
            body: JSON.stringify({ parent: { database_id: databaseId }, properties, children: children.slice(0, 100) })
        });
        const data = await res.json();
        if (!res.ok) return { success: false, error: notionError(data, 'Notion 寫入失敗') };
        return { success: true, pageId: data.id, url: data.url, ...(tags.length && !tagKey ? { note: '資料庫沒有「多選」欄位，所以標籤沒有寫入' } : {}) };
    } catch (error) {
        return { success: false, error: error.message || 'Notion 服務暫時無法使用' };
    }
}

// Google Drive：用「服務帳戶」的 JSON 金鑰換存取權杖（用內建的 crypto 簽名，不用裝任何套件）。
// 服務帳戶只看得到「有共用給它的電子郵件」的檔案與資料夾，而且這裡只要求唯讀權限。
export async function getDriveToken(env) {
    let key;
    try { key = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON); } catch (_) { throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON 不是有效的 JSON：請把下載的金鑰檔整份內容貼上'); }
    if (!key.client_email || !key.private_key) throw new Error('金鑰檔缺少 client_email 或 private_key，請確認貼的是「服務帳戶」的 JSON 金鑰');
    const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
    const text = s => b64url(new TextEncoder().encode(s));
    const now = Math.floor(Date.now() / 1000);
    const unsigned = text(JSON.stringify({ alg: 'RS256', typ: 'JWT' })) + '.' + text(JSON.stringify({
        iss: key.client_email,
        scope: 'https://www.googleapis.com/auth/drive.readonly',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600
    }));
    const der = Uint8Array.from(atob(key.private_key.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '')), c => c.charCodeAt(0));
    const signKey = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    const signature = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', signKey, new TextEncoder().encode(unsigned)));
    const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + b64url(signature) })
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) throw new Error('Google 拒絕了服務帳戶金鑰：' + (data.error_description || data.error || res.status));
    return data.access_token;
}

export async function searchDriveFiles(env, args) {
    const query = String(args.query || '').trim();
    if (!query) return { success: false, error: '請提供要搜尋的檔名關鍵字' };
    try {
        const token = await getDriveToken(env);
        const params = new URLSearchParams({
            q: "name contains '" + query.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "' and trashed = false",
            pageSize: String(Math.min(Math.max(Number(args.limit) || 10, 1), 20)),
            fields: 'files(id,name,mimeType,modifiedTime)',
            orderBy: 'modifiedTime desc',
            supportsAllDrives: 'true',
            includeItemsFromAllDrives: 'true'
        });
        const res = await fetch('https://www.googleapis.com/drive/v3/files?' + params, { headers: { 'Authorization': 'Bearer ' + token } });
        const data = await res.json();
        if (!res.ok) return { success: false, error: (data.error && data.error.message) || 'Google Drive 搜尋失敗' };
        const files = data.files || [];
        return { success: true, files, ...(files.length ? {} : { note: '沒有找到。請確認檔案或資料夾有「共用」給服務帳戶的電子郵件地址' }) };
    } catch (error) {
        return { success: false, error: error.message || 'Google Drive 服務暫時無法使用' };
    }
}

export async function readDriveFile(env, args) {
    const id = String(args.file_id || '').trim();
    if (!/^[\w-]{10,}$/.test(id)) return { success: false, error: 'file_id 不正確（請先用 search_drive_files 取得）' };
    try {
        const token = await getDriveToken(env);
        const init = { headers: { 'Authorization': 'Bearer ' + token } };
        const base = 'https://www.googleapis.com/drive/v3/files/' + id;
        const metaRes = await fetch(base + '?fields=id,name,mimeType&supportsAllDrives=true', init);
        const meta = await metaRes.json();
        if (!metaRes.ok) return { success: false, error: (meta.error && meta.error.message) || '找不到檔案（請確認已共用給服務帳戶）' };
        let url;
        if (meta.mimeType === 'application/vnd.google-apps.document') url = base + '/export?mimeType=text%2Fplain';
        else if (meta.mimeType === 'application/vnd.google-apps.spreadsheet') url = base + '/export?mimeType=text%2Fcsv';
        else if (/^text\/|json$/.test(meta.mimeType)) url = base + '?alt=media&supportsAllDrives=true';
        else return { success: false, error: '不支援這種檔案（' + meta.mimeType + '）。目前能讀 Google 文件、試算表（第一個分頁）、純文字、Markdown、JSON' };
        const res = await fetch(url, init);
        if (!res.ok) return { success: false, error: '讀取檔案失敗（' + res.status + '）' };
        const content = await res.text();
        const MAX = 12000;
        return { success: true, name: meta.name, mimeType: meta.mimeType, truncated: content.length > MAX, content: content.slice(0, MAX) };
    } catch (error) {
        return { success: false, error: error.message || 'Google Drive 服務暫時無法使用' };
    }
}

// 放進 Worker 的程式碼（依選的工具決定放哪些）
const DRIVE_SOURCE = [getDriveToken, searchDriveFiles, readDriveFile].map(f => f.toString()).join('\n\n');
export const TOOL_HELPER_SOURCES = {
    work_notion: createNotionPage.toString(),
    work_drive_search: DRIVE_SOURCE,
    work_drive_read: DRIVE_SOURCE
};
