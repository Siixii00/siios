// App 目錄：挑要放到桌面的 App。「拿掉」只是從桌面收起來，資料不動；聊天和設定一定在。
// 分類和一句話介紹直接用「使用說明」那一份，不另外維護。
import Router from '../../router.js';
import { createElement, createIOSNavBar } from '../../components.js';
import { SettingsDB } from '../../db.js';
import { getAllApps, getNavItems } from '../registry.js';
import { isRestricted } from '../../core/age-gate.js';
import { arrange, setInstalled, normalizeLayout, BASE_APPS } from '../../core/home-layout.js';
import { loadIconPrefs, paintIcon } from '../../core/app-icon-editor.js';
import { appName, getLang } from '../../core/i18n.js';
import { CATEGORIES, ENTRIES } from '../help/help-data.js';
import { loadHelp } from '../help/help-lang.js';

const LAYOUT_KEY = 'home_layout';

async function renderCatalog() {
    const lang = getLang();
    const help = lang.startsWith('zh') ? { CATEGORIES, ENTRIES } : (await loadHelp(lang)).help;
    // 「使用說明」本身不在使用說明裡
    const info = new Map([['/help', { cat: 'custom', what: '快速開始、每個 App 的用法、常見問題' }], ...help.ENTRIES.filter(e => e.path).map(e => [e.path, e])]);

    const items = getNavItems();
    const ids = new Map(getAllApps().filter(a => a.navItem).map(a => [a.navItem.path, a.id]));
    const apps = items.filter(i => !isRestricted(ids.get(i.path))); // 未滿 18 歲不列出 18+ 的
    const icons = await loadIconPrefs();
    let layout = normalizeLayout(await SettingsDB.get(LAYOUT_KEY));

    const container = createElement('div', 'app-container catalog-app');
    container.appendChild(createIOSNavBar({ title: 'App 目錄', onBack: () => Router.back() }));
    const main = createElement('main', 'ct-page hide-scrollbar');
    container.appendChild(main);

    const save = async next => {
        layout = next;
        draw();
        await SettingsDB.set(LAYOUT_KEY, layout);
    };

    function row(app, shown) {
        const el = createElement('div', 'ct-row');
        const icon = createElement('div', 'ct-icon sx-keep');
        paintIcon(icon, app, icons, 'text-2xl');
        const text = createElement('div', 'ct-text');
        text.append(createElement('strong', '', { textContent: appName(app.label) }), createElement('span', '', { textContent: info.get(app.path)?.what || '' }));
        el.append(icon, text);
        if (BASE_APPS.includes(app.path)) el.appendChild(createElement('span', 'ct-base', { textContent: '內建' }));
        else {
            const btn = createElement('button', shown ? 'ct-btn ct-remove' : 'ct-btn ct-add', { type: 'button', textContent: shown ? '拿掉' : '加到桌面' });
            btn.onclick = () => save(setInstalled(items, layout, app.path, !shown));
            el.appendChild(btn);
        }
        return el;
    }

    function draw() {
        const onDesktop = new Set(arrange(items, layout).grid.map(a => a.path));
        main.replaceChildren(createElement('p', 'ct-note', { textContent: '想用什麼就加到桌面。拿掉只是從桌面收起來，資料都還在。' }));
        const missing = apps.filter(a => !onDesktop.has(a.path));
        if (missing.length) {
            const all = createElement('button', 'ct-all', { type: 'button', textContent: '全部加到桌面' });
            all.onclick = () => save(missing.reduce((l, a) => setInstalled(items, l, a.path, true), layout));
            main.appendChild(all);
        }
        const groups = [...help.CATEGORIES.map(c => [c.name, apps.filter(a => info.get(a.path)?.cat === c.id)]), ['其他', apps.filter(a => !info.has(a.path))]];
        for (const [name, list] of groups) {
            if (!list.length) continue;
            const box = createElement('div', 'ct-list');
            list.forEach(a => box.appendChild(row(a, onDesktop.has(a.path))));
            main.append(createElement('h3', 'ct-h', { textContent: name }), box);
        }
    }

    draw();
    return { element: container, cleanup: null };
}

export default {
    id: 'catalog',
    name: 'App 目錄',
    icon: 'apps',
    routes: [{ path: '/apps', render: renderCatalog }],
    stylesPath: 'js/apps/catalog/style.css'
};
