// 清除這台裝置上 SIIOS 的所有資料：聊天、角色、記憶、設定（含 API 金鑰與各服務 Token）、出生日期、暫存縮圖…
// 只清這台裝置、這個網站的東西。已經存到 GitHub、Google Drive、Notion、Discord Worker、AI 服務那邊的資料不在這裡，要到那些服務自己刪。
// Service Worker 的快取不刪：那是程式本身的檔案、沒有個人資料，留著離線才開得起來。
// 訂製版和訂製機（另一個網頁，但和 SIIOS 同一個網址、共用儲存）的資料庫不算 SIIOS 的，不刪。
//
// 為什麼分兩步（先設旗標、重新載入、再刪）：App 開著的時候資料庫有連線，背景計時器也可能隨時又寫入，直接刪會被擋住或被重建。
// 重新載入後，在資料庫還沒開起來之前刪最乾淨（app.js 的 init 一開頭就會呼叫 runPendingWipe）。
const FLAG = 'siios_wipe_pending';
const FALLBACK_DB_NAMES = ['sxios', 'ios-classic-ai', 'siios-fonts', 'siios-call-audio']; // 瀏覽器不支援列出資料庫時，至少刪這幾個

export const requestWipe = (local = globalThis.localStorage) => local.setItem(FLAG, '1');
export const wipePending = (local = globalThis.localStorage) => local.getItem(FLAG) === '1';

// 別的分頁（包含瀏覽器裡開著的 SIIOS）握著資料庫連線時，刪除會一直等到它們放手（onblocked）。
// 刪除的要求送出去就收不回來，所以這裡不設逾時：與其回報「失敗」、之後對方關掉分頁時又自己偷偷刪掉，不如明講在等、等到完成為止。
function deleteDatabase(idb, name, onBlocked) {
    return new Promise((resolve, reject) => {
        const req = idb.deleteDatabase(name);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error || new Error(`刪除資料庫「${name}」失敗`));
        req.onblocked = () => onBlocked(name);
    });
}

// 訂製版的資料庫是 my: 開頭，訂製機網頁的是 siios-maker。訂製版自己（build＝'my'）看到的名稱已經拿掉前綴、全是它自己的。
const belongsToMaker = name => name.startsWith('my:') || name === 'siios-maker';

// 有待處理的清除就做掉並回傳 true（接著會重新載入，呼叫端不要再往下初始化）；沒有就回傳 false。
// 資料庫出錯刪不掉時：取消旗標（免得每次開啟都卡住）、回報錯誤、回傳 false，照常啟動。
export async function runPendingWipe({
    idb = globalThis.indexedDB, local = globalThis.localStorage, session = globalThis.sessionStorage,
    onBlocked = name => globalThis.showError?.({ title: '清除資料：等其他分頁放手', message: `資料庫「${name}」被其他開著的分頁佔住了。請把其他的 SIIOS 分頁（包含瀏覽器裡開著的）關掉，關掉之後會自動完成清除。` }),
    onError = e => globalThis.showError?.({ title: '清除資料失敗', message: e?.message || String(e) }),
    reload = () => location.replace(location.pathname),
    build = globalThis.SIIOS_BUILD
} = {}) {
    if (!wipePending(local)) return false;
    try {
        const listed = typeof idb.databases === 'function' ? (await idb.databases()).map(d => d.name).filter(Boolean) : [];
        for (const name of new Set([...listed, ...FALLBACK_DB_NAMES])) {
            if (build !== 'my' && belongsToMaker(name)) continue;
            await deleteDatabase(idb, name, onBlocked);
        }
        local.clear();
        session.clear();
    } catch (e) {
        local.removeItem(FLAG);
        onError(e);
        return false;
    }
    reload();
    return true;
}
