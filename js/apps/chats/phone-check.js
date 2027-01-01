// 查手機（雙向）的畫面。「我看 TA 的」是一支 TA 的手機；「TA 看我的」是 TA 翻你的手機，翻的時候手機鎖住。
import Router from '../../router.js';
import { createElement, createIcon, createToast, createKakaoBottomSheet } from '../../components.js';
import { ChatsDB, MessagesDB, SettingsDB } from '../../db.js';
import APIClient, { describeMessageForAI } from '../../api.js';
import { buildAppContext } from '../../core/app-context-builder.js';
import { loadEvents, describeUpcoming } from '../../core/calendar.js';
import { loadWishlist } from '../../core/shopping-store.js';
import { loadActivityText } from '../../core/activity-context.js';
import { rememberActivity } from '../../core/activity-memory.js';
import { askConfirm } from '../../core/dialogs.js';
import { CHAR_PHONE_SECTIONS, myPhoneScreens, buildCheckMessages, parseCheckScript, buildCharPhoneMessages, parseCharPhone, charPhoneDigest } from '../../core/phone-check.js';
import { REAL_KINDS, REAL_PREFS_KEY, realPhoneAvailable, phoneData, enabledKinds, realScreens } from '../../core/real-phone.js';

const CACHE_KEY = 'char_phones';
const STEP_MS = 8000;

const sleep = ms => new Promise(r => setTimeout(r, ms));
function el(tag, css, text) {
    const node = createElement(tag, '', text === undefined ? {} : { textContent: text });
    node.style.cssText = css || '';
    return node;
}

export function openPhoneCheck({ chat, character }) {
    const name = character.name || chat.character_name || 'TA';
    createKakaoBottomSheet([
        { icon: 'person_search', label: `我看${name}的手機`, onSelect: () => openCharPhone(chat, character, name) },
        { icon: 'visibility', label: `${name}看我的手機`, onSelect: () => letCharCheck(chat, character, name).catch(e => createToast(e.message || '查手機失敗', 'error')) }
    ], { title: '查手機' }).open();
}

function backToChat(chat) {
    const hash = '#/chat/' + chat.id;
    if (location.hash === hash) Router.handleRoute();
    else location.hash = hash;
}

// ───── TA 看我的 ─────
async function gatherScreens(characterId) {
    const chats = await ChatsDB.getAll();
    const messagesByChat = Object.fromEntries(await Promise.all(chats.map(async c => [c.id, await MessagesDB.getByChatId(c.id)])));
    const [diary, diaryProfiles, images, wishlist, orders, history, events, activity] = await Promise.all([
        SettingsDB.get('diary_entries'), SettingsDB.get('diary_profiles'), SettingsDB.get('sx_album_images'),
        loadWishlist(), SettingsDB.get('delivery_orders'), SettingsDB.get('chrome_history'), loadEvents(), loadActivityText()
    ]);
    return myPhoneScreens({
        characterId, describe: describeMessageForAI, chats, messagesByChat,
        diary: diary || [], diaryProfiles: diaryProfiles || [], photoCount: (images || []).length,
        wishlist, orders: orders || [], history: history || [], events: describeUpcoming(events), activity
    });
}

// 設定裡有打開、手機也給了權限的真實手機項目（不是安卓 App 就是空的）
async function realKinds() {
    if (!realPhoneAvailable()) return [];
    try {
        return enabledKinds(await SettingsDB.get(REAL_PREFS_KEY), await phoneData('status'));
    } catch (e) {
        console.warn('讀不到手機權限狀態', e);
        return [];
    }
}

async function readReal(kinds) {
    if (!kinds.length) return { screens: [], images: [] };
    try {
        return realScreens(await phoneData('read', { kinds }), { vision: !!(await APIClient.getSettings()).vision_enabled });
    } catch (e) {
        createToast('手機內容讀取失敗：' + (e?.message || e), 'error');
        return { screens: [], images: [] };
    }
}

// 蓋住整個畫面：底下的 App 會換頁，但使用者點不到
function lockScreen(name) {
    document.activeElement?.blur?.();
    const root = el('div', 'position:fixed;inset:0;z-index:99990;display:flex;flex-direction:column;justify-content:space-between;gap:12px;padding:calc(env(safe-area-inset-top, 0px) + 12px) 14px calc(env(safe-area-inset-bottom, 0px) + 16px);background:rgba(0,0,0,0.18);touch-action:none;');
    root.className = 'phone-check-lock';
    const banner = el('div', 'align-self:center;background:rgba(20,20,19,0.86);color:#fff;border-radius:999px;padding:8px 16px;font-size:14px;', `${name}拿起了你的手機…`);
    const card = el('div', 'background:#fff;color:#141413;border-radius:20px;padding:14px 16px;box-shadow:0 8px 30px rgba(0,0,0,0.25);');
    const line = el('div', 'font-size:16px;line-height:1.6;margin:4px 0 12px;min-height:26px;', '……');
    // 真實手機的內容在 App 裡沒有對應的頁面，直接把看到的東西攤在這裡
    const peek = el('div', 'flex:1;min-height:0;overflow-y:auto;background:#fff;color:#141413;border-radius:20px;padding:14px 16px;font-size:14px;line-height:1.7;display:none;touch-action:pan-y;');
    peek.setAttribute('data-no-i18n', '');
    const showPeek = step => {
        peek.style.display = step.route ? 'none' : 'block';
        if (step.route) return;
        peek.replaceChildren(...step.lines.map(l => el('div', 'margin-bottom:6px;', l)), ...(step.images || []).map(src => {
            const img = el('img', 'width:calc(50% - 6px);margin:3px;border-radius:10px;');
            img.src = src;
            return img;
        }));
    };
    const takeBack = el('button', 'width:100%;border:none;border-radius:12px;padding:11px;background:#141413;color:#fff;font-size:15px;cursor:pointer;', '把手機拿回來');
    card.append(el('div', 'font-weight:700;font-size:14px;', name), line, takeBack);
    root.append(banner, peek, card);
    document.body.appendChild(root);
    const takenBack = new Promise(resolve => { takeBack.onclick = () => resolve(true); });
    return { banner, line, showPeek, takenBack, close: () => root.remove() };
}

async function letCharCheck(chat, character, name) {
    let screens = await gatherScreens(character.id);
    const kinds = await realKinds();
    if (!screens.length && !kinds.length) return createToast('手機裡還沒有可以看的東西');
    const names = [...screens.map(s => s.name), ...REAL_KINDS.filter(k => kinds.includes(k.key)).map(k => `手機${k.name}`)].join('、');
    const ok = await askConfirm(`${name}會翻你手機裡的：${names}。這些內容會傳給你設定的 AI 服務。看的時候手機不能用，隨時可以拿回來。`, { title: '把手機交出去？', confirmLabel: '交給 TA' });
    if (!ok) return;
    const real = await readReal(kinds); // 按下「交給 TA」才讀
    screens = [...screens, ...real.screens];
    if (!screens.length) return createToast('手機裡還沒有可以看的東西');
    const lock = lockScreen(name);
    try {
        const ctx = await buildAppContext({ characterId: character.id, userMessage: '查看對方的手機', chatId: chat.id });
        const reply = APIClient.complete(buildCheckMessages({ systemPrompt: ctx.systemPrompt, charName: name, userName: ctx.user?.name || '使用者', screens, images: real.images }), { maxTokens: 1500, temperature: 0.9 });
        const first = await Promise.race([reply.then(text => ({ text })), lock.takenBack.then(() => null)]);
        if (!first) return; // 還沒開始看就拿回來：什麼都沒看到
        const script = parseCheckScript(first.text, screens);
        if (!script) throw new Error(`${name}沒有回應，再試一次`);
        const seen = [];
        let interrupted = false;
        for (const step of script.steps) {
            if (step.route) location.hash = step.route;
            lock.showPeek(screens.find(s => s.key === step.key));
            seen.push(step);
            lock.banner.textContent = `${name}正在看你的${step.name}`;
            lock.line.textContent = step.comment;
            interrupted = await Promise.race([lock.takenBack, sleep(STEP_MS)]);
            if (interrupted) break;
        }
        await report(chat, character, name, seen, interrupted ? script.takenBack : script.verdict);
    } finally {
        lock.close();
    }
}

// 看完（或被拿回來）：聊天裡留一張卡片（角色之後記得看過什麼）和一句話
async function report(chat, character, name, seen, line) {
    const names = seen.map(s => s.name).join('、');
    await MessagesDB.create(chat.id, 'assistant', '查手機', null, { type: 'card', meta: { title: '翻了你的手機', desc: names, text: seen.map(s => `${s.name}：${s.comment}`).join('\n') } });
    if (line) await MessagesDB.create(chat.id, 'assistant', line);
    await ChatsDB.update(chat.id, { last_message: (line || '[查手機]').substring(0, 50) });
    rememberActivity({ sourceApp: 'chat', characterId: character.id, content: `${name}看了使用者的手機（${names}）${line ? `，說：${line}` : ''}` });
    backToChat(chat);
}

// ───── 我看 TA 的 ─────
async function openCharPhone(chat, character, name) {
    const root = el('div', 'position:fixed;inset:0;z-index:9000;display:flex;flex-direction:column;background:#f5f4ef;color:#141413;');
    root.className = 'phone-check-view';
    const header = el('div', 'display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top, 0px) + 10px) 14px 10px;');
    const back = el('button', 'border:none;background:transparent;padding:4px;cursor:pointer;display:flex;');
    back.setAttribute('aria-label', '返回');
    back.appendChild(createIcon('chevron_left'));
    const title = el('div', 'font-weight:700;font-size:17px;flex:1;', `${name}的手機`);
    header.append(back, title);
    const body = el('div', 'flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:4px 16px calc(env(safe-area-inset-bottom, 0px) + 20px);');
    root.append(header, body);
    document.body.appendChild(root);

    const close = () => { window.removeEventListener('hashchange', close); root.remove(); };
    window.addEventListener('hashchange', close);

    let phone = (await SettingsDB.get(CACHE_KEY))?.[character.id]?.phone || null;
    const opened = new Set();
    let section = null;
    back.onclick = () => { if (!section) return close(); section = null; draw(); };

    const cardCss = 'background:#fff;border-radius:16px;padding:12px 14px;margin-bottom:10px;line-height:1.6;font-size:15px;';

    function draw() {
        body.replaceChildren();
        const current = CHAR_PHONE_SECTIONS.find(s => s.key === section);
        title.textContent = current ? current.name : `${name}的手機`;
        if (current) {
            if (current.key === 'chats') {
                for (const c of phone.chats) {
                    const card = el('div', cardCss);
                    card.appendChild(el('div', 'font-weight:700;margin-bottom:4px;', c.with));
                    for (const l of c.lines) card.appendChild(el('div', '', l));
                    body.appendChild(card);
                }
            } else {
                for (const item of phone[current.key]) body.appendChild(el('div', cardCss, item));
            }
            return;
        }
        if (phone.lock) body.appendChild(el('div', 'text-align:center;font-size:15px;color:#5b5a55;padding:8px 0 16px;', phone.lock));
        const grid = el('div', 'display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:14px;');
        for (const s of CHAR_PHONE_SECTIONS.filter(s => phone[s.key].length)) {
            const tile = el('button', 'border:none;background:#fff;border-radius:18px;padding:16px 4px;display:flex;flex-direction:column;align-items:center;gap:6px;font-size:13px;cursor:pointer;color:#141413;');
            tile.append(createIcon(s.icon), el('span', '', s.name));
            tile.onclick = () => { section = s.key; opened.add(s.key); draw(); };
            grid.appendChild(tile);
        }
        body.appendChild(grid);
        if (phone.draft) {
            const draft = el('div', cardCss);
            draft.append(el('div', 'font-size:12px;color:#8a8880;', '打好了、沒傳給你的訊息'), el('div', '', phone.draft));
            body.appendChild(draft);
        }
        const tell = el('button', 'width:100%;border:none;border-radius:12px;padding:12px;background:#FEE500;color:#3c1e1e;font-weight:700;font-size:15px;cursor:pointer;margin-top:4px;', `告訴${name}我看到了`);
        tell.onclick = async () => {
            const keys = [...opened];
            const names = CHAR_PHONE_SECTIONS.filter(s => keys.includes(s.key)).map(s => s.name).join('、') || '首頁';
            await MessagesDB.create(chat.id, 'user', '查手機', null, { type: 'card', meta: { title: '我看了你的手機', desc: names, text: charPhoneDigest(phone, keys) } });
            close();
            backToChat(chat);
        };
        const again = el('button', 'width:100%;border:none;background:transparent;padding:12px;color:#8a8880;font-size:13px;cursor:pointer;', '重新看一次（會再用一次 AI）');
        again.onclick = generate;
        body.append(tell, again);
    }

    async function generate() {
        body.replaceChildren(el('div', 'text-align:center;color:#8a8880;padding:60px 0;', `正在拿起${name}的手機…`));
        try {
            const ctx = await buildAppContext({ characterId: character.id, userMessage: '查看手機', chatId: chat.id });
            const userName = ctx.user?.name || '使用者';
            const recent = (await MessagesDB.getByChatId(chat.id)).sort((a, b) => a.timestamp - b.timestamp).slice(-12)
                .map(m => `${m.role === 'user' ? userName : name}：${describeMessageForAI(m).slice(0, 200)}`).join('\n');
            const text = await APIClient.complete(buildCharPhoneMessages({ systemPrompt: ctx.systemPrompt, charName: name, userName, recent }), { maxTokens: 2000, temperature: 0.9 });
            const next = parseCharPhone(text);
            if (!next) throw new Error('沒看到東西，再試一次');
            phone = next;
            opened.clear();
            const cache = (await SettingsDB.get(CACHE_KEY)) || {};
            await SettingsDB.set(CACHE_KEY, { ...cache, [character.id]: { at: Date.now(), phone } });
        } catch (e) {
            createToast(e.message || '查手機失敗', 'error');
            if (!phone) return close();
        }
        draw();
    }

    if (phone) draw();
    else await generate();
}
