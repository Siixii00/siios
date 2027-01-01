// 設定 → 真實手機（只有網頁版安卓 App 看得到）：逐項開關、帶去開系統權限。讀取與整理在 core/real-phone.js。
import Router from '../../router.js';
import { createElement, createIOSNavBar, createToast } from '../../components.js';
import { SettingsDB } from '../../db.js';
import { askConfirm } from '../../core/dialogs.js';
import { switchRow } from './char-work-settings.js';
import { REAL_KINDS, REAL_PREFS_KEY, realPhoneAvailable, phoneData } from '../../core/real-phone.js';

// 這兩項要到系統設定頁裡開，從網頁下載的 APK 可能要先「允許受限制的設定」
const SYSTEM_PAGE = ['usage', 'notifications'];

async function renderRealPhoneSettings() {
    const container = createElement('div', 'app-container bg-ios-bg');
    container.appendChild(createIOSNavBar({ title: '真實手機', largeTitle: false, backPath: '/settings' }));
    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-24');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    main.style.paddingTop = '12px';
    container.appendChild(main);
    const text = value => main.appendChild(createElement('p', 'text-sm text-ios-muted px-4 mb-3', { textContent: value }));

    if (!realPhoneAvailable()) {
        text('這個功能只有安卓版 App（完整版 APK）可以用。');
        return { element: container, cleanup: null };
    }
    text('打開後，「查手機 → TA 看我的手機」可以翻到這支手機上的內容。只在你按下「交給 TA」的當下讀一次，讀到的內容會傳給你設定的 AI 服務。角色的評語會留在聊天紀錄裡。全部預設關閉。');

    const group = createElement('div', 'ios-grouped-list mx-4');
    main.appendChild(group);
    main.appendChild(createElement('a', 'ios-btn block text-center text-sm mt-3', { textContent: '安裝與開權限教學', href: 'https://siixii00.github.io/siios/android-app.html', target: '_blank', rel: 'noopener' }));

    async function draw() {
        const prefs = (await SettingsDB.get(REAL_PREFS_KEY)) || {};
        const granted = await phoneData('status');
        group.replaceChildren(...REAL_KINDS.map(kind => {
            const cell = createElement('div', 'p-4 border-b border-ios-border');
            cell.appendChild(switchRow(kind.name, kind.desc, prefs[kind.key] === true, on => toggleKind(kind, on).catch(fail)));
            if (prefs[kind.key] && !granted[kind.key]) {
                cell.appendChild(createElement('p', 'text-xs mt-2', { textContent: '手機還沒允許，角色看不到。', style: 'color:#dc2626' }));
                const allow = createElement('button', 'ios-btn text-sm', { textContent: '去開權限' });
                allow.onclick = () => phoneData('request', { kind: kind.key }).then(draw).catch(fail);
                cell.appendChild(allow);
                if (SYSTEM_PAGE.includes(kind.key)) {
                    const restricted = createElement('button', 'ios-btn text-sm', { textContent: '開關是灰色的？打開 App 資訊' });
                    restricted.onclick = () => phoneData('appSettings').catch(fail);
                    cell.appendChild(restricted);
                    cell.appendChild(createElement('p', 'text-xs text-ios-muted mt-1', { textContent: '在 App 資訊頁右上角 ⋮ 點「允許受限制的設定」，再回來開一次。' }));
                }
            }
            return cell;
        }));
    }

    async function toggleKind(kind, on) {
        if (on && !await askConfirm(`${kind.desc}\n\n查手機時這些內容會傳給你設定的 AI 服務。隨時可以關掉。`, { title: `讓角色看「${kind.name}」？`, confirmLabel: '打開' })) return draw();
        await SettingsDB.set(REAL_PREFS_KEY, { ...(await SettingsDB.get(REAL_PREFS_KEY)), [kind.key]: on });
        await draw();
        if (on && !(await phoneData('status'))[kind.key]) {
            await phoneData('request', { kind: kind.key });
            await draw();
        }
    }

    const fail = e => createToast('操作失敗：' + (e?.message || e), 'error');

    // 從系統設定頁回來時更新授權狀態
    const onVisible = () => { if (document.visibilityState === 'visible') draw().catch(fail); };
    document.addEventListener('visibilitychange', onVisible);
    await draw().catch(fail);

    return { element: container, cleanup: () => document.removeEventListener('visibilitychange', onVisible) };
}

export default {
    id: 'real-phone-settings',
    name: '真實手機',
    icon: 'smartphone',
    routes: [
        { path: '/settings/real-phone', render: renderRealPhoneSettings }
    ]
};
