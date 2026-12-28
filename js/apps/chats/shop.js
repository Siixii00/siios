import Router from '../../router.js';
import { createElement, createIcon, createKakaoBottomNav, createToast } from '../../components.js';
import { SettingsDB } from '../../db.js';
import { getBalance, charge, formatMoney, WalletError } from '../../core/wallet.js';
import { setWallpaperTheme, setChatShopTheme } from '../../core/wallpapers.js';
import { CHATS_TABS } from './chats-nav.js';
import { askConfirm, askForm } from '../../core/dialogs.js';
import { pickFile, compressImage, blobToDataURL } from './chat-media.js';
import { mergeStickers } from '../../core/siiosbook-install.js';

const THEMES = [
    { id: 't1', name: '星空', icon: '🌌', price: 0 },
    { id: 't2', name: '森林', icon: '🌲', price: 50 },
    { id: 't3', name: '海洋', icon: '🌊', price: 50 },
    { id: 't4', name: '日落', icon: '🌅', price: 80 },
    { id: 't5', name: '極光', icon: '🌌', price: 100 },
    { id: 't6', name: '櫻花', icon: '🌸', price: 80 }
];

export const EMOJIS = [
    { id: 'e1', name: '笑臉', icon: '😊', price: 0 },
    { id: 'e2', name: '愛心', icon: '❤️', price: 20 },
    { id: 'e3', name: '星星', icon: '⭐', price: 20 },
    { id: 'e4', name: '彩虹', icon: '🌈', price: 50 },
    { id: 'e5', name: '閃電', icon: '⚡', price: 50 },
    { id: 'e6', name: '皇冠', icon: '👑', price: 100 }
];

// 自己上传的贴图：只存在这台设备（备份会一起带走）
const CUSTOM_KEY = 'custom_stickers';
const MAX_CUSTOM = 100;
export async function loadCustomStickers() { const v = await SettingsDB.get(CUSTOM_KEY); return Array.isArray(v) ? v : []; }
const saveCustomStickers = list => SettingsDB.set(CUSTOM_KEY, list);
// 从聊天室「前往贴图商店」时直接停在贴图分页
export function showStickerTab() { activeTab = 1; }

async function addStickers(files) {
    const list = await loadCustomStickers();
    const added = [];
    for (const f of files) {
        if (list.length + added.length >= MAX_CUSTOM) { createToast('貼圖最多 ' + MAX_CUSTOM + ' 張，請先刪除一些'); break; }
        try {
            // GIF 保留原档才会动；其他缩到 320px（保留透明）
            const src = f.type === 'image/gif' && f.size <= 1024 * 1024 ? await blobToDataURL(f) : await compressImage(f, 320, 1, true);
            added.push({ id: 'cs_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: (f.name || '貼圖').replace(/\.[^.]+$/, '').slice(0, 20), src });
        } catch (e) { createToast(e.message || '讀取圖片失敗', 'error'); }
    }
    if (added.length) await saveCustomStickers([...added, ...list]);
    return added.length;
}

// 書庫的貼圖加進自己的貼圖（用金鑰導入那頁用）
export async function addLibraryStickers(stickers) {
    const { list, added, full } = mergeStickers(await loadCustomStickers(), stickers, MAX_CUSTOM);
    if (added) await saveCustomStickers(list);
    return { added, full };
}

function customStickerSection(custom) {
    const box = createElement('div', 'mb-4');
    const upload = createElement('button', 'w-full mb-3 py-3 rounded-xl text-sm font-medium bg-[var(--kakao-yellow)] text-[var(--kakao-brown)]', { textContent: '＋ 上傳貼圖（可一次選多張）' });
    upload.onclick = async () => {
        const files = await pickFile({ accept: 'image/*', multiple: true });
        if (!files?.length) return;
        const n = await addStickers(files);
        if (!n) return;
        createToast('已新增 ' + n + ' 張貼圖，點一下可以改名字');
        Router.handleRoute();
    };
    box.appendChild(upload);
    const fromLibrary = createElement('button', 'w-full mb-3 py-2 rounded-xl text-sm bg-white border border-gray-200', { textContent: '用金鑰取得書庫的貼圖' });
    fromLibrary.onclick = () => Router.navigate('/import-worldbook-key');
    box.appendChild(fromLibrary);
    if (!custom.length) return box;

    const grid = createElement('div', 'grid grid-cols-3 gap-3');
    custom.forEach(s => {
        const cell = createElement('div', 'rounded-xl p-3 text-center cursor-pointer bg-white border border-gray-200 shadow-sm');
        cell.style.cssText = 'position:relative;min-width:0;';
        const img = createElement('img', '', { src: s.src, alt: s.name });
        img.style.cssText = 'width:100%;height:72px;object-fit:contain;display:block;margin-bottom:6px;';
        const name = createElement('div', 'text-sm font-medium', { textContent: s.name });
        name.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        cell.append(img, name);
        cell.onclick = async () => {
            const out = await askForm({ title: '貼圖名稱', hint: '角色看到的是這個名字', submitLabel: '儲存', fields: [{ key: 'name', label: '名字', value: s.name, required: true }] });
            if (!out) return;
            await saveCustomStickers((await loadCustomStickers()).map(x => (x.id === s.id ? { ...x, name: out.name.slice(0, 20) } : x)));
            Router.handleRoute();
        };
        const del = createElement('button', '', { textContent: '✕', 'aria-label': '刪除貼圖' });
        del.style.cssText = 'position:absolute;top:-6px;right:-6px;width:24px;height:24px;border-radius:50%;border:none;background:#888;color:#fff;font-size:12px;cursor:pointer;';
        del.onclick = async e => {
            e.stopPropagation();
            if (!await askConfirm('刪除貼圖「' + s.name + '」？')) return;
            await saveCustomStickers((await loadCustomStickers()).filter(x => x.id !== s.id));
            Router.handleRoute();
        };
        cell.appendChild(del);
        grid.appendChild(cell);
    });
    box.appendChild(grid);
    return box;
}

let ownedThemes = new Set();
let ownedEmojis = new Set();
let activeTab = 0;
let purchasing = false;

async function loadOwned() {
    const savedThemes = await SettingsDB.get('theme_owned');
    if (savedThemes) ownedThemes = new Set(savedThemes);
    const savedEmojis = await SettingsDB.get('emoji_owned');
    if (savedEmojis) ownedEmojis = new Set(savedEmojis);
}

async function saveOwnedThemes() {
    await SettingsDB.set('theme_owned', [...ownedThemes]);
}

async function saveOwnedEmojis() {
    await SettingsDB.set('emoji_owned', [...ownedEmojis]);
}

async function renderShop() {
    await loadOwned();
    const custom = await loadCustomStickers();
    const container = createElement('div', 'app-container');

    const header = createElement('header', 'sticky top-0 z-50 bg-white');
    header.style.paddingTop = 'var(--sx-top)';

    const headerInner = createElement('div', 'flex justify-between items-center h-14 px-4');

    const title = createElement('h1', 'text-[32px] font-bold text-black leading-[31px]');
    title.textContent = '外觀商店';
    headerInner.appendChild(title);

    header.appendChild(headerInner);
    container.appendChild(header);

    const tabContainer = createElement('div', 'flex px-4 gap-2 mb-4');
    const tabs = ['主題', '貼圖'];
    tabs.forEach((tabLabel, i) => {
        const tab = createElement('button', `flex-1 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === i ? 'bg-[var(--kakao-yellow)] text-[var(--kakao-brown)]' : 'bg-gray-100 text-gray-600'}`, {
            textContent: tabLabel,
            onClick: () => {
                activeTab = i;
                Router.handleRoute();
            }
        });
        tabContainer.appendChild(tab);
    });
    container.appendChild(tabContainer);

    const studio = createElement('button', 'mx-4 mb-4 p-4 rounded-xl text-left bg-white border border-gray-200 shadow-sm', {
        onClick: () => Router.navigate('/chats/studio')
    });
    studio.appendChild(createElement('div', 'text-base font-bold', { textContent: '🎨 自製聊天裝扮' }));
    studio.appendChild(createElement('div', 'text-xs text-gray-500 mt-1', { textContent: '用圖片取色做氣泡、換背景、寫自己的 CSS，免費' }));
    container.appendChild(studio);

    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar pb-[83px] px-4');

    if (activeTab === 0) {
        const grid = createElement('div', 'grid grid-cols-3 gap-3');
        THEMES.forEach(t => {
            const isOwned = ownedThemes.has(t.id);
            const item = createElement('div', `rounded-xl p-3 text-center cursor-pointer transition-all ${isOwned ? 'bg-green-50 border border-green-200' : 'bg-white border border-gray-200 shadow-sm'}`);

            const iconEl = createElement('div', 'text-3xl mb-2', { textContent: t.icon });
            item.appendChild(iconEl);

            item.appendChild(createElement('div', 'text-sm font-medium', { textContent: t.name }));

            if (isOwned) {
                item.appendChild(createElement('div', 'text-xs text-green-600 mt-1', { textContent: '已擁有' }));
            } else {
                item.appendChild(createElement('div', 'text-xs text-gray-500 mt-1', { textContent: t.price === 0 ? '免費' : formatMoney(t.price) }));
            }

            item.onclick = async () => {
                if (purchasing) return;
                purchasing = true;
                try {
                    if (ownedThemes.has(t.id)) {
                        await setWallpaperTheme(t.id);
                        await setChatShopTheme(t.id);
                        await SettingsDB.set('chat_skin_active', null); // 不然自製裝扮會蓋過商店主題
                        createToast('已套用「' + t.name + '」：聊天室與桌布都換了');
                        return;
                    }
                    if (t.price > 0) {
                        const bal = await getBalance();
                        if (!await askConfirm('購買「' + t.name + '」主題？價格 ' + formatMoney(t.price) + '，餘額 ' + formatMoney(bal))) return;
                        await charge(t.price, '購買主題「' + t.name + '」', { category: 'theme' });
                    }
                    ownedThemes.add(t.id);
                    await saveOwnedThemes();
                    createToast(t.price > 0 ? '已購買主題：' + t.name : '已領取主題：' + t.name);
                    Router.handleRoute();
                } catch (e) {
                    createToast(e instanceof WalletError ? e.message : '操作失敗', 'error');
                } finally {
                    purchasing = false;
                }
            };

            grid.appendChild(item);
        });
        main.appendChild(grid);
    } else {
        main.appendChild(customStickerSection(custom));
        const grid = createElement('div', 'grid grid-cols-3 gap-3');
        EMOJIS.forEach(e => {
            const isOwned = ownedEmojis.has(e.id);
            const item = createElement('div', `rounded-xl p-3 text-center cursor-pointer transition-all ${isOwned ? 'bg-green-50 border border-green-200' : 'bg-white border border-gray-200 shadow-sm'}`);

            const iconEl = createElement('div', 'text-3xl mb-2', { textContent: e.icon });
            item.appendChild(iconEl);

            item.appendChild(createElement('div', 'text-sm font-medium', { textContent: e.name }));

            if (isOwned) {
                item.appendChild(createElement('div', 'text-xs text-green-600 mt-1', { textContent: '已擁有' }));
            } else {
                item.appendChild(createElement('div', 'text-xs text-gray-500 mt-1', { textContent: e.price === 0 ? '免費' : formatMoney(e.price) }));
            }

            item.onclick = async () => {
                if (purchasing) return;
                if (ownedEmojis.has(e.id)) {
                    createToast('已擁有此貼圖');
                    return;
                }
                purchasing = true;
                try {
                    if (e.price > 0) {
                        const bal = await getBalance();
                        if (!await askConfirm('購買「' + e.name + '」貼圖？價格 ' + formatMoney(e.price) + '，餘額 ' + formatMoney(bal))) return;
                        await charge(e.price, '購買貼圖「' + e.name + '」', { category: 'sticker' });
                    }
                    ownedEmojis.add(e.id);
                    await saveOwnedEmojis();
                    createToast(e.price > 0 ? '已購買貼圖：' + e.name : '已領取貼圖：' + e.name);
                    Router.handleRoute();
                } catch (err) {
                    createToast(err instanceof WalletError ? err.message : '購買失敗', 'error');
                } finally {
                    purchasing = false;
                }
            };

            grid.appendChild(item);
        });
        main.appendChild(grid);
    }

    container.appendChild(main);

    const nav = createKakaoBottomNav(CHATS_TABS, 3, (index, tab) => Router.navigate(tab.path));
    container.appendChild(nav);

    return { element: container, cleanup: null };
}

export default {
    id: 'chats-shop',
    routes: [
        { path: '/chats/shop', render: renderShop }
    ]
};
