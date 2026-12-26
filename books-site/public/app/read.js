// 取用頁：輸入金鑰（或打開 …/#SC1-… 的連結）→ 向書庫取密文 → 在瀏覽器裡解開並顯示。金鑰不會離開這個瀏覽器
import { $, h, box, cfg, navBar, copyText, FOOTER, present } from './common.js';
import { fetchPackage } from '../js/core/library-client.js';
import { decryptPackage, assessPackageRisk, findStContent, contentReminders, SiiosBookError, EXT } from '../js/core/siiosbook.js';
import { renderPackage } from './view.js';
import { policy } from './policy.js';

const app = $('#app');
const keyIn = h('input', { type: 'text', id: 'key', placeholder: '金鑰：SC1-XXXXX-XXXXX-…', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'characters' });
const out = h('div', { id: 'out' });
const go = h('button', { id: 'open', class: 'primary', text: '取用', onclick: () => open(keyIn.value) });
app.append(navBar('read'), h('h1', { text: '取用資源包' }),
    h('p', { class: 'muted', text: `作者給你一把金鑰（SC1 開頭），貼在下面就能看到內容。內容在你的瀏覽器裡解開，書庫只存加密後的東西。` }),
    h('label', { for: 'key', text: '金鑰' }), keyIn, h('div', { class: 'row' }, go), out, policy(), FOOTER());

async function open(key) {
    key = String(key || '').trim();
    out.replaceChildren(h('p', { class: 'muted', id: 'status', text: '取用中…' }));
    go.disabled = true;
    try {
        const envelope = await fetchPackage(cfg.api, key);
        const { package: pkg, warnings } = await decryptPackage(envelope, key);
        const risk = assessPackageRisk(pkg), st = envelope.staff ? [] : findStContent(pkg);
        const share = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}#${key.replace(/\s+/g, '')}`;
        out.replaceChildren(...present(
            ...warnings.map(w => box('warn', '⚠ ' + w)),
            risk.blocked ? box('bad', '⛔ 這個包含有疑似涉及未成年角色的性內容，SIIOS App 不提供匯入。') : null,
            ...contentReminders(pkg).map(r => box('warn', `⚠ ${r.label}：${r.hits.join('、')}`)),
            st.length ? box('bad', '⛔ 這個包有 SillyTavern 角色卡的字眼或標記，SIIOS App 不提供匯入。') : null,
            h('div', { class: 'row' },
                h('button', { id: 'copy-key', text: '複製金鑰', onclick: async e => { e.target.textContent = (await copyText(key)) ? '已複製' : '複製失敗'; } }),
                h('button', { id: 'copy-link', text: '複製分享連結', onclick: async e => { e.target.textContent = (await copyText(share)) ? '已複製' : '複製失敗'; } })),
            box('info', `要匯入 SIIOS App：World Info →「用金鑰導入」→ 按「從書庫取用」，貼上這把金鑰。匯入前會再檢查一次、要你確認。`),
            pkg.skins ? box('info', '聊天裝扮也可以在 App 的「聊天裝扮 → 用金鑰取得」貼上這把金鑰。') : null,
            renderPackage(pkg),
            box('warn', h('strong', { text: '這是你的作品被別人照搬了嗎？ ' }), h('a', { id: 'to-claim', href: `claim.html#${key.replace(/\s+/g, '')}`, text: '原作者可以在這裡主張，讓這個包停止下載' }))));
    } catch (e) {
        const kind = e instanceof SiiosBookError && ['held', 'disputed', 'removed'].includes(e.code) ? 'warn' : 'bad';
        out.replaceChildren(...present(box(kind, h('span', { id: 'status', text: e.message || String(e) })),
            ['held', 'disputed'].includes(e?.code) ? box('info', '你是原作者的話，可以到「我是原作者」頁寫信給 SIIOS 作者。') : null));
    }
    go.disabled = false;
}

keyIn.addEventListener('keydown', e => { if (e.key === 'Enter') open(keyIn.value); });
const fromLink = decodeURIComponent(location.hash.slice(1));
if (fromLink) { keyIn.value = fromLink; open(fromLink); }
