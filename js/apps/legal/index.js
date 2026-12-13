import Router from '../../router.js';
import { createElement, createIOSNavBar } from '../../components.js';
import { PRIVACY, TERMS, CREDITS, DISCLAIMER, LEGAL_UPDATED, URL_RE } from '../../core/legal-text.js';

// 隱私權政策、使用條款、致謝與開源授權：文字在 core/legal-text.js（網站上的 privacy.html、terms.html、credits.html 用同一份）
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

function appendSections(parent, sections, headClass, headMargin) {
    for (const s of sections) {
        const h = createElement('h2', headClass, { textContent: s.h });
        h.style.margin = headMargin;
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

function renderDoc(doc, other) {
    const container = createElement('div', 'app-container bg-ios-bg');
    container.appendChild(createIOSNavBar({ title: doc.title, backPath: '/settings' }));
    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-24');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.padding = '16px 20px 96px';

    main.appendChild(createElement('p', 'text-sm text-ios-muted', { textContent: `最後更新：${LEGAL_UPDATED}` }));
    if (doc.disclaimer) { // 免責聲明放在隱私權政策與使用條款的最上面，不用往下找
        const notice = createElement('section', '');
        notice.id = 'legal-disclaimer';
        notice.style.cssText = 'margin:12px 0 4px;padding:2px 16px 12px;border-radius:12px;background:#fff;border:1px solid #e5e5ea;';
        const nh = createElement('h2', 'text-base font-semibold', { textContent: DISCLAIMER.title });
        nh.style.margin = '12px 0 0';
        notice.appendChild(nh);
        appendSections(notice, DISCLAIMER.sections, 'text-sm font-semibold', '10px 0 0');
        main.appendChild(notice);
    }
    appendSections(main, doc.sections, 'text-base font-semibold', '20px 0 6px');
    if (other) {
        const link = createElement('button', 'ios-btn', { textContent: `看${other.title}` });
        link.style.cssText = 'margin-top:24px;width:100%;padding:12px;border-radius:10px;background:#fff;border:1px solid #ddd;font-size:16px;';
        link.addEventListener('click', () => Router.navigate('/legal/' + other.id));
        main.appendChild(link);
    }
    container.appendChild(main);
    return { element: container, cleanup: null };
}

export default {
    id: 'legal',
    name: '隱私權政策、使用條款與致謝',
    routes: [
        { path: '/legal/privacy', render: () => renderDoc(PRIVACY, TERMS) },
        { path: '/legal/terms', render: () => renderDoc(TERMS, PRIVACY) },
        { path: '/legal/credits', render: () => renderDoc(CREDITS, null) }
    ]
};
