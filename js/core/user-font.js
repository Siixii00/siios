// 使用者自己上傳的字體。只放在這台裝置，用獨立的資料庫：檔案很大，不跟著設定讀取和備份一起走。
export const FONT_FAMILY = 'SxUserFont';
export const MAX_FONT_BYTES = 30 * 1024 * 1024;
const DB = 'siios-fonts', STORE = 'fonts', KEY = 'user';

export function fontFileError(name, size) {
    if (!/\.(ttf|otf|woff2?)$/i.test(name || '')) return '只支援 TTF、OTF、WOFF、WOFF2 字型檔';
    if (!size) return '檔案是空的';
    if (size > MAX_FONT_BYTES) return '字型檔太大（超過 30MB）';
    return '';
}

function open() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function run(mode, action) {
    const db = await open();
    try {
        return await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, mode);
            const req = action(tx.objectStore(STORE));
            tx.oncomplete = () => resolve(req.result);
            tx.onerror = tx.onabort = () => reject(tx.error);
        });
    } finally {
        db.close();
    }
}

let mounted = null; // 目前掛在頁面上的 FontFace
async function mount(data) {
    const face = new FontFace(FONT_FAMILY, data);
    await face.load(); // 壞掉的檔案在這裡丟錯
    if (mounted) document.fonts.delete(mounted);
    document.fonts.add(face);
    mounted = face;
}

export async function userFontName() {
    try { return (await run('readonly', s => s.get(KEY)))?.name || ''; } catch { return ''; }
}

// 有上傳過就掛到頁面上；回傳有沒有可用的字體
export async function ensureUserFont() {
    if (mounted) return true;
    try {
        const saved = await run('readonly', s => s.get(KEY));
        if (!saved) return false;
        await mount(saved.data);
        return true;
    } catch (e) {
        console.warn('[Font] 讀取自訂字體失敗：', e);
        return false;
    }
}

export async function saveUserFont(file) {
    const error = fontFileError(file.name, file.size);
    if (error) throw new Error(error);
    const data = await file.arrayBuffer();
    try { await mount(data); } catch { throw new Error('這個檔案不是可以用的字型'); }
    await run('readwrite', s => s.put({ name: file.name, data }, KEY));
}

export async function removeUserFont() {
    await run('readwrite', s => s.delete(KEY));
    if (mounted) { document.fonts.delete(mounted); mounted = null; }
}
