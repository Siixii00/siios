// 書庫（SIIOS 資源包的雲端取用）的網址設定。
// DEFAULT_LIBRARY_URL 是已部署的書庫（books-site/）。自己另外部署一份的人，改這裡，
// 或不改程式、在「World Info → 用金鑰導入」頁自己填（存在這支手機的設定庫，優先於這個預設值）。
export const DEFAULT_LIBRARY_URL = 'https://siios-books.pages.dev';
export const LIBRARY_URL_KEY = 'library_url';

// 只接受 http(s) 網址；去掉結尾的斜線；其他回空字串
export function normalizeLibraryUrl(v) {
    const s = String(v ?? '').trim().replace(/\/+$/, '');
    try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.origin + u.pathname.replace(/\/+$/, '') : ''; } catch { return ''; }
}
