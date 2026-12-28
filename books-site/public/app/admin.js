// 後台（admin.html）：用寄到管理者信箱的一次性登入碼登入；登入後才有「匯入檔案」，上傳時帶著登入憑證，
// 伺服器把那個包記成站方匯入。登入憑證只放在這個分頁（sessionStorage），關掉就沒了。
import { h, box, api, apiError, turnstile, FOOTER } from './common.js';
import { importForEditor } from '../js/core/siiosbook-build.js';
import { decodeText } from '../js/core/worldbook-parser.js';

const KEY = 'siios_books_admin_session';
export const session = () => sessionStorage.getItem(KEY) || '';
export const forget = () => sessionStorage.removeItem(KEY);
export async function logout() {
    try { await api('DELETE', '/api/v1/admin/session', { headers: { 'x-admin-session': session() } }); } catch { /* 連不上也照樣忘掉 */ }
    forget();
}

export function loginView(app, done) {
    const msg = h('div', { id: 'admin-msg' });
    const say = (kind, text) => msg.replaceChildren(box(kind, h('span', { text })));
    const tsBox = h('div', { id: 'turnstile-admin' });
    const ts = turnstile(tsBox);
    const code = h('input', { type: 'text', id: 'admin-code', inputmode: 'numeric', autocomplete: 'one-time-code', placeholder: '信裡的 8 位數字' });
    const send = h('button', { id: 'admin-send', text: '寄登入碼到管理者信箱' });
    send.addEventListener('click', async () => {
        send.disabled = true;
        try {
            const r = await api('POST', '/api/v1/admin/code', { json: { turnstile_token: await ts.take() } });
            ts.reset();
            if (r.status === 200) say('ok', '已寄出，10 分鐘內有效（也看一下垃圾信匣）。');
            else say('bad', apiError(r));
        } catch (e) { say('bad', e.message); }
        send.disabled = false;
    });
    const login = h('button', { id: 'admin-login', class: 'primary', text: '登入', onclick: async () => {
        try {
            const r = await api('POST', '/api/v1/admin/login', { json: { code: code.value } });
            if (r.status !== 200) return say('bad', apiError(r));
            sessionStorage.setItem(KEY, r.data.session);
            done();
        } catch (e) { say('bad', e.message); }
    } });
    app.replaceChildren(h('h1', { text: '後台匯入' }), h('p', { class: 'muted', text: '只有書庫管理者能用：登入碼只會寄到管理者設定的信箱。' }),
        tsBox, h('div', { class: 'row' }, send), h('label', { for: 'admin-code', text: '登入碼' }), code, h('div', { class: 'row' }, login), msg, FOOTER());
}

// 匯入檔案（角色卡、世界書）到目前的草稿 d；changed() 重畫編輯器
export function importPanel(d, changed) {
    const fileIn = h('input', { type: 'file', id: 'import-file', multiple: true });
    const importMsg = h('div', { id: 'import-msg' });
    fileIn.addEventListener('change', async () => {
        importMsg.replaceChildren();
        let images = 0;
        for (const f of fileIn.files) {
            try {
                const bytes = new Uint8Array(await f.arrayBuffer());
                const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
                const r = importForEditor({ name: f.name, ...(isPng ? { bytes } : { text: decodeText(bytes).text }) }, () => 'c' + d.nextCard++);
                for (const c of r.cards) d.cards.push({ ...c, _open: false });
                for (const e of r.entries) { let n = e.name, k = 2; while (d.entries.some(x => x.target === e.target && x.name === n)) n = `${e.name} (${k++})`; d.entries.push({ ...e, name: n }); }
                images += r.imagesDropped;
                importMsg.append(box(r.cards.length || r.entries.length ? 'ok' : 'warn', `${f.name}：加入 ${r.cards.length} 張角色卡、${r.entries.length} 條世界書${r.notes.length ? '。' + r.notes.join('；') : ''}`));
            } catch (e) { importMsg.append(box('bad', `${f.name}：讀取失敗（${e.message}）`)); }
        }
        if (images) importMsg.append(box('warn', `已自動拿掉 ${images} 張圖片：世界書和角色卡不放圖片（版權考量）。`));
        fileIn.value = '';
        changed();
    });
    return h('div', {}, h('h2', { text: '匯入現有的檔案' }), h('p', { class: 'muted', text: 'SillyTavern 角色卡（JSON／PNG，圖不會帶）、世界書（JSON、TXT、Markdown）。系統提示類的額外指令不會放進資源包。' }), fileIn, importMsg);
}
