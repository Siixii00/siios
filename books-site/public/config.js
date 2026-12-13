// 書庫網頁的設定（部署時改這裡，不用動程式）
window.SIIOS_BOOKS = {
    api: location.origin,     // API 跟網頁同一個網址（pages/functions/api 會轉給 Worker）
    turnstileSiteKey: '',     // Cloudflare Turnstile 的 Site key（公開的，不是 Secret）
    appUrl: 'https://siixii00.github.io/siios/'   // SIIOS App 的網址
};
