import Router from '../../router.js';
import { createElement, createIOSNavBar } from '../../components.js';
import { LEGAL, CREDITS, DISCLAIMER, LEGAL_UPDATED, URL_RE } from '../../core/legal-text.js';
import { LEGAL_SC, DISCLAIMER_SC } from '../../core/legal-text-sc.js';

// 使用條款、隱私權政策與免責聲明（繁體 /legal、簡體 /legal/sc，兩份各自撰寫）、致謝與開源授權（/legal/credits）：
// 文字在 core/legal-text.js 與 core/legal-text-sc.js（網站上的 legal.html、legal-sc.html、credits.html 用同一份）
// 文字裡的網址變成可點的連結（另開分頁）
function fillText(el, text) {
    let last = 0;
    for (const m of text.matchAll(URL_RE)) {
        if (m.index > last) el.append(text.slice(last, m.index));
        const a = createElement('a', '', { textContent: m[0], href: m[0], target: '_blank', rel: 'noopener noreferrer' });
        a.style.cssText = 'color:#0b57d0;text-decoration:underline;word-break:break-all;';
        el.append(a);
        last = m.index + m[0].length;
    }
    if (last < text.length) el.append(text.slice(last));
}

function appendList(parent, items, cssText) {
    const ul = createElement('ul', 'text-sm');
    ul.style.cssText = cssText;
    for (const item of items) { const li = createElement('li', ''); fillText(li, item); li.style.margin = '4px 0'; ul.appendChild(li); }
    parent.appendChild(ul);
}

// partEls：記下每個「部分」的標題元素，頂端的快速跳轉鈕用它捲動；lawLabel：每一節「法律依據」的標籤
function appendSections(parent, sections, headClass, headMargin, lawLabel, partEls) {
    for (const s of sections) {
        if (s.part) {
            const ph = createElement('h2', 'text-lg font-bold', { textContent: s.part });
            ph.style.cssText = 'margin:32px 0 0;padding-top:12px;border-top:1px solid #e5e5ea;';
            parent.appendChild(ph);
            if (partEls) partEls.set(s.partId, ph);
        }
        const h = createElement('h2', headClass, { textContent: s.h });
        h.style.margin = headMargin;
        parent.appendChild(h);
        for (const b of s.blocks) {
            if (Array.isArray(b)) appendList(parent, b, 'list-style:disc;padding-left:20px;margin:6px 0;line-height:1.65;');
            else {
                const p = createElement('p', 'text-sm');
                fillText(p, b);
                p.style.cssText = 'margin:6px 0;line-height:1.65;';
                parent.appendChild(p);
            }
        }
        if (s.law) { // 這一節參考的法規
            const box = createElement('div', '');
            box.style.cssText = 'margin:8px 0;padding:4px 12px;border-radius:8px;background:#f3f4f6;color:#4b5563;font-size:13px;line-height:1.6;';
            box.appendChild(createElement('div', '', { textContent: lawLabel })).style.fontWeight = '600';
            appendList(box, s.law, 'list-style:disc;padding-left:18px;margin:2px 0;font-size:13px;');
            parent.appendChild(box);
        }
    }
}

// ui：這個語言版本的介面文字；other：另一個語言版本的入口（沒有就不顯示）
function renderDoc(doc, { disclaimer, ui, other }) {
    const container = createElement('div', 'app-container bg-ios-bg');
    container.appendChild(createIOSNavBar({ title: doc.title, backPath: '/settings' }));
    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-24');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.padding = '16px 20px 96px';

    main.appendChild(createElement('p', 'text-sm text-ios-muted', { textContent: ui.updated + LEGAL_UPDATED }));
    const partEls = new Map();
    if (other) {
        const link = createElement('button', 'ios-btn', { textContent: other.label });
        link.lang = other.lang;
        link.style.cssText = 'margin:8px 0 0;padding:8px 14px;border-radius:10px;background:#fff;border:1px solid #ddd;font-size:14px;';
        link.addEventListener('click', () => Router.navigate(other.path));
        main.appendChild(link);
    }
    const toc = createElement('div', ''); // 快速跳到各個部分
    toc.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin:12px 0 0;';
    main.appendChild(toc);
    if (disclaimer) { // 簡短的免責聲明放在最上面，不用往下找
        const notice = createElement('section', '');
        notice.id = 'legal-disclaimer';
        notice.style.cssText = 'margin:12px 0 4px;padding:2px 16px 12px;border-radius:12px;background:#fff;border:1px solid #e5e5ea;';
        const nh = createElement('h2', 'text-base font-semibold', { textContent: disclaimer.title });
        nh.style.margin = '12px 0 0';
        notice.appendChild(nh);
        appendSections(notice, disclaimer.sections, 'text-sm font-semibold', '10px 0 0', ui.law);
        main.appendChild(notice);
    }
    appendSections(main, doc.sections, 'text-base font-semibold', '20px 0 6px', ui.law, partEls);
    for (const [id, el] of partEls) {
        const b = createElement('button', 'ios-btn', { textContent: el.textContent });
        b.style.cssText = 'padding:6px 12px;border-radius:100px;background:#fff;border:1px solid #ddd;font-size:13px;';
        b.addEventListener('click', () => el.scrollIntoView({ block: 'start', behavior: 'smooth' }));
        toc.appendChild(b);
    }
    container.appendChild(main);
    return { element: container, cleanup: null };
}

function renderCredits() {
    const container = createElement('div', 'app-container bg-ios-bg');
    container.appendChild(createIOSNavBar({ title: CREDITS.title, backPath: '/settings' }));
    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-24');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.padding = '16px 20px 96px';
    main.appendChild(createElement('p', 'text-sm text-ios-muted', { textContent: `最後更新：${LEGAL_UPDATED}` }));
    appendSections(main, CREDITS.sections, 'text-base font-semibold', '20px 0 6px', '法律依據');
    container.appendChild(main);
    return { element: container, cleanup: null };
}

const TC = { updated: '最後更新：', law: '法律依據' };
const SC = { updated: '最后更新：', law: '法律依据' };

export default {
    id: 'legal',
    name: '使用條款、隱私權政策、免責聲明與致謝',
    routes: [
        { path: '/legal', render: () => renderDoc(LEGAL, { disclaimer: DISCLAIMER, ui: TC, other: { label: '简体中文', lang: 'zh-Hans', path: '/legal/sc' } }) },
        { path: '/legal/sc', render: () => renderDoc(LEGAL_SC, { disclaimer: DISCLAIMER_SC, ui: SC, other: { label: '繁體中文', lang: 'zh-Hant', path: '/legal' } }) },
        { path: '/legal/credits', render: renderCredits }
    ]
};
