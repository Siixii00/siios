// 「更新到最新版」：清掉這支手機上卡住的舊版程式檔，下次載入就會抓線上最新版。
// 只動 SIIOS 自己的 service worker 和程式快取（sxios-v數字）；
// IndexedDB（角色、聊天、設定）不碰，同一個網域上別的網站的快取和 service worker 也不碰。

const APP_SCOPE = '/siios/';
const APP_CACHE = /^sxios-v\d+$/;

// 參數只是讓測試能換成假的；平常都用瀏覽器本身的
export async function clearAppCode({
    caches: cacheApi = globalThis.caches,
    serviceWorker = globalThis.navigator?.serviceWorker,
    fetch: fetchFn = globalThis.fetch,
} = {}) {
    // 先確認連得到線上：清掉快取之後如果連不上，App 會開不起來
    const res = await fetchFn(APP_SCOPE + 'sw.js', { cache: 'no-store' });
    if (!res.ok) throw new Error('連不上線上版本（' + res.status + '），沒有動任何東西');

    const reg = await serviceWorker?.getRegistration?.(APP_SCOPE);
    if (reg && new URL(reg.scope).pathname === APP_SCOPE) await reg.unregister();

    const names = cacheApi ? await cacheApi.keys() : [];
    await Promise.all(names.filter(n => APP_CACHE.test(n)).map(n => cacheApi.delete(n)));
}
