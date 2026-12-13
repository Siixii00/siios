// 書庫（SIIOS 資源包的雲端取用）的網址設定。
// 部署書庫的 Worker 之後，把網址填在 DEFAULT_LIBRARY_URL（例如 'https://siios-books.<你的帳號>.workers.dev'），
// 或不改程式、在「World Info → 用金鑰導入」頁自己填（存在這支手機的設定庫，優先於這個預設值）。留空＝還沒設定，頁面會提醒。
export const DEFAULT_LIBRARY_URL = '';
export const LIBRARY_URL_KEY = 'library_url';

// 只接受 http(s) 網址；去掉結尾的斜線；其他回空字串
export function normalizeLibraryUrl(v) {
    const s = String(v ?? '').trim().replace(/\/+$/, '');
    try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.origin + u.pathname.replace(/\/+$/, '') : ''; } catch { return ''; }
}
