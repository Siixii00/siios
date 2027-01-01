// 畫一個 App 圖示（內建圖示或自己的圖片＋顏色），以及「換圖示」的底部面板。資料規則在 app-icons.js。
import { createElement, createIcon, createKakaoBottomSheet, createToast } from '../components.js';
import { SettingsDB } from '../db.js';
import { ICON_KEY, SYMBOLS, TILE_COLORS, SYMBOL_COLORS, normalizeIcons, iconLook, setIcon, colorAll } from './app-icons.js';
import { fileToDataUrl } from './appearance-media.js';
import { appName } from './i18n.js';
import { openCropper, rememberSource, sourceFor } from './image-crop.js';

const IMAGE_EDGE = 192;

export async function loadIconPrefs() {
    try { return normalizeIcons(await SettingsDB.get(ICON_KEY)); } catch (_) { return normalizeIcons(null); }
}

export async function saveIconPrefs(prefs) {
    try { await SettingsDB.set(ICON_KEY, prefs); } catch (_) { createToast('圖示儲存失敗', 'error'); }
}

// 畫進圖示底板 tile；size 是圖示字的大小 class。沒自訂顏色時把行內樣式清空，沿用樣式表
export function paintIcon(tile, app, prefs, size) {
    const look = iconLook(prefs, app);
    tile.style.background = look.image ? `center / cover url("${look.image}")` : look.bg;
    if (look.image) { tile.replaceChildren(); return; }
    const symbol = createIcon(look.icon, `text-white ${size}`, true);
    symbol.style.color = look.fg;
    tile.replaceChildren(symbol);
}

// 選的圖片拖曳縮放後裁成正方形、縮小再存（圖示只需要這麼大）。取消回傳 null
const squareImage = (src, view) => openCropper({ src, view, aspect: 1, width: IMAGE_EDGE, type: 'webp', round: true, title: '調整圖示' });

export function openIconEditor({ app, prefs, onChange }) {
    let cur = prefs;
    const content = createElement('div', 'icon-editor');
    const preview = createElement('div', 'icon-editor-preview sx-keep');
    const tile = createElement('div', 'home-app-icon-bg');
    preview.appendChild(tile);
    const symbols = createElement('div', 'icon-editor-symbols');
    const tiles = createElement('div', 'icon-editor-colors sx-keep');
    const inks = createElement('div', 'icon-editor-colors sx-keep');

    const apply = next => { cur = next; draw(); onChange(cur); saveIconPrefs(cur); };
    const change = patch => apply(setIcon(cur, app.path, patch));

    const file = createElement('input', '', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif' });
    file.style.display = 'none';
    // 每個 App 各自記一張原圖，之後可以重新調整
    const useImage = async (src, view) => {
        const done = await squareImage(src, view);
        if (!done) return;
        change({ image: done.url });
        await rememberSource('icon' + app.path, done.url, src, done.view);
    };
    file.onchange = async () => {
        const f = file.files[0];
        file.value = '';
        if (!f) return;
        try { await useImage(await fileToDataUrl(f, 768)); }
        catch (e) { createToast(e.message || '這張圖片無法使用', 'error'); }
    };
    const upload = createElement('button', 'icon-editor-btn', { type: 'button', textContent: '用自己的圖片' });
    upload.onclick = () => file.click();
    const adjust = createElement('button', 'icon-editor-btn', { type: 'button', textContent: '調整大小和位置' });
    adjust.onclick = async () => {
        const { src, view } = await sourceFor('icon' + app.path, iconLook(cur, app).image);
        await useImage(src, view);
    };

    SYMBOLS.forEach(name => {
        const b = createElement('button', 'icon-editor-symbol', { type: 'button' });
        b.dataset.v = name;
        b.appendChild(createIcon(name, '', true));
        b.onclick = () => change({ icon: name, image: '' });
        symbols.appendChild(b);
    });

    const swatches = (box, colors, key, label) => {
        colors.forEach(color => {
            const b = createElement('button', 'icon-editor-swatch', { type: 'button', title: color });
            b.dataset.v = color;
            b.style.background = color;
            b.onclick = () => change({ [key]: color });
            box.appendChild(b);
        });
        const custom = createElement('input', 'icon-editor-custom', { type: 'color', title: label });
        custom.onchange = () => change({ [key]: custom.value });
        box.appendChild(custom);
    };
    swatches(tiles, TILE_COLORS, 'bg', '自訂底色');
    swatches(inks, SYMBOL_COLORS, 'fg', '自訂圖示顏色');

    const all = createElement('button', 'icon-editor-btn', { type: 'button', textContent: '這組顏色套到全部 App' });
    all.onclick = () => { const look = iconLook(cur, app); apply(colorAll(cur, look)); createToast('全部 App 換好顏色了'); };
    const reset = createElement('button', 'icon-editor-btn', { type: 'button', textContent: '這個 App 恢復原本' });
    reset.onclick = () => change({ icon: '', image: '', bg: '', fg: '' });

    function draw() {
        const look = iconLook(cur, app);
        paintIcon(tile, app, cur, 'text-3xl');
        adjust.hidden = !look.image;
        symbols.querySelectorAll('button').forEach(b => b.classList.toggle('on', !look.image && b.dataset.v === look.icon));
        for (const [box, value] of [[tiles, look.bg], [inks, look.fg]]) {
            box.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === value));
            box.querySelector('input').value = value || '#ffffff';
        }
    }

    content.append(
        preview,
        createElement('div', 'icon-editor-label', { textContent: '底色' }), tiles,
        createElement('div', 'icon-editor-label', { textContent: '圖示顏色' }), inks,
        all,
        createElement('div', 'icon-editor-label', { textContent: '圖示' }), symbols, upload, adjust, file,
        reset
    );
    draw();
    createKakaoBottomSheet([], { title: appName(app.label), customContent: content }).open();
}
