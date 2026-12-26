// 設定 → 推播通知
import Router from '../../router.js';
import { createElement, createIcon, createToast } from '../../components.js';
import { loadPushConfig, pushSupport, enablePush, disablePush, testPush } from '../../core/push-client.js';

const GUIDE = 'https://github.com/Siixii00/siios/tree/main/push-worker';

async function renderPushSettings() {
    const cfg = await loadPushConfig();
    const support = pushSupport();

    const container = createElement('div', 'app-container bg-ios-bg');
    const header = createElement('header', 'ios-nav-bar');
    header.style.paddingTop = 'env(safe-area-inset-top)';
    const inner = createElement('div', 'ios-nav-bar-inner');
    const backBtn = createElement('button', 'ios-btn');
    backBtn.appendChild(createIcon('chevron_left'));
    backBtn.appendChild(createElement('span', '', { textContent: '返回' }));
    backBtn.onclick = () => Router.navigate('/settings');
    inner.appendChild(backBtn);
    inner.appendChild(createElement('h1', 'ios-inline-title', { textContent: '推播通知' }));
    inner.appendChild(createElement('div', ''));
    header.appendChild(inner);
    container.appendChild(header);

    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-24');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.paddingTop = '4px';
    const text = (value, cls = 'text-sm text-ios-muted px-4 mt-4') => main.appendChild(createElement('p', cls, { textContent: value }));
    text('關掉 App 後也能收到：角色主動找你（在 Char 設定打開）、行事曆提醒、外送送達。');
    text('需要一台你自己的推播伺服器（Cloudflare 免費方案）。通知的文字會經過它，以及 Apple／Google 的推播服務。');
    text('角色主動找你：聊完讓 App 開著約 1 分鐘，它會先寫好下一則（太快關掉就寫不到）。每次呼叫 1 次 AI，一個角色一天最多 5 次。');
    const guide = createElement('a', 'block text-sm px-4 mt-4', { textContent: '怎麼部署推播伺服器', href: GUIDE, target: '_blank', rel: 'noopener noreferrer' });
    guide.style.color = '#007aff';
    main.appendChild(guide);

    if (support !== 'ok') {
        text(support === 'install' ? 'iPhone／iPad 要先用 Safari「加入主畫面」，從主畫面的圖示打開，才能開推播（iOS 16.4 以上）。' : '這個瀏覽器不支援推播。', 'text-sm px-4 mt-4');
    } else {
        const group = createElement('div', 'ios-grouped-list mx-4 mt-4 p-4');
        const field = (label, type, value, placeholder) => {
            group.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: label }));
            const input = createElement('input', 'ios-input w-full mb-2', { type, value: value || '', placeholder, autocomplete: 'off' });
            group.appendChild(input);
            return input;
        };
        const url = field('推播伺服器網址', 'url', cfg.url, 'https://siios-push.你的帳號.workers.dev');
        const key = field('密鑰（ACCESS_KEY）', 'password', cfg.key, '部署時自己取的那一組');
        main.appendChild(group);
        text(cfg.enabled ? '狀態：已開啟' : '狀態：未開啟');

        const button = (label, primary, run) => {
            const b = createElement('button', 'ios-btn', { textContent: label });
            b.style.cssText = `display:block;width:calc(100% - 32px);margin:12px 16px 0;padding:12px;border-radius:12px;justify-content:center;font-weight:600;background:${primary ? '#007aff' : '#fff'};color:${primary ? '#fff' : '#007aff'};`;
            b.onclick = async () => {
                b.disabled = true;
                b.textContent = '處理中…';
                try { await run(); }
                catch (e) { createToast(e.message || '失敗', 'error'); }
                b.disabled = false;
                b.textContent = label;
            };
            main.appendChild(b);
        };
        button(cfg.enabled ? '重新連接' : '開啟推播', true, async () => {
            if (!/^https?:\/\//i.test(url.value.trim()) || !key.value.trim()) throw new Error('請填推播伺服器網址和密鑰');
            await enablePush(url.value, key.value);
            createToast('推播已開啟', 'success');
            Router.handleRoute();
        });
        if (cfg.enabled) {
            button('傳一則測試', false, async () => { await testPush(); createToast('已送出，稍等幾秒看通知', 'success'); });
            button('關閉推播', false, async () => { await disablePush(); createToast('推播已關閉'); Router.handleRoute(); });
        }
    }

    container.appendChild(main);
    return { element: container, cleanup: null };
}

export default {
    id: 'push-settings',
    name: '推播通知',
    icon: 'notifications',
    routes: [
        { path: '/settings/push', render: renderPushSettings }
    ]
};
