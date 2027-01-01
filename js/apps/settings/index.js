import Router from '../../router.js';
import { createElement, createIcon, createIOSNavBar, createKakaoBottomSheet } from '../../components.js';
import { SettingsDB } from '../../db.js';
import { isAdult, ageOf, getBirthdate, unlockDate, fmtDate, toBirthString, saveBirthdate } from '../../core/age-gate.js';
import { createToast } from '../../components.js';
import { askForm, askConfirm } from '../../core/dialogs.js';
import { clearAppCode } from '../../core/force-update.js';
import { RESEARCH_ENDPOINT } from '../../core/research-config.js';
import { APP_VERSION } from '../../core/app-version.js';
import { realPhoneAvailable } from '../../core/real-phone.js';
import { LEGAL_SITE_URL } from '../../core/legal-text.js';
import { LANGS, getLang, setLang } from '../../core/i18n.js';
import { DEFAULT_LIBRARY_URL, LIBRARY_URL_KEY, normalizeLibraryUrl } from '../../core/library-config.js';

// 選介面語言：三個名稱各用自己的文字寫，不翻不轉；選了就重新載入
function chooseLanguage() {
    const content = createElement('div', 'p-4 flex flex-col gap-2');
    content.setAttribute('data-no-i18n', '');
    LANGS.forEach(([id, name]) => {
        const b = createElement('button', 'w-full px-4 py-3 rounded-lg', { textContent: name + (id === getLang() ? ' ✓' : '') });
        b.style.cssText = id === getLang() ? 'background:#1c1c1e;color:#fff' : 'background:#F3F4F6;color:#374151';
        b.onclick = () => { setLang(id); location.reload(); };
        content.appendChild(b);
    });
    createKakaoBottomSheet([], { title: '語言 Language', customContent: content }).open();
}

async function renderSettings() {
    const githubUser = await SettingsDB.get('github_user') || null;
    const displayName = githubUser ? (githubUser.name || githubUser.login) : '使用者';
    const avatarSrc = githubUser ? githubUser.avatar_url : null;

    const container = createElement('div', 'app-container bg-ios-bg');

    const header = createIOSNavBar({
        title: '設定',
        largeTitle: false,
        backPath: '/home'
    });
    container.appendChild(header);

    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-8');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.paddingTop = '16px';

    const profileSection = createElement('div', 'ios-grouped-list mx-4');
    const profileCard = createElement('div', 'flex items-center p-4 bg-white rounded-xl shadow-sm cursor-pointer', {
        onClick: () => Router.navigate('/settings/github')
    });

    let avatar;
    if (avatarSrc) {
        avatar = createElement('img', 'w-14 h-14 rounded-full object-cover', {
            src: avatarSrc,
            alt: displayName
        });
    } else {
        avatar = createElement('div', 'w-14 h-14 rounded-full bg-gray-800 flex items-center justify-center');
        avatar.appendChild(createIcon('account_circle', 'text-white text-3xl'));
    }
    profileCard.appendChild(avatar);

    const profileInfo = createElement('div', 'flex-1 ml-4');
    profileInfo.appendChild(createElement('h2', 'font-semibold', { textContent: displayName }));
    profileInfo.appendChild(createElement('p', 'text-sm text-ios-muted', { textContent: '管理您的設定與同步' }));
    profileCard.appendChild(profileInfo);

    profileCard.appendChild(createIcon('chevron_right', 'text-ios-muted'));
    profileSection.appendChild(profileCard);

    main.appendChild(profileSection);

    // 網址先讀好：按下去才讀的話，iOS 會把新分頁當成彈出視窗擋掉
    const libraryUrl = normalizeLibraryUrl(await SettingsDB.get(LIBRARY_URL_KEY)) || DEFAULT_LIBRARY_URL;

    const cards = [
        {
            icon: 'translate',
            iconBg: 'bg-slate-600',
            title: getLang() === 'zh-Hans' ? '语言 Language' : '語言 Language',
            desc: LANGS.map(([, name]) => name).join('／'),
            noTranslate: true,
            action: async () => chooseLanguage()
        },
        {
            icon: 'help',
            iconBg: 'bg-sky-500',
            title: '使用說明',
            desc: '快速開始、每個 App 的用法、常見問題',
            path: '/help'
        },
        {
            icon: 'waving_hand',
            iconBg: 'bg-emerald-500',
            title: '新手引導',
            desc: '一步一步：捏好自己的形象、綁定角色、設定 AI 服務（都能略過）',
            action: async () => { await (await import('../../core/onboarding.js')).startOnboarding({ replay: true }); }
        },
        {
            icon: 'system_update',
            iconBg: 'bg-teal-500',
            title: '更新到最新版',
            desc: '卡在舊版、畫面不對時按；資料不會動',
            // 清掉這支手機上舊的程式檔、重新下載最新版；連不上線上就整個不動
            action: async () => {
                if (!await askConfirm('會清掉這支手機上舊的程式檔，重新下載最新版。\n你的角色、聊天、設定都不會動。需要連上網路。', { title: '更新到最新版', confirmLabel: '更新' })) return;
                try {
                    await clearAppCode();
                    location.reload();
                } catch (e) {
                    createToast('更新失敗：' + (e?.message || e), 'error');
                }
            }
        },
        {
            icon: 'wallpaper',
            iconBg: 'bg-indigo-500',
            title: '更換桌布',
            desc: '選一張照片或現成的圖，主畫面與鎖定畫面一次換好',
            path: '/appearance'
        },
        {
            icon: 'smart_toy',
            iconBg: 'bg-purple-500',
            title: 'Char 設定',
            desc: '管理角色的人格、外貌與行為設定',
            path: '/settings/char'
        },
        {
            icon: 'person',
            iconBg: 'bg-blue-500',
            title: 'User 面具設定',
            desc: '管理使用者面具與身份設定',
            path: '/settings/user'
        },
        {
            icon: 'api',
            iconBg: 'bg-orange-500',
            title: '聊天 API 串接設定',
            desc: '設定 API 端點、金鑰與模型參數',
            path: '/api-config'
        },
        {
            icon: 'graphic_eq',
            iconBg: 'bg-pink-500',
            title: '合成服務',
            desc: '語音、圖片、影片、音樂合成（免費優先）',
            path: '/settings/synth'
        },
        {
            icon: 'extension',
            iconBg: 'bg-green-500',
            title: 'MCP 工具整合',
            desc: '連接外部工具，讓角色執行實際動作',
            path: '/settings/mcp'
        },
        {
            icon: 'forum',
            iconBg: 'bg-indigo-600',
            title: 'Discord 整合',
            desc: '讓 AI 角色在 Discord 上即時對話',
            path: '/settings/discord'
        },
        {
            icon: 'hub',
            iconBg: 'bg-emerald-600',
            title: '聊天橋接',
            desc: '微信、LINE、臉書、KakaoTalk',
            path: '/settings/chat-bridge'
        },
        {
            icon: 'sync',
            iconBg: 'bg-indigo-500',
            title: '活動同步',
            desc: '記錄手機活動，讓 AI 了解你的日常',
            path: '/activity'
        },
        {
            icon: 'cloud_sync',
            iconBg: 'bg-gradient-to-r from-green-500 to-teal-500',
            title: '跨裝置同步',
            desc: '讓活動記錄在電腦和手機間自動同步',
            path: '/settings/cross-device'
        },
        {
            icon: 'notifications',
            iconBg: 'bg-red-500',
            title: '推播通知',
            desc: '關掉 App 也收得到角色訊息與提醒',
            path: '/settings/push'
        },
        {
            icon: 'call',
            iconBg: 'bg-green-500',
            title: '語音通話',
            desc: '和角色講電話',
            path: '/settings/voice-call'
        },
        {
            icon: 'move_to_inbox',
            iconBg: 'bg-amber-500',
            title: '匯入其他來源',
            desc: '從 SillyTavern、ChatGPT、Claude 等搬來聊天紀錄與人設',
            path: '/settings/import'
        },
        {
            icon: 'menu_book',
            iconBg: 'bg-sky-500',
            title: '書庫',
            desc: '分享與取得世界書、聊天裝扮（另開網頁）',
            action: () => window.open(libraryUrl, '_blank', 'noopener,noreferrer')
        },
        ...(RESEARCH_ENDPOINT ? [{
            icon: 'science',
            iconBg: 'bg-teal-500',
            title: '研究參與（選填）',
            desc: '匿名協助論文研究；預設關閉，可隨時退出',
            path: '/settings/research'
        }] : []),
        {
            icon: 'backup',
            iconBg: 'bg-gradient-to-r from-blue-500 to-purple-600',
            title: '資料備份與還原',
            desc: '本地 + GitHub + Google Drive 三重備份；清除所有資料',
            path: '/settings/backup'
        },
        {
            icon: 'groups',
            iconBg: 'bg-sky-500',
            title: '開發者社群',
            desc: '繁體中文／简体中文社群、問題回報與建議',
            path: '/community'
        },
        {
            icon: 'policy',
            iconBg: 'bg-slate-500',
            title: '使用條款、隱私權政策與免責聲明',
            desc: '免費提供、與金流沒有交集、資料存在哪裡、AI 生成內容與防詐騙提醒（另開網頁）',
            action: () => window.open(LEGAL_SITE_URL, '_blank', 'noopener,noreferrer')
        },
        {
            icon: 'gavel',
            iconBg: 'bg-slate-600',
            title: '使用条款、隐私政策与免责声明（简体中文）',
            desc: '简体中文版，和繁體中文版各自撰寫（另开网页）',
            action: () => window.open(LEGAL_SITE_URL + 'legal-sc', '_blank', 'noopener,noreferrer')
        },
        {
            icon: 'favorite',
            iconBg: 'bg-slate-700',
            title: '致謝與開源授權',
            desc: '用到的素材、字型、程式庫與資料來源，以及它們的授權',
            path: '/legal/credits'
        }
    ];

    cards.push({
        icon: 'cake',
        iconBg: 'bg-rose-500',
        title: '年齡與內容限制',
        desc: isAdult() ? '已確認滿 18 歲（' + ageOf() + ' 歲）' : '未滿 18 歲：部分內容鎖定至 ' + fmtDate(unlockDate()),
        action: async () => {
            if (!isAdult()) { createToast('未滿 18 歲時無法修改生日；將於 ' + fmtDate(unlockDate()) + ' 自動解鎖', 'info'); return; }
            const form = await askForm({ title: '更正生日', hint: '目前：' + getBirthdate(), fields: [{ key: 'date', label: '出生日期（YYYY-MM-DD）', value: getBirthdate(), required: true }], submitLabel: '儲存' });
            if (!form) return;
            try {
                const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(form.date);
                if (!m) throw new Error('格式要像 2008-05-20');
                await saveBirthdate(toBirthString(+m[1], +m[2], +m[3]));
                createToast('已更新', 'success');
                Router.handleRoute();
            } catch (e) { createToast(e.message, 'error'); }
        }
    });

    if (realPhoneAvailable()) {
        cards.splice(cards.findIndex(c => c.path === '/settings/user') + 1, 0, {
            icon: 'smartphone',
            iconBg: 'bg-green-600',
            title: '真實手機',
            desc: '讓角色查手機時看得到這支手機的內容（預設關閉）',
            path: '/settings/real-phone'
        });
    }

    const group = createElement('div', 'ios-grouped-list mx-4');

    cards.forEach(card => {
        const cell = createElement('div', 'ios-list-cell cursor-pointer', {
            onClick: () => (card.action ? card.action() : Router.navigate(card.path))
        });

        if (card.noTranslate) cell.setAttribute('data-no-i18n', ''); // 「語言 Language」兩種語言都要看得懂

        const badge = createElement('div', `ios-icon-badge ${card.iconBg}`);
        badge.appendChild(createIcon(card.icon, 'text-white text-sm'));
        cell.appendChild(badge);

        const content = createElement('div', 'flex-1 min-w-0');
        content.appendChild(createElement('span', 'text-body-lg font-medium', { textContent: card.title }));
        content.appendChild(createElement('span', 'block text-sm text-ios-muted truncate', { textContent: card.desc }));
        cell.appendChild(content);

        cell.appendChild(createIcon('chevron_right', 'text-ios-muted text-xl'));

        group.appendChild(cell);
    });

    main.appendChild(group);

    const devSection = createElement('div', 'ios-grouped-list mx-4 mt-6');
    const devCell = createElement('div', 'ios-list-cell cursor-pointer');
    const devBadge = createElement('div', 'ios-icon-badge bg-gray-700');
    devBadge.appendChild(createIcon('code', 'text-white text-sm'));
    devCell.appendChild(devBadge);
    devCell.appendChild(createElement('span', 'flex-1', { textContent: '開發者資訊' }));
    const devArrow = createIcon('expand_more', 'text-ios-muted text-xl transition-transform duration-200');
    devCell.appendChild(devArrow);
    devSection.appendChild(devCell);

    const devPanel = createElement('div', 'overflow-hidden transition-all duration-200');
    devPanel.style.maxHeight = '0';
    devPanel.style.opacity = '0';
    const devContent = createElement('div', 'p-4 text-sm text-ios-muted space-y-2');
    devContent.appendChild(createElement('p', '', { textContent: `版本：v${APP_VERSION} 公測版` }));
    // 目前這支手機實際載入的程式版本（跟 GitHub 上的 sw.js CACHE_NAME 對得上＝已是最新）
    const cacheLine = createElement('p', '', { textContent: '程式快取：讀取中…' });
    devContent.appendChild(cacheLine);
    (window.caches ? caches.keys() : Promise.reject()).then(names => {
        const v = names.filter(n => /^sxios-v\d+$/.test(n)).sort((a, b) => parseInt(a.slice(7)) - parseInt(b.slice(7))).pop();
        cacheLine.textContent = '程式快取：' + (v || '尚未建立');
    }).catch(() => { cacheLine.textContent = '程式快取：無法讀取'; });
    devPanel.appendChild(devContent);
    devSection.appendChild(devPanel);

    let devOpen = false;
    devCell.onclick = () => {
        devOpen = !devOpen;
        if (devOpen) {
            devPanel.style.maxHeight = devContent.scrollHeight + 'px';
            devPanel.style.opacity = '1';
            devArrow.style.transform = 'rotate(180deg)';
        } else {
            devPanel.style.maxHeight = '0';
            devPanel.style.opacity = '0';
            devArrow.style.transform = 'rotate(0deg)';
        }
    };

    main.appendChild(devSection);

    const footer = createElement('div', 'text-center py-6 text-sm text-ios-muted');
    footer.appendChild(createElement('p', '', { textContent: `SIIOS v${APP_VERSION}` }));
    main.appendChild(footer);

    container.appendChild(main);

    return { element: container, cleanup: null };
}

export default {
    id: 'settings',
    name: '設定',
    icon: 'settings',
    routes: [
        { path: '/settings', render: renderSettings }
    ],
    navItem: {
        label: 'Settings',
        icon: 'settings',
        path: '/settings',
        showInNav: true,
        order: 3
    },
    stylesPath: 'js/apps/settings/style.css'
};
