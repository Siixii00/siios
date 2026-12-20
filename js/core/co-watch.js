// 共同觀看：YouTube／Bilibili 嵌入播放器 + 角色依個性即時留言。
// 純函式（網址解析、提示詞）可單獨測試；createCoWatch 負責計時與呼叫 API；mountCoWatchPanel 是兩個 App 共用的操作面板。
//
// 角色「看得到什麼」：播放器是跨網域的 iframe，網頁讀不到畫面或聲音，所以角色的資訊來源是
//   ① 標題／頻道（YouTube 會用 oEmbed 自動抓） ② 使用者貼的字幕、簡介或重點（面板的「影片內容」欄）
//   ③ 播放時間（YouTube 可讀到；Bilibili 只能算一起看了多久） ④ 使用者在面板裡說的話
// 提示詞會明講這些限制，要求角色不要編造沒看到的劇情。
import { SettingsDB, CharactersDB } from '../db.js';
import APIClient from '../api.js';
import { buildAppContext } from './app-context-builder.js';
import { saveInteractionMemory } from './memory-saver.js';
import { learnDislikesFromText } from './dislikes.js';
import { COWATCH_INTERVALS, COWATCH_MODES, normalizeMode, splitReplies, parseVideoUrl, formatClock, buildCoWatchMessages, trimTo, isReading, READ_SITES, coWatchLabels } from './co-watch-prompt.js';

export { COWATCH_INTERVALS, COWATCH_MODES, parseVideoUrl, formatClock, buildCoWatchMessages };

const MULTI_GAP_MS = 1000; // 多條時，每則之間隔約一秒，像真人一則一則打字傳
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 計時、呼叫 API 與存記憶。callbacks.onComment({ text, byUser }) 每說一則就呼叫一次（多條模式會連續呼叫幾次）。
// getMode() 回傳 'single'｜'multi'，每次說話前才讀，所以中途切換下一則就生效。
// onTyping(true／false)：角色「想」的時候（等 AI 生成、多條時每則之間）顯示「打字中…」，說出一則之前關掉
// 陪讀（platform 是 'lofter'｜'ao3'）：getVideo() 的 notes 是整篇文章，getProgress() 回傳使用者讀到全文的比例（0～1，讀不出來就 null）
export function createCoWatch({ characterId, platform, getVideo, getPlayerTime, getProgress, intervalSec = 0, getMode, onComment, onError, onBusy, onTyping }) {
    const startedAt = Date.now();
    const recent = [];
    const log = [];
    let timer = null, busy = false, stopped = false, interval = intervalSec;

    async function speak(userSaid = '') {
        if (busy || stopped) return null;
        busy = true; onBusy?.(true); onTyping?.(true);
        try {
            const video = getVideo() || {};
            const ctx = await buildAppContext({ characterId, userMessage: [video.title, userSaid].filter(Boolean).join(' ') });
            const playerSec = getPlayerTime?.();
            const hasPlayer = typeof playerSec === 'number' && playerSec >= 0;
            const mode = normalizeMode(getMode?.());
            const messages = buildCoWatchMessages({
                systemPrompt: ctx.systemPrompt, platform, title: video.title, author: video.author, notes: video.notes,
                clockSec: hasPlayer ? playerSec : (Date.now() - startedAt) / 1000, clockIsPlayer: hasPlayer, progress: getProgress?.() ?? null, recent, userSaid, mode
            });
            const text = (await APIClient.complete(messages, { temperature: 0.9, maxTokens: mode === 'multi' ? 400 : 300 })).trim();
            if (stopped || !text) return null;
            const parts = splitReplies(text, mode);
            const said = parts.join(' ');
            recent.push(said);
            log.push({ text: said, byUser: !!userSaid, user: userSaid || '', at: hasPlayer ? playerSec : null });
            for (let i = 0; i < parts.length; i++) {
                if (i) { onTyping?.(true); await sleep(MULTI_GAP_MS); }
                if (stopped) break;
                onTyping?.(false);
                onComment?.({ text: parts[i], byUser: !!userSaid });
            }
            return said;
        } catch (e) {
            onError?.(e);
            return null;
        } finally { busy = false; onTyping?.(false); onBusy?.(false); }
    }

    function schedule() {
        if (timer) { clearInterval(timer); timer = null; }
        if (interval > 0 && !stopped) timer = setInterval(() => { if (!document.hidden) speak(); }, interval * 1000);
    }
    schedule();

    return {
        say: userText => { const t = String(userText || '').trim(); learnDislikesFromText(t, platform); return speak(t); },
        comment: () => speak(''),
        setIntervalSec(sec) { interval = Number(sec) || 0; schedule(); },
        async stop() {
            if (stopped) return;
            stopped = true;
            if (timer) clearInterval(timer);
            const video = getVideo() || {};
            if (!log.length) return;
            const said = log.filter(l => !l.byUser).slice(0, 3).map(l => l.text).join(' / ');
            try {
                await saveInteractionMemory({
                    characterId, sourceApp: platform, sourceType: 'interaction', sourceSubtype: 'viewing',
                    content: isReading(platform)
                        ? `和用戶一起讀了同人文「${trimTo(video.title, 80) || '文章'}」，期間說了 ${log.length} 次話：${trimTo(said, 200)}`
                        : `和用戶一起看了「${trimTo(video.title, 80) || '影片'}」，期間說了 ${log.length} 次話：${trimTo(said, 200)}`,
                    metaContent: isReading(platform) ? `在 ${READ_SITES[platform]} 與用戶一起閱讀` : `在 ${platform === 'bilibili' ? 'Bilibili' : 'YouTube'} 與用戶共同觀看`,
                    importance: 0.6
                });
            } catch (_) {}
        }
    };
}

// YouTube iframe（網址要有 enablejsapi=1）會用 postMessage 回報播放時間
export function trackYouTubePlayer(iframe) {
    let t = null;
    const onMsg = e => {
        if (!iframe.contentWindow || e.source !== iframe.contentWindow) return;
        let d = e.data;
        if (typeof d === 'string') { try { d = JSON.parse(d); } catch (_) { return; } }
        if (d?.event === 'infoDelivery' && typeof d.info?.currentTime === 'number') t = d.info.currentTime;
    };
    const hello = () => { try { iframe.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*'); } catch (_) {} };
    window.addEventListener('message', onMsg);
    iframe.addEventListener('load', hello);
    return { getTime: () => t, destroy() { window.removeEventListener('message', onMsg); iframe.removeEventListener('load', hello); } };
}

// YouTube 的標題與頻道（oEmbed，允許跨網域）；失敗就回空物件，不影響播放
export async function fetchYouTubeMeta(watchUrl) {
    try {
        const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl)}`);
        if (!res.ok) return {};
        const d = await res.json();
        return { title: d.title || '', author: d.author_name || '' };
    } catch (_) { return {}; }
}

const STYLE_ID = 'cw-style';
const CSS = `
.cw-root{position:absolute;right:12px;bottom:84px;z-index:40;display:flex;flex-direction:column;align-items:flex-end;gap:8px;max-width:calc(100% - 24px);pointer-events:none;font-size:13px;color:#f2f2f7}
.cw-root>*{pointer-events:auto}
.cw-fab{position:relative;flex:none;width:52px;height:52px;border-radius:50%;border:none;background:#007aff;color:#fff;font-size:24px;line-height:1;box-shadow:0 4px 14px rgba(0,0,0,.4);cursor:pointer}
.cw-fab.on{background:#3a3a3c}
.cw-badge{position:absolute;top:-4px;right:-4px;min-width:18px;height:18px;padding:0 5px;box-sizing:border-box;border-radius:9px;background:#ff3b30;color:#fff;font-size:11px;line-height:18px;text-align:center}
.cw-preview{max-width:250px;padding:8px 12px;border-radius:14px 14px 4px 14px;background:rgba(28,28,30,.95);box-shadow:0 4px 14px rgba(0,0,0,.35);line-height:1.45;cursor:pointer}
.cw-preview small{display:block;opacity:.6;font-size:11px;margin-bottom:1px}
.cw-window{width:340px;max-width:100%;max-height:max(220px,min(380px,calc(var(--app-h,100vh) - 454px)));display:flex;flex-direction:column;border-radius:16px;background:rgba(28,28,30,.97);border:1px solid rgba(255,255,255,.14);box-shadow:0 8px 28px rgba(0,0,0,.5);overflow:hidden}
.cw-read .cw-window{background:#1c1c1e}
.cw-window[hidden],.cw-preview[hidden],.cw-badge[hidden],.cw-set[hidden],.cw-feed:empty{display:none}
.cw-head{flex:none;display:flex;align-items:center;gap:6px;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.1);font-weight:600;font-size:14px}
.cw-who{flex:1;min-width:0;opacity:.65;font-weight:400;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cw-iconbtn{flex:none;width:28px;height:28px;border:none;border-radius:50%;background:rgba(255,255,255,.1);color:inherit;font-size:14px;cursor:pointer}
.cw-set{flex:none;max-height:250px;overflow-y:auto;padding:10px 12px 0}
.cw-row{display:flex;gap:8px;margin-bottom:8px;align-items:center}
.cw-row>*{flex:1;min-width:0}
.cw-window select,.cw-window textarea,.cw-window input[type=text]{width:100%;box-sizing:border-box;padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.07);color:#fff;font-size:13px}
.cw-window select option{color:#000}
.cw-window textarea{min-height:56px;resize:none;margin-bottom:8px}
.cw-btn{flex:none!important;padding:8px 12px;border-radius:8px;border:none;background:#007aff;color:#fff;font-size:13px;cursor:pointer}
.cw-btn.alt{background:rgba(255,255,255,.14);color:inherit}
.cw-btn:disabled{opacity:.5}
.cw-ctl{flex:none;padding:10px 12px 0;margin:0}
.cw-feed{flex:1 1 auto;min-height:0;overflow-y:auto;padding:0 12px;display:flex;flex-direction:column;gap:6px}
.cw-msg{padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.1);line-height:1.5;white-space:pre-wrap}
.cw-msg.me{background:rgba(0,122,255,.35);align-self:flex-end}
.cw-msg small{display:block;opacity:.6;margin-bottom:2px}
.cw-input{flex:none;padding:10px 12px;margin:0}
.cw-hint{opacity:.65;font-size:12px;line-height:1.5;margin:0 0 8px}
.cw-label{flex:none!important;font-size:13px;opacity:.8}
.cw-seg{flex:none!important;display:inline-flex;border:1px solid rgba(255,255,255,.25);border-radius:8px;overflow:hidden}
.cw-segbtn{border:none;background:transparent;color:inherit;padding:6px 18px;font-size:13px;cursor:pointer}
.cw-segbtn.on{background:#007aff;color:#fff}
.cw-modehint{opacity:.6;font-size:12px}
.cw-typing{opacity:.75}
.cw-dots i{font-style:normal;opacity:.2;animation:cwdot 1.2s infinite}
.cw-dots i:nth-child(2){animation-delay:.2s}
.cw-dots i:nth-child(3){animation-delay:.4s}
@keyframes cwdot{0%,60%,100%{opacity:.2}30%{opacity:1}}
`;

// 共用的「一起看」浮動聊天：右下角一顆 👀 浮動按鈕，點一下開出浮動聊天窗（選角色、回應方式、對話都在裡面），
// 影片畫面不會被擠掉；窗關著的時候，角色的新訊息會在按鈕旁冒出預覽氣泡、按鈕上有未讀數。
// getVideo() → { title, author, url }；getPlayerTime() → 秒或 null。
// 陪讀（platform 'lofter'｜'ao3'）：面板的字改成「一起讀」、沒有貼字幕的欄位；getVideo() 的 notes 是整篇文章，getProgress() → 讀到全文的比例 0～1 或 null。
// initialCharacterId 有值就預選並直接開窗；onCharacterChange(id) 讓 App 同步自己的角色選單。
// 視窗掛在 App 區域（#app）上、不跟著頁面捲動；離開播放頁要呼叫 destroy()。
export async function mountCoWatchPanel(host, { platform, getVideo, getPlayerTime, getProgress, initialCharacterId = '', onCharacterChange, onComment }) {
    if (!document.getElementById(STYLE_ID)) {
        const st = document.createElement('style'); st.id = STYLE_ID; st.textContent = CSS; document.head.appendChild(st);
    }
    const chars = await CharactersDB.getAll();
    const savedInterval = Number(await SettingsDB.get('cowatch_interval')) || 0;
    let mode = normalizeMode(await SettingsDB.get('cowatch_reply_mode')); // 單條｜多條，記住上次的選擇
    const L = coWatchLabels(platform);
    const el = document.createElement('div');
    el.className = L.hasNotes ? 'cw-root' : 'cw-root cw-read'; // 陪讀：視窗疊在文章上，要完全不透明，不然後面的字會透出來
    el.dataset.motionBackdrop = '1'; // 換頁動畫的觀察器看到這個標記就不會把它當成新頁面
    const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    el.innerHTML = `
        <div class="cw-preview" hidden></div>
        <section class="cw-window" hidden>
            <div class="cw-head"><span>👀 ${L.name}</span><span class="cw-who"></span><button type="button" class="cw-iconbtn cw-gear" aria-label="設定">⚙</button><button type="button" class="cw-iconbtn cw-close" aria-label="收起">✕</button></div>
            <div class="cw-set">
                <div class="cw-row">
                    <select class="cw-char"><option value="">${L.pick}</option>${chars.map(c => `<option value="${esc(c.id)}">${esc(c.name || '角色')}</option>`).join('')}</select>
                    <select class="cw-interval">${COWATCH_INTERVALS.map(i => `<option value="${i.sec}"${i.sec === savedInterval ? ' selected' : ''}>${i.label}</option>`).join('')}</select>
                </div>
                <div class="cw-row">
                    <span class="cw-label">回應</span>
                    <div class="cw-seg">${COWATCH_MODES.map(m => `<button type="button" class="cw-segbtn${m.id === mode ? ' on' : ''}" data-mode="${m.id}">${m.label}</button>`).join('')}</div>
                    <span class="cw-modehint">${COWATCH_MODES.find(m => m.id === mode).hint}</span>
                </div>
                <textarea class="cw-notes" placeholder="影片內容（選填）：貼上字幕、簡介或你看到的重點，角色才能針對內容說話。沒有的話角色只知道標題。"></textarea>
                <div class="cw-hint">${L.hint}</div>
            </div>
            <div class="cw-row cw-ctl"><button class="cw-btn cw-toggle">${L.start}</button><button class="cw-btn alt cw-now" disabled>現在說點什麼</button></div>
            <div class="cw-feed"></div>
            <div class="cw-row cw-input"><input type="text" class="cw-say" placeholder="對角色說句話…" disabled><button class="cw-btn cw-send" disabled>送出</button></div>
        </section>
        <button type="button" class="cw-fab" aria-label="${L.name}">👀<span class="cw-badge" hidden></span></button>`;
    (host?.closest('#app') || document.body).appendChild(el);

    const $ = s => el.querySelector(s);
    const charSel = $('.cw-char'), intSel = $('.cw-interval'), feed = $('.cw-feed'), toggle = $('.cw-toggle'), nowBtn = $('.cw-now'), say = $('.cw-say'), send = $('.cw-send'), notes = $('.cw-notes');
    const win = $('.cw-window'), fab = $('.cw-fab'), badge = $('.cw-badge'), preview = $('.cw-preview'), setBox = $('.cw-set'), who = $('.cw-who');
    if (initialCharacterId) charSel.value = initialCharacterId;
    if (!L.hasNotes) notes.style.display = 'none'; // 陪讀：內容就是正在讀的那篇文章，不用再貼
    let session = null, typingEl = null, winOpen = false, unread = 0, previewTimer = null;

    const charName = () => chars.find(c => c.id === charSel.value)?.name || '角色';
    const showWho = () => { who.textContent = charSel.value ? charName() : ''; };
    showWho();

    // 浮動窗：開／關；關著時的預覽氣泡與未讀數
    const hidePreview = () => { clearTimeout(previewTimer); preview.hidden = true; delete preview.dataset.typing; };
    const showPreview = (name, build, ms) => {
        preview.textContent = '';
        const s = document.createElement('small'); s.textContent = name; preview.appendChild(s);
        build(preview);
        preview.hidden = false;
        clearTimeout(previewTimer);
        if (ms) previewTimer = setTimeout(hidePreview, ms);
    };
    const setOpen = on => {
        winOpen = on; win.hidden = !on; fab.classList.toggle('on', on);
        if (on) { unread = 0; badge.hidden = true; hidePreview(); feed.scrollTop = feed.scrollHeight; }
        else if (typingEl && preview.hidden) { showPreview(charName(), p => p.insertAdjacentHTML('beforeend', dotsHtml)); preview.dataset.typing = '1'; } // 他正在打字時收窗：預覽接著顯示「打字中…」
    };
    const setSetOpen = on => { setBox.hidden = !on; };
    fab.onclick = () => setOpen(!winOpen);
    preview.onclick = () => setOpen(true);
    $('.cw-close').onclick = () => setOpen(false);
    $('.cw-gear').onclick = () => setSetOpen(setBox.hidden);

    const add = (text, me, name) => {
        const d = document.createElement('div');
        d.className = 'cw-msg' + (me ? ' me' : '');
        if (!me && name) { const s = document.createElement('small'); s.textContent = name; d.appendChild(s); }
        d.appendChild(document.createTextNode(text));
        feed.insertBefore(d, typingEl); // 「打字中…」永遠留在最下面（typingEl 是 null 時就是接在最後）
        feed.scrollTop = feed.scrollHeight;
        if (!me && !winOpen) { // 窗關著：冒出預覽氣泡、按鈕上加未讀數
            unread++; badge.textContent = String(unread); badge.hidden = false;
            showPreview(name || '', p => p.appendChild(document.createTextNode(text)), 4000);
        }
    };
    const setRunning = on => {
        toggle.textContent = on ? L.end : L.start;
        nowBtn.disabled = say.disabled = send.disabled = !on;
        charSel.disabled = on;
        setSetOpen(!on); // 開始之後把設定收起來，聊天空間才夠；結束再展開
    };
    // 角色在「想」的時候顯示「打字中…」（像聊天軟體），他說出一則之前就收起來；窗關著時預覽氣泡也顯示
    const dotsHtml = '打字中<span class="cw-dots"><i>.</i><i>.</i><i>.</i></span>';
    const showTyping = on => {
        typingEl?.remove(); typingEl = null;
        if (!on) { if (preview.dataset.typing) hidePreview(); return; }
        typingEl = document.createElement('div');
        typingEl.className = 'cw-msg cw-typing';
        typingEl.innerHTML = `<small>${esc(charName())}</small>${dotsHtml}`;
        feed.appendChild(typingEl); feed.scrollTop = feed.scrollHeight;
        // 窗關著：預覽氣泡沒有在顯示訊息時才顯示「打字中…」；多條時上一則還在預覽裡，就先讓人讀完，下一則進來再換
        if (!winOpen && preview.hidden) { showPreview(charName(), p => p.insertAdjacentHTML('beforeend', dotsHtml)); preview.dataset.typing = '1'; }
    };

    function begin() {
        if (!charSel.value) { alert(L.need); return; }
        session = createCoWatch({
            characterId: charSel.value, platform,
            getVideo: () => ({ ...(getVideo?.() || {}), ...(L.hasNotes ? { notes: notes.value } : {}) }),
            getPlayerTime, getProgress,
            intervalSec: Number(intSel.value) || 0,
            getMode: () => mode,
            onComment: ({ text, byUser }) => { add(text, false, charName()); onComment?.({ text, byUser, characterId: charSel.value }); },
            onTyping: showTyping,
            onError: e => add('（無法取得回應：' + (e?.message || e) + '）', false, '系統'),
            onBusy: b => { nowBtn.disabled = b || !session; send.disabled = b || !session; }
        });
        setRunning(true);
        session.comment();
    }
    async function end() { const s = session; session = null; setRunning(false); showTyping(false); await s?.stop(); }

    toggle.onclick = () => (session ? end() : begin());
    nowBtn.onclick = () => session?.comment();
    const submit = () => {
        const t = say.value.trim();
        if (!t || !session) return;
        add(t, true); say.value = '';
        session.say(t);
    };
    send.onclick = submit;
    say.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) submit(); });
    el.querySelectorAll('.cw-segbtn').forEach(btn => {
        btn.onclick = async () => {
            mode = normalizeMode(btn.dataset.mode);
            el.querySelectorAll('.cw-segbtn').forEach(x => x.classList.toggle('on', x === btn));
            $('.cw-modehint').textContent = COWATCH_MODES.find(m => m.id === mode).hint;
            await SettingsDB.set('cowatch_reply_mode', mode);
        };
    });
    intSel.onchange = async () => { await SettingsDB.set('cowatch_interval', Number(intSel.value) || 0); session?.setIntervalSec(Number(intSel.value) || 0); };
    charSel.onchange = () => { showWho(); onCharacterChange?.(charSel.value); };
    if (initialCharacterId) setOpen(true); // 已經選好角色（例如 Bilibili 勾了「角色陪看」）：直接開窗，按開始就能聊

    return {
        element: el,
        open: () => setOpen(true),
        close: () => setOpen(false),
        setCharacter(id) { if (!session) { charSel.value = id || ''; showWho(); } },
        reset() { if (session) end(); feed.textContent = ''; typingEl = null; notes.value = ''; },
        destroy() { end(); hidePreview(); el.remove(); }
    };
}
