// 唯讀地顯示一個解開的資源包（取用頁、主張頁用）。全部用 textContent，內容不會被當成 HTML
import { h, present } from './common.js';

const TARGET = { global: '全域', keyword: '關鍵字', theater: '劇場' };
const entryBlock = e => h('details', { class: 'card' },
    h('summary', { text: `${e.name}（${TARGET[e.target]}${e.keywords.length ? '：' + e.keywords.slice(0, 5).join('、') : ''}）` }),
    h('pre', { text: e.content }));
const field = (label, text) => (text ? h('div', {}, h('strong', { text: label + '：' }), h('pre', { text })) : null);

export function renderPackage(pkg) {
    const root = h('div', { id: 'package-view' },
        h('h2', { text: pkg.name }),
        h('p', { class: 'muted', text: `作者：${pkg.author || '（沒有註明）'}${pkg.license ? ' · 授權：' + pkg.license : ''} · 版本 ${pkg.revision}` }),
        pkg.description ? h('p', { text: pkg.description }) : null);
    if (pkg.worldbook.entries.length) root.append(...present(h('h3', { text: `世界書（${pkg.worldbook.entries.length} 條）` }), ...pkg.worldbook.entries.slice(0, 200).map(entryBlock),
        pkg.worldbook.entries.length > 200 ? h('p', { class: 'muted', text: `只列出前 200 條，共 ${pkg.worldbook.entries.length} 條。` }) : null));
    if (pkg.cards.length) {
        root.append(h('h3', { text: `角色卡（${pkg.cards.length} 張）` }));
        for (const c of pkg.cards) {
            root.append(h('details', { class: 'card' }, h('summary', { text: c.name }),
                field('說明', c.description), field('個性', c.personality), field('情境', c.scenario), field('開場白', c.first_message),
                field('標籤', c.tags.join('、')), field('原作者', c.creator), field('作者備註', c.creator_notes),
                c.book ? h('div', {}, h('strong', { text: `附帶的世界書（${c.book.entries.length} 條）` }), ...c.book.entries.slice(0, 100).map(entryBlock)) : null));
        }
    }
    if (pkg.skins?.length) {
        root.append(h('h3', { text: `聊天裝扮（${pkg.skins.length} 套）` }),
            ...pkg.skins.map(s => h('details', { class: 'card' }, h('summary', { text: s.name }), field('自訂 CSS', s.css) || h('p', { class: 'muted', text: '只有顏色與氣泡外型，沒有自訂 CSS。' }))));
    }
    if (pkg.stickers?.length) root.append(h('h3', { text: `貼圖（${pkg.stickers.length} 張）` }),
        h('div', { class: 'thumbs' }, ...pkg.stickers.map(s => h('figure', {}, h('img', { src: s.src, alt: s.name }), h('figcaption', { text: s.name })))));
    // 網址只顯示文字、不做成連結：誰都能上傳，別讓人順手點進不明網站
    if (pkg.fonts?.length) root.append(h('h3', { text: `字體（${pkg.fonts.length} 個）` }),
        ...pkg.fonts.map(f => h('div', { class: 'card' }, h('strong', { text: f.name }), h('p', { class: 'mono', text: f.url }))));
    return root;
}
