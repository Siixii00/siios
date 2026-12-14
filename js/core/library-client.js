// 書庫的用戶端（App 與書庫網頁共用）：用金鑰取包、取得撤下名單。只負責說話，不解密、不寫資料。
// 書庫只存密文；這裡只把金鑰換成「查詢碼」，金鑰本身不會離開裝置。
import { lookupId, parseEnvelope, SiiosBookError } from './siiosbook.js';
import { normalizeLibraryUrl } from './library-config.js';

const day = ms => (ms ? new Date(ms).toLocaleDateString('sv') : '');
const baseOf = url => {
    const b = normalizeLibraryUrl(url);
    if (!b) throw new SiiosBookError('no-library', '還沒有設定書庫網址');
    return b;
};
async function call(fetchImpl, url, init) {
    try { return await fetchImpl(url, init); }
    catch { throw new SiiosBookError('network', '連不上書庫，請確認網路和書庫網址'); }
}

// 用金鑰從書庫取包 → 外層物件（還沒解密）。錯誤都是 SiiosBookError：no-library／bad-key／not-found／removed／held／disputed／network／server
export async function fetchPackage(libraryUrl, key, { fetchImpl = globalThis.fetch } = {}) {
    const base = baseOf(libraryUrl);
    const id = await lookupId(key);
    const res = await call(fetchImpl, `${base}/api/v1/packages/${id}`, { cache: 'no-store' });
    if (res.status === 200) {
        const envelope = parseEnvelope(await res.text());
        delete envelope.staff; // 內容裡自己寫的不算，只認書庫的標頭
        if (res.headers?.get('x-siios-staff') === '1') envelope.staff = true; // 站方在後台匯入的
        return envelope;
    }
    let body = {};
    try { body = await res.json(); } catch { /* 不是 JSON 就用狀態碼判斷 */ }
    if (res.status === 404) throw new SiiosBookError('not-found', '書庫裡找不到這把金鑰對應的包（金鑰打錯了，或作者已經刪除）');
    if (res.status === 410) throw new SiiosBookError('removed', '這個資源已被原作者要求撤下，不能取用');
    if (res.status === 423) {
        if (body.error === 'disputed') throw new SiiosBookError('disputed', '這個包正在處理爭議，暫停下載');
        throw new SiiosBookError('held', `原作者對這個包提出了主張，暫停下載${body.removes_at ? `（${day(body.removes_at)} 之前作者沒有異議就會撤下）` : ''}`);
    }
    throw new SiiosBookError('server', `書庫回應了錯誤（${res.status}）`);
}

// 撤下名單（內容指紋的清單）。公開、不需要金鑰；App 在本機比對，所以書庫不會知道你在匯入什麼。結果快取 1 分鐘（剛撤下的內容很快就會擋下）
const cache = new Map();
export async function fetchBlocklist(libraryUrl, { fetchImpl = globalThis.fetch, now = Date.now, ttlMs = 60 * 1000 } = {}) {
    const base = baseOf(libraryUrl);
    const hit = cache.get(base);
    if (hit && now() - hit.at < ttlMs) return hit.set;
    const res = await call(fetchImpl, `${base}/api/v1/blocklist`, { cache: 'no-store' });
    if (!res.ok) throw new SiiosBookError('server', `取得撤下名單失敗（${res.status}）`);
    const body = await res.json();
    const set = new Set((Array.isArray(body.fingerprints) ? body.fingerprints : []).filter(f => /^[0-9a-f]{64}$/.test(f)));
    cache.set(base, { at: now(), set });
    return set;
}
export const clearBlocklistCache = () => cache.clear();
