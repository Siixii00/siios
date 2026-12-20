import { createElement, createIOSNavBar } from '../../components.js';
import { CREDITS, LEGAL_UPDATED, URL_RE } from '../../core/legal-text.js';

// 致謝與開源授權（/legal/credits）：文字在 core/legal-text.js（網站上的 credits.html 用同一份）。
// 使用條款、隱私權政策與免責聲明不在 App 裡，放在獨立的網站（見 legal-site/README.md），設定頁的入口只是開啟那個網址。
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

function appendSections(parent, sections) {
    for (const s of sections) {
        const h = createElement('h2', 'text-base font-semibold', { textContent: s.h });
        h.style.margin = '20px 0 6px';
        parent.appendChild(h);
        for (const b of s.blocks) {
            if (Array.isArray(b)) {
                const ul = createElement('ul', 'text-sm');
                ul.style.cssText = 'list-style:disc;padding-left:20px;margin:6px 0;line-height:1.65;';
                for (const item of b) { const li = createElement('li', ''); fillText(li, item); li.style.margin = '4px 0'; ul.appendChild(li); }
                parent.appendChild(ul);
            } else {
                const p = createElement('p', 'text-sm');
                fillText(p, b);
                p.style.cssText = 'margin:6px 0;line-height:1.65;';
                parent.appendChild(p);
            }
        }
    }
}

function renderCredits() {
    const container = createElement('div', 'app-container bg-ios-bg');
    container.appendChild(createIOSNavBar({ title: CREDITS.title, backPath: '/settings' }));
    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-24');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.padding = '16px 20px 96px';
    main.appendChild(createElement('p', 'text-sm text-ios-muted', { textContent: `最後更新：${LEGAL_UPDATED}` }));
    appendSections(main, CREDITS.sections);
    container.appendChild(main);
    return { element: container, cleanup: null };
}

export default {
    id: 'legal',
    name: '致謝與開源授權',
    routes: [
        { path: '/legal/credits', render: renderCredits }
    ]
};
