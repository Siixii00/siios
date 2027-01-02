// 介面語言。程式裡的字是繁體中文，畫面上的字出現時換掉，各個 App 不用改：
// 英日韓越泰用對照表（js/i18n/語言/），沒收錄的字照原樣顯示；簡體用 OpenCC 自動轉換（js/vendor/opencc-t2cn.js）。
// 使用者和角色寫的內容不動（見 SKIP），存進資料庫的東西完全不受影響。所以程式不可以「從畫面上讀字再存起來」。
export const LANG_KEY = 'sx_ui_lang';
const CJK = /[\u3400-\u9fff]/;

// zh＝繁體（原文）。名稱各用自己的文字寫，選語言的地方不轉換
export const LANGS = [['zh', '繁體中文'], ['zh-Hans', '简体中文'], ['en', 'English'], ['ja', '日本語'], ['ko', '한국어'], ['vi', 'Tiếng Việt'], ['th', 'ไทย']];
const known = lang => (LANGS.some(([id]) => id === lang) ? lang : 'zh');
export function getLang() {
    try { return known(globalThis.localStorage?.getItem(LANG_KEY)); } catch { return 'zh'; }
}
export function setLang(lang) {
    try { localStorage.setItem(LANG_KEY, known(lang)); } catch { /* 私密模式存不了就算了 */ }
}
// 還沒選過的新使用者：日韓越泰用自己的語言，其他非中文用英文；中國、新加坡、馬來西亞或標明簡體的用簡體
export function langForNewUser(navLang) {
    if (!navLang) return 'zh';
    const own = /^(ja|ko|vi|th)\b/i.exec(navLang);
    if (own) return own[1].toLowerCase();
    if (!/^zh\b/i.test(navLang)) return 'en';
    return /hans/i.test(navLang) || (/-(cn|sg|my)\b/i.test(navLang) && !/hant/i.test(navLang)) ? 'zh-Hans' : 'zh';
}

const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// dict：{ 原文: 英文 }。原文裡的 {} 代表會變的部分，英文裡用 {} 依序填回，或 {1}{2} 指定順序
export function makeTranslator(dict) {
    const exact = new Map(), patterns = [];
    for (const [k, v] of Object.entries(dict)) {
        const key = k.trim();
        if (!/\{n?\}/.test(key)) { exact.set(key, v); continue; }
        const parts = key.split(/\{n?\}/), holes = key.match(/\{n?\}/g); // {n} 只收數字（量詞句型用）
        // 固定字很少的句型（「現在{}」）容易撞到一般句子：緊貼中文字的空格只收沒有中文、或查得到的內容
        const few = (parts.join('').match(/[\u3400-\u9fff]/g) || []).length < 3;
        const strict = parts.slice(1).map((after, i) => few && (CJK.test(parts[i].slice(-1)) || CJK.test(after.slice(0, 1))));
        patterns.push({ re: new RegExp('^' + parts.map((p, i) => (i ? (holes[i - 1] === '{n}' ? '(\\d[\\d,.]*)' : '([\\s\\S]*?)') : '') + escapeRe(p)).join('') + '$'), v, strict, weight: parts.join('').length, part: parts.reduce((a, b) => (b.length > a.length ? b : a)) });
    }
    patterns.sort((a, b) => b.weight - a.weight); // 固定字多的句型先比
    function translate(text, depth = 0) {
        if (!CJK.test(text)) return null;
        const core = text.trim();
        let out = exact.get(core);
        for (let p = 0; out === undefined && p < patterns.length; p++) {
            if (!core.includes(patterns[p].part)) continue; // 連最長的固定字都沒有，不用跑正規式
            const m = patterns[p].re.exec(core);
            if (!m || patterns[p].strict.some((s, i) => s && CJK.test(m[i + 1]) && translate(m[i + 1], depth + 1) === null)) continue;
            let next = 1;
            out = patterns[p].v.replace(/\{(\d*)\}/g, (_, n) => {
                const got = m[n ? Number(n) : next++] ?? '';
                return depth < 2 ? (translate(got, depth + 1) ?? got) : got;
            });
        }
        if (out === undefined) {
            // 前面是圖示的詞（🍛咖哩雞飯）：圖示留著，只翻後面的字
            const icon = /^([\p{Extended_Pictographic}\uFE0F\u200D]+\s*)([\s\S]+)$/u.exec(core);
            const rest = icon && translate(icon[2], depth);
            if (!rest) return null;
            out = icon[1] + rest;
        }
        return text.match(/^\s*/)[0] + out + text.match(/\s*$/)[0];
    }
    return translate;
}

// OpenCC 的台灣用語→大陸用語；大陸不這樣說、它又沒換的幾個詞，轉換前先換掉（只放不會跨詞誤傷的）
const FIXES = [['帳號', '账号'], ['轉帳', '转账'], ['記帳', '记账'], ['暱', '昵'], ['儲值', '充值'], ['捲動', '滚动'], ['主畫面', '主屏幕'],
    // 繁體介面寫「他」（台灣不說 TA），簡體介面這幾句維持 TA
    ['交給他', '交給 TA'], ['請他點評', '請 TA 點評'], ['坐到他旁邊', '坐到 TA 旁邊'], ['他就會每週', 'TA 就會每週'],
    ['看他的手機（看完可以告訴他），或讓他看你的手機——他會翻', '看 TA 的手機（看完可以告訴 TA），或讓 TA 看你的手機——TA 會翻']];
// 整句沒有繁體字時不轉（本來就是簡體的內容再轉一次會走樣，例如「文件」變「文档」）；這幾個台灣詞繁簡同形，另外認
const TW_WORDS = /影片|程式|滑鼠|支援/;
export function makeSimplifier(OpenCC) {
    const chars = OpenCC.Converter({ from: 't', to: 'cn' });
    const phrases = OpenCC.Converter({ from: 'twp', to: 'cn' });
    return text => {
        if (!CJK.test(text) || (chars(text) === text && !TW_WORDS.test(text))) return null;
        return phrases(FIXES.reduce((s, [a, b]) => s.split(a).join(b), text));
    };
}

// ───── 畫面 ─────
// 使用者／角色的內容與輸入框：不翻裡面的字
const SKIP = '[data-no-i18n], .kakao-bubble-text, .kakao-chat-cell-name, .kakao-message-name, [contenteditable="true"]';
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

// 記下自己寫進去的值：畫面監看看到自己改的東西時不再處理一次
const written = new WeakMap();
function textNode(node, tr) {
    const p = node.parentElement;
    if (!p || p.closest(SKIP) || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName)) return;
    if (written.get(node) === node.nodeValue) return;
    const out = tr(node.nodeValue);
    if (out !== null && out !== node.nodeValue) { written.set(node, out); node.nodeValue = out; }
}
function attributes(el, tr) {
    if (el.closest(SKIP)) return;
    for (const a of ATTRS) {
        const v = el.getAttribute(a);
        if (v === null || written.get(el)?.[a] === v) continue;
        const out = tr(v);
        if (out !== null && out !== v) { written.set(el, { ...written.get(el), [a]: out }); el.setAttribute(a, out); }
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

let translator = null;
// 把程式內建的字換成目前介面語言（搜尋內建資料、或要存起來又顯示在不轉換區域的預設名稱用）
export const localText = text => translator?.(String(text)) ?? String(text);

// 這幾個 App 的名稱在中文介面顯示中文（簡體再由翻譯器轉一次）。只改顯示的字：主畫面排版是用英文名稱記的
const ZH_APP_NAMES = new Map([['Chats', '聊天'], ['World Info', '世界書'], ['Settings', '設定'], ['Memory', '記憶'], ['Bubble', '氣泡']]);
export const appName = (label, lang = getLang()) => (lang === 'zh' || lang === 'zh-Hans') && ZH_APP_NAMES.get(label) || label;

// 行事曆星期表頭。英文的其他六天由對照表翻；「日」在對照表裡是日期的「日」（Day），要分開給。日韓越泰整週在這裡給
const WEEK_HEADS = { ja: ['日', '月', '火', '水', '木', '金', '土'], ko: ['일', '월', '화', '수', '목', '금', '토'], vi: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'], th: ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'] };
export const weekdayHead = (w, lang = getLang()) => (lang === 'en' && w === '日' ? 'Sun' : WEEK_HEADS[lang]?.['日一二三四五六'.indexOf(w)] ?? w);

// 開啟 App 時呼叫一次。繁體介面什麼都不做（對照表與轉換檔都不載入）
export async function initI18n({ newUser = false } = {}) {
    try {
        if (newUser && localStorage.getItem(LANG_KEY) === null) setLang(langForNewUser(navigator.language));
    } catch { /* 沒有 localStorage 就維持中文 */ }
    const lang = getLang();
    if (lang === 'zh') return;
    let tr;
    if (lang === 'zh-Hans') { await import('../vendor/opencc-t2cn.js'); tr = makeSimplifier(globalThis.OpenCC); }
    else tr = makeTranslator((await import(`../i18n/${lang}/index.js`)).default);
    translator = tr;
    document.documentElement.lang = lang;
    translatePage(tr);
    for (const name of ['alert', 'confirm', 'prompt']) {
        const native = window[name].bind(window);
        window[name] = (msg, ...rest) => native(tr(String(msg ?? '')) ?? msg, ...rest);
    }
}

// ───── AI ─────
const replyIn = name => `\n\n[Reply language: ${name}. Write natural-language text in ${name}, even if the instructions above are in Chinese or ask for Chinese; if the user explicitly asks for another language, follow the user. Keep required JSON keys, tags, fixed option values and output formats exactly as specified.]`;
const REPLY = {
    en: replyIn('English'),
    ja: replyIn('Japanese'),
    ko: replyIn('Korean'),
    vi: replyIn('Vietnamese'),
    th: replyIn('Thai'),
    'zh-Hans':'\n\n[回复语言：简体中文。即使上面的指示是繁体中文或要求用繁体中文，自然语言内容也请用简体中文书写；用户明确要求其他语言时照用户的。JSON 键名、标签、指定清单里的固定选项值和输出格式照原样保留，不要转换字形。]'
};

// 送給 AI 之前套上：非繁中介面時要求用該語言回。回傳新的陣列，原本的訊息（會存檔的）不動
export function withReplyLanguage(messages, lang = getLang()) {
    const note = REPLY[lang];
    if (!note || !Array.isArray(messages)) return messages;
    const i = messages.map(m => m.role).lastIndexOf('user');
    if (i < 0) return [...messages, { role: 'system', content: note.trim() }];
    const m = messages[i];
    const content = Array.isArray(m.content) ? [...m.content, { type: 'text', text: note.trim() }] : (m.content ?? '') + note;
    return messages.map((x, k) => (k === i ? { ...m, content } : x));
}
