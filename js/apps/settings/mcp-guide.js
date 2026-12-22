import Router from '../../router.js';
import { createElement, createToast } from '../../components.js';
import { GUIDE_SECTIONS, TROUBLESHOOTING, SECURITY_NOTES } from './mcp-guide-data.js';

async function copyText(text, okMessage) {
    try {
        await navigator.clipboard.writeText(text);
        createToast(okMessage || '已複製');
    } catch (_) {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); createToast(okMessage || '已複製'); } catch (e) { createToast('無法自動複製，請手動選取', 'error'); }
        ta.remove();
    }
}

async function renderMCPGuide() {
    const container = createElement('div', 'app-container bg-ios-bg');

    const header = createElement('header', 'ios-header');
    header.style.paddingTop = 'env(safe-area-inset-top, 0px)';
    const backBtn = createElement('button', 'ios-back-btn', { onClick: () => Router.navigate('/settings/mcp') });
    backBtn.innerHTML = '<i class="fas fa-chevron-left"></i> 返回';
    header.appendChild(backBtn);
    header.appendChild(createElement('h1', 'menu-title', { textContent: 'MCP 工具教學' }));
    container.appendChild(header);

    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-24');
    main.style.paddingTop = 'calc(env(safe-area-inset-top, 44px) + 44px + 16px)';

    const intro = createElement('div', 'mx-4 mb-4 p-4 rounded-xl text-white');
    intro.style.background = 'linear-gradient(135deg,#374151,#6B7280)';
    intro.innerHTML = '<div class="text-lg font-bold mb-1">讓角色用上你的工具</div><div class="text-sm opacity-90">從挑工具、部署到連回 SIIOS，再到串聯 Notion 與 Google Drive。免費、全程用網頁操作；要你自己點的地方（註冊、登入、按允許）都會特別標出來。</div>';
    main.appendChild(intro);

    const btnStyle = 'padding:8px 12px;border-radius:8px;background:#374151;color:#fff;font-size:13px;border:none;cursor:pointer;margin:4px 6px 0 0;text-decoration:none;display:inline-block;';
    const lightBtn = 'padding:6px 10px;border-radius:8px;background:#F3F4F6;color:#374151;font-size:12px;border:none;cursor:pointer;margin:4px 6px 0 0;';

    for (const section of GUIDE_SECTIONS) {
        main.appendChild(createElement('div', 'mx-4 mt-5 mb-1 text-base font-bold', { textContent: section.heading }));
        main.appendChild(createElement('p', 'mx-4 mb-3 text-xs text-gray-600', { textContent: section.intro }));

        for (const step of section.steps) {
            const card = createElement('div', 'mx-4 mb-3 bg-white rounded-xl p-4');
            card.appendChild(createElement('div', 'font-semibold text-sm mb-2', { textContent: step.title }));
            const body = createElement('div', 'text-xs text-gray-700');
            body.innerHTML = step.html.map(p => `<p style="margin:6px 0;line-height:1.6">${p}</p>`).join('');
            card.appendChild(body);
            if (step.tip) card.appendChild(createElement('div', 'text-xs text-gray-500 mt-2', { textContent: step.tip }));

            const row = createElement('div', '');
            (step.open || []).forEach(o => {
                const a = createElement('a', '', { textContent: o.label, href: o.url, target: '_blank', rel: 'noopener' });
                a.style.cssText = btnStyle;
                row.appendChild(a);
            });
            (step.go || []).forEach(g => {
                const b = createElement('button', '', { textContent: g.label });
                b.style.cssText = btnStyle;
                b.onclick = () => Router.navigate(g.path);
                row.appendChild(b);
            });
            (step.copy || []).forEach(c => {
                const b = createElement('button', '', { textContent: '複製 ' + c.label });
                b.style.cssText = lightBtn;
                b.onclick = () => copyText(c.text);
                row.appendChild(b);
            });
            if (row.children.length) card.appendChild(row);
            main.appendChild(card);
        }
    }

    const trouble = createElement('div', 'mx-4 mt-5 mb-3 bg-white rounded-xl p-4');
    trouble.appendChild(createElement('div', 'font-semibold text-sm mb-2', { textContent: '🛠 出錯怎麼查' }));
    TROUBLESHOOTING.forEach(([q, a]) => {
        const item = createElement('div', 'text-xs text-gray-700');
        item.innerHTML = `<p style="margin:8px 0 2px;font-weight:600">${q}</p><p style="margin:0;line-height:1.6">${a}</p>`;
        trouble.appendChild(item);
    });
    main.appendChild(trouble);

    const security = createElement('div', 'mx-4 mb-3 rounded-xl p-4');
    security.style.background = '#FFF7ED';
    security.appendChild(createElement('div', 'font-semibold text-sm mb-2', { textContent: '🔒 安全提醒' }));
    security.innerHTML += SECURITY_NOTES.map(n => `<p style="margin:6px 0;font-size:12px;line-height:1.6;color:#7c4a03">${n}</p>`).join('');
    main.appendChild(security);

    container.appendChild(main);
    return { element: container, cleanup: null };
}

export default {
    id: 'mcp-guide',
    name: 'MCP 工具教學',
    icon: 'help',
    routes: [{ path: '/settings/mcp/guide', render: renderMCPGuide }],
    navItem: null
};
