import { createElement, createKakaoBottomSheet } from '../components.js';

// 取代瀏覽器的 prompt()：底部面板輸入。fields: [{ key, label, type, placeholder, required }]
// field 可帶 value（預設值）；type: 'select' 時用 options: [{ value, label }]；type: 'textarea' 是多行輸入（Enter 換行）
// 回傳 { key: value } 或使用者取消時回傳 null
export function askForm({ title, fields, submitLabel = '確定', hint }) {
    return new Promise(resolve => {
        const content = createElement('div', 'p-4 flex flex-col gap-3');
        if (hint) content.appendChild(createElement('div', 'text-xs text-gray-500', { textContent: hint }));
        const inputs = {};
        fields.forEach(f => {
            const wrap = createElement('div');
            wrap.appendChild(createElement('label', 'text-sm text-gray-500 block mb-1', { textContent: f.label }));
            let input;
            if (f.type === 'select') {
                input = createElement('select', 'ios-input');
                (f.options || []).forEach(o => input.appendChild(createElement('option', '', { value: o.value, textContent: o.label })));
            } else if (f.type === 'textarea') {
                input = createElement('textarea', 'ios-input', { placeholder: f.placeholder || '', rows: 4 });
            } else if (f.type === 'photo') { // f.pick()：選照片並回傳 data URL（取消是 null）
                input = createElement('input', '', { type: 'hidden' });
                const preview = createElement('img', '', { alt: '' });
                preview.style.cssText = 'display:none;width:96px;height:96px;object-fit:cover;border-radius:10px;margin-bottom:6px;';
                const show = url => { preview.src = url; preview.style.display = 'block'; };
                const choose = createElement('button', 'px-3 py-2 rounded-lg border text-sm', { type: 'button', textContent: '選照片' });
                choose.onclick = async () => {
                    try {
                        const url = await f.pick();
                        if (url) { input.value = url; show(url); }
                    } catch (e) { error.textContent = e.message; }
                };
                if (f.value) show(f.value);
                wrap.append(preview, choose);
            } else {
                input = createElement('input', 'ios-input', { type: f.type || 'text', placeholder: f.placeholder || '' });
                if (f.type === 'number') { input.min = '1'; input.step = '1'; input.inputMode = 'numeric'; }
            }
            if (f.value !== undefined && f.value !== null) input.value = f.value;
            input.style.cssText = 'width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;box-sizing:border-box;font-size:15px;';
            wrap.appendChild(input);
            inputs[f.key] = { input, field: f };
            content.appendChild(wrap);
        });
        const error = createElement('div', 'text-xs');
        error.style.color = '#d33';
        const submit = createElement('button', 'px-4 py-2 rounded-lg bg-kakao-yellow text-kakao-brown font-medium', { textContent: submitLabel });
        content.append(error, submit);

        let done = false;
        const finish = value => { if (!done) { done = true; resolve(value); } };
        const sheet = createKakaoBottomSheet([], { title, customContent: content });
        if (fields.length > 4) sheet.sheet.style.maxHeight = '85%'; // 欄位多的表單給高一點
        const origClose = sheet.close;
        sheet.close = () => { finish(null); origClose(); };
        sheet.overlay.addEventListener('click', () => finish(null));
        sheet.overlay.addEventListener('swept', () => finish(null)); // 視窗開著就換頁

        const submitNow = () => {
            const out = {};
            for (const [key, { input, field }] of Object.entries(inputs)) {
                const v = input.value.trim();
                if (field.required && !v) { error.textContent = '請填寫「' + field.label + '」'; return; }
                if (field.type === 'number' && v && !(Number(v) > 0)) { error.textContent = '「' + field.label + '」必須是大於 0 的數字'; return; }
                out[key] = field.type === 'number' ? Math.round(Number(v)) : v;
            }
            finish(out);
            origClose();
        };
        submit.onclick = submitNow;
        content.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName !== 'TEXTAREA') submitNow(); });
        sheet.open();
        Object.values(inputs)[0]?.input.focus();
    });
}

// 取代瀏覽器的 confirm()：底部面板確認，回傳 true／false（點外面或取消都是 false）。
// 瀏覽器原生的確認框在手機殼裡很突兀，在某些瀏覽器的 PWA 模式下還會被擋掉。
export function askConfirm(message, { title = '請確認', confirmLabel = '確定', cancelLabel = '取消' } = {}) {
    return new Promise(resolve => {
        const content = createElement('div', 'p-4 flex flex-col gap-4');
        content.appendChild(createElement('div', 'text-sm', { textContent: message, style: 'white-space:pre-line;line-height:1.6;color:#374151' }));
        const row = createElement('div', 'flex gap-3');
        const cancel = createElement('button', 'flex-1 px-4 py-2 rounded-lg', { textContent: cancelLabel });
        cancel.style.cssText = 'background:#F3F4F6;color:#374151;';
        const ok = createElement('button', 'flex-1 px-4 py-2 rounded-lg bg-kakao-yellow text-kakao-brown font-medium', { textContent: confirmLabel });
        row.append(cancel, ok);
        content.appendChild(row);

        let done = false;
        const finish = value => { if (!done) { done = true; resolve(value); } };
        const sheet = createKakaoBottomSheet([], { title, customContent: content });
        const origClose = sheet.close;
        sheet.close = () => { finish(false); origClose(); };
        sheet.overlay.addEventListener('click', () => finish(false));
        sheet.overlay.addEventListener('swept', () => finish(false)); // 視窗開著就換頁
        cancel.onclick = () => { finish(false); origClose(); };
        ok.onclick = () => { finish(true); origClose(); };
        sheet.open();
    });
}
