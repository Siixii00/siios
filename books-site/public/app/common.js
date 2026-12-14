// 書庫網頁共用的小工具：建 DOM、呼叫 API、人機驗證（Turnstile）、確認對話框
export const cfg = window.SIIOS_BOOKS || {};
export const $ = (sel, root = document) => root.querySelector(sel);

// h('div', { class: 'box', text: '…', onclick }, 子節點…)：一律用 textContent，內容不會被當成 HTML
export function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
        else if (['value', 'checked', 'disabled', 'open'].includes(k)) el[k] = v;
        else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
}
export const box = (kind, ...kids) => h('div', { class: `box ${kind}` }, ...kids);
// 給原生的 append／replaceChildren 用：它們會把 null 印成文字「null」（h() 自己會略過）
export const present = (...kids) => kids.filter(k => k != null && k !== false);

export function navBar(current) {
    const link = (href, text, id) => h('a', { href, ...(id === current ? { 'aria-current': 'page' } : {}) }, text);
    return h('nav', {}, link('./', '取用', 'read'), link('author.html', '我要上傳（作者）', 'author'), link('claim.html', '我是原作者', 'claim'));
}

// 呼叫書庫 API：回傳 { status, data }。網路失敗丟 Error
export async function api(method, path, { headers = {}, body, json } = {}) {
    const base = String(cfg.api || '').replace(/\/+$/, '');
    if (!base) throw new Error('書庫 API 網址還沒有設定（books-site/public/config.js 的 api）');
    const init = { method, headers: { ...headers }, cache: 'no-store' };
    if (json !== undefined) { init.body = JSON.stringify(json); init.headers['content-type'] = 'application/json'; }
    else if (body !== undefined) init.body = body;
    let res;
    try { res = await fetch(base + path, init); } catch { throw new Error('連不上書庫，請確認網路'); }
    let data = null; try { data = await res.json(); } catch { /* 沒有 JSON 內容 */ }
    return { status: res.status, data };
}
export const apiError = r => (r.data && r.data.message) || `書庫回應了錯誤（${r.status}）`;

// 人機驗證：每個 token 只能用一次，所以用完要 reset() 再等下一個。沒設 Site key 時什麼都不做（伺服器會拒絕）
let scriptPromise;
const loadTurnstile = () => (scriptPromise ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; s.onload = res; s.onerror = () => rej(new Error('載入人機驗證失敗'));
    document.head.append(s);
}));
export function turnstile(container) {
    let token = '', widget = null;
    const waiters = [];
    const set = t => { token = t || ''; if (token) waiters.splice(0).forEach(w => w()); };
    if (!cfg.turnstileSiteKey) {
        container.append(h('p', { class: 'muted', text: '（人機驗證還沒設定：config.js 的 turnstileSiteKey）' }));
        return { take: async () => '', reset() {} };
    }
    loadTurnstile().then(() => { widget = window.turnstile.render(container, { sitekey: cfg.turnstileSiteKey, callback: set, 'expired-callback': () => set(''), 'error-callback': () => set('') }); })
        .catch(e => container.append(h('p', { class: 'muted', text: e.message })));
    return {
        async take() { if (!token) await new Promise(r => waiters.push(r)); const t = token; token = ''; return t; },
        reset() { token = ''; if (widget != null && window.turnstile) window.turnstile.reset(widget); }
    };
}

// 自己的確認對話框（不用 window.confirm：手機上常被擋，也不好測）。回傳 true／false
export function askConfirm(message, { ok = '確定', cancel = '取消', danger = false } = {}) {
    return new Promise(resolve => {
        const done = v => { overlay.remove(); resolve(v); };
        const overlay = h('div', { class: 'overlay', role: 'dialog', id: 'confirm-dialog' }, h('div', { class: 'dialog' },
            h('p', { id: 'confirm-text', text: message }),
            h('div', { class: 'row' }, h('button', { id: 'confirm-ok', class: danger ? 'danger' : 'primary', onclick: () => done(true), text: ok }), h('button', { id: 'confirm-cancel', onclick: () => done(false), text: cancel }))));
        document.body.append(overlay);
    });
}
export const copyText = async text => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } };
export const fmtDate = ms => (ms ? new Date(ms).toLocaleString('zh-TW', { hour12: false }) : '');
export const FOOTER = () => h('footer', {}, h('p', {}, '書庫只存加密後的內容，看不到你的資源包，也推不出金鑰。沒有帳號、沒有 cookie、不記錄誰讀了什麼。'), h('p', {}, h('a', { href: (cfg.appUrl || '#') + 'terms.html' }, '使用條款'), ' · ', h('a', { href: (cfg.appUrl || '#') + 'privacy.html' }, '隱私權政策')));
