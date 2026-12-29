const Router = {
    routes: [],
    beforeLeaveHooks: [],
    history: [],
    seq: 0, // 每換一次頁加一；頁面畫完時號碼不一樣，代表使用者已經換到別頁，結果要丟掉

    on(pattern, handler) {
        this.routes.push({ pattern, handler });
    },
    
    navigate(path) {
        const current = window.location.hash.slice(1) || '/home';
        if (path === current) { this.refresh(); return; } // 網址沒變不會有 hashchange，直接重畫（開關、清單才會更新）
        this.history.push(current);
        window.location.hash = path;
    },

    // 重畫目前這一頁，保留捲到的位置
    async refresh() {
        const scrolled = [...document.querySelectorAll('#app *')].filter(el => el.scrollTop > 0).map(el => [el.tagName, el.className, el.scrollTop]);
        await this.handleRoute();
        for (const [tag, cls, top] of scrolled) {
            const el = [...document.querySelectorAll('#app ' + tag)].find(x => x.className === cls);
            if (el) el.scrollTop = top;
        }
    },

    // 新畫面做好了才換掉舊的（先清空再等，讀資料一卡住整頁就是一片白）。做好之前已經換頁就丟掉；超過 slowMs 還沒好就叫 onSlow
    async mount(container, create, onSlow, slowMs = 8000) {
        const seq = this.seq;
        const timer = onSlow && setTimeout(() => { if (seq === this.seq) onSlow(); }, slowMs);
        try {
            const el = await create();
            if (el && seq === this.seq) {
                container.innerHTML = '';
                container.appendChild(el);
            }
        } finally {
            clearTimeout(timer);
        }
    },

    back() {
        // 手機本身的返回鍵走瀏覽器紀錄，不會收掉這裡的紀錄：和現在同一頁的跳過，不然按了像沒反應
        const current = window.location.hash.slice(1);
        while (this.history.length && this.history[this.history.length - 1] === current) this.history.pop();
        if (this.history.length > 0) {
            const prev = this.history.pop();
            window.location.hash = prev;
        } else {
            this.navigate('/home');
        }
    },

    // 「回上一層」的按鈕（子頁回自己那一區的首頁）用這個，不要用 navigate：navigate 會把子頁記成「上一頁」，
    // 上一層再按返回又跳回子頁，兩頁來回、永遠回不到主畫面
    up(parent) {
        if (this.history[this.history.length - 1] === parent) this.back();
        else window.location.hash = parent;
    },

    match(hash) {
        for (const route of this.routes) {
            const paramNames = [];
            const regexPattern = route.pattern.replace(/:(\w+)/g, (_, name) => {
                paramNames.push(name);
                return '([^/]+)';
            });
            
            const regex = new RegExp(`^${regexPattern}$`);
            const match = hash.match(regex);
            
            if (match) {
                const params = {};
                paramNames.forEach((name, i) => {
                    params[name] = decodeURIComponent(match[i + 1]);
                });
                return { handler: route.handler, params };
            }
        }
        return null;
    },
    
    // 換頁時移除上一頁留在 <body> 上的彈窗（直接 appendChild 到 body 的 modal／overlay 不會隨頁面一起消失，會蓋在下一個頁面上）
    sweepOverlays() {
        for (const el of [...document.body.children]) {
            if (el.id === 'app' || el.id === 'toast-container' || /^(SCRIPT|STYLE|LINK)$/.test(el.tagName)) continue;
            if (el.hasAttribute('data-keep') || (el.id || '').startsWith('debug-logger')) continue;
            const cls = typeof el.className === 'string' ? el.className : '';
            if (/(^|s)sx/.test(cls) || /(^|s)sx/.test(el.id || '')) continue; // 系統介面（狀態列、導覽列、外觀編輯器…）
            if (/modal|overlay|backdrop|dialog|sheet|inset-0/i.test(cls) || (el.tagName === 'INPUT' && el.type === 'file')) el.remove();
        }
        // 底部面板掛在 #app 裡，會直接被新頁面蓋掉；先通知它，等待中的確認框才能回覆「取消」
        for (const el of document.querySelectorAll('.kakao-bottom-sheet-overlay')) el.dispatchEvent(new Event('swept'));
    },

    async handleRoute() {
        if (window.App && window.App.isLocked) return;
        this.sweepOverlays();
        this.seq++;

        const hash = window.location.hash.slice(1) || '/home';
        const matched = this.match(hash);
        
        if (matched) {
            await matched.handler(matched.params);
        } else if (hash !== '/home') {
            this.navigate('/home');
        }
    },

    beforeLeave(callback) {
        this.beforeLeaveHooks.push(callback);
    },
    
    async runBeforeLeave() {
        for (const hook of this.beforeLeaveHooks) {
            const result = await hook();
            if (result === false) {
                return false;
            }
        }
        return true;
    },
    
    start(silent) {
        window.addEventListener('hashchange', async () => {
            if (await this.runBeforeLeave()) {
                this.beforeLeaveHooks = [];
                await this.handleRoute();
            } else {
                window.history.forward();
            }
        });
        
        if (!silent) {
            this.handleRoute();
        }
    }
};

export default Router;