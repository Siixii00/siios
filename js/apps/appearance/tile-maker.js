// 「Q 版拼貼」：兩張圖斜著交錯排滿整張，做成桌布或聊天背景。
import { createElement, createToast, createKakaoBottomSheet } from '../../components.js';
import { fileToDataUrl } from '../../core/appearance-media.js';
import { loadImage, pixelsOf, imageTone, pickImageFile } from '../../core/image-tools.js';
import { tileLayout, cornerColor } from '../../core/tile-layout.js';
import { paletteFromPixels, skinColors } from '../../core/image-palette.js';

const WIDTH = 1170, HEIGHT = 2532; // 手機直向

function draw(canvas, images, { bg, cell, angle, fill }) {
    const k = canvas.width / WIDTH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const box = cell * k * fill;
    for (const p of tileLayout({ width: canvas.width, height: canvas.height, cell: cell * k, angle })) {
        const img = images[p.which] || images[0];
        const scale = Math.min(box / img.width, box / img.height);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(angle * Math.PI / 180);
        ctx.drawImage(img, -img.width * scale / 2, -img.height * scale / 2, img.width * scale, img.height * scale);
        ctx.restore();
    }
}

// onDone(dataUrl, 'dark' | 'light')
export function openTileMaker({ title, doneLabel, onDone }) {
    const images = [];
    const opts = { bg: '#fdf0f3', cell: 360, angle: -20, fill: 0.8 };
    let bgChosen = false;

    const content = createElement('div', 'p-4 flex flex-col gap-3');
    content.appendChild(createElement('p', 'text-xs text-gray-500', { textContent: '放兩張 Q 版圖，會斜著交錯排滿整張。透明背景（PNG）最好看；白底的圖會自動用同樣的底色。圖片只在你的裝置上處理。' }));

    const picks = createElement('div', 'flex gap-3');
    const thumbs = [0, 1].map(i => {
        const button = createElement('button', 'flex-1 rounded-xl border border-gray-300 flex items-center justify-center text-sm text-gray-500', { textContent: `選第 ${i + 1} 張` });
        button.style.cssText = 'height:96px;border-style:dashed;background-size:contain;background-position:center;background-repeat:no-repeat;';
        button.onclick = () => pick(i);
        picks.appendChild(button);
        return button;
    });
    content.appendChild(picks);

    const canvas = createElement('canvas', 'sx-keep');
    canvas.width = WIDTH / 3;
    canvas.height = HEIGHT / 3;
    canvas.style.cssText = 'width:180px;align-self:center;border-radius:14px;border:1px solid #e5e7eb;display:none;';
    content.appendChild(canvas);

    const redraw = () => {
        if (!images.some(Boolean)) return;
        canvas.style.display = 'block';
        draw(canvas, images.filter(Boolean), opts);
    };

    const slider = (label, key, min, max, step) => {
        const row = createElement('label', 'flex items-center gap-3 text-sm');
        row.appendChild(createElement('span', '', { textContent: label, style: 'width:4.5em' }));
        const input = createElement('input', 'flex-1', { type: 'range', min, max, step, value: opts[key] });
        input.oninput = () => { opts[key] = Number(input.value); redraw(); };
        row.appendChild(input);
        content.appendChild(row);
    };
    slider('大小', 'cell', 220, 540, 20);
    slider('傾斜', 'angle', -45, 45, 5);
    slider('疏密', 'fill', 0.5, 1, 0.05);

    const colorRow = createElement('label', 'flex items-center gap-3 text-sm');
    colorRow.appendChild(createElement('span', '', { textContent: '底色', style: 'width:4.5em' }));
    const color = createElement('input', '', { type: 'color', value: opts.bg });
    color.oninput = () => { opts.bg = color.value; bgChosen = true; redraw(); };
    colorRow.appendChild(color);
    content.appendChild(colorRow);

    const done = createElement('button', 'w-full py-3 rounded-xl text-sm font-bold', { textContent: doneLabel });
    done.style.cssText = 'background:#1c1c1e;color:#fff;';
    done.onclick = async () => {
        if (!images.some(Boolean)) return createToast('先選圖片', 'error');
        done.disabled = true;
        try {
            const out = document.createElement('canvas');
            out.width = WIDTH;
            out.height = HEIGHT;
            draw(out, images.filter(Boolean), opts);
            let url = out.toDataURL('image/webp', 0.85);
            if (!url.startsWith('data:image/webp')) url = out.toDataURL('image/jpeg', 0.85);
            await onDone(url, imageTone(out));
            sheet.close();
        } catch (e) {
            createToast(e.message || '儲存失敗', 'error');
        } finally {
            done.disabled = false;
        }
    };
    content.appendChild(done);

    async function pick(i) {
        const file = await pickImageFile();
        if (!file) return;
        try {
            const url = await fileToDataUrl(file);
            images[i] = await loadImage(url);
            thumbs[i].textContent = '';
            thumbs[i].style.backgroundImage = `url("${url}")`;
            if (!bgChosen) {
                const chosen = images.filter(Boolean);
                const palette = chosen.flatMap(img => paletteFromPixels(pixelsOf(img), 3));
                const corners = chosen.map(img => cornerColor(pixelsOf(img), 64, 64));
                opts.bg = corners.find(Boolean) || skinColors(palette, 0).chatBg;
                color.value = opts.bg;
            }
            redraw();
        } catch (e) {
            createToast(e.message || '讀取圖片失敗', 'error');
        }
    }

    const sheet = createKakaoBottomSheet([], { title, customContent: content });
    sheet.sheet.style.maxHeight = '90%';
    sheet.sheet.style.display = 'flex';
    sheet.sheet.style.flexDirection = 'column';
    sheet.open();
}
