// 開啟 App：年齡確認（測試用成年生日）→ 全新資料夾會出現新手引導，先按「先不要」→ 等 App 初始化完 → 直接呼叫 App.unlock() 解鎖
export async function boot2(b, { url = 'http://localhost:8091/siios/', keepOnboarding = false } = {}) {
    await b.goto(url, 3500);
    if (await b.eval(`!!document.getElementById('ag-y')`)) {
        await b.eval(`(() => { const set = (id, v) => { const s = document.getElementById(id); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }; set('ag-y', '1995'); set('ag-m', '6'); set('ag-d', '15'); [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '確認').click(); })()`);
        await b.sleep(2500);
    }
    if (!keepOnboarding) {
        for (let i = 0; i < 12; i++) {
            if (await b.eval(`!!document.getElementById('ob')`)) { await b.eval(`document.querySelector('#ob [data-ob=close]')?.click()`); await b.sleep(800); break; }
            await b.sleep(300);
        }
    }
    for (let i = 0; i < 120; i++) { if (await b.eval("!!document.querySelector('.lock-unlock-hint') && window.App?.isLocked === true")) break; await b.sleep(250); } // 初始化最後一步才會顯示鎖定畫面，要等到它出現再解鎖
    // 全新資料夾第一次安裝 service worker 會讓頁面自動重新載入一次（app.js 的 controllerchange），重新載入後又回到鎖定畫面：解鎖後等一下，被鎖回去就再解一次
    for (let round = 0; round < 3; round++) {
        await b.eval('(async () => { if (window.App?.isLocked) await window.App.unlock(); })()');
        await b.sleep(round === 0 ? 5500 : 2500);
        const locked = await b.eval("!!document.querySelector('.lock-unlock-hint') || window.App?.isLocked === true || !window.App");
        if (!locked) break;
        for (let i = 0; i < 40 && !(await b.eval("!!document.querySelector('.lock-unlock-hint') && window.App?.isLocked === true")); i++) await b.sleep(250);
    }
    await b.sleep(500);
    return b.eval('location.hash');
}
