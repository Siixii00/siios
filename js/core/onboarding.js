// 第一次使用的引導：全螢幕、一步一步、每一步都能略過。
//   形象（User 面具＋約會的小人）→ 綁定（角色綁定面具）→ AI 服務（API）→ 功能導覽（只讀，內容來自使用說明）
// 邏輯在 onboarding-core.js；這裡只有畫面與存檔。全新的使用者年齡確認後會自動出現一次，
// 之後在「設定 → 新手引導」可以重新開始。沒填的欄位不會建立任何資料。
import { SettingsDB, UsersDB, CharactersDB, ChatsDB } from '../db.js';
import { isAdult } from './age-gate.js';
import { normalizeApiBase } from './api-url.js';
import { findChatPreset } from './chat-presets.js';
import { STATE_KEY, LOOKS_KEY, offerDecision, stepsFor, tourGroups, validatePersona, validateApi, bindingRows, summaryLines, hintLines } from './onboarding-core.js';
import { spriteHtml, sanitizeLook, randomLook } from '../apps/dating/pixel.js';
import { lookBox } from '../apps/dating/look-editor.js';
import { esc } from '../apps/dating/dating-data.js';
import { compressImage } from '../utils/image.js';
import { getLang } from './i18n.js';
import { englishHelp, NOTE as HELP_NOTE } from '../apps/help/help-data-en.js';

const CSS = `
#ob{position:fixed;inset:0;z-index:99998;display:flex;flex-direction:column;background:#f5f5f7;color:#1c1c1e;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans TC",sans-serif;
  --dt-soft:#e8e8ed;--dt-card:#fff;--dt-text:#1c1c1e;--dt-muted:#6b6b70;--dt-primary:#1c1c1e;--dt-on:#fff;--dt-line:#d1d1d6}
#ob *{box-sizing:border-box}
#ob .ob-top,#ob .ob-body,#ob .ob-foot{width:100%;max-width:440px;margin:0 auto}
#ob .ob-top{flex:none;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:max(12px,env(safe-area-inset-top)) 12px 4px}
#ob .ob-dots{display:flex;gap:6px}
#ob .ob-dots i{width:8px;height:8px;border-radius:50%;background:#d1d1d6}
#ob .ob-dots i.on{background:#1c1c1e}
#ob .ob-link{min-width:64px;padding:10px 8px;border:none;background:none;color:#6b6b70;font-size:14px;cursor:pointer}
#ob .ob-body{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:8px 20px 16px}
#ob .ob-foot{flex:none;display:flex;gap:10px;padding:10px 20px max(14px,env(safe-area-inset-bottom))}
#ob .ob-btn{flex:1;padding:14px;border:1px solid #d1d1d6;border-radius:100px;background:#fff;color:#1c1c1e;font-size:16px;font-weight:600;cursor:pointer}
#ob .ob-btn.main{border-color:#1c1c1e;background:#1c1c1e;color:#fff}
#ob h2{margin:8px 0 6px;font-size:22px}
#ob .ob-hero{font-size:52px;text-align:center;margin-top:12px}
#ob p{margin:6px 0;color:#6b6b70;line-height:1.6;font-size:14px}
#ob .ob-list{margin:10px 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px}
#ob .ob-list li{padding:12px 14px;border-radius:14px;background:#fff;font-size:15px;line-height:1.5}
#ob label{display:flex;flex-direction:column;gap:4px;margin-top:12px;font-size:13px;color:#6b6b70}
#ob input[type=text],#ob input[type=url],#ob input[type=password],#ob textarea,#ob select{width:100%;padding:12px;border:1px solid #d1d1d6;border-radius:12px;background:#fff;color:#1c1c1e;font:inherit;font-size:16px}
#ob textarea{resize:none}
#ob .ob-row{display:flex;align-items:center;gap:14px;margin-top:12px}
#ob .ob-avatar{flex:none;width:72px;height:72px;border-radius:50%;background:#e8e8ed;display:grid;place-items:center;font-size:32px;overflow:hidden}
#ob .ob-avatar img{width:100%;height:100%;object-fit:cover}
#ob .ob-col{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}
#ob .ob-small{padding:9px 12px;border:1px solid #d1d1d6;border-radius:12px;background:#fff;color:#1c1c1e;font-size:14px;cursor:pointer}
#ob .ob-err{min-height:1.2em;margin:10px 0 0;color:#d33;font-size:13px}
#ob .ob-ok{color:#1c7c3a}
#ob .ob-check{flex-direction:row;align-items:center;gap:10px;margin-top:8px;padding:12px;border-radius:12px;background:#fff;font-size:15px;color:#1c1c1e}
#ob .ob-check input{width:20px;height:20px;flex:none}
#ob .ob-check small{color:#6b6b70}
#ob .ob-sum{margin:10px 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px;font-size:15px}
#ob .ob-hints{margin:8px 0;padding-left:18px;color:#6b6b70;font-size:14px;line-height:1.7}
#ob .ob-guide{margin-top:12px;padding:12px 14px;border-radius:14px;background:#fff;font-size:14px;color:#1c1c1e}
#ob .ob-guide summary{cursor:pointer;font-weight:600;font-size:15px}
#ob .ob-guide ol{margin:8px 0 0;padding-left:20px;list-style:decimal;line-height:1.7;color:#3a3a3c}
#ob .ob-guide a{color:#0a64d6;text-decoration:underline}
/* 捏小人（和約會共用編輯畫面，樣式在這裡再寫一份：約會的樣式表要進到約會才會載入） */
#ob .dt-sprite{display:inline-block;flex:none;width:calc(32px * var(--sp,1));height:calc(44px * var(--sp,1));background-size:calc(64px * var(--sp,1)) calc(44px * var(--sp,1));background-repeat:no-repeat;background-position:0 0;image-rendering:pixelated}
#ob .dt-lookbox{display:flex;flex-direction:column;gap:8px;margin-top:10px}
#ob .dt-look-prev{display:grid;place-items:center;padding:12px;background:var(--dt-soft);border-radius:12px}
#ob .dt-look-row{display:flex;align-items:center;gap:8px}
#ob .dt-look-row>span{width:56px;flex:none;font-size:12px;color:var(--dt-muted)}
#ob .dt-look-opts{display:flex;flex-wrap:wrap;gap:6px}
#ob .dt-ltabs{display:flex;gap:4px;padding:3px;background:var(--dt-soft);border-radius:12px}
#ob .dt-ltab{flex:1;padding:8px 4px;border:none;border-radius:9px;background:transparent;color:var(--dt-muted);font-size:14px;cursor:pointer}
#ob .dt-ltab.on{background:#fff;color:var(--dt-text);box-shadow:0 1px 2px rgba(0,0,0,.1)}
#ob .dt-act-btn{display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border:none;border-radius:16px;background:var(--dt-soft);color:var(--dt-text);font-size:13px;cursor:pointer}
#ob .dt-act-btn.dt-pick{background:var(--dt-primary);color:var(--dt-on)}
#ob .dt-sw{width:28px;height:28px;padding:0;border-radius:50%;border:2px solid var(--dt-line);cursor:pointer}
#ob .dt-sw.on{border-color:var(--dt-primary);box-shadow:0 0 0 2px #fff,0 0 0 4px var(--dt-primary)}
/* 功能導覽：分類（.ob-guide）裡面每個功能一個小卡 */
#ob .ob-guide summary small{color:#6b6b70;font-weight:400;font-size:13px}
#ob .ob-tent{margin:8px 0 0;padding:10px 12px;border-radius:12px;background:#f5f5f7}
#ob .ob-guide .ob-tent summary{display:flex;flex-direction:column;gap:2px;font-size:15px}
#ob .ob-tent summary span{font-size:13px;color:#6b6b70;font-weight:400}
#ob .ob-tent ul{margin:8px 0 0;padding-left:18px;list-style:disc;line-height:1.7;color:#3a3a3c}
#ob .ob-tent .ob-tip{margin:6px 0 0;font-size:13px;color:#3a3a3c}
`;

// 功能導覽的畫面：分類 → 功能，點開才展開；文字都是使用說明的資料，一律跳脫
const tourHtml = () => `<h2>功能導覽</h2>
    <p>每個功能怎麼用，點開就能看。內容和「設定 → 使用說明」是同一份，那裡可以搜尋，也有「開啟」按鈕直接進去。</p>
    ${getLang() === 'en' ? `<p>${esc(HELP_NOTE)}</p>` : ''}
    ${tourGroups(getLang() === 'en' ? englishHelp() : undefined).map(g => `<details class="ob-guide"><summary>${esc(g.name)} <small>${g.entries.length} 項</small></summary>${g.entries.map(e => `<details class="ob-tent"><summary><b>${esc(e.name)}</b><span>${esc(e.what)}</span></summary>${e.how.length ? `<ul>${e.how.map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}${e.tips.map(t => `<p class="ob-tip">💡 ${esc(t)}</p>`).join('')}</details>`).join('')}</details>`).join('')}`;

// 全新的使用者（年齡確認之後）：看沒看過、有沒有舊資料都在這裡判斷。引導只會自動出現一次。
export async function runFirstTimeOnboarding() {
    const [state, characters, users, chats, apiUrl, apiKey] = await Promise.all([
        SettingsDB.get(STATE_KEY), CharactersDB.getAll(), UsersDB.getAll(), ChatsDB.getAll(), SettingsDB.get('api_url'), SettingsDB.get('api_key')
    ]);
    const decision = offerDecision({ state, characters: characters.length, users: users.length, chats: chats.length, apiUrl, apiKey });
    if (decision === 'existing') { await SettingsDB.set(STATE_KEY, { done: true, how: 'existing', at: Date.now() }); return null; }
    if (decision !== 'offer') return null;
    // 先記下「出現過了」：中途關掉 App 也不會再追著問；要的話之後到「設定 → 新手引導」
    await SettingsDB.set(STATE_KEY, { done: false, how: 'shown', at: Date.now() });
    return startOnboarding();
}

export async function startOnboarding({ replay = false } = {}) {
    document.getElementById('ob')?.remove();
    if (!document.getElementById('ob-style')) {
        const style = document.createElement('style');
        style.id = 'ob-style';
        style.textContent = CSS;
        document.head.appendChild(style);
    }
    const [characters, users, savedLooks, apiUrl, apiKey, model] = await Promise.all([
        CharactersDB.getAll(), UsersDB.getAll(), SettingsDB.get(LOOKS_KEY), SettingsDB.get('api_url'), SettingsDB.get('api_key'), SettingsDB.get('model')
    ]);
    const steps = stepsFor({ adult: isAdult(), hasCharacters: characters.length > 0 });
    const S = {
        i: 0, busy: false, users: [...users],
        persona: { name: '', avatar: '', personality: '' }, personaId: null, personaName: null,
        looks: savedLooks && typeof savedLooks === 'object' ? savedLooks : {}, lookKey: null, look: null, lookTab: 0, lookTouched: false, lookPicked: false, lookSaved: false,
        bindUserId: '', bindChecked: null, bound: 0,
        api: { url: apiUrl || '', key: apiKey || '', model: apiUrl ? model || '' : '' }, apiSaved: false
    };

    const root = document.createElement('div');
    root.id = 'ob';
    root.innerHTML = '<div class="ob-top"></div><div class="ob-body"></div><div class="ob-foot"></div>';
    const $ = sel => root.querySelector(sel);
    const showErr = msg => { const el = $('#ob-err'); if (el) { el.className = 'ob-err'; el.textContent = msg || ''; } };

    // ───── 各步驟的畫面 ─────
    const views = {
        welcome: () => `<div class="ob-hero">👋</div><h2>歡迎來到 SIIOS</h2>
            <p>接下來幾步，幫你把 App 準備好：</p>
            <ul class="ob-list">
              <li>🙂 捏好自己的形象（面具${steps.includes('look') ? '和約會的小人' : ''}）</li>
              ${steps.includes('bind') ? '<li>🔗 把角色綁到你的面具</li>' : ''}
              <li>🔑 填 AI 服務，角色才能回覆你</li>
              <li>📖 看看每個功能怎麼用（功能導覽）</li>
            </ul>
            <p>每一步都能略過，沒填的不會建立任何資料，之後都能到「設定 → 新手引導」重新來。資料只存在這台裝置上。</p>
            <button type="button" class="ob-small" data-ob="tour">📖 先直接看功能導覽</button>`,

        persona: () => `<h2>你的面具</h2>
            <p>角色會用面具認識你、稱呼你。名字之外都可以先空著。</p>
            <div class="ob-row">
              <div class="ob-avatar" id="ob-av"></div>
              <div class="ob-col">
                <input type="url" id="ob-avurl" placeholder="大頭貼網址（選填）" autocomplete="off">
                <button type="button" class="ob-small" data-ob-pick>從手機選照片</button>
                <input type="file" id="ob-file" accept="image/*" hidden>
              </div>
            </div>
            <label>名字<input type="text" id="ob-name" maxlength="30" placeholder="角色怎麼稱呼你？" autocomplete="off"></label>
            <label>一句自我介紹（選填）<textarea id="ob-intro" rows="3" maxlength="500" placeholder="例如：愛喝咖啡、晚上比較有精神"></textarea></label>
            <p class="ob-err" id="ob-err"></p>`,

        look: () => {
            // 小人給誰：剛建立的面具 → 第一個面具 → 'me'（還沒有面具時用的預設小人）；使用者自己選過就不動
            if (!S.lookPicked) {
                const key = S.personaId || S.users[0]?.id || 'me';
                if (key !== S.lookKey) { S.lookKey = key; if (!S.lookTouched || !S.look) S.look = sanitizeLook(S.looks[key]); }
            }
            const opts = S.users.length > 1
                ? `<label>這個小人給哪個面具<select id="ob-looktarget">${[...S.users.map(u => ({ key: u.id, name: u.name || '未命名' })), { key: 'me', name: '還沒綁定面具時用的預設小人' }].map(o => `<option value="${esc(o.key)}"${o.key === S.lookKey ? ' selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>`
                : '';
            return `<h2>捏你的小人</h2>
                <p>約會時，地圖上和場景裡的就是這個小人。角色綁定這個面具後，約會就會用它；之後隨時能到約會裡再改。</p>${opts}
                <div class="dt-lookbox" id="ob-lookbox"></div>
                <button type="button" class="ob-small" style="margin-top:10px" data-ob-rand>🎲 隨機</button>`;
        },

        bind: () => {
            const rows = bindingRows(characters, S.users);
            S.bindChecked ||= new Set(rows.filter(r => r.preChecked).map(r => r.id));
            return `<h2>讓角色認識你</h2>
                <p>把角色綁到你的面具，他的聊天、約會、關心就會用這個面具的名字與資料認識你。已經綁了別的面具的角色不會被改掉。</p>
                <label>要綁定的面具<select id="ob-binduser">${S.users.map(u => `<option value="${esc(u.id)}"${u.id === S.bindUserId ? ' selected' : ''}>${esc(u.name || '未命名')}</option>`).join('')}</select></label>
                ${rows.map(r => `<label class="ob-check"><input type="checkbox" data-ob-char="${esc(r.id)}"${S.bindChecked.has(r.id) ? ' checked' : ''}><span>${esc(r.name)}${r.current ? ` <small>（目前綁定：${esc(r.current)}）</small>` : ''}</span></label>`).join('')}
                <p class="ob-err" id="ob-err"></p>`;
        },

        api: () => `<h2>AI 服務</h2>
            <p>角色要靠你自己的 AI 服務回覆（OpenAI 相容的網址）。金鑰只存在這台裝置上。現在沒有也沒關係，之後到「設定 → 聊天 API 串接設定」再填。</p>
            <details class="ob-guide"><summary>🆓 還沒有 AI 服務？點這裡看免費開始的方法</summary>
              <ol>
                <li>到 <a href="https://huggingface.co/join" target="_blank" rel="noopener">Hugging Face</a> 註冊一個免費帳號（信箱驗證就好，不用信用卡）。</li>
                <li>到 <a href="https://huggingface.co/settings/tokens" target="_blank" rel="noopener">Access Tokens 頁面</a>，建立一把專門給 SIIOS 用的金鑰（權限選「Read」），複製 hf_ 開頭的那串。</li>
                <li>按下面的「套用免費新手方案」，再把金鑰貼到 API Key，按「測試連接」。</li>
              </ol>
              <button type="button" class="ob-small" style="margin-top:10px" data-ob-free>套用免費新手方案</button>
              <p>要先知道：這個方案用的是別人（apathy-exe）架在 Hugging Face 上的個人服務。每天有免費額度，用完會變慢；它會先思考再回答，所以比較慢；對話會經過對方的伺服器，你貼的金鑰也可能一併送過去（所以第 2 步要建一把專門給這裡用的，不用時就刪掉）；它還可能隨時改版或下架。私密的內容，或之後想要更快更穩，到「設定 → 聊天 API 串接設定」的「免費聊天服務捷徑」換成 Groq、OpenRouter 等，或用你自己的服務。</p>
            </details>
            <label>API 網址<input type="url" id="ob-apiurl" placeholder="https://api.openai.com" autocomplete="off" autocapitalize="off"></label>
            <label>API Key<input type="password" id="ob-apikey" placeholder="sk-..." autocomplete="off"></label>
            <label>模型<input type="text" id="ob-apimodel" placeholder="例如 gpt-4o-mini" autocomplete="off" autocapitalize="off"></label>
            <button type="button" class="ob-small" style="margin-top:12px" data-ob-test>測試連接</button>
            <p class="ob-err" id="ob-err"></p>`,

        tour: tourHtml,

        done: () => {
            const lines = summaryLines({ persona: S.personaName, lookSaved: S.lookSaved, bound: S.bound, api: S.apiSaved });
            const hints = hintLines({ hasCharacters: characters.length > 0, hasApi: S.apiSaved || !!apiUrl });
            return `<div class="ob-hero">🎉</div><h2>準備好了</h2>
                ${lines.length ? `<ul class="ob-sum">${lines.map(l => `<li>✅ ${esc(l)}</li>`).join('')}</ul>` : '<p>這次沒有設定任何東西，沒關係。</p>'}
                <ul class="ob-hints">${hints.map(h => `<li>${esc(h)}</li>`).join('')}</ul>
                ${replay ? '' : '<p>接下來會到鎖定畫面，向上滑動就能進主畫面。</p>'}`;
        }
    };

    // ───── 畫面更新 ─────
    const avatarHtml = () => S.persona.avatar ? `<img src="${esc(S.persona.avatar)}" alt="">` : '🙂';
    const paintAvatar = () => {
        $('#ob-av').innerHTML = avatarHtml();
        const url = $('#ob-avurl');
        url.value = S.persona.avatar.startsWith('data:') ? '' : S.persona.avatar;
        url.placeholder = S.persona.avatar.startsWith('data:') ? '已選好照片（也可以改貼網址）' : '大頭貼網址（選填）';
    };
    const paintLook = () => { $('#ob-lookbox').innerHTML = lookBox(S.look, S.lookTab); };

    function fillInputs(step) {
        if (step === 'persona') { $('#ob-name').value = S.persona.name; $('#ob-intro').value = S.persona.personality; paintAvatar(); }
        if (step === 'look') paintLook();
        if (step === 'bind') S.bindUserId ||= S.personaId || S.users[0].id;
        if (step === 'api') { $('#ob-apiurl').value = S.api.url; $('#ob-apikey').value = S.api.key; $('#ob-apimodel').value = S.api.model; }
    }

    function paint() {
        const step = steps[S.i], last = step === 'done';
        $('.ob-top').innerHTML = `<button class="ob-link" data-ob="back"${S.i === 0 || last ? ' style="visibility:hidden"' : ''}>‹ 上一步</button>
            <div class="ob-dots">${steps.map((_, i) => `<i${i <= S.i ? ' class="on"' : ''}></i>`).join('')}</div>
            <button class="ob-link" data-ob="close"${last ? ' style="visibility:hidden"' : ''}>${replay ? '關閉' : '先不要'}</button>`;
        $('.ob-body').innerHTML = views[step]();
        $('.ob-body').scrollTop = 0;
        $('.ob-foot').innerHTML = step === 'welcome' ? '<button class="ob-btn main" data-ob="next">開始</button>'
            : last ? `<button class="ob-btn main" data-ob="finish">${replay ? '完成' : '開始使用'}</button>`
            : step === 'tour' ? '<button class="ob-btn main" data-ob="next">下一步</button>'
            : '<button class="ob-btn" data-ob="skip">略過這一步</button><button class="ob-btn main" data-ob="next">下一步</button>';
        fillInputs(step);
    }

    // 綁定那一步要有面具才有東西可綁：沒有面具就直接跳過
    function go(dir) {
        let i = S.i + dir;
        while (steps[i] === 'bind' && !S.users.length) i += dir;
        S.i = Math.max(0, Math.min(steps.length - 1, i));
        paint();
    }

    // ───── 各步驟的存檔（回傳 false 代表留在這一步，錯誤已經顯示）─────
    const commits = {
        async persona() {
            const v = validatePersona(S.persona);
            if (!v.ok) { showErr(v.error); return false; }
            if (!v.data) return true; // 什麼都沒填 = 略過
            if (S.personaId) {
                const u = await UsersDB.update(S.personaId, v.data);
                S.users = S.users.map(x => x.id === u.id ? u : x);
            } else {
                const u = await UsersDB.create(v.data);
                S.personaId = u.id;
                S.users.push(u);
            }
            S.personaName = v.data.name;
            return true;
        },
        async look() {
            if (!S.lookTouched) return true;
            const cur = (await SettingsDB.get(LOOKS_KEY)) || {};
            const next = { ...cur, [S.lookKey]: sanitizeLook(S.look) };
            // 只有一個面具、又還沒有預設小人時，同一個小人也當預設：角色還沒綁定面具時，約會也看得到你捏的
            if (S.lookKey !== 'me' && S.users.length === 1 && !cur.me) next.me = next[S.lookKey];
            await SettingsDB.set(LOOKS_KEY, next);
            S.looks = next; S.lookSaved = true; S.lookTouched = false;
            return true;
        },
        async bind() {
            S.bound = 0;
            for (const id of S.bindChecked) { await CharactersDB.update(id, { bound_user_id: S.bindUserId }); S.bound++; }
            return true;
        },
        async api() {
            const v = validateApi(S.api);
            if (!v.ok) { showErr(v.error); return false; }
            if (!v.data) return true;
            for (const [k, val] of Object.entries(v.data)) await SettingsDB.set(k, val);
            S.apiSaved = true;
            return true;
        }
    };

    // 免費新手方案：只填網址和模型，金鑰要使用者自己貼
    function applyFreePlan() {
        const p = findChatPreset('hf-qwen4');
        S.api.url = p.url; S.api.model = p.model;
        $('#ob-apiurl').value = p.url; $('#ob-apimodel').value = p.model;
        const el = $('#ob-err');
        el.className = 'ob-err ob-ok'; el.textContent = '已填好網址和模型，接著把你的 Hugging Face 金鑰貼到 API Key。';
    }

    async function testApi() {
        const v = validateApi(S.api);
        if (!v.ok || !v.data) return showErr(v.error || '先填 API 網址');
        if (!v.data.model) return showErr('測試連接要先填模型名稱');
        const el = $('#ob-err');
        el.className = 'ob-err'; el.textContent = '測試中…';
        try {
            const resp = await fetch(`${normalizeApiBase(v.data.api_url)}/v1/chat/completions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...(v.data.api_key ? { Authorization: `Bearer ${v.data.api_key}` } : {}) },
                body: JSON.stringify({ model: v.data.model, messages: [{ role: 'user', content: 'hi' }], max_tokens: 1 })
            });
            if (resp.ok) { el.className = 'ob-err ob-ok'; el.textContent = '✅ 連線成功！'; return; }
            const err = await resp.json().catch(() => ({}));
            el.textContent = '❌ 連線失敗：' + (err.error?.message || `HTTP ${resp.status}`);
        } catch (e) {
            el.textContent = '❌ 連線失敗：' + (e.message || '無法連線，請檢查網址');
        }
    }

    return new Promise(resolve => {
        async function finish(how) {
            await SettingsDB.set(STATE_KEY, { done: true, how, at: Date.now() }).catch(() => {});
            root.remove();
            resolve({ how, persona: S.personaName, lookSaved: S.lookSaved, bound: S.bound, api: S.apiSaved });
        }

        root.addEventListener('click', async e => {
            const t = e.target;
            if (t.closest('[data-ob-pick]')) return $('#ob-file').click();
            if (t.closest('[data-ob-rand]')) { S.look = { ...randomLook(), hairpin: S.look.hairpin, charm: S.look.charm, nailColor: S.look.nailColor }; S.lookTouched = true; return paintLook(); } // 收到的飾品與美甲不會被隨機掉
            if (t.closest('[data-ob-test]')) return testApi();
            if (t.closest('[data-ob-free]')) return applyFreePlan();
            const tab = t.closest('[data-ltab]');
            if (tab) { S.lookTab = Number(tab.dataset.ltab); return paintLook(); }
            const opt = t.closest('[data-opt]');
            if (opt) { S.look = { ...S.look, [opt.dataset.opt]: Number(opt.dataset.i) }; S.lookTouched = true; return paintLook(); }
            const act = t.closest('[data-ob]')?.dataset.ob;
            if (!act || S.busy) return;
            if (act === 'close') return finish('skipped');
            if (act === 'finish') return finish('finished');
            if (act === 'tour') { S.jumped = true; S.i = steps.indexOf('tour'); return paint(); } // 歡迎頁直接跳到功能導覽，不用先按完前面的略過
            if (act === 'back') { if (S.jumped && steps[S.i] === 'tour') { S.jumped = false; S.i = 0; return paint(); } return go(-1); }
            if (act === 'skip') return go(1);
            if (act === 'next') {
                S.busy = true;
                try { if (await (commits[steps[S.i]]?.() ?? true)) go(1); }
                catch (err) { console.warn('[Onboarding] 儲存失敗：', err); showErr('儲存失敗：' + (err.message || err)); }
                finally { S.busy = false; }
            }
        });

        root.addEventListener('input', e => {
            const id = e.target.id;
            if (id === 'ob-name') S.persona.name = e.target.value;
            else if (id === 'ob-intro') S.persona.personality = e.target.value;
            else if (id === 'ob-avurl') S.persona.avatar = e.target.value;
            else if (id === 'ob-apiurl') S.api.url = e.target.value;
            else if (id === 'ob-apikey') S.api.key = e.target.value;
            else if (id === 'ob-apimodel') S.api.model = e.target.value;
        });

        root.addEventListener('change', async e => {
            const t = e.target;
            if (t.id === 'ob-avurl') paintAvatar();
            else if (t.id === 'ob-file') {
                const file = t.files?.[0];
                if (!file) return;
                const src = await compressImage(file, 256);
                if (!src) return showErr('這張照片讀不出來，換一張或貼網址');
                S.persona.avatar = src;
                paintAvatar();
                showErr('');
            } else if (t.id === 'ob-looktarget') { S.lookPicked = true; S.lookKey = t.value; S.look = sanitizeLook(S.looks[S.lookKey]); S.lookTouched = false; paintLook(); }
            else if (t.id === 'ob-binduser') S.bindUserId = t.value;
            else if (t.dataset.obChar) { if (t.checked) S.bindChecked.add(t.dataset.obChar); else S.bindChecked.delete(t.dataset.obChar); }
        });

        document.body.appendChild(root);
        paint();
    });
}
