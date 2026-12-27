import Router from '../../router.js';
import { createElement, createIOSNavBar } from '../../components.js';
import { ISSUES_URL, LEGAL_SITE_URL } from '../../core/legal-text.js';
import { COMMUNITY_DISCORD, COMMUNITY_SOCIAL } from '../../core/community-config.js';

// 開發者社群：繁體中文（/community）與简体中文（/community/sc）各一頁，同一個 Discord 伺服器裡分區。
// 這裡只放簡短的守則與防詐騙提醒；完整的社群守則與防詐騙說明在獨立的法律網站（LEGAL_SITE_URL），文字只在那邊維護。
const PAGES = {
    tc: {
        title: '開發者社群', other: { label: '简体中文', lang: 'zh-Hans', path: '/community/sc' },
        intro: '想問問題、提建議，或和其他使用者聊聊 SIIOS，可以來這裡。社群由開發者與志願管理員維護，不是客服，回覆沒有時效保證。',
        discord: '加入 Discord（繁體中文、簡體中文、English 分區）', issues: '回報問題或提出建議（GitHub）',
        issuesNote: '不用註冊 Discord 也能回報：到 GitHub 開一個 Issue。',
        rulesTitle: '社群守則', rules: ['以聊 SIIOS 與創作為主，友善交流。', '不人身攻擊、不討論政治、不針對任何地區、語言或族群。', '不要貼 API 金鑰、備份檔（備份檔裡有你的聊天紀錄，以前做的舊檔還含金鑰）或任何人的個人資料。'],
        scamTitle: '防詐騙提醒', scam: ['開發者與管理員不會私訊你要錢、API 金鑰或備份檔，也不會請你掃碼、點不明連結或安裝不明檔案；有人這樣做，就是詐騙。', '遇到可疑訊息請不要回應，截圖並向該平台檢舉。'],
        full: '完整的社群守則與防詐騙說明（另開網頁）', fullUrl: LEGAL_SITE_URL + '#community'
    },
    sc: {
        title: '开发者社区', other: { label: '繁體中文', lang: 'zh-Hant', path: '/community' },
        intro: '想问问题、提建议，或和其他用户聊聊 SIIOS，可以来这里。社区由开发者与志愿管理员维护，不是客服，回复没有时效保证。',
        discord: '加入 Discord（繁体中文、简体中文、English 分区）', issues: '反馈问题或提出建议（GitHub）',
        issuesNote: '不用注册 Discord 也能反馈：到 GitHub 开一个 Issue。',
        rulesTitle: '社区守则', rules: ['以聊 SIIOS 与创作为主，友善交流。', '不人身攻击、不讨论政治、不针对任何地区、语言或族群。', '不要贴 API 密钥、备份文件（备份文件里有你的聊天记录，以前做的旧文件还含密钥）或任何人的个人信息。'],
        scamTitle: '防诈骗提醒', scam: ['开发者与管理员不会私信你要钱、API 密钥或备份文件，也不会请你扫码、点不明链接或安装不明文件；有人这样做，就是诈骗。', '遇到可疑消息请不要回应，截图并向该平台举报。'],
        full: '完整的社区守则与防诈骗说明（另开网页）', fullUrl: LEGAL_SITE_URL + 'legal-sc#community'
    }
};

const openExternal = url => window.open(url, '_blank', 'noopener,noreferrer');

function linkButton(label, url, primary) {
    const b = createElement('button', 'ios-btn', { textContent: label });
    b.style.cssText = `display:block;width:100%;margin:8px 0 0;padding:12px;border-radius:10px;font-size:16px;border:1px solid ${primary ? '#5865F2' : '#ddd'};background:${primary ? '#5865F2' : '#fff'};color:${primary ? '#fff' : '#1c1c1e'};`;
    b.addEventListener('click', () => openExternal(url));
    return b;
}

function appendList(parent, title, items) {
    const h = createElement('h2', 'text-base font-semibold', { textContent: title });
    h.style.margin = '20px 0 6px';
    parent.appendChild(h);
    const ul = createElement('ul', 'text-sm');
    ul.style.cssText = 'list-style:disc;padding-left:20px;margin:6px 0;line-height:1.65;';
    for (const t of items) ul.appendChild(createElement('li', '', { textContent: t })).style.margin = '4px 0';
    parent.appendChild(ul);
}

function renderCommunity(lang) {
    const p = PAGES[lang];
    const container = createElement('div', 'app-container bg-ios-bg');
    container.appendChild(createIOSNavBar({ title: p.title, backPath: '/settings' }));
    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-24');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.padding = '28px 20px 96px';

    const switchBtn = createElement('button', 'ios-btn', { textContent: p.other.label });
    switchBtn.lang = p.other.lang;
    switchBtn.style.cssText = 'padding:8px 14px;border-radius:10px;background:#fff;border:1px solid #ddd;font-size:14px;';
    switchBtn.addEventListener('click', () => Router.navigate(p.other.path));
    main.appendChild(switchBtn);

    const intro = createElement('p', 'text-sm', { textContent: p.intro });
    intro.style.cssText = 'margin:12px 0 0;line-height:1.65;';
    main.appendChild(intro);

    const box = createElement('section', '');
    box.style.cssText = 'margin:12px 0 4px;padding:4px 16px 16px;border-radius:12px;background:#fff;border:1px solid #e5e5ea;';
    if (COMMUNITY_DISCORD[lang]) box.appendChild(linkButton(p.discord, COMMUNITY_DISCORD[lang], true));
    for (const s of COMMUNITY_SOCIAL) box.appendChild(linkButton(s[lang], s.url, false));
    box.appendChild(linkButton(p.issues, ISSUES_URL, false));
    const note = createElement('p', 'text-sm text-ios-muted', { textContent: p.issuesNote });
    note.style.cssText = 'margin:10px 0 0;line-height:1.6;';
    box.appendChild(note);
    main.appendChild(box);

    appendList(main, p.rulesTitle, p.rules);
    appendList(main, p.scamTitle, p.scam);
    const full = linkButton(p.full, p.fullUrl, false);
    full.style.marginTop = '16px';
    main.appendChild(full);

    container.appendChild(main);
    return { element: container, cleanup: null };
}

export default {
    id: 'community',
    name: '開發者社群',
    routes: [
        { path: '/community', render: () => renderCommunity('tc') },
        { path: '/community/sc', render: () => renderCommunity('sc') }
    ]
};
