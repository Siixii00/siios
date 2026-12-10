// 注入每個頁面的偵測函式（由 context.addInitScript 載入）：找出可點元素、滾到畫面中、檢查有沒有被蓋住、記錄點擊前後的狀態
(() => {
    if (window.__sweep) return;
    const STD = 'button, a[href], [role=button], [role=tab], [role=switch], [role=menuitem], [role=checkbox], [role=option], summary, input:not([type=hidden]):not([type=file]), select, textarea, [onclick]';
    const CHROME = '.sx-statusbar, .sx-navbar, .sx-shade, .sx-recents, #debug-logger-btn, #debug-logger-container, #toast-container';
    const OVERLAY = '[class*="modal"], [class*="overlay"], [class*="sheet"], [class*="dialog"], [class*="popup"], [class*="backdrop"], [role=dialog]';
    let mut = 0, obs = null, last = null;
    const ensureObs = () => { if (obs || !document.documentElement) return; obs = new MutationObserver(l => { mut += l.length; }); obs.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true }); };
    const vis = e => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.display === 'none' || +cs.opacity <= 0.05) return false; for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const c = getComputedStyle(a); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity <= 0.05) return false; } return true; };
    const text = e => (e.getAttribute('aria-label') || e.title || e.innerText || e.value || e.placeholder || e.getAttribute('alt') || e.type || '').replace(/\s+/g, ' ').trim().slice(0, 24);
    const desc = e => !e ? '' : e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 3).join('.') : '');
    const st = e => !e ? '' : e.tagName === 'INPUT' || e.tagName === 'SELECT' || e.tagName === 'TEXTAREA' ? [e.checked, e.value].join('|') : e.tagName === 'SUMMARY' ? String(e.parentElement.open) : '';
    const bigFixed = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return (cs.position === 'fixed' || cs.position === 'absolute') && r.width * r.height >= innerWidth * innerHeight * 0.2; };
    const SKIPTOP = /^(SCRIPT|STYLE|LINK)$/;
    const overlays = () => { const set = new Set([...document.querySelectorAll(OVERLAY)].filter(e => vis(e) && bigFixed(e))); for (const e of document.body.children) if (e.id !== 'app' && e.id !== 'toast-container' && !SKIPTOP.test(e.tagName) && !e.closest(CHROME) && !String(e.className).includes('phone-') && vis(e) && bigFixed(e)) set.add(e); return set.size; };
    const gather = (scope) => {
        ensureObs();
        const root = scope ? document.querySelector(scope) || document.body : document.body;
        const all = [...root.querySelectorAll('*')].filter(e => !e.closest(CHROME) && vis(e));
        const std = all.filter(e => e.matches(STD) && !e.disabled && getComputedStyle(e).pointerEvents !== 'none');
        const stdSet = new Set(std);
        const ptr = all.filter(e => !stdSet.has(e) && getComputedStyle(e).cursor === 'pointer');
        const ptrSet = new Set(ptr);
        const keep = ptr.filter(e => { for (let p = e.parentElement; p; p = p.parentElement) if (stdSet.has(p) || ptrSet.has(p)) return false; return true; });
        const els = [...std, ...keep].sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1));
        const seen = {};
        window.__cand = els.map(e => { const base = e.tagName.toLowerCase() + '|' + text(e); seen[base] = (seen[base] || 0) + 1; return { e, key: base + '#' + seen[base] }; });
        return window.__cand.map(({ e, key }) => { const r = e.getBoundingClientRect(); return { key, tag: e.tagName.toLowerCase(), type: e.type || '', text: text(e), w: Math.round(r.width), h: Math.round(r.height), ptr: stdSet.has(e) ? 0 : 1 }; });
    };
    const prep = (key, scope) => {
        gather(scope);
        const c = window.__cand.find(x => x.key === key);
        if (!c) return { found: false };
        const el = c.e; last = el;
        el.scrollIntoView({ block: 'center', inline: 'center' });
        const r = el.getBoundingClientRect();
        const cx = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1), cy = Math.min(Math.max(r.top + r.height / 2, 1), innerHeight - 1);
        const top = document.elementFromPoint(cx, cy);
        const hit = !!top && (top === el || el.contains(top) || top.contains(el));
        mut = 0;
        const off = r.right <= 0 || r.left >= innerWidth || r.bottom <= 0 || r.top >= innerHeight;
        const outW = Math.max(0, -r.left) + Math.max(0, r.right - innerWidth);
        const cls = String(el.className || '') + ' ' + (el.getAttribute('aria-selected') || '') + ' ' + (el.getAttribute('aria-current') || '') + ' ' + (el.getAttribute('aria-pressed') || '');
        return { found: true, off, selected: /(^|s)(active|selected|current|on|true)(s|$)/.test(cls), act: desc(document.activeElement), cx, cy, w: Math.round(r.width), h: Math.round(r.height), hit, cover: hit ? '' : desc(top), toast: !!(top && top.closest('.toast, #toast-container')), clipped: outW > r.width * 0.25 && !off, st: st(el), ov: overlays(), hash: location.hash, el: desc(el) };
    };
    const after = () => ({ act: desc(document.activeElement), hash: location.hash, mut, ov: overlays(), st: st(last), alive: !!document.body && !!window.App, locked: !!(window.App && window.App.isLocked), still: !!(last && last.isConnected) });
    // 頁面檢查：橫向捲動、壞圖、空白頁、載入失敗畫面
    const pageCheck = () => {
        const out = { overflow: document.documentElement.scrollWidth > innerWidth + 1 || document.body.scrollWidth > innerWidth + 1, sw: document.documentElement.scrollWidth, vw: innerWidth };
        out.brokenImgs = [...document.querySelectorAll('img')].filter(i => vis(i) && i.complete && i.naturalWidth === 0 && i.src && !i.src.startsWith('data:')).map(i => i.src.slice(0, 80)).slice(0, 5);
        const app = document.getElementById('app'); out.textLen = (app ? app.innerText : document.body.innerText).trim().length;
        out.failed = /載入失敗/.test(document.body.innerText) ? document.body.innerText.match(/載入失敗[\s\S]{0,60}/)[0].replace(/\s+/g, ' ') : '';
        out.app = document.body.dataset.app || '';
        // 比視窗寬的可見元素（排除可橫向捲動容器內的內容）
        const wide = []; for (const e of document.querySelectorAll('#app *')) { if (!vis(e)) continue; const r = e.getBoundingClientRect(); if (r.right > innerWidth + 2 && r.left < innerWidth - 4 && r.width < innerWidth * 3) { let p = e.parentElement, scroll = false; while (p && p.id !== 'app') { const o = getComputedStyle(p).overflowX; if ((o === 'auto' || o === 'scroll' || o === 'hidden') && p.getBoundingClientRect().right <= innerWidth + 2) { scroll = true; break; } p = p.parentElement; } if (!scroll) wide.push(desc(e) + '→' + Math.round(r.right)); } if (wide.length >= 4) break; }
        out.wide = wide;
        // 頁面可橫向捲動時，列出「沒被祖先裁掉、右邊界超出螢幕寬度」的元素（手機 Chrome 會因此多出可橫向捲動的範圍）
        if (out.overflow) {
            const clipped = e => { for (let p = e.parentElement; p && p !== document.documentElement; p = p.parentElement) if (p !== document.body && /(hidden|auto|scroll|clip)/.test(getComputedStyle(p).overflowX)) return true; return false; };
            out.offenders = []; let first = null;
            for (const e of document.querySelectorAll('body *')) { const r = e.getBoundingClientRect(); if (r.width < 1 || r.right <= innerWidth + 1) continue; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || clipped(e)) continue; first = first || e; out.offenders.push(desc(e) + ' right=' + Math.round(r.right) + ' w=' + Math.round(r.width) + ' pos=' + cs.position); if (out.offenders.length >= 6) break; }
            // 第一個超出去的元素，從它往上每一層的位置、左邊距、內距、transform，加上視窗資訊：用來找出「整塊內容往右偏 22px」是誰造成的
            if (first) {
                const chain = [];
                for (let e = first; e && e !== document.documentElement; e = e.parentElement) { const cs = getComputedStyle(e); chain.push(desc(e) + ' left=' + Math.round(e.getBoundingClientRect().left) + ' ml=' + cs.marginLeft + ' pl=' + cs.paddingLeft + (cs.transform !== 'none' ? ' transform=' + cs.transform : '') + (cs.zoom && cs.zoom !== '1' ? ' zoom=' + cs.zoom : '') + ' pos=' + cs.position); }
                const vv = window.visualViewport;
                // 第一個超出去的元素的父層與它的所有兄弟（誰在它前面佔了 22px？）、正在跑的動畫
                const par = first.parentElement;
                const kids = par ? [...par.children].slice(0, 10).map(k => { const cs = getComputedStyle(k), r = k.getBoundingClientRect(); return desc(k) + ' x=' + Math.round(r.left) + ' w=' + Math.round(r.width) + ' disp=' + cs.display + ' pos=' + cs.position; }) : [];
                out.geo = { parentDisplay: par ? getComputedStyle(par).display + '/' + getComputedStyle(par).flexDirection : '', kids, animTargets: document.getAnimations().slice(0, 4).map(a => (a.effect && a.effect.target ? desc(a.effect.target) : '?') + ' ' + (a.animationName || a.transitionProperty || a.constructor.name) + ' ' + a.playState), chain, sx: scrollX, clientW: document.documentElement.clientWidth, htmlLeft: Math.round(document.documentElement.getBoundingClientRect().left), vv: vv ? { w: Math.round(vv.width), offsetLeft: Math.round(vv.offsetLeft), pageLeft: Math.round(vv.pageLeft), scale: vv.scale } : null, anims: document.getAnimations().length, hidden: document.hidden };
            }
        }
        return out;
    };
    // 把目前最上層的彈窗標起來（data-sw-top），之後只在它裡面找可點元素
    const markTop = () => {
        document.querySelectorAll('[data-sw-top]').forEach(e => e.removeAttribute('data-sw-top'));
        const o = [...document.querySelectorAll(OVERLAY)].filter(e => vis(e) && bigFixed(e));
        if (!o.length) return false;
        o.sort((a, b) => (+getComputedStyle(a).zIndex || 0) - (+getComputedStyle(b).zIndex || 0));
        o.at(-1).setAttribute('data-sw-top', '1');
        return true;
    };
    const SUBMIT = /^(儲存|保存|新增|建立|確定|確認|送出|發佈|發布|加入|完成|提交|匯入|新增記憶|儲存設定|套用|save|add|create|ok|submit)/i, NOT = /取消|刪除|關閉|清除|移除|登出|重設/;
    const fill = scope => {
        const root = scope ? document.querySelector(scope) || document.body : document.body; let n = 0;
        for (const e of root.querySelectorAll('input, textarea, select')) {
            if (!vis(e) || e.disabled || e.readOnly) continue; const t = (e.type || '').toLowerCase();
            if (e.tagName === 'SELECT') { if (e.options.length > 1) { e.selectedIndex = 1; e.dispatchEvent(new Event('change', { bubbles: true })); n++; } continue; }
            if (['checkbox', 'radio', 'file', 'hidden', 'button', 'submit', 'range', 'color', 'search'].includes(t)) continue;
            const val = t === 'number' ? '5' : t === 'email' ? 'test@example.com' : t === 'url' ? 'https://example.com' : t === 'date' ? '2026-12-10' : t === 'time' ? '12:00' : t === 'password' ? 'Test1234' : '測試' + n;
            const proto = e.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
            Object.getOwnPropertyDescriptor(proto, 'value').set.call(e, val); e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); n++;
        }
        const subs = gather(scope).filter(c => SUBMIT.test(c.text) && !NOT.test(c.text)).map(c => ({ key: c.key, text: c.text }));
        return { n, submit: subs };
    };
    window.__sweep = { gather, prep, after, pageCheck, overlays, desc, markTop, fill };
})();
