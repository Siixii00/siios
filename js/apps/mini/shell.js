// 盼日子、痛櫃、棉花窩、小樹時光、碎碎念共用的頁面外框與小工具
import Router from '../../router.js';
import { createElement, createIcon } from '../../components.js';
import { SettingsDB } from '../../db.js';
import { pickImageFile } from '../../core/image-tools.js';
import { compressImage } from '../chats/chat-media.js';

export function miniPage(title, { action, onAction } = {}) {
    const container = createElement('div', 'app-container bg-ios-bg');
    const header = createElement('header', 'ios-nav-bar');
    header.style.paddingTop = 'env(safe-area-inset-top)';
    const inner = createElement('div', 'ios-nav-bar-inner');
    const back = createElement('button', 'ios-btn');
    back.append(createIcon('chevron_left'), createElement('span', '', { textContent: '返回' }));
    back.onclick = () => Router.navigate('/');
    const right = createElement('button', 'ios-btn', { textContent: action || '' });
    if (onAction) right.onclick = onAction;
    else right.style.visibility = 'hidden';
    inner.append(back, createElement('h1', 'ios-inline-title', { textContent: title }), right);
    header.appendChild(inner);
    const main = createElement('main', 'flex-1 overflow-y-auto hide-scrollbar mn-main');
    main.style.marginTop = 'calc(44px + env(safe-area-inset-top, 0px))';
    container.append(header, main);
    return { container, main };
}

// 資料都放在設定庫（跟著備份走）
export async function loadList(key) {
    const v = await SettingsDB.get(key);
    return Array.isArray(v) ? v : [];
}
export const saveList = (key, list) => SettingsDB.set(key, list);

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// 選照片並縮小（存在本機，不要放原圖）
export async function pickPhoto(maxDim = 720) {
    const file = await pickImageFile();
    return file ? compressImage(file, maxDim, 0.78) : null;
}

// 文字一律用 textContent 放，使用者與 AI 的內容不會被當成 HTML
export const el = (tag, className = '', text = '') => createElement(tag, className, { textContent: text });
// 使用者或角色打的字：介面翻譯（英文、簡體）不要動它
export const asTyped = node => { node.setAttribute('data-no-i18n', ''); return node; };
export const button = (className, text, onClick) => Object.assign(createElement('button', className, { type: 'button', textContent: text }), { onclick: onClick });
