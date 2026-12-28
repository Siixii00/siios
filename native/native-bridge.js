// 只在打包成 App 時放進去（scripts/build-app.mjs）。App 裡的 WebView 不會處理下載連結，
// 所以把「下載」改成：寫到 App 的快取資料夾，再叫出系統的分享面板（存到檔案、傳到雲端…）。
(() => {
    if (!window.Capacitor?.isNativePlatform?.()) return;
    const isLocal = href => /^(blob:|data:)/.test(href || '');

    async function share(response, name) {
        try {
            const blob = await (await response).blob();
            const data = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
                reader.onerror = () => reject(reader.error);
                reader.readAsDataURL(blob);
            });
            const path = (name || 'siios-file').replace(/[\\/:*?"<>|]/g, '_');
            const { uri } = await window.Capacitor.nativePromise('Filesystem', 'writeFile', { path, data, directory: 'CACHE' });
            await window.Capacitor.nativePromise('Share', 'share', { title: path, files: [uri] });
        } catch (error) {
            if (!/cancel/i.test(error?.message || '')) alert('檔案沒有存成功：' + (error?.message || error));
        }
    }

    // fetch 要在點擊當下就呼叫：很多地方點完就馬上 revokeObjectURL
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
        if (this.hasAttribute('download') && isLocal(this.href)) { share(fetch(this.href), this.getAttribute('download')); return; }
        return click.call(this);
    };
    document.addEventListener('click', e => {
        const a = e.target.closest?.('a[download]');
        if (a && isLocal(a.href)) { e.preventDefault(); share(fetch(a.href), a.getAttribute('download')); }
    }, true);
})();
