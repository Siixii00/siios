// 畫一個 App 圖示（內建圖示或自己的圖片＋顏色），以及「換圖示」的底部面板。資料規則在 app-icons.js。
import { createElement, createIcon, createKakaoBottomSheet, createToast } from '../components.js';
import { SettingsDB } from '../db.js';
import { ICON_KEY, SYMBOLS, TILE_COLORS, SYMBOL_COLORS, normalizeIcons, iconLook, setIcon, colorAll } from './app-icons.js';
import { fileToDataUrl } from './appearance-media.js';
import { appName } from './i18n.js';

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

// 選的圖片裁成正方形、縮小再存（圖示只需要這麼大）
async function squareImage(file) {
    const img = new Image();
    img.src = await fileToDataUrl(file);
    await img.decode();
    const edge = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = IMAGE_EDGE;
    canvas.getContext('2d').drawImage(img, (img.naturalWidth - edge) / 2, (img.naturalHeight - edge) / 2, edge, edge, 0, 0, IMAGE_EDGE, IMAGE_EDGE);
    const url = canvas.toDataURL('image/webp', 0.9);
    return url.startsWith('data:image/webp') ? url : canvas.toDataURL('image/png');
}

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
    file.onchange = async () => {
        const f = file.files[0];
        file.value = '';
        if (!f) return;
        try { change({ image: await squareImage(f) }); }
        catch (e) { createToast(e.message || '這張圖片無法使用', 'error'); }
    };
    const upload = createElement('button', 'icon-editor-btn', { type: 'button', textContent: '用自己的圖片' });
    upload.onclick = () => file.click();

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
        createElement('div', 'icon-editor-label', { textContent: '圖示' }), symbols, upload, file,
        all, reset
    );
    draw();
    createKakaoBottomSheet([], { title: appName(app.label), customContent: content }).open();
}
