// 書庫網頁的設定（部署時改這裡，不用動程式）
window.SIIOS_BOOKS = {
    api: location.origin,     // API 跟網頁同一個網址（pages/functions/api 會轉給 Worker）
    turnstileSiteKey: '0x4AAAAAAGtsrTVJi_m5m0T2',     // Cloudflare Turnstile 的 Site key（公開的，不是 Secret；只在 siios-books.pages.dev 有效，自己部署要換成自己的）
    appUrl: 'https://siixii00.github.io/siios/'   // SIIOS App 的網址
};
