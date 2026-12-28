import Router from './router.js';
import { SettingsDB, initDB, GlobalForbiddenDB, ActivitySettingsDB, CharactersDB, UsersDB, ChatsDB } from './db.js';
import { isFreshInstall, comboLayout } from './core/home-layout.js';
import { createElement, createIcon, createToast, createErrorModal } from './components.js';
import LockScreen from './lockscreen.js';
import { loadBirthdate, hasBirthdate, showAgeGate } from './core/age-gate.js';
import { isHandheld } from './core/device.js';
import HomeScreen from './homescreen.js';
import { registerRoutes } from './apps/registry.js';
import { MemorySystem, memorySettingsFrom } from './core/memory-system/index.js';
import { initActivityAPI } from './activity-interceptor.js';
import { ziweiLazyLoader } from './core/ziwei-lazy-loader.js';
import { backupManager } from './core/backup-manager.js';
import { initAssistiveTouch } from './core/assistive-touch.js';
import { initMotion } from './core/motion.js';
import { runPendingWipe } from './core/data-reset.js';
import { initI18n } from './core/i18n.js';

window.showError = function(errorInfo) {
    const info = typeof errorInfo === 'string'
        ? { message: errorInfo }
        : errorInfo;
    console.error('[App Error]', info);
    createErrorModal({
        title: info.title || '發生錯誤',
        message: info.message || '未知錯誤',
        details: info.details || '',
        timestamp: info.timestamp || new Date().toISOString()
    });
};

// 全局錯誤處理
window.addEventListener('error', (event) => {
    // 版面連鎖變動時瀏覽器會丟出這個無害的通知（沒有 error 物件，Safari 也會）：不是程式錯誤，不跳錯誤視窗
    if (/^ResizeObserver loop/.test(event.message || '')) return;
    console.error('[全局錯誤]', event.error);
    window.showError({
        message: event.error?.message || '未知錯誤',
        title: '應用程式錯誤',
        details: event.error?.stack || JSON.stringify(event.error)
    });
});

window.addEventListener('unhandledrejection', (event) => {
    console.error('[未處理的 Promise 拒絕]', event.reason);
    // 背景的離線快取更新失敗（網路不穩）使用者不需要處理，下次會自動再試，不跳錯誤視窗
    if (/ServiceWorker|service worker/i.test(String(event.reason?.message || event.reason))) { event.preventDefault(); return; }
    window.showError({
        message: event.reason?.message || String(event.reason),
        title: '異步操作錯誤',
        details: event.reason?.stack || ''
    });
});

function isMobileDevice() {
    return isHandheld({ ua: navigator.userAgent, width: window.innerWidth, coarse: !!window.matchMedia?.('(pointer: coarse)').matches });
}

const App = {
    currentPage: null,
    currentPageCleanup: null,
    isMobile: false,
    phoneFrame: null,
    appContainer: null,
    isLocked: true,
    lockScreenEl: null,
    homeScreenEl: null,

    async init() {
        try {
            // 檢測 Safari PWA
            const isSafariPWA = window.navigator.standalone === true;
            const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);

            console.log('[App] 環境檢測:', {
                isSafariPWA,
                isSafari,
                userAgent: navigator.userAgent,
                timestamp: new Date().toISOString()
            });

            // 如果是 Safari PWA，添加特殊處理
            if (isSafariPWA) {
                console.log('[App] Safari PWA 模式，啟用兼容性處理');
            }

            this.isMobile = isMobileDevice();
            console.log('[App] 設備類型:', this.isMobile ? '移動設備' : '桌面設備');

            if (!this.isMobile) {
                this.createPhoneFrame();
            }

            // 使用者按了「清除所有資料」：要在資料庫還沒開起來之前刪（開著連線會擋住刪除）；刪完會自己重新載入，這次就不用往下初始化
            if (await runPendingWipe()) return;

            console.log('[App] 開始初始化數據庫...');
            await initDB();
            console.log('[App] 數據庫初始化成功');

            // 全新安裝：桌面只放聊天和設定，其他 App 到「App 目錄」自己加。要在任何東西寫進設定庫之前判斷，舊使用者不會走到這裡
            try {
                const [settings, characters, users, chats] = await Promise.all([SettingsDB.getAll(), CharactersDB.getAll(), UsersDB.getAll(), ChatsDB.getAll()]);
                if (isFreshInstall({ settings, characters: characters.length, users: users.length, chats: chats.length })) await SettingsDB.set('home_layout', comboLayout());
            } catch (e) { console.warn('[App] 新桌面設定失敗（用完整桌面）：', e); }

            // 一次性：舊版 bug 悄悄存成「詳細」的活動隱私等級改回「基本」（只跑一次，之後自己選的會保留）
            try {
                const { fixBuggyPrivacyLevel } = await import('./core/activity-privacy-fix.js');
                if (await fixBuggyPrivacyLevel(SettingsDB, ActivitySettingsDB)) createToast('活動同步的隱私等級已重設為「基本」（修正舊版錯誤），要用「詳細」可到隱私設定重新選');
            } catch (e) { console.warn('[App] 活動隱私等級遷移失敗（略過）：', e); }

            // 外觀（深色模式、主題色、字體、介面大小）
            import('./core/appearance-dom.js').then(m => m.initAppearance()).catch(e => console.warn('[App] 外觀初始化失敗：', e));

            await loadBirthdate();
            // 介面語言要在第一個畫面（年齡確認）之前準備好；中文介面這行什麼都不做
            await initI18n({ newUser: !hasBirthdate() }).catch(e => console.warn('[App] 介面語言載入失敗（用中文）：', e));
            if (!hasBirthdate()) await showAgeGate();

            // 第一次使用：全新的使用者會看到一次可以略過的引導（形象、綁定、AI 服務）；舊使用者不受影響
            try { await (await import('./core/onboarding.js')).runFirstTimeOnboarding(); }
            catch (e) { console.warn('[App] 新手引導失敗（略過）：', e); }

            console.log('[App] 檢查並注入默認禁止詞...');
            const existingForbidden = await GlobalForbiddenDB.getAll();
            const existingNames = new Set((existingForbidden || []).map(f => f.name));
            const defaultForbidden = [
                {
                    name: '禁止將人物化',
                    content: '嚴禁使用將人物化的詞彙來描述使用者或角色，例如：變量、實驗、數據、測試、樣本、參數、數值、計算、分析、處理、輸入、輸出、程式、演算法、模型等。這些詞彙會將人物視為非人物的對象，嚴重暴露AI身份。一旦偵測到此類詞彙，必須立即使用符合角色語境的同義詞替換。',
                    priority: 'front',
                    enabled: true
                },
                {
                    name: '禁止實驗與數據詞彙',
                    content: '嚴禁使用與實驗或數據性質相關的詞語來描述人物，例如：實驗對象、數據點、變量、測試組、控制組、樣本、參數、觀測值、測量、實驗組、對照組等。在角色扮演中，人物是活生生的人，不是實驗品或數據。',
                    priority: 'front',
                    enabled: true
                },
                {
                    name: '禁止不健康體型詞彙',
                    content: '預設嚴格禁止使用描述不健康體型的詞彙，包括：鎖骨、腰窩、膝彎、腰線、曲線、A4腰、漫畫腿、竹竿、紙片人、骨瘦如柴、瘦得皮包骨、皮包骨、肋骨、馬甲線、蝴蝶骨、骨感、纖瘦、苗條到不真實、過瘦、極瘦、超瘦、瘦削、纖細、盈盈一握、不堪一握、盈盈腰肢、纖腰、蜂腰、蛇腰、柳葉腰、水蛇腰、A4紙、iPhone腰、馬甲、蜜桃臀、鉛筆腿、筷子腿、火腿腸、樹枝、竹籤、竹竿腿、網紅腿、少女腿、小孩腿、蘿蔔腿、雞爪、骷髏、骷髏手、骷髏腿、瘦弱、瘦小、乾癟。這些是不符合正常健康人體的描述。例外：僅當使用者「主動、明確」表示希望使用過瘦體型描述時，才可使用上述詞彙。若使用者沒有主動開啟，則嚴格禁止。',
                    priority: 'front',
                    enabled: true
                },
                {
                    name: '尊重真實體型',
                    content: '角色必須嚴格閱讀並遵守使用者(user)的外觀描述和世界書中的身材設定。預設情況下，角色應描寫健康、正常的體型（有小腹、贅肉、自然曲線）。若使用者設定為較為圓潤、豐滿、健康體型，角色必須完全遵循該設定進行描述。僅當使用者「主動、明確」表示希望使用過瘦體型描述時，才可配合。每個人的身體都是獨特的，必須給予最大的尊重。',
                    priority: 'front',
                    enabled: true
                }
            ];
            let addedCount = 0;
            for (const entry of defaultForbidden) {
                if (!existingNames.has(entry.name)) {
                    await GlobalForbiddenDB.create(entry);
                    addedCount++;
                }
            }
            if (addedCount > 0) {
                console.log(`[App] 已注入 ${addedCount} 條新的默認禁止詞`);
            }

            console.log('[App] 載入設定...');
            const allSettings = await SettingsDB.getAll();
            const defaults = SettingsDB.getDefaults();
            const mergedSettings = { ...defaults, ...allSettings };
            console.log('[App] 設定載入完成');

            // 重要日子（生日、紀念日、節日）：建立「他想送你東西」的卡片，只建立卡片，不呼叫 AI；每天最多提醒一次
            setTimeout(async () => {
                try {
                    const { refreshProposals } = await import('./core/shopping-store.js');
                    const n = await refreshProposals();
                    const today = new Date().toDateString();
                    if (n > 0 && (await SettingsDB.get('shop_notified_day')) !== today) {
                        await SettingsDB.set('shop_notified_day', today);
                        createToast('💝 有人想送你東西，到「購物」看看');
                    }
                } catch (e) { console.warn('[App] 檢查重要日子失敗：', e); }
            }, 12000);

            // 角色每週存錢進共同基金（只有建立過基金的角色；很久沒開 App 最多補 4 週）
            setTimeout(async () => {
                try {
                    const { tickCharContributions } = await import('./core/fund-store.js');
                    const n = await tickCharContributions();
                    if (n > 0) createToast('🐷 共同基金有新的存款');
                } catch (e) { console.warn('[App] 共同基金更新失敗：', e); }
            }, 14000);

            // 角色月入：每個月第一次開 App，幫設了月入的角色請 AI 分配這個月怎麼花（沒設 API 就略過；一次最多 3 個角色）
            setTimeout(async () => {
                try {
                    const { settleAll } = await import('./core/char-income-store.js');
                    const n = await settleAll();
                    if (n > 0) createToast('💰 角色這個月的收支安排好了，到「設定 → Char 設定」看看');
                } catch (e) { console.warn('[App] 角色月入分配失敗：', e); }
            }, 16000);

            console.log('[App] 初始化記憶系統...');
            const memorySystem = new MemorySystem(memorySettingsFrom(mergedSettings));
            this.memorySystem = memorySystem;
            if (mergedSettings.memory_enabled) {
                console.log('[App] 啟動記憶系統...');
                memorySystem.start();
                // 遺忘／強化整理：手機 PWA 凌晨不會開著，所以啟動時補跑（24 小時內不重複）
                memorySystem.onSleepCycleDone = ts => SettingsDB.set('memory_last_sleep', ts);
                setTimeout(async () => {
                    try { await memorySystem.runSleepCycleIfDue({ lastRun: await SettingsDB.get('memory_last_sleep') }); }
                    catch (e) { console.warn('[App] 記憶整理失敗：', e); }
                }, 20000);
                // 記憶消化：有設定專用 API 才自動做（避免悄悄花掉聊天 API 的額度）；啟動後 30 秒一次，之後每 15 分鐘，只在畫面開著時
                const digestTick = async () => {
                    const ms = window.App?.memorySystem;
                    if (document.hidden || !ms?.settings?.digest?.dedicated) return;
                    try { await ms.digestPending(); } catch (e) { console.warn('[App] 記憶消化失敗：', e); }
                };
                setTimeout(digestTick, 30000);
                setInterval(digestTick, 15 * 60 * 1000);
            }
            console.log('[App] 記憶系統初始化完成');
            // 與 Discord 機器人的記憶同步（每 30 分鐘最多一次，沒設定 Worker 網址就略過），不阻塞啟動
            setTimeout(() => import('./core/discord-memory-sync.js').then(m => m.autoSyncMemories()).catch(() => {}), 8000);
            // 跨裝置活動紀錄：已啟用的話啟動後同步一次，並依設定定時同步（之前只有打開設定頁才會連線）
            setTimeout(() => import('./core/cross-device/sync-manager.js').then(m => m.startBackgroundSync()).catch(() => {}), 6000);
            // 遊戲偵測（設定 → Discord 整合，預設關閉）：啟動後、每 5 分鐘、回到前景時拉一次；沒開啟就什麼都不做，3 分鐘內不重複
            const pullPresence = () => import('./core/discord-presence.js').then(m => m.pullDiscordPresence()).catch(() => {});
            setTimeout(pullPresence, 9000);
            setInterval(pullPresence, 5 * 60 * 1000);
            document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pullPresence(); });
            // 角色主動找你（Char 設定，預設關閉）：啟動後、回到前景時檢查一次；沒有角色開啟就不會呼叫 AI，10 分鐘內不重複
            const pingTick = () => import('./core/char-ping-live.js').then(m => m.pingTick()).catch(() => {});
            setTimeout(pingTick, 18000);
            document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pingTick(); });
            // 推播（設定 → 推播通知，預設關閉）：沒開就什麼都不做
            const pushTick = () => import('./core/char-ping-live.js').then(m => m.pushTick()).catch(() => {});
            pushTick(); // 一開就先把時間到的訊息放進聊天室，趕在使用者回話之前
            setInterval(pushTick, 30000);
            document.addEventListener('visibilitychange', pushTick);

            console.log('[App] 註冊路由...');
            await registerRoutes();
            console.log('[App] 路由註冊完成');

            initMotion(this.getAppContainer());
            this.showLockScreen();

            Router.on('/', async () => {
                Router.navigate('/home');
            });

            Router.on('/home', async () => {
                if (!this.isLocked) {
                    const app = this.getAppContainer();
                    app.innerHTML = '';
                    const seq = Router.seq;
                    try {
                        this.homeScreenEl = await HomeScreen.create();
                        if (this.homeScreenEl && seq === Router.seq) {
                            app.appendChild(this.homeScreenEl);
                        }
                    } catch (err) {
                        console.error('Failed to create home screen:', err);
                        window.showError({
                            message: '無法創建主畫面: ' + err.message,
                            title: '主畫面錯誤',
                            details: err.stack
                        });
                    }
                }
            });

            Router.start(true);

            initAssistiveTouch().catch(e => console.warn('[App] 輔助觸控初始化失敗:', e));

            console.log('[App] 初始化活動 API...');
            initActivityAPI();

            console.log('[App] 啟動紫微斗數懶加載器...');
            ziweiLazyLoader.startDayChangeDetection();

            console.log('[App] 檢查自動備份...');
            backupManager.checkAndAutoBackup().catch(e => {
                console.warn('[App] 自動備份檢查失敗:', e);
            });

            this.registerServiceWorker();
            this.setupInstallPrompt();

            console.log('[App] 應用初始化完成');
        } catch (error) {
            console.error('[App] 初始化失敗:', error);
            window.showError({
                message: '應用初始化失敗: ' + error.message,
                title: '初始化錯誤',
                details: error.stack
            });
        }
    },

    getAppContainer() {
        return this.appContainer || document.getElementById('app');
    },

    showLockScreen() {
        const app = this.getAppContainer();
        app.innerHTML = '';

        this.lockScreenEl = LockScreen.create({
            onUnlock: () => this.unlock()
        });
        app.appendChild(this.lockScreenEl);
        this.isLocked = true;
    },

    async unlock() {
        if (this.lockScreenEl) {
            LockScreen.destroy();
        }

        this.isLocked = false;

        const app = this.getAppContainer();
        app.innerHTML = '';

        try {
            this.homeScreenEl = await HomeScreen.create();
            if (this.homeScreenEl) {
                app.appendChild(this.homeScreenEl);
            }
        } catch (err) {
            console.error('Failed to create home screen:', err);
        }

        // 從外部網站（例如 Google 登入）回來時，解鎖後回到原本要去的頁面，不是一律回主畫面
        window.location.hash = this.returnTo || '/home';
        this.returnTo = null;
    },

    lock() {
        if (this.currentPageCleanup) {
            this.currentPageCleanup();
            this.currentPageCleanup = null;
        }

        Router.navigate('/home');
        this.showLockScreen();
    },

    createPhoneFrame() {
        document.body.classList.add('desktop-mode');

        const frame = createElement('div', 'phone-frame');

        const notch = createElement('div', 'phone-notch');
        notch.appendChild(createElement('div', 'phone-notch-speaker'));
        notch.appendChild(createElement('div', 'phone-notch-camera'));
        frame.appendChild(notch);

        const screen = createElement('div', 'phone-screen');
        // App 的 100vh 是視窗高度，不是手機外框的高度：把外框內的實際高度存成 --app-h 讓各 App 的 CSS 使用
        // #app 可能被外觀設定的「文字大小」放大或縮小（zoom），裡面的高度要換算成同一個尺度才剛好填滿外框
        const syncHeight = () => {
            const zoom = parseFloat(getComputedStyle(appContainer).zoom) || 1;
            screen.style.setProperty('--app-h', screen.clientHeight / zoom + 'px');
        };
        if (typeof ResizeObserver === 'function') new ResizeObserver(syncHeight).observe(screen);
        window.addEventListener('resize', syncHeight);

        const appContainer = createElement('div', '');
        appContainer.id = 'app';
        screen.appendChild(appContainer);

        frame.appendChild(screen);

        const homeIndicator = createElement('div', 'phone-home-indicator');
        frame.appendChild(homeIndicator);

        document.body.appendChild(frame);

        const existingApp = document.getElementById('app');
        if (existingApp && existingApp !== appContainer) {
            existingApp.removeAttribute('id');
            existingApp.remove();
        }

        this.appContainer = appContainer;
        this.phoneFrame = frame;
    },

    async registerServiceWorker() {
        if ('serviceWorker' in navigator) {
            // 第一次安裝（還沒有 SW 控制這個頁面）：頁面已經是最新的檔案，SW 接管時不用重新載入，否則第一次使用時畫面會突然重載、打到一半的字就不見
            let controlled = !!navigator.serviceWorker.controller; // 第一次安裝時載入的頁面還沒有人控制：第一次接管（clients.claim）記下來就好，之後換新版才重新載入
            try {
                const registration = await navigator.serviceWorker.register('/siios/sw.js', {
                    updateViaCache: 'none'
                });
                console.log('ServiceWorker registered:', registration.scope);

                // 主動檢查 SW 更新（iOS 不會自動檢查）
                // 更新檢查失敗（沒網路、行動網路不穩、GitHub 暫時連不上）很常見，不該跳出錯誤視窗：下次再檢查就好
                let lastCheck = 0;
                const checkUpdate = () => { lastCheck = Date.now(); return registration.update().catch(e => console.warn('[SW] 更新檢查失敗（稍後會再試）：', e?.message || e)); };
                checkUpdate();
                setInterval(checkUpdate, 1000 * 60 * 30);
                // iOS 的計時器在 App 退到背景時會停住，所以從背景切回來時也檢查一次（1 分鐘內不重複）
                document.addEventListener('visibilitychange', () => {
                    if (document.visibilityState === 'visible' && Date.now() - lastCheck > 60 * 1000) checkUpdate();
                });

                // 當新 SW 安裝完成等待時，通知它接管
                if (registration.waiting) {
                    registration.waiting.postMessage({ type: 'SKIP_WAITING' });
                }

                registration.addEventListener('updatefound', () => {
                    const newWorker = registration.installing;
                    newWorker.addEventListener('statechange', () => {
                        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                            console.log('[SW] New version available, activating');
                            newWorker.postMessage({ type: 'SKIP_WAITING' });
                        }
                    });
                });
            } catch (error) {
                console.warn('ServiceWorker registration failed:', error);
            }

            // 當新 SW 接管後重新載入頁面，確保取得最新資源
            let reloadPending = false;
            navigator.serviceWorker.addEventListener('controllerchange', () => {
                if (!controlled) { controlled = true; return; }
                if (reloadPending) return;
                reloadPending = true;
                console.log('[SW] New controller activated, reloading');
                // 正在輸入框裡打字時先不重新載入（打到一半的字會不見），每 3 秒再看一次；App 在背景或沒在打字就直接換新版
                const reloadWhenSafe = () => {
                    const el = document.activeElement;
                    const typing = el && (/^(INPUT|TEXTAREA)$/.test(el.tagName) || el.isContentEditable) && String(el.value ?? el.textContent ?? '') !== '';
                    if (typing && document.visibilityState === 'visible') return setTimeout(reloadWhenSafe, 3000);
                    window.location.reload();
                };
                reloadWhenSafe();
            });
        }
    },

    setupInstallPrompt() {
        let deferredPrompt;

        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredPrompt = e;

            const installBtn = document.createElement('button');
            installBtn.className = 'ios-btn ios-btn-primary fixed bottom-24 left-1/2 -translate-x-1/2 z-50 shadow-lg';
            installBtn.innerHTML = '<span class="material-symbols-outlined mr-1">install_mobile</span> 安裝 App';
            installBtn.onclick = async () => {
                installBtn.remove();
                deferredPrompt.prompt();
                const { outcome } = await deferredPrompt.userChoice;
                console.log('Install prompt:', outcome);
                deferredPrompt = null;
            };
            document.body.appendChild(installBtn);
        });
    },

    async handleRoute() {
        await Router.handleRoute();
    },

    navigate(path) {
        Router.navigate(path);
    },

    back() {
        Router.back();
    }
};

document.addEventListener('DOMContentLoaded', () => {
    App.init();
});

window.App = App;