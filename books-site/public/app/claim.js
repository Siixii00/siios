// 原作者主張頁：用金鑰看到內容 → 確認是自己的作品 → 填「我是原作者」與原作出處 → 該包立刻停止新的下載，並出現聯絡 SXIOS 作者刪除的表單
import { $, h, box, cfg, api, apiError, navBar, turnstile, fmtDate, FOOTER } from './common.js';
import { fetchPackage } from '../js/core/library-client.js';
import { decryptPackage, contentFingerprint, lookupId, SiiosBookError } from '../js/core/siiosbook.js';
import { renderPackage } from './view.js';

const app = $('#app');
const keyIn = h('input', { type: 'text', id: 'key', placeholder: '金鑰：SB1-XXXXX-XXXXX-…', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters' });
const stage = h('div', { id: 'stage' });
app.append(navBar('claim'), h('h1', { text: '我是原作者' }),
    h('p', { class: 'muted', text: '你的作品被別人放到書庫了嗎？輸入那個包的金鑰，看過內容、確認是你的作品，就可以提出主張。提出後這個包會立刻停止新的下載。' }),
    h('label', { for: 'key', text: '金鑰' }), keyIn, h('div', { class: 'row' }, h('button', { id: 'open', class: 'primary', text: '看內容', onclick: () => load(keyIn.value) })), stage, FOOTER());

let ts;
const state = { key: '', id: '', pkg: null, fp: '' };

async function load(key) {
    key = String(key || '').trim();
    stage.replaceChildren(h('p', { class: 'muted', text: '取用中…' }));
    try {
        state.id = await lookupId(key); state.key = key;
        let envelope;
        try { envelope = await fetchPackage(cfg.api, key); }
        catch (e) {
            if (e instanceof SiiosBookError && ['held', 'disputed', 'removed'].includes(e.code)) { // 已經有人主張過了：不能看內容，但還是可以聯絡
                stage.replaceChildren(box(e.code === 'removed' ? 'ok' : 'warn', h('span', { id: 'status', text: e.message })), contactForm(e.code === 'removed' ? '這個包已經撤下了，如果還有問題可以寫信給 SIIOS 作者。' : '想加快處理，可以直接寫信給 SIIOS 作者。'));
                return;
            }
            throw e;
        }
        const { package: pkg } = await decryptPackage(envelope, key);
        state.pkg = pkg; state.fp = await contentFingerprint(pkg);
        showClaimForm();
    } catch (e) { stage.replaceChildren(box('bad', h('span', { id: 'status', text: e.message || String(e) }))); }
}

function showClaimForm() {
    const statement = h('input', { type: 'checkbox', id: 'statement' });
    const src = h('input', { type: 'url', id: 'source-url', placeholder: 'https://…（你的原作發表在哪裡）' });
    const note = h('textarea', { id: 'note', placeholder: '補充說明（選填）' });
    const msg = h('div', { id: 'claim-msg' });
    const tsBox = h('div', { id: 'turnstile-claim' });
    ts = turnstile(tsBox);
    const submit = h('button', { id: 'submit-claim', class: 'danger', text: '提出主張，讓這個包停止下載' });
    submit.addEventListener('click', async () => {
        if (!statement.checked) { msg.replaceChildren(box('bad', '請先勾選「我是原作者」')); return; }
        if (!/^https?:\/\//i.test(src.value.trim())) { msg.replaceChildren(box('bad', '請附上原作的出處網址（http:// 或 https:// 開頭）')); return; }
        submit.disabled = true;
        try {
            const r = await api('POST', `/api/v1/packages/${state.id}/claim`, { json: { statement: true, source_url: src.value.trim(), note: note.value, fingerprint: state.fp, turnstile_token: await ts.take() } });
            ts.reset();
            if (r.status !== 200) { msg.replaceChildren(box('bad', apiError(r))); submit.disabled = false; return; }
            stage.replaceChildren(box('ok', h('strong', { id: 'claim-done', text: '已提出主張，這個包現在停止新的下載。' }),
                h('p', { text: `上傳者在 ${fmtDate(r.data.removes_at)} 之前可以提出異議；沒有異議就會永久撤下，並記下這份內容的指紋，原封不動再上傳或再匯入都會被擋下。有爭議的話會由 SIIOS 作者處理。` })),
                r.data.contact ? contactForm('想加快處理，請直接聯絡 SIIOS 作者刪除：') : box('warn', '聯絡表單目前還沒有開通。'));
        } catch (e) { msg.replaceChildren(box('bad', e.message)); submit.disabled = false; }
    });
    stage.replaceChildren(
        box('info', '請先看過下面的內容，確認這是你的作品。你的瀏覽器會算出這份內容的指紋一起送出，之後只有「內容一模一樣」的才會被擋。'),
        renderPackage(state.pkg),
        h('h2', { text: '提出主張' }),
        h('label', { class: 'inline' }, statement, '我是原作者'),
        h('label', { for: 'source-url', text: '原作出處（必填）' }), src, h('label', { for: 'note', text: '補充說明' }), note, tsBox,
        box('warn', '這會讓任何人都暫時下載不到這個包。請只在這真的是你的作品時才提出；亂提出的話，上傳者可以異議，最後由 SIIOS 作者判斷。'),
        h('div', { class: 'row' }, submit), msg);
}

// 「聯絡 SXIOS 作者刪除」：信寄到站長設定的信箱（地址不在頁面上），信裡附查詢碼
function contactForm(intro) {
    const message = h('textarea', { id: 'contact-message', placeholder: '請說明你是誰、作品出處，以及希望怎麼處理' });
    const reply = h('input', { type: 'email', id: 'contact-reply', placeholder: '你的信箱（選填，不填就收不到回信）' });
    const msg = h('div', { id: 'contact-msg' });
    const tsBox = h('div', { id: 'turnstile-contact' });
    const cts = turnstile(tsBox);
    const send = h('button', { id: 'send-contact', class: 'primary', text: '寄給 SIIOS 作者' });
    send.addEventListener('click', async () => {
        if (!message.value.trim()) { msg.replaceChildren(box('bad', '請寫下訊息')); return; }
        send.disabled = true;
        try {
            const r = await api('POST', `/api/v1/packages/${state.id}/contact`, { json: { message: message.value, reply_to: reply.value.trim() || undefined, turnstile_token: await cts.take() } });
            cts.reset();
            if (r.status === 200) { msg.replaceChildren(box('ok', h('span', { id: 'contact-sent', text: '已寄出。信裡附了這個包的查詢碼，但沒有金鑰。' }))); message.value = ''; }
            else { msg.replaceChildren(box('bad', apiError(r))); }
        } catch (e) { msg.replaceChildren(box('bad', e.message)); }
        send.disabled = false;
    });
    return h('div', { id: 'contact-form' }, h('h2', { text: '聯絡 SXIOS 作者刪除' }), h('p', { text: intro }), message, reply, tsBox, h('div', { class: 'row' }, send), msg);
}

keyIn.addEventListener('keydown', e => { if (e.key === 'Enter') load(keyIn.value); });
const fromLink = decodeURIComponent(location.hash.slice(1));
if (fromLink) { keyIn.value = fromLink; load(fromLink); }
