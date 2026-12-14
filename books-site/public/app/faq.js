// 常見問題：酒館（SillyTavern）作品的原作者可以寫信給 SIIOS 作者，確認後由作者在後台代為匯入
import { h, box, api, apiError, turnstile } from './common.js';

export function faq() {
    const msg = h('div', { id: 'faq-msg' });
    const say = (kind, text) => msg.replaceChildren(box(kind, h('span', { text })));
    const reply = h('input', { type: 'email', id: 'faq-reply', autocomplete: 'email', placeholder: '回信用的信箱' });
    const message = h('textarea', { id: 'faq-message', maxlength: '2000', placeholder: '作品名稱、原作出處網址、是世界書還是角色卡' });
    const tsBox = h('div', { id: 'turnstile-faq' });
    let ts;
    const send = h('button', { id: 'faq-send', class: 'primary', text: '寄給 SIIOS 作者' });
    send.addEventListener('click', async () => {
        if (!message.value.trim() || !reply.value.trim()) return say('bad', '請填回信信箱和內容');
        send.disabled = true;
        try {
            const r = await api('POST', '/api/v1/contact', { json: { message: message.value, reply_to: reply.value, turnstile_token: await ts.take() } });
            ts.reset();
            if (r.status === 200) { message.value = ''; say('ok', '寄出了，SIIOS 作者會回信到你留的信箱。'); }
            else say('bad', apiError(r));
        } catch (e) { say('bad', e.message); }
        send.disabled = false;
    });
    const st = h('details', { class: 'card', id: 'faq-st' },
        h('summary', { text: '我是酒館（SillyTavern）世界書／角色卡的原作者，想放上來怎麼辦？' }),
        h('p', { text: '這裡不收酒館的檔案，也不收照貼的酒館角色卡。你是原作者本人的話，寫信給 SIIOS 作者，確認之後由作者幫你匯入。' }),
        h('label', { for: 'faq-reply', text: '你的信箱' }), reply, h('label', { for: 'faq-message', text: '想匯入的作品' }), message, tsBox, h('div', { class: 'row' }, send), msg);
    // 打開了才載入人機驗證
    st.addEventListener('toggle', () => { if (st.open && !ts) ts = turnstile(tsBox); });
    if (location.hash === '#faq-st') st.open = true;
    return h('div', {}, h('h2', { text: '常見問題' }), st);
}
