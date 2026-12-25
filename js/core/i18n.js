// 介面語言。程式裡的字是繁體中文；英文用對照表（js/i18n/en/），畫面上的字出現時整段比對換掉，各個 App 不用改。
// 沒收錄的字照原樣顯示。使用者和角色寫的內容不翻（見 SKIP），存進資料庫的東西完全不受影響。
export const LANG_KEY = 'sx_ui_lang';
const CJK = /[\u3400-\u9fff]/;

export function getLang() {
    try { return globalThis.localStorage?.getItem(LANG_KEY) === 'en' ? 'en' : 'zh'; } catch { return 'zh'; }
}
export function setLang(lang) {
    try { localStorage.setItem(LANG_KEY, lang === 'en' ? 'en' : 'zh'); } catch { /* 私密模式存不了就算了 */ }
}
// 還沒選過的新使用者：裝置語言不是中文就用英文
export const langForNewUser = navLang => (!navLang || /^zh\b/i.test(navLang) ? 'zh' : 'en');

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// dict：{ 原文: 英文 }。原文裡的 {} 代表會變的部分，英文裡用 {} 依序填回，或 {1}{2} 指定順序
export function makeTranslator(dict) {
    const exact = new Map(), patterns = [];
    for (const [k, v] of Object.entries(dict)) {
        const key = k.trim();
        if (!key.includes('{}')) { exact.set(key, v); continue; }
        const parts = key.split('{}');
        patterns.push({ re: new RegExp('^' + parts.map(escapeRe).join('([\\s\\S]*?)') + '$'), v, weight: parts.join('').length });
    }
    patterns.sort((a, b) => b.weight - a.weight); // 固定字多的句型先比
    function translate(text, depth = 0) {
        if (!CJK.test(text)) return null;
        const core = text.trim();
        let out = exact.get(core);
        for (let p = 0; out === undefined && p < patterns.length; p++) {
            const m = patterns[p].re.exec(core);
            if (!m) continue;
            let next = 1;
            out = patterns[p].v.replace(/\{(\d*)\}/g, (_, n) => {
                const got = m[n ? Number(n) : next++] ?? '';
                return depth < 2 ? (translate(got, depth + 1) ?? got) : got;
            });
        }
        if (out === undefined) return null;
        return text.match(/^\s*/)[0] + out + text.match(/\s*$/)[0];
    }
    return translate;
}

// ───── 畫面 ─────
// 使用者／角色的內容與輸入框：不翻裡面的字
const SKIP = '[data-no-i18n], .kakao-bubble-text, .kakao-chat-cell-name, .kakao-message-name, [contenteditable="true"]';
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

function textNode(node, tr) {
    const p = node.parentElement;
    if (!p || p.closest(SKIP) || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName)) return;
    const out = tr(node.nodeValue);
    if (out !== null && out !== node.nodeValue) node.nodeValue = out;
}
function attributes(el, tr) {
    if (el.closest(SKIP)) return;
    for (const a of ATTRS) {
        const v = el.getAttribute(a);
        if (v === null) continue;
        const out = tr(v);
        if (out !== null && out !== v) el.setAttribute(a, out);
    }
}
function tree(node, tr) {
    if (node.nodeType === 3) return textNode(node, tr);
    if (node.nodeType !== 1) return;
    attributes(node, tr);
    if (node.tagName === 'SCRIPT' || node.tagName === 'STYLE') return;
    for (const child of node.childNodes) tree(child, tr);
}

// 開始翻譯整個頁面，之後新增或改掉的字也跟著翻
export function translatePage(tr, doc = document) {
    tree(doc.documentElement, tr);
    new MutationObserver(list => {
        for (const m of list) {
            if (m.type === 'childList') m.addedNodes.forEach(n => tree(n, tr));
            else if (m.type === 'characterData') textNode(m.target, tr);
            else attributes(m.target, tr);
        }
    }).observe(doc.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

// 開啟 App 時呼叫一次。中文介面什麼都不做（對照表也不載入）
export async function initI18n({ newUser = false } = {}) {
    try {
        if (newUser && localStorage.getItem(LANG_KEY) === null) setLang(langForNewUser(navigator.language));
    } catch { /* 沒有 localStorage 就維持中文 */ }
    if (getLang() !== 'en') return;
    const { default: dict } = await import('../i18n/en/index.js');
    const tr = makeTranslator(dict);
    document.documentElement.lang = 'en';
    translatePage(tr);
    for (const name of ['alert', 'confirm', 'prompt']) {
        const native = window[name].bind(window);
        window[name] = (msg, ...rest) => native(tr(String(msg ?? '')) ?? msg, ...rest);
    }
}

// ───── AI ─────
const REPLY_EN = '\n\n[Reply language: English. Write all natural-language text in English, even if the instructions above are in Chinese or ask for Chinese. Keep required JSON keys, tags, fixed option values and output formats exactly as specified.]';

// 送給 AI 之前套上：英文介面時要求用英文回。回傳新的陣列，原本的訊息（會存檔的）不動
export function withReplyLanguage(messages, lang = getLang()) {
    if (lang !== 'en' || !Array.isArray(messages)) return messages;
    const i = messages.map(m => m.role).lastIndexOf('user');
    if (i < 0) return [...messages, { role: 'system', content: REPLY_EN.trim() }];
    const m = messages[i];
    const content = Array.isArray(m.content) ? [...m.content, { type: 'text', text: REPLY_EN.trim() }] : (m.content ?? '') + REPLY_EN;
    return messages.map((x, k) => (k === i ? { ...m, content } : x));
}
