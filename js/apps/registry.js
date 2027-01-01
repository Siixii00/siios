import Router from '../router.js';
import { isRestricted, lockedPageElement } from '../core/age-gate.js';
import { removedHere } from '../core/edition.js';

const apps = [];
let initialized = false;
const loadedStyles = new Set();

function loadStyle(cssPath) {
    if (loadedStyles.has(cssPath)) return Promise.resolve();
    return new Promise((resolve, reject) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        const base = location.pathname.replace(/\/$/, '');
        const basePath = base.includes('/siios') ? '/siios/' : '/';
        link.href = basePath + cssPath + '?v=3';
        link.onload = () => { loadedStyles.add(cssPath); resolve(); };
        link.onerror = () => { loadedStyles.add(cssPath); resolve(); };
        document.head.appendChild(link);
    });
}

async function loadApps() {
    const appModules = [
        import('./chats/index.js'),
        import('./chats/chat.js'),
        import('./chats/contacts.js'),
        import('./chats/chat-settings.js'),
        import('./chats/shop.js'),
        import('./chats/studio.js'),
        import('./world-info/index.js'),
        import('./world-info/entry-editor.js'),
        import('./world-info/global-settings-list.js'),
        import('./world-info/global-forbidden-list.js'),
        import('./world-info/theater-settings-list.js'),
        import('./world-info/keyword-settings-list.js'),
        import('./settings/index.js'),
        import('./settings/api-config.js'),
        import('./settings/github-settings.js'),
        import('./settings/char-settings.js'),
        import('./settings/user-mask-settings.js'),
        import('./settings/memory-settings.js'),
        import('./settings/synth-settings.js'),
        import('./settings/push-settings.js'),
        import('./settings/real-phone-settings.js'),
        import('./settings/voice-call-settings.js'),
        import('./memory/index.js'),
        import('./album/index.js'),
        import('./weather/index.js'),
        import('./music/index.js'),
        import('./pomodoro/index.js'),
        import('./phone/index.js'),
        import('./chrome/index.js'),
        import('./instagram/index.js'),
        import('./facebook/index.js'),
        import('./pub/index.js'),
        import('./invest/index.js'),
        import('./twitter/index.js'),
        import('./youtube/index.js'),
        import('./bilibili/index.js?v=20260803b'),
        import('./twitch/index.js'),
        import('./weverse/index.js'),
        import('./lofter/index.js'),
        import('./ao3/index.js'),
        import('./arcade/index.js'),
        import('./match-3/index.js'),
        import('./bubbles/index.js'),
        import('./theater/index.js'),
        import('./dating/index.js'),
        import('./exchange-diary/index.js'),
        import('./drift-bottle/index.js'),
        import('./delivery/index.js'),
        import('./daily-recipe/index.js'),
        import('./taobao/index.js'),
        import('./kakaopay/index.js'),
        import('./work/index.js'),
        import('./payment-code/index.js'),
        import('./timetree/index.js'),
        import('./home/index.js'),
        import('./farm/index.js'),
        import('./personal-wiki/index.js'),
        import('./smart-painter/index.js'),
        import('./guzi-guide/index.js'),
        import('./omikuji/index.js'),
        import('./countdown/index.js'),
        import('./shelf/index.js'),
        import('./plush/index.js'),
        import('./grove/index.js'),
        import('./murmur/index.js'),
        import('./appearance/index.js'),
        import('./theme-shop/index.js'),
        import('./emoji-shop/index.js'),
        import('./gift-shop/index.js'),
        import('./passkey/index.js'),
        import('./touch/index.js'),
        import('./widget/index.js'),
        import('./health/index.js'),
        import('./mcp-market/index.js'),
        import('./help/index.js'),
        import('./settings/mcp-settings.js'),
        import('./settings/mcp-guide.js'),
        import('./activity/index.js'),
        import('./settings/backup-settings.js'),
        import('./legal/index.js'),
        import('./community/index.js'),
        import('./settings/discord-settings.js'),
        import('./settings/discord-user-binding.js'),
        import('./settings/discord-guide.js'),
        import('./settings/chat-bridge.js'),
        import('./settings/activity-privacy-settings.js'),
        import('./settings/cross-device-settings.js'),
        import('./settings/research-settings.js'),
        import('./settings/import-settings.js')
    ];

    const results = await Promise.allSettled(appModules);

    results.forEach(result => {
        if (result.status === 'fulfilled' && result.value.default) {
            apps.push(result.value.default);
        } else if (result.status === 'rejected') {
            console.warn('模組載入失敗（已跳過）:', result.reason?.url || result.reason);
        }
    });

    initialized = true;
    return apps;
}

// 研究參與（選填）：只在使用者同意後才會記「用過哪個 App」；沒同意只是本機計數。細節見 core/research.js
function trackAppOpen(appId) {
    import('../core/research.js').then(async m => {
        await m.recordAppOpen(appId);
        if (!(await m.shouldInvite())) return;
        // 等頁面畫好再問（否則對話框會被頁面重繪蓋掉）；使用者已經離開這個 App 就先不問
        await new Promise(r => setTimeout(r, 1500));
        if (document.body.dataset.app !== appId || !(await m.shouldInvite())) return;
        await m.dismissInvite(); // 只問一次
        const { askConfirm } = await import('../core/dialogs.js');
        const yes = await askConfirm('開發者在做一份論文研究，想了解大家用過哪些 App（匿名、不含任何內容，隨時可退出）。想看看詳細說明嗎？', { title: '邀請你參加研究', confirmLabel: '了解更多', cancelLabel: '不用了' });
        if (yes) Router.navigate('/settings/research');
    }).catch(() => {});
}

async function registerRoutes() {
    if (!initialized) {
        await loadApps();
    }

    apps.forEach(app => {
        if (app.routes) {
            app.routes.forEach(route => {
                Router.on(route.path, async (params) => {
                    const appContainer = window.App.getAppContainer();
                    const seq = Router.seq;

                    if (window.App.currentPageCleanup) {
                        window.App.currentPageCleanup();
                        window.App.currentPageCleanup = null;
                    }

                    // 讓各 App 樣式表裡以 :where(body[data-app="…"]) 限定的規則只在自己的頁面生效（不同 App 常用同樣的 class 名稱）
                    document.body.dataset.app = app.id;
                    trackAppOpen(app.id);

                    try {
                        if (app.stylesPath) {
                            await loadStyle(app.stylesPath);
                        }

                        // 未成年鎖定的內容：顯示鎖定頁，滿 18 歲後自動開放
                        const result = isRestricted(app.id)
                            ? { element: lockedPageElement(app.name, removedHere(app.id)), cleanup: null }
                            : await route.render(params);
                        if (seq !== Router.seq) { result.cleanup?.(); return; } // 畫到一半使用者已經換頁，不要蓋掉新頁面
                        appContainer.innerHTML = '';
                        appContainer.appendChild(result.element);

                        window.App.currentPage = app.id;
                        window.App.currentPageCleanup = result.cleanup;
                    } catch (error) {
                        console.error(`Failed to render app ${app.id}:`, error);
                        if (seq !== Router.seq) return;
                        appContainer.innerHTML = `
                            <div class="empty-state">
                                <span class="material-symbols-outlined empty-state-icon">error</span>
                                <h3 class="empty-state-title">載入失敗</h3>
                                <p class="empty-state-text">${error.message}</p>
                            </div>
                        `;
                    }
                });
            });
        }
    });
}

function getNavItems() {
    return apps
        .filter(app => app.navItem && app.navItem.showInNav !== false && !removedHere(app.id))
        .map(app => app.navItem)
        .sort((a, b) => (a.order || 0) - (b.order || 0));
}

function getAppById(id) {
    return apps.find(app => app.id === id);
}

function getAllApps() {
    return apps;
}

export {
    loadApps,
    registerRoutes,
    getNavItems,
    getAppById,
    getAllApps
};
