// 抽籤：自己做籤（1～4 支並排），改字、換色、放圖，匯出圖片或 GIF。全部在本機，不呼叫 AI。
// 籤的內容與版面在 core/omikuji.js，畫圖在 draw.js。
import { createElement, createToast, createKakaoBottomSheet } from '../../components.js';
import { askConfirm } from '../../core/dialogs.js';
import { CharactersDB, SettingsDB } from '../../db.js';
import { loadImage, pickImageFile } from '../../core/image-tools.js';
import { localText, getLang } from '../../core/i18n.js';
import { encodeGif } from '../../core/gif.js';
import { miniPage, el, asTyped, button } from '../mini/shell.js';
import { compressImage } from '../chats/chat-media.js';
import { RANKS, LIMITS, MAX_SLIPS, normalizeDesign, newSlip, drawNew, redraw, setRank, sheetSize, slipAt } from '../../core/omikuji.js';
import { drawSheet } from './draw.js';

export const OMIKUJI_KEY = 'omikuji_design';
const LOOP = 3200, INTRO = 1400; // 飄落一個循環、抽籤出場的毫秒數
const TABS = [['slip', '這支籤'], ['bg', '背景'], ['fx', '動畫']];
const FX = [['petals', '花瓣'], ['sparkle', '亮點'], ['snow', '下雪'], ['draw', '抽籤出場']];
const PICTURE = /^data:image\/(png|jpeg|webp);base64,/;

const field = (label, ...nodes) => {
    const box = el('div', 'om-field');
    box.append(el('span', 'om-label', label), ...nodes);
    return box;
};
const row = (...nodes) => { const box = el('div', 'om-row'); box.append(...nodes); return box; };
function textInput(value, max, placeholder, onInput, extra = '') {
    const input = createElement('input', 'om-input ' + extra, { type: 'text', maxlength: max, placeholder, 'aria-label': placeholder });
    input.value = value;
    input.oninput = () => onInput(input.value);
    return input;
}
const option = (value, text) => createElement('option', '', { value, textContent: text });
function colorInput(label, value, onInput) {
    const input = createElement('input', 'om-color', { type: 'color', 'aria-label': label });
    input.value = value;
    input.oninput = () => onInput(input.value);
    return input;
}
function slider(label, value, min, max, onInput) {
    const input = createElement('input', 'om-range', { type: 'range', min, max, step: 0.01, 'aria-label': label });
    input.value = value;
    input.oninput = () => onInput(Number(input.value));
    return field(label, input);
}
// 選一張圖縮小存起來；不是 JPEG 的保留透明（角色立繪常是去背的 PNG）
async function pickPicture(maxDim) {
    const file = await pickImageFile();
    if (!file) return null;
    try { return await compressImage(file, maxDim, 0.85, file.type !== 'image/jpeg'); } catch (e) { createToast(e.message, 'error'); return null; }
}

// 畫布上固定的字和字型跟著介面語言
const words = () => ({ luckyLabel: localText('幸運物'), simplified: getLang() === 'zh-Hans' });

async function render() {
    const stored = await SettingsDB.get(OMIKUJI_KEY);
    let design = normalizeDesign(stored, Math.random, localText);
    if (!stored) await SettingsDB.set(OMIKUJI_KEY, design); // 第一支籤就存起來，離開再回來是同一支
    const characters = await CharactersDB.getAll();
    let selected = 0, tab = 'slip', rankOpen = false;

    const { container, main } = miniPage('抽籤', { action: '全部重抽', onAction: () => drawAll() });
    const stage = el('div', 'om-stage');
    const canvas = createElement('canvas');
    stage.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const gifButton = button('mn-btn', '匯出 GIF', () => exportGif());
    const actions = el('div', 'om-actions');
    actions.append(button('mn-btn mn-primary', '匯出圖片', () => exportPng()), gifButton);
    const tabs = el('div', 'mn-chips om-tabs');
    const panel = el('div', 'om-panel');
    main.append(stage, actions, tabs, panel);

    // ───── 畫面 ─────
    let raf = 0, alive = true, introStart = 0, introOnly = -1;
    const loaded = new Map(); // data URL → 圖（還在讀是 null）
    function picture(src) {
        if (!src) return null;
        if (!loaded.has(src)) {
            loaded.set(src, null);
            loadImage(src).then(img => { loaded.set(src, img); schedule(); }, () => {});
        }
        return loaded.get(src);
    }
    const falling = () => design.fx.petals || design.fx.sparkle || design.fx.snow;
    function paint(now) {
        raf = 0;
        const size = sheetSize(design.slips.length);
        if (canvas.width !== size.width || canvas.height !== size.height) { canvas.width = size.width; canvas.height = size.height; }
        const p = introStart ? Math.max(0, Math.min(1, (now - introStart) / INTRO)) : 1;
        const pics = { slips: design.slips.map(s => picture(s.image)), bg: picture(design.bg.image) };
        drawSheet(ctx, design, pics, { t: (now % LOOP) / LOOP, p, only: introOnly, selected, ...words() });
        if (p >= 1) introStart = 0;
        if (falling() || introStart) schedule();
    }
    function schedule() { if (alive && !raf) raf = requestAnimationFrame(paint); }
    // 抽籤出場：only 給某一支的編號就只有那支滑出來
    function play(only = -1) { introOnly = only; introStart = performance.now(); schedule(); }

    // ───── 存檔 ─────
    let saveTimer = 0;
    const store = () => { saveTimer = 0; SettingsDB.set(OMIKUJI_KEY, design); };
    function changed() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(store, 400);
        schedule();
    }
    const current = () => design.slips[selected];
    const update = patch => { design.slips[selected] = { ...current(), ...patch }; changed(); };
    const typed = patch => update({ ...patch, edited: true }); // 改過字：之後重抽要先問

    function select(i) { selected = i; rankOpen = false; renderPanel(); schedule(); }

    async function drawAll() {
        if (design.slips.some(s => s.edited) && !await askConfirm('有幾支籤你改過字，全部重抽會蓋掉，要繼續嗎？')) return;
        design.slips = design.slips.map(s => drawNew(s, Math.random, localText));
        rankOpen = false;
        if (design.fx.draw) play();
        renderPanel(); changed();
    }
    async function redo(make, animate) {
        if (current().edited && !await askConfirm('這支籤你改過字，重抽會蓋掉，要繼續嗎？')) return;
        design.slips[selected] = make(current(), Math.random, localText);
        rankOpen = false;
        if (animate && design.fx.draw) play(selected);
        renderPanel(); changed();
    }

    function slipPanel() {
        const s = current();
        const chips = el('div', 'mn-chips');
        design.slips.forEach((_, i) => chips.append(button('mn-btn' + (i === selected ? ' on' : ''), `籤 ${i + 1}`, () => select(i))));
        if (design.slips.length < MAX_SLIPS) {
            chips.append(button('mn-btn', '＋ 加一支', () => {
                design.slips.push(newSlip(Math.random, localText, design.slips.length));
                select(design.slips.length - 1);
                changed();
            }));
        }

        const draws = el('div', 'om-actions');
        draws.append(button('mn-btn', '抽一支', () => redo(drawNew, true)), button('mn-btn', '換籤詩', () => redo(redraw, false)));

        const nameRow = row(textInput(s.name, LIMITS.name, '名字', v => update({ name: v })));
        if (characters.length) {
            const pickChar = createElement('select', 'om-input om-narrow', { 'aria-label': '帶入角色' });
            pickChar.append(option('', '帶入角色'), ...characters.map(c => asTyped(option(c.id, c.name))));
            pickChar.onchange = () => {
                const c = characters.find(x => x.id === pickChar.value);
                if (!c) return;
                const patch = { name: String(c.name).slice(0, LIMITS.name) };
                if (!current().image && PICTURE.test(c.avatar || '')) patch.image = c.avatar;
                update(patch); renderPanel();
            };
            nameRow.append(pickChar);
        }

        const custom = rankOpen || !RANKS.includes(s.rank);
        const rank = createElement('select', 'om-input', { 'aria-label': '吉凶' });
        rank.append(...RANKS.map(r => option(r, r)), option('', '自己打…'));
        rank.value = custom ? '' : s.rank;
        rank.onchange = () => {
            rankOpen = !rank.value;
            if (rank.value) design.slips[selected] = setRank(current(), rank.value, Math.random, localText);
            renderPanel(); changed();
        };
        const rankRow = row(rank);
        if (custom) rankRow.append(textInput(s.rank, LIMITS.rank, '自己打的吉凶', v => { if (v.trim()) update({ rank: v.trim() }); }));

        const poem = [0, 1].map(k => row(textInput(s.poem[k], LIMITS.poem, k ? '籤詩第二句' : '籤詩第一句', v => {
            const lines = [...current().poem];
            lines[k] = v;
            typed({ poem: lines });
        })));
        const explain = s.rows.map((r, k) => {
            const set = patch => typed({ rows: current().rows.map((x, i) => (i === k ? { ...x, ...patch } : x)) });
            return row(
                textInput(r.label, LIMITS.label, '標籤', v => set({ label: v }), 'om-tiny'),
                textInput(r.text, LIMITS.text, '內容', v => set({ text: v }))
            );
        });

        const colors = row(
            el('span', 'om-label', '主色'), colorInput('主色', s.accent, v => update({ accent: v })),
            el('span', 'om-label', '紙色'), colorInput('紙色', s.paper, v => update({ paper: v }))
        );

        const pictureRow = el('div', 'mn-actions');
        pictureRow.append(button('mn-btn', '選圖', async () => {
            const at = selected, image = await pickPicture(1000);
            if (!image || !design.slips[at]) return;
            design.slips[at] = { ...design.slips[at], image, zoom: 1, x: 0, y: 0 };
            renderPanel(); changed();
        }));
        if (s.image) pictureRow.append(button('mn-btn', '拿掉圖片', () => { update({ image: '' }); renderPanel(); }));
        const picture = field('圖片', pictureRow);
        if (s.image) {
            picture.append(
                slider('大小', s.zoom, 1, 3, v => update({ zoom: v })),
                slider('左右', s.x, -1, 1, v => update({ x: v })),
                slider('上下', s.y, -1, 1, v => update({ y: v }))
            );
        }

        panel.append(chips, draws, field('名字', nameRow), field('吉凶', rankRow), field('顏色', colors), picture,
            field('籤詩', ...poem), field('籤解', ...explain), field('幸運物', row(textInput(s.lucky, LIMITS.lucky, '幸運物', v => typed({ lucky: v })))));
        if (design.slips.length > 1) {
            panel.append(button('mn-link', '刪掉這支', async () => {
                if (current().edited && !await askConfirm('這支籤你改過字，確定刪掉嗎？')) return;
                design.slips.splice(selected, 1);
                select(Math.max(0, selected - 1));
                changed();
            }));
        }
    }

    function bgPanel() {
        const buttons = el('div', 'mn-actions');
        buttons.append(button('mn-btn', '選背景圖', async () => {
            const image = await pickPicture(1600);
            if (!image) return;
            design.bg = { ...design.bg, image };
            renderPanel(); changed();
        }));
        if (design.bg.image) buttons.append(button('mn-btn', '拿掉背景圖', () => { design.bg = { ...design.bg, image: '' }; renderPanel(); changed(); }));
        panel.append(
            field('顏色', row(colorInput('顏色', design.bg.color, v => { design.bg = { ...design.bg, color: v }; changed(); }))),
            field('背景圖', buttons)
        );
    }

    function fxPanel() {
        const toggles = el('div', 'mn-actions');
        for (const [key, label] of FX) {
            const toggle = button('mn-btn om-toggle' + (design.fx[key] ? ' on' : ''), label, () => {
                design.fx = { ...design.fx, [key]: !design.fx[key] };
                if (key === 'draw' && design.fx.draw) play();
                renderPanel(); changed();
            });
            toggle.setAttribute('aria-pressed', String(design.fx[key]));
            toggles.append(toggle);
        }
        panel.append(field('效果', toggles));
        if (design.fx.draw) panel.append(button('mn-btn', '播放一次', () => play()));
        panel.append(el('p', 'mn-sub', '開了效果就可以匯出成會動的 GIF。'));
    }

    function renderPanel() {
        tabs.replaceChildren(...TABS.map(([id, label]) => button('mn-btn' + (id === tab ? ' on' : ''), label, () => { tab = id; renderPanel(); })));
        panel.replaceChildren();
        ({ slip: slipPanel, bg: bgPanel, fx: fxPanel })[tab]();
    }

    // 點預覽裡的哪一支就改哪一支
    canvas.onclick = e => {
        const box = canvas.getBoundingClientRect();
        const i = slipAt((e.clientX - box.left) / box.width * canvas.width, design.slips.length);
        if (i < 0) return;
        tab = 'slip';
        select(i);
    };

    // ───── 匯出 ─────
    async function exportPictures() {
        const get = src => (src ? loadImage(src).catch(() => null) : null);
        return { slips: await Promise.all(design.slips.map(s => get(s.image))), bg: await get(design.bg.image) };
    }
    // 另開一張畫布，最長邊 longest 像素
    function offscreen(longest, options) {
        const size = sheetSize(design.slips.length), k = longest / Math.max(size.width, size.height);
        const sheet = createElement('canvas');
        sheet.width = Math.round(size.width * k);
        sheet.height = Math.round(size.height * k);
        const context = sheet.getContext('2d', options);
        context.scale(k, k);
        return { sheet, context };
    }

    let lastUrl = '';
    function showResult(blob, name) {
        if (lastUrl) URL.revokeObjectURL(lastUrl);
        lastUrl = URL.createObjectURL(blob);
        const content = el('div', 'om-result');
        const buttons = el('div', 'mn-actions');
        const file = new File([blob], name, { type: blob.type });
        // 分享要在按下按鈕的當下呼叫（做 GIF 花的時間太久，iPhone 會拒絕），所以做完先給他看、再按
        if (navigator.canShare?.({ files: [file] })) {
            buttons.append(button('mn-btn mn-primary', '分享／存到手機', async () => {
                try { await navigator.share({ files: [file] }); } catch (_) { /* 使用者取消分享 */ }
            }));
        }
        buttons.append(button('mn-btn', '下載', () => {
            const link = createElement('a', '', { href: lastUrl, download: name });
            document.body.appendChild(link);
            link.click();
            link.remove();
        }));
        content.append(createElement('img', '', { src: lastUrl, alt: '' }), buttons);
        const popup = createKakaoBottomSheet([], { title: '匯出好了', customContent: content });
        popup.sheet.style.maxHeight = '85%';
        popup.open();
    }

    async function exportPng() {
        const pics = await exportPictures();
        const size = sheetSize(design.slips.length);
        const { sheet, context } = offscreen(Math.min(2400, Math.max(size.width, size.height) * 2));
        drawSheet(context, design, pics, { t: 0.3, ...words() });
        sheet.toBlob(blob => {
            if (!blob) { createToast('匯出失敗', 'error'); return; }
            showResult(blob, 'omikuji.png');
        }, 'image/png');
    }

    async function exportGif() {
        if (!falling() && !design.fx.draw) { createToast('先到「動畫」開一個效果，GIF 才會動'); return; }
        gifButton.disabled = true;
        gifButton.textContent = '製作中…';
        await new Promise(r => setTimeout(r, 50)); // 讓按鈕先換字再開始算
        try {
            const pics = await exportPictures();
            const { sheet, context } = offscreen(720, { willReadFrequently: true });
            const total = design.fx.draw ? 36 : 28, intro = design.fx.draw ? 16 : 0;
            const frames = [];
            for (let i = 0; i < total; i++) {
                // 出場動畫從「已經到位」開始播：第一格常被當縮圖，不能是空的
                drawSheet(context, design, pics, { t: i / total, p: intro ? Math.min(1, ((i + intro) % total) / intro) : 1, ...words() });
                frames.push(context.getImageData(0, 0, sheet.width, sheet.height).data);
            }
            showResult(new Blob([encodeGif({ width: sheet.width, height: sheet.height, frames, delay: 90 })], { type: 'image/gif' }), 'omikuji.gif');
        } catch (e) {
            console.error('[抽籤] 匯出 GIF 失敗', e);
            createToast('匯出失敗', 'error');
        }
        gifButton.disabled = false;
        gifButton.textContent = '匯出 GIF';
    }

    renderPanel();
    schedule();
    return {
        element: container,
        cleanup: () => {
            alive = false;
            cancelAnimationFrame(raf);
            if (saveTimer) { clearTimeout(saveTimer); store(); }
        }
    };
}

export default {
    id: 'omikuji',
    name: '抽籤',
    icon: 'local_activity',
    routes: [{ path: '/omikuji', render }],
    navItem: { label: '抽籤', icon: 'local_activity', path: '/omikuji', showInNav: true, order: 133 },
    stylesPath: 'js/apps/mini/style.css'
};
