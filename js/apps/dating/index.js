import Router from '../../router.js';
import { createElement, createToast } from '../../components.js';
import { CharactersDB, SettingsDB, UsersDB, ChatsDB, MessagesDB, GlobalSettingsDB, KeywordSettingsDB } from '../../db.js';
import APIClient from '../../api.js';
import { buildAppContext } from '../../core/app-context-builder.js';
import { filterByBooks } from '../../core/worldbook-store.js';
import { saveInteractionMemory } from '../../core/memory-saver.js';
import { askConfirm, askForm } from '../../core/dialogs.js';
import { learnDislikesFromText } from '../../core/dislikes.js';
import { recordGiftGiven } from '../../core/gift-log.js';
import { GIFTS, getInventoryCounts, consumeGift } from '../../core/gifts.js';
import { charge, formatMoney, getBalance } from '../../core/wallet.js';
import {
    STAGES, relationStage, effDates, stageProgress, milestoneOf, MIN_DATE_TURNS, checkUnlock, interactionUnlock, setRelationship, detectRelationHint, formatWorldFacts,
    timeSlot, SCENES, sceneById, customScene, INTERACTIONS, buildDatePrompt, parseReply, renderNarration, esc,
    emptyRelation, finishDate, localSummary,
    moodEmoji, MISSION_TARGET, SOUVENIRS, souvenirOf, claimSouvenir, visitsOf, TIME_SLOTS, partnerSpot, chatDigest, dayKey
} from './dating-data.js';
import { spriteHtml, lookFromSeed, sanitizeLook, randomLook, SKINS, TOPS } from './pixel.js';
import { lookTabs, lookRows, lookBox } from './look-editor.js';
import { portraitUrl, sanitizePortraits, portraitFields, parsePortraitForm, setOf, putSet, portraitSets, portraitDesc, putDesc, describeUrl } from './portrait.js';
import { describeImage } from '../../core/vision-describe.js';
import { nailsInit, nailsHtml, nailsMount } from './studio.js';
import { designerInit, designerHtml, designerMount, wornAppearance } from './designer-ui.js';
import { SPECS, initialOutfits, outfitToLook } from './design-specs.js';
import { homeFactsFor } from '../home/house.js';
import { pickStyle } from './nails.js';
import { loadSalon, wornNailsText } from './nail-salon.js';
import { playsFor, openPlay } from './scene-ui.js';
import { createDateStage, webglOk, dateScene, townScene } from './date-stage.js';
import { sfx, soundOn, setSound } from '../../core/game-sfx.js';
import { bindRipple } from '../../core/game-fx.js';
import { STAND } from './scene3d.js';
import { COLS, ROWS, TILE, BUILDINGS, SIGN, START, TINTS, drawTown, tileTarget, findPath, standNear, buildingById } from './town.js';

import { CATEGORIES } from './wardrobe-items.js';
import { categoryOf, sanitizeOwned, eligibleItems, nextLocked, wornNames, describeOutfit, describeLook, buildPickPrompt, parsePick, fallbackPick, pickLine, favoriteColor, buildReactPrompt, fallbackReaction } from './wardrobe.js';

const RELATIONS_KEY = 'dating_relations';
const WARDROBE_KEY = 'dating_wardrobe'; // 收到的美甲、髮飾、吊飾：{ [使用者 id 或 'me']: { nails: [..], hairpin: [..], charm: [..] } }
const LOOKS_KEY = 'dating_looks'; // 每個使用者身分一個小人：{ [使用者 id 或 'me']: look }
const PORTRAITS_KEY = 'dating_portraits'; // 立繪（只存圖片網址）：{ [角色或使用者 id 或 'me']: { default, happy, … } }
const STEP_MS = 230; // 小人走一格的時間（要和 CSS 的 transition 一致）
const SHORT_NAME = { stars: '看星星' }; // 建築屋頂放不下的長名字
const HISTORY_TURNS = 14; // 送給模型的最近訊息數

// 約會進行中的狀態（離開頁面時會自動收尾）
let st = freshState();
function freshState() {
    return { view: 'select', character: null, persona: null, digest: '', appearance: '', charWorn: '', homeFacts: '', nextFallback: '', wearer: 'char', tab: 'char', draft: null, wLine: '', userName: '', scene: null, slot: null, messages: [], mood: '', turns: 0, startedAt: 0, busy: false, panel: false, done: new Set(), gotSouvenir: null };
}

let ui = { characters: [], go: () => {} }; // 目前畫面的 characters 與換頁函式（面板重畫後重新綁事件用）
let relations = {};
async function loadRelations() {
    const saved = await SettingsDB.get(RELATIONS_KEY);
    relations = saved && typeof saved === 'object' ? saved : {};
}
const relOf = id => ({ ...emptyRelation(), ...(relations[id] || {}) });
async function saveRelation(id, rel) {
    relations[id] = rel;
    await SettingsDB.set(RELATIONS_KEY, relations);
}

// ───── 約會身分與小人 ─────
let looks = {};
let townPos = { ...START }; // 小人在地圖上的位置（離開再回來還在原地）
let wardrobe = {};
async function loadLooks() {
    const saved = await SettingsDB.get(LOOKS_KEY);
    looks = saved && typeof saved === 'object' ? saved : {};
    const owned = await SettingsDB.get(WARDROBE_KEY);
    wardrobe = owned && typeof owned === 'object' ? owned : {};
}
const lookOf = persona => sanitizeLook(looks[persona?.id || 'me']);
const ownedOf = persona => sanitizeOwned(wardrobe[persona?.id || 'me']);
async function saveOwned(persona, owned) {
    wardrobe[persona?.id || 'me'] = sanitizeOwned(owned);
    await SettingsDB.set(WARDROBE_KEY, wardrobe);
}
// 對方的小人：你幫它挑過衣服就用你挑的，否則由名字決定
const partnerLook = c => sanitizeLook(relOf(c.id).look || lookFromSeed(c.id || c.name));
async function saveLook(persona, look) {
    looks[persona?.id || 'me'] = sanitizeLook(look);
    await SettingsDB.set(LOOKS_KEY, looks);
}

// ───── 立繪（只存圖片網址，不存圖片）─────
let portraits = {};
async function loadPortraits() { portraits = sanitizePortraits(await SettingsDB.get(PORTRAITS_KEY)); }
async function savePortrait(id, entry) {
    portraits = { ...portraits };
    if (Object.keys(entry).length) portraits[id] = entry; else delete portraits[id];
    await SettingsDB.set(PORTRAITS_KEY, portraits);
}
const meKey = () => st.persona?.id || 'me';
const partnerPortrait = (c, mood) => portraitUrl(portraits[c.id], mood, partnerLook(c).top);
const mePortrait = () => portraitUrl(portraits[meKey()], '', lookOf(st.persona).top);
// 有立繪就顯示立繪；圖載不進來（網址失效、圖床不給外連）時退回 fallback（error 事件在 renderDating 裡接）
const figHtml = (url, fallback, cls) => url
    ? `<span class="dt-fig ${cls}"><img class="dt-portrait" src="${esc(url)}" alt="" referrerpolicy="no-referrer" draggable="false"><span class="dt-fig-fallback">${fallback}</span></span>`
    : fallback;
// 約會裡的「你」是誰：關係裡指定的使用者 → 角色綁定的使用者 → 沒有（對方只知道你是「對方」）
async function resolvePersona(c, rel) {
    for (const id of [rel.personaId, c.bound_user_id].filter(Boolean)) {
        const u = await UsersDB.getById(id).catch(() => null);
        if (u) return u;
    }
    return null;
}
// 匯入的聊天室最近的對話，約會時給角色當作「記得的過往」
async function loadDigest(rel, c, persona) {
    if (!rel.historyChatId) return '';
    try { return chatDigest({ messages: await MessagesDB.getByChatId(rel.historyChatId), userName: persona?.name, charName: c.name }); }
    catch (e) { console.warn('[Dating] 讀取匯入的聊天室失敗：', e); return ''; }
}

// 讀世界書與角色設定裡寫的關係（例如「已婚」）
async function readRelationHint(charId) {
    try {
        const c = await CharactersDB.getById(charId);
        if (!c) return null;
        const sources = [{ kind: 'card', name: '角色設定', text: [c.personality, c.scenario, c.description].filter(Boolean).join('\n') }];
        for (const e of await filterByBooks([...await GlobalSettingsDB.getAll(), ...await KeywordSettingsDB.getAll()], charId)) {
            if (e.enabled && e.content) sources.push({ kind: 'world', name: e.name, text: e.content });
        }
        return detectRelationHint({ charName: c.name, sources });
    } catch (e) {
        console.warn('[Dating] 讀取世界書失敗：', e);
        return null;
    }
}

// 世界書／角色設定可能隨時被改，每次進關係頁都重新判斷（只是讀文字，很快）
async function refreshRelationHint(charId) {
    const rel = relOf(charId), hint = await readRelationHint(charId);
    if (JSON.stringify(hint) !== JSON.stringify(rel.hint || null)) await saveRelation(charId, { ...relOf(charId), hint });
}

// ───── 畫面入口 ─────
async function renderDating() {
    const container = createElement('div', 'app-container dating-app');
    await loadRelations();
    await loadLooks();
    await loadPortraits();
    st = freshState();
    const characters = await CharactersDB.getAll();
    // 聊天室匯入：每個聊天室帶著「角色 + 使用者身分 + 最近的訊息」
    const [chats, users] = await Promise.all([ChatsDB.getAll().catch(() => []), UsersDB.getAll().catch(() => [])]);
    const imports = chats.filter(ch => !ch.is_group && ch.character_id)
        .sort((a, b) => (b.last_updated || 0) - (a.last_updated || 0))
        .map(ch => ({ chat: ch, char: characters.find(c => c.id === ch.character_id), personaName: users.find(u => u.id === ch.bound_user_id)?.name || '' }))
        .filter(i => i.char).slice(0, 8);

    container.innerHTML = `
    <header class="ios-header">
      <button class="ios-back-btn"><i class="fas fa-chevron-left"></i> 返回</button>
      <h1 class="menu-title">約會</h1>
    </header>
    <div class="page dt-page" id="dating-page"></div>`;

    const page = () => container.querySelector('#dating-page');
    const dateStage = createDateStage();
    let shownView = null; // 換了畫面才淡入，同一頁重畫不閃
    bindRipple(container, '.dt-dock button, .dt-round, .dt-hud-chip, .dt-who-btn');
    // 放了立繪的人照舊顯示立繪；用像素小人的站進立體場景裡
    function mountDateStage() {
        const c = st.character;
        dateStage.mount(container, dateScene(st.scene.id, st.slot.id), [
            !mePortrait() && { key: 'me', look: lookOf(st.persona), dx: -STAND.x },
            !partnerPortrait(c, st.mood) && { key: 'partner', look: partnerLook(c), dx: STAND.x, flip: true }
        ].filter(Boolean)).catch(e => { console.warn('[dating] 立體場景開不起來', e); container.querySelector('.dt-date')?.classList.remove('dt-has3d'); });
    }
    // 首頁：小鎮裡站著你和選到的角色
    async function mountHomeStage() {
        const c = homeChar(characters), r = relOf(c.id);
        getBalance().then(b => { const el = container.querySelector('[data-coin]'); if (el) el.textContent = formatMoney(b); }).catch(() => {});
        const persona = await resolvePersona(c, r);
        if (st.view !== 'select' || homeChar(characters).id !== c.id) return;
        // 首頁的小鎮是背景，全部上色；哪裡還不能去，進地圖才標
        await dateStage.mount(container,
            townScene(timeSlot().id),
            [{ key: 'me', look: lookOf(persona), dx: -STAND.x }, { key: 'partner', look: partnerLook(c), dx: STAND.x, flip: true }],
            container.querySelector('.dt-say-bubble')
        ).catch(e => console.warn('[dating] 小鎮背景開不起來', e));
    }
    // from：衣櫥、地圖按返回時要回哪一頁
    const go = (view) => { if (view === 'select' || view === 'hub') st.from = view; st.view = view; draw(); };
    ui = { characters, go, imports };
    container.addEventListener('error', e => { if (e.target.classList?.contains('dt-portrait')) e.target.closest('.dt-fig')?.classList.add('dt-broken'); }, true); // 立繪載不進來：退回像素小人或大頭貼

    container.querySelector('.ios-back-btn').onclick = async () => {
        if (st.busy) return;
        if (st.view === 'date') {
            if (st.turns > 0 && !(await askConfirm('要結束這場約會嗎？\n會替你們整理一份回憶，並記錄約會次數。', { title: '結束約會', confirmLabel: '結束' }))) return;
            await endDate(container, go);
        } else if (st.view === 'scenes' || st.view === 'map' || st.view === 'wardrobe') {
            if (st.from === 'select') { st.character = null; go('select'); } else go('hub');
        }
        else if (st.view === 'hub') { st.character = null; go('select'); }
        else if (st.view === 'summary') go('hub');
        else Router.back();
    };

    function draw() {
        const el = page();
        if (!el) return;
        if (st.view !== shownView) {
            shownView = st.view;
            el.classList.remove('fx-screen');
            void el.offsetWidth; // 讓淡入重新開始
            el.classList.add('fx-screen');
        }
        if (st.view === 'select') el.innerHTML = viewSelect(characters);
        else if (st.view === 'hub') el.innerHTML = viewHub();
        else if (st.view === 'scenes') el.innerHTML = viewScenes();
        else if (st.view === 'map') el.innerHTML = viewMap();
        else if (st.view === 'wardrobe') el.innerHTML = viewWardrobe();
        else if (st.view === 'date') el.innerHTML = viewDate();
        else if (st.view === 'summary') el.innerHTML = viewSummary();
        bind(container, characters, go);
        if (st.view === 'map') setupTown(container, go);
        const home = st.view === 'select' && characters.length > 0 && webglOk();
        container.classList.toggle('dt-town-home', home);
        if (home) mountHomeStage();
        else if (st.view === 'date' && webglOk()) mountDateStage();
        if (st.view === 'wardrobe' && STUDIO_TABS.includes(st.tab)) mountStudio(container);
        const msgs = container.querySelector('#dt-messages');
        if (msgs) msgs.scrollTop = msgs.scrollHeight;
    }
    draw();

    return {
        element: container,
        // 離開頁面時，進行到一半的約會用本地摘要收尾（不呼叫 API），回憶與約會次數不會白費
        cleanup: () => { dateStage.dispose(); if (st.view === 'date' && st.turns > 0) endDate(null, null, { offline: true }); }
    };
}

// ───── 各畫面 ─────
const avatarHtml = (c, cls = '') => `<div class="dt-avatar ${cls}">${c.avatar ? `<img src="${esc(c.avatar)}" alt="">` : '<i class="fas fa-user"></i>'}</div>`;
const stageBar = r => `<div class="dt-bar"><div class="dt-bar-fill" style="width:${stageProgress(r).pct}%"></div></div>`;

function ago(ts) {
    if (!ts) return '還沒約會過';
    const days = Math.floor((Date.now() - ts) / 86400000);
    return days <= 0 ? '今天' : days === 1 ? '昨天' : `${days} 天前`;
}

// 首頁預設是最近約會過的那一位
const homeChar = characters => characters.find(c => c.id === st.homeId)
    || [...characters].sort((a, b) => (relOf(b.id).lastDate || 0) - (relOf(a.id).lastDate || 0))[0];

const importCards = () => ui.imports.map(i => `<button class="dt-card" data-chat="${esc(i.chat.id)}">
          ${avatarHtml(i.char)}
          <div class="dt-card-info">
            <h3>${esc(i.char.name)}<span class="dt-chip">${esc(i.personaName || '未指定身分')}</span></h3>
            <p>${esc(String(i.chat.last_message || '還沒有訊息').slice(0, 40))}</p>
            <small>聊天室 · ${ago(i.chat.last_updated)}</small>
          </div></button>`).join('');

// 立體首頁：小鎮背景、角色卡、三顆大按鈕。沒有 WebGL 時用下面的清單
function viewHome(characters) {
    const c = homeChar(characters), r = relOf(c.id), stage = relationStage(r);
    return `<div class="dt-home">
      <div class="dt-stage3d sx-keep" aria-hidden="true"></div>
      <div class="dt-hud sx-keep">
        <button class="dt-round" data-home="back" aria-label="返回"><i class="fas fa-chevron-left"></i></button>
        <h2 class="dt-signboard">約會</h2>
        <span class="dt-coin" data-coin></span>
      </div>
      <div class="dt-hud-row sx-keep">
        <button class="dt-hud-chip" data-home="sound" aria-pressed="${soundOn()}"><i class="fas ${soundOn() ? 'fa-volume-up' : 'fa-volume-mute'}"></i> ${soundOn() ? '聲音：開' : '聲音：關'}</button>
        ${(ui.imports || []).length ? `<button class="dt-hud-chip" data-home="imports"><i class="fas fa-file-import"></i> 從聊天室匯入</button>` : ''}
      </div>
      <div class="dt-view3d"><span class="dt-say-bubble sx-keep">今天想去哪？</span></div>
      ${characters.length > 1 ? `<div class="dt-who sx-keep">${characters.map(x => `<button class="dt-who-btn${x.id === c.id ? ' on' : ''}" data-home-pick="${esc(x.id)}" aria-label="${esc(x.name)}" aria-pressed="${x.id === c.id}">${x.avatar ? avatarHtml(x, 'dt-avatar-sm') : `<span class="dt-who-initial" data-no-i18n>${esc([...(x.name || '?')][0])}</span>`}</button>`).join('')}</div>` : ''}
      <button class="dt-homecard sx-keep" data-char="${esc(c.id)}">
        <span class="dt-homecard-name">${esc(c.name)}</span><span class="dt-homecard-stage">${stage.name}</span>
        ${figHtml(partnerPortrait(c), `<span class="dt-homecard-face">${spriteHtml(partnerLook(c), { scale: 1.6 })}</span>`, 'dt-homecard-face')}
        <span class="dt-homecard-info"><span>${esc((c.personality || '神秘的角色').slice(0, 40))}</span>${stageBar(r)}<small>約會 ${r.dates} 次 · ${ago(r.lastDate)}</small></span>
      </button>
      <div class="dt-dock sx-keep">
        <button data-home="wardrobe">衣櫥</button>
        <button data-home="map" class="dt-dock-main fx-beam">出發約會</button>
        <button data-home="hub">回憶</button>
      </div>
    </div>`;
}

function viewSelect(characters) {
    if (!characters.length) return `<div class="dt-empty"><i class="fas fa-user-slash"></i><h2>尚無角色</h2><p>請先建立角色以開始約會</p></div>`;
    if (webglOk()) return viewHome(characters);
    return `<div class="dt-wrap">
      <h2 class="dt-title">今天想和誰見面？</h2>
      <div class="dt-list">${characters.map(c => {
          const r = relOf(c.id), stage = relationStage(r);
          return `<button class="dt-card" data-char="${esc(c.id)}">
            ${avatarHtml(c)}
            <div class="dt-card-info">
              <h3>${esc(c.name)}<span class="dt-chip">${stage.name}</span></h3>
              <p>${esc((c.personality || '神秘的角色').slice(0, 40))}</p>
              ${stageBar(r)}
              <small>約會 ${r.dates} 次 · ${ago(r.lastDate)}</small>
            </div></button>`;
      }).join('')}</div>
      ${(ui.imports || []).length ? `<h3 class="dt-sub">從聊天室匯入</h3>
      <p class="dt-muted">一次帶入角色、聊天室使用的使用者身分，以及最近的聊天內容（約會時角色會記得）</p>
      <div class="dt-list">${importCards()}</div>` : ''}</div>`;
}

function viewHub() {
    const c = st.character, r = relOf(c.id), stage = relationStage(r);
    const { next, left } = stageProgress(r);
    const hist = r.history.slice(0, 5);
    return `<div class="dt-wrap">
      <div class="dt-hub">
        ${figHtml(partnerPortrait(c), avatarHtml(c, 'dt-avatar-lg'), 'dt-fig-lg')}
        <h2>${esc(c.name)}</h2>
        <span class="dt-chip dt-chip-lg">${stage.name}</span>
        ${stageBar(r)}
        <p class="dt-muted">約會 ${r.dates} 次${next ? ` · 再 ${left} 次到「${next.name}」` : ' · 已是最親密的關係'}</p>
        <p class="dt-muted">上次：${ago(r.lastDate)}</p>
        ${r.note ? `<p class="dt-note">${esc(r.note)}</p>` : ''}
        ${r.hint && r.autoChat !== false ? `<p class="dt-muted">📖 依「${esc(r.hint.source)}」判斷為「${esc(STAGES.find(s => s.id === r.hint.stageId)?.name || '')}」（${esc(r.hint.snippet)}…）。不對的話到「關係設定」手動指定。</p>` : ''}
        <button class="dt-primary" data-act="to-map"><i class="fas fa-map"></i> 出門約會</button>
        <button class="dt-link" data-act="to-scenes"><i class="fas fa-list"></i> 用清單選地點</button>
        <button class="dt-link" data-act="relation"><i class="fas fa-sliders-h"></i> 關係設定</button>
        <button class="dt-link" data-act="portrait"><i class="fas fa-image"></i> ${esc(c.name)} 的立繪</button>
      </div>
      <div class="dt-me-card">
        ${figHtml(mePortrait(), spriteHtml(lookOf(st.persona), { scale: 1.25 }), 'dt-fig-me')}
        <div class="dt-me-info"><b>${esc(st.persona?.name || '你')}</b><small class="dt-muted">${r.historyChatId ? '已帶入聊天室的最近對話' : '約會身分'}</small></div>
        <div class="dt-me-btns">
          <button class="dt-act-btn" data-act="look"><i class="fas fa-palette"></i> 捏小人</button>
          <button class="dt-act-btn" data-act="portrait-me"><i class="fas fa-image"></i> 立繪</button>
          <button class="dt-act-btn" data-act="import"><i class="fas fa-file-import"></i> 匯入聊天室</button>
        </div>
      </div>
      <button class="dt-card dt-wardrobe-card" data-act="wardrobe">
        <div class="dt-duo">${spriteHtml(lookOf(st.persona), { scale: 0.9 })}${spriteHtml(partnerLook(c), { scale: 0.9, flip: true })}</div>
        <div class="dt-card-info"><h3>衣櫥・裝扮</h3><p>幫${esc(c.name)}挑衣服，也讓${esc(c.name)}替你挑美甲、髮飾和吊飾</p><small>已收到 ${Object.values(ownedOf(st.persona)).reduce((n, l) => n + l.length, 0)} 件</small></div>
      </button>
      <h3 class="dt-sub">紀念品 <small class="dt-muted">${(r.souvenirs || []).length}/${Object.keys(SOUVENIRS).length}</small></h3>
      <div class="dt-shelf">${SCENES.filter(s => SOUVENIRS[s.id]).map(s => (r.souvenirs || []).includes(s.id)
          ? `<span class="dt-sv" title="${esc(SOUVENIRS[s.id].name)}（${esc(s.name)}）">${SOUVENIRS[s.id].icon}</span>`
          : `<span class="dt-sv dt-sv-off" title="在${esc(s.name)}約會，做 ${MISSION_TARGET} 件不同的事">?</span>`).join('')}</div>
      <h3 class="dt-sub">約會回憶</h3>
      ${hist.length ? hist.map(h => `<div class="dt-memory">
          <div class="dt-memory-head"><span><i class="fas ${esc(h.icon || 'fa-heart')}"></i> ${esc(h.sceneName)}</span><span class="dt-muted">${new Date(h.endedAt).toLocaleDateString('zh-TW')}${h.no ? ` · 第 ${h.no} 次` : ''}</span></div>
          <p>${esc(h.summary)}</p></div>`).join('') : '<p class="dt-muted dt-center">還沒有回憶，去創造第一個吧</p>'}
    </div>`;
}

function viewScenes() {
    const r = relOf(st.character.id), now = timeSlot(), visits = visitsOf(r);
    return `<div class="dt-wrap">
      <h2 class="dt-title">要去哪裡？</h2>
      <button class="dt-link" data-act="to-map"><i class="fas fa-map"></i> 回到地圖</button>
      <p class="dt-muted dt-center">現在是${now.name}，標有「適合現在」的地方氣氛最好</p>
      <div class="dt-list">${SCENES.map(s => {
          const lock = checkUnlock(s.unlock, r), locked = !lock.ok;
          return `<button class="dt-card dt-scene${locked ? ' dt-locked' : ''}" data-scene="${s.id}">
            <div class="dt-scene-icon"><i class="fas ${locked ? 'fa-lock' : s.icon}"></i></div>
            <div class="dt-card-info">
              <h3>${esc(s.name)}${s.best.includes(now.id) && !locked ? '<span class="dt-chip dt-chip-hot">適合現在</span>' : ''}</h3>
              <p>${esc(s.desc)}</p>
              <small>${locked ? `解鎖條件：${lock.missing.join('、')}` : s.cost ? `預計花費 ${formatMoney(s.cost)}` : '免費'}${visits[s.id] ? ` · 去過 ${visits[s.id]} 次` : ''}${(r.souvenirs || []).includes(s.id) ? ` · ${SOUVENIRS[s.id].icon}` : ''}</small>
            </div></button>`;
      }).join('')}
        <button class="dt-card dt-scene" data-scene="custom">
          <div class="dt-scene-icon"><i class="fas fa-map-marker-alt"></i></div>
          <div class="dt-card-info"><h3>自訂地點</h3><p>想去的任何地方，自己描述</p><small>免費</small></div>
        </button>
      </div></div>`;
}

// ───── 地圖：點建築，小人走過去 ─────
// 位置用「螢幕像素 = --s × 地圖像素」算，--s 在畫面出現後依寬度設定
const ACTOR_SCALE = 'calc(var(--s) * 0.5)'; // 小人 32×44，縮成一格寬，腳對齊格子底邊
const actorStyle = p => `left:calc(var(--s) * ${p.x * TILE}px);top:calc(var(--s) * ${p.y * TILE - 6}px)`;

function viewMap() {
    const c = st.character, r = relOf(c.id), slot = timeSlot(), stage = relationStage(r);
    const spot = partnerSpot(c.id, r, slot);
    st.partnerSpotId = spot.id;
    const labels = BUILDINGS.map(b => {
        const scene = sceneById(b.id), locked = !checkUnlock(scene.unlock, r).ok;
        return `<span class="dt-bld" style="left:calc(var(--s) * ${b.x * TILE}px);top:calc(var(--s) * ${b.y * TILE + 5}px)">${esc(SHORT_NAME[b.id] || scene.name)}</span>`
            + (locked ? `<span class="dt-lock" style="left:calc(var(--s) * ${b.x * TILE + 12}px);top:calc(var(--s) * ${b.y * TILE + 19}px)">🔒</span>` : '');
    }).join('');
    return `<div class="dt-wrap dt-mapwrap">
      <div class="dt-maphead">
        ${avatarHtml(c, 'dt-avatar-sm')}
        <div class="dt-head-info"><h3>${esc(c.name)}<span class="dt-chip">${stage.name}</span></h3>${stageBar(r)}</div>
        <button class="dt-act-btn" data-act="to-scenes"><i class="fas fa-list"></i> 清單</button>
      </div>
      <div class="dt-town" data-slot="${slot.id}" style="--s:2">
        <canvas></canvas>
        <div class="dt-tint" style="background:${TINTS[slot.id]}"></div>
        ${labels}
        <span class="dt-sign" style="left:calc(var(--s) * ${SIGN.x * TILE}px);top:calc(var(--s) * ${SIGN.y * TILE + 3}px)">自訂</span>
        <div class="dt-actor dt-partner" style="${actorStyle(standNear(buildingById(spot.id)))}">${spriteHtml(partnerLook(c), { scale: ACTOR_SCALE })}<span class="dt-say">💭</span></div>
        <div class="dt-actor dt-player" style="${actorStyle(townPos)}">${spriteHtml(lookOf(st.persona), { scale: ACTOR_SCALE })}</div>
      </div>
      <p class="dt-muted dt-center">${esc(c.name)}現在在「${esc(spot.name)}」。點一棟建築，${esc(st.persona?.name || '你')}就會走過去。</p>
    </div>`;
}

function setupTown(container, go) {
    const root = container.querySelector('.dt-town');
    if (!root) return;
    const r = relOf(st.character.id);
    drawTown(root.querySelector('canvas'), {
        slot: timeSlot().id,
        locked: new Set(SCENES.filter(s => !checkUnlock(s.unlock, r).ok).map(s => s.id)),
        owned: new Set(r.souvenirs || [])
    });
    // clientWidth 不受「文字大小」的縮放影響（getBoundingClientRect 會），--s 才不會差一個縮放倍率
    root.style.setProperty('--s', String(root.clientWidth / (COLS * TILE) || 2));
    const me = root.querySelector('.dt-player'), sprite = me.querySelector('.dt-sprite');
    let walkId = 0;
    root.onclick = async e => {
        const box = root.getBoundingClientRect();
        const target = tileTarget(Math.floor((e.clientX - box.left) / box.width * COLS), Math.floor((e.clientY - box.top) / box.height * ROWS));
        const path = target && findPath(townPos, target);
        if (!path) return;
        const id = ++walkId; // 走到一半又點別處：舊的那趟自己停下來
        me.classList.add('walking');
        for (const p of path) {
            if (id !== walkId || !root.isConnected) return;
            if (p.x !== townPos.x) sprite.classList.toggle('flip', p.x < townPos.x);
            townPos = p;
            me.style.cssText = actorStyle(p);
            await new Promise(res => setTimeout(res, STEP_MS));
        }
        if (id !== walkId || !root.isConnected) return;
        me.classList.remove('walking');
        if (target.spot) arrive(container, go, target.spot);
    };
}

function arrive(container, go, spotId) {
    if (spotId === 'custom') return askCustomScene(container, scene => startDate(container, go, scene));
    const scene = sceneById(spotId), c = st.character, lock = checkUnlock(scene.unlock, relOf(c.id));
    const there = sceneById(st.partnerSpotId);
    const note = !lock.ok ? `還不能去這裡：${lock.missing.join('、')}`
        : st.partnerSpotId === scene.id ? `✨ ${c.name}正在這裡等你` : `${c.name}現在在「${there?.name || ''}」，也可以約對方來這裡`;
    const sheet = openSheet(container, `
      <h3 class="dt-sub"><i class="fas ${esc(scene.icon)}"></i> ${esc(scene.name)}</h3>
      <p class="dt-muted">${esc(scene.desc)}</p>
      <p class="dt-note">${esc(note)}</p>
      ${lock.ok ? `<p class="dt-muted">${scene.cost ? `預計花費 ${formatMoney(scene.cost)}` : '免費'} · 適合${scene.best.map(id => TIME_SLOTS.find(t => t.id === id)?.name).filter(Boolean).join('、')}</p>
      <button class="dt-primary" data-go>開始約會</button>` : ''}`);
    sheet.querySelector('[data-go]')?.addEventListener('click', () => {
        sheet.closest('.dt-overlay').remove();
        startDate(container, go, scene);
    });
}

// ───── 捏小人與匯入 ─────

function openLookEditor(container, go) {
    let look = lookOf(st.persona), tab = 0;
    const sheet = openSheet(container, `
      <h3 class="dt-sub">捏${esc(st.persona?.name || '你')}的小人</h3>
      <div class="dt-lookbox"></div>
      <button class="dt-act-btn" data-rand><i class="fas fa-dice"></i> 隨機</button>
      <button class="dt-primary" data-save>完成</button>`);
    const box = sheet.querySelector('.dt-lookbox');
    const paint = () => { box.innerHTML = lookBox(look, tab); };
    box.onclick = e => {
        const t = e.target.closest('[data-ltab]');
        if (t) { tab = Number(t.dataset.ltab); return paint(); }
        const b = e.target.closest('[data-opt]');
        if (!b) return;
        look = { ...look, [b.dataset.opt]: Number(b.dataset.i) };
        paint();
    };
    sheet.querySelector('[data-rand]').onclick = () => { look = { ...randomLook(), hairpin: look.hairpin, charm: look.charm, nailColor: look.nailColor }; paint(); }; // 收到的飾品與美甲不會被隨機掉
    sheet.querySelector('[data-save]').onclick = async () => {
        await saveLook(st.persona, look);
        sheet.closest('.dt-overlay').remove();
        createToast('小人已更新');
        go(st.view);
    };
    paint();
}

async function openImportSheet(container, go) {
    const c = st.character, rel = relOf(c.id);
    const [chats, users] = await Promise.all([ChatsDB.getAll().catch(() => []), UsersDB.getAll().catch(() => [])]);
    const mine = chats.filter(x => !x.is_group && (x.character_id === c.id || x.id === c.id)).sort((a, b) => (b.last_updated || 0) - (a.last_updated || 0));
    const nameOf = id => users.find(u => u.id === id)?.name || '未指定身分';
    const sheet = openSheet(container, `
      <h3 class="dt-sub">匯入聊天室與使用者</h3>
      <p class="dt-muted">選一個聊天室：約會時${esc(c.name)}會記得你們最近聊過的內容。也可以直接指定你在約會裡的身分。</p>
      <select id="dt-imp-chat"><option value="">不帶入聊天內容</option>${mine.map(ch => `<option value="${esc(ch.id)}"${rel.historyChatId === ch.id ? ' selected' : ''}>${esc(`${nameOf(ch.bound_user_id)} · ${String(ch.last_message || '（沒有訊息）').slice(0, 16)} · ${ago(ch.last_updated)}`)}</option>`).join('')}</select>
      <select id="dt-imp-user"><option value="">自動（角色綁定的使用者）</option>${users.map(u => `<option value="${esc(u.id)}"${rel.personaId === u.id ? ' selected' : ''}>${esc(u.name || '未命名')}</option>`).join('')}</select>
      <button class="dt-primary" id="dt-imp-save">儲存</button>`);
    sheet.querySelector('#dt-imp-chat').onchange = e => { // 選了聊天室，身分跟著換成那個聊天室用的
        const bound = mine.find(x => x.id === e.target.value)?.bound_user_id;
        if (bound) sheet.querySelector('#dt-imp-user').value = bound;
    };
    sheet.querySelector('#dt-imp-save').onclick = async () => {
        await saveRelation(c.id, { ...relOf(c.id), historyChatId: sheet.querySelector('#dt-imp-chat').value, personaId: sheet.querySelector('#dt-imp-user').value });
        st.persona = await resolvePersona(c, relOf(c.id));
        sheet.closest('.dt-overlay').remove();
        createToast('匯入設定已儲存');
        go('hub');
    };
}

// ───── 衣櫥：幫角色挑衣服、角色幫你挑美甲／髮飾／吊飾 ─────
const itemMark = (cat, item) => cat.key === 'nails' ? `<i class="dt-nail sx-keep" style="background:${item.color}"></i>` : item.icon;
const showWait = (container, text) => container.insertAdjacentHTML('beforeend', `<div class="dt-overlay dt-wait"><div class="dt-sheet dt-center">${esc(text)}</div></div>`);
const hideWait = container => container.querySelector('.dt-wait')?.remove();
const paintWardrobe = container => { const b = container.querySelector('.dt-wbody'); if (b) b.innerHTML = wardrobeBody(); };

function viewWardrobe() {
    const c = st.character;
    return `<div class="dt-wrap">
      <div class="dt-tabs">
        <button class="dt-tab${st.tab === 'char' ? ' on' : ''}" data-tab="char">${esc(c.name)}的外貌</button>
        <button class="dt-tab${st.tab === 'me' ? ' on' : ''}" data-tab="me">${esc(st.persona?.name || '你')}的裝扮</button>
        <button class="dt-tab${st.tab === 'outfit' ? ' on' : ''}" data-tab="outfit">衣櫃</button>
        <button class="dt-tab${st.tab === 'nails' ? ' on' : ''}" data-tab="nails">美甲</button>
        <button class="dt-tab${st.tab === 'makeup' ? ' on' : ''}" data-tab="makeup">妝容</button>
        <button class="dt-tab${st.tab === 'jewelry' ? ' on' : ''}" data-tab="jewelry">金工飾品</button>
      </div>
      <div class="dt-wbody">${wardrobeBody()}</div>
    </div>`;
}

const STUDIO_TABS = ['nails', ...Object.keys(SPECS)]; // 這幾個分頁是設計器，內容由 studio.js／designer-ui.js 畫
const wardrobeBody = () => st.tab === 'me' ? meBody() : STUDIO_TABS.includes(st.tab) ? '<p class="dt-muted dt-center">載入中…</p>' : charBody();

function charBody() {
    const c = st.character, saved = partnerLook(c), draft = sanitizeLook(st.draft || saved);
    const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
    return `<div class="dt-wstage">${spriteHtml(draft, { scale: 3 })}
        <div class="dt-wline">${st.wLine
            ? `${renderNarration(st.wLine)}`
            : `<span class="dt-muted">替${esc(c.name)}挑一身衣服吧。現在是：${esc(describeOutfit(saved))}</span>`}</div></div>
      <div class="dt-lookbox">${lookTabs(st.lookTab || 0, 'wltab')}${lookRows(draft, 'wopt', st.lookTab || 0)}</div>
      <button class="dt-primary" data-wear${dirty ? '' : ' disabled'}><i class="fas fa-tshirt"></i> 讓${esc(c.name)}穿上看看</button>
      <p class="dt-muted dt-center">每個人喜歡的顏色不一樣，${esc(c.name)}會依自己的喜好反應。</p>`;
}

function meBody() {
    const c = st.character, persona = st.persona, r = relOf(c.id), look = lookOf(persona), owned = ownedOf(persona), dates = effDates(r);
    const given = r.perk?.gift === dayKey();
    return `<div class="dt-wstage">${spriteHtml(look, { scale: 3 })}
        <div class="dt-wline"><b>${esc(persona?.name || '你')}</b><br><span class="dt-muted">約會 ${r.dates} 次${wornNames(look) ? ' · ' + esc(wornNames(look)) : ''}</span></div></div>
      ${CATEGORIES.map(cat => {
          const eligible = eligibleItems(cat.key, owned, dates).length, next = nextLocked(cat.key, owned, dates);
          const hint = given ? `今天已經收過${c.name}的禮物了，明天再來吧`
              : eligible ? `${c.name}會從你還沒有的${cat.name}裡替你挑一個`
              : next ? `約會滿 ${next.item.min} 次，${c.name}就會送你新的${cat.name}` : `${cat.name}已經全部收齊了`;
          return `<div class="dt-wsec">
            <h4>${cat.icon} ${cat.name} <small class="dt-muted">${owned[cat.key].length}/${cat.items.length - 1}</small></h4>
            <div class="dt-chips">
              <button class="dt-act-btn${look[cat.key] === 0 ? ' dt-pick' : ''}" data-equip="${cat.key}:0">不戴</button>
              ${cat.items.map((item, i) => i === 0 ? '' : owned[cat.key].includes(i)
                  ? `<button class="dt-act-btn${look[cat.key] === i ? ' dt-pick' : ''}" data-equip="${cat.key}:${i}">${itemMark(cat, item)} ${esc(item.name)}</button>`
                  : `<span class="dt-act-btn dt-item-off">${item.min <= dates ? '？' : `🔒 約會 ${item.min} 次`}</span>`).join('')}
            </div>
            <button class="dt-act-btn dt-ask" data-pick="${cat.key}"${given || !eligible ? ' disabled' : ''}><i class="fas fa-gift"></i> 請${esc(c.name)}幫我挑${cat.name}</button>
            <div class="dt-lock-hint">${esc(hint)}</div>
          </div>`;
      }).join('')}`;
}

function wardrobeClick(container, e) {
    const w = e.target.closest('[data-wearer]');
    if (w) { st.wearer = w.dataset.wearer; return mountStudio(container); }
    const t = e.target.closest('[data-wopt],[data-wltab],[data-equip],[data-pick],[data-wear]');
    if (!t || t.disabled) return;
    if (t.dataset.wltab) { st.lookTab = Number(t.dataset.wltab); paintWardrobe(container); }
    else if (t.dataset.wopt) { st.draft = { ...st.draft, [t.dataset.wopt]: Number(t.dataset.i) }; paintWardrobe(container); }
    else if (t.dataset.equip) { const [key, i] = t.dataset.equip.split(':'); equipItem(container, key, Number(i)); }
    else if (t.dataset.pick) askPick(container, t.dataset.pick);
    else wearOnChar(container);
}

async function equipItem(container, key, index) {
    if (index !== 0 && !ownedOf(st.persona)[key].includes(index)) return; // 沒有收到的不能戴
    await saveLook(st.persona, { ...lookOf(st.persona), [key]: index });
    paintWardrobe(container);
}

// 設計器要用的工具（studio.js 不直接碰別的資料）
function studioCtx(container, { salon = false } = {}) {
    const c = st.character, persona = st.persona;
    return {
        c, personaKey: persona?.id || 'me', userName: persona?.name || '', salon, // salon：在約會的美甲店（可以延甲、要付費）；衣櫥裡是在家自己弄
        confirm: (message, opts) => askConfirm(message, opts),
        charge: async (amount, label) => { try { await charge(amount, label, { category: 'dating' }); return true; } catch (e) { createToast(e?.message || '付款失敗', 'error'); return false; } },
        rel: () => relOf(c.id), stage: () => relationStage(relOf(c.id)), dates: () => relOf(c.id).dates, dayKey,
        db: { get: k => SettingsDB.get(k), set: (k, v) => SettingsDB.set(k, v) },
        askAI, toast: createToast,
        wait: (on, text) => on ? showWait(container, text) : hideWait(container),
        // 每天一次的限制：記下今天用過了
        markDone: async key => {
            const before = relOf(c.id);
            await saveRelation(c.id, { ...before, perk: { ...(before.perk || {}), [key]: dayKey() } });
        },
        memory: (content, metaContent, importance) => saveInteractionMemory({ characterId: c.id, sourceApp: 'dating', sourceType: 'interaction', sourceSubtype: 'dating', content, metaContent, importance }).catch(() => {}),
        userLookText: () => describeLook(lookOf(persona)),
        skin: () => SKINS[lookOf(persona).skin],
        look: () => lookOf(persona),
        setLook: async patch => { await saveLook(persona, { ...lookOf(persona), ...patch }); },
        wearer: 'me',
        initial: () => initialOutfits({ look: lookOf(persona), personality: persona?.personality || '', charId: persona?.id || 'me' }),
        applyOutfit: async design => { await saveLook(persona, { ...lookOf(persona), ...outfitToLook(design.v) }); },
        onWearChar: async () => null,
        setNailColor: async hex => { await saveLook(persona, { ...lookOf(persona), nailColor: hex }); }
    };
}

// 衣櫃可以替「自己」或「角色」設計：角色那份的收藏、初始衣櫃都獨立，穿上之後會換在角色的小人身上，角色也會有反應
function closetCtx(container) {
    const base = studioCtx(container), c = st.character;
    if (st.wearer !== 'char') return base;
    return {
        ...base, personaKey: 'char:' + c.id, wearer: 'char',
        look: () => partnerLook(c), userLookText: () => describeLook(partnerLook(c)),
        initial: () => initialOutfits({ look: partnerLook(c), personality: c.personality || '', charId: c.id }),
        applyOutfit: async design => { await saveRelation(c.id, { ...relOf(c.id), look: sanitizeLook({ ...partnerLook(c), ...outfitToLook(design.v) }) }); },
        onWearChar: async (before, after) => {
            const r = await reactToOutfit(container, before, after);
            return r && { line: r.text };
        }
    };
}

async function mountStudio(container) {
    const body = container.querySelector('.dt-wbody');
    if (!body) return;
    const ctx = st.tab === 'outfit' ? closetCtx(container) : studioCtx(container);
    const tab = st.tab, spec = SPECS[tab];
    await (spec ? designerInit(spec, ctx) : nailsInit(ctx));
    if (!body.isConnected || st.tab !== tab) return;
    const wearerTabs = tab === 'outfit' ? `<div class="dt-ltabs dt-wearer"><button class="dt-ltab${st.wearer === 'char' ? ' on' : ''}" data-wearer="char">替${esc(st.character.name)}設計</button><button class="dt-ltab${st.wearer === 'char' ? '' : ' on'}" data-wearer="me">替${esc(st.persona?.name || '我')}設計</button></div>` : '';
    body.innerHTML = wearerTabs + (spec ? designerHtml() : nailsHtml());
    if (spec) designerMount(spec, body.querySelector('.nl'), ctx); else nailsMount(body.querySelector('.nl'), ctx);
}

// 有設定 AI 就問 AI；沒設定或失敗回傳空字串，由呼叫端用備用台詞
async function askAI(task, userText, { maxTokens = 400 } = {}) {
    try {
        const settings = await SettingsDB.getAll();
        if (!settings.api_url || !settings.api_key) return '';
        const ctx = await buildAppContext({ characterId: st.character.id, userId: st.persona?.id });
        return await APIClient.complete([{ role: 'system', content: [ctx.systemPrompt, task].filter(Boolean).join('\n\n') }, { role: 'user', content: userText }], { temperature: 0.9, maxTokens });
    } catch (e) {
        console.warn('[Dating] 衣櫥的 AI 請求失敗，改用備用台詞：', e);
        return '';
    }
}

// 請角色從「約會次數夠、你還沒有」的東西裡挑一個送你。一天一次；挑了就直接戴上
async function askPick(container, key) {
    if (st.busy) return;
    const c = st.character, cat = categoryOf(key), persona = st.persona, rel = relOf(c.id), stage = relationStage(rel), dates = effDates(rel);
    if (rel.perk?.gift === dayKey()) return createToast(`今天已經收過${c.name}的禮物了，明天再來吧`, 'info');
    const choices = eligibleItems(key, ownedOf(persona), dates);
    if (!choices.length) return createToast('目前沒有可以送的了', 'info');
    st.busy = true;
    showWait(container, `${c.name}正在替你挑${cat.name}…`);
    const look0 = lookOf(persona);
    let picked = null, line = '';
    const raw = await askAI(buildPickPrompt({ charName: c.name, userName: persona?.name, category: cat, choices, stage, dates: rel.dates, userLook: [describeLook(look0), wornNames(look0)].filter(Boolean).join('；') }), '請挑吧。');
    if (raw) ({ choice: picked, line } = parsePick(raw, choices));
    if (!picked) { picked = fallbackPick(c.id, choices, dayKey()); line = ''; } // AI 沒挑出有效的：台詞也不用它的（會和挑的東西對不上）
    if (!line) line = pickLine(stage.id, c.name, picked.item.name);

    const owned = ownedOf(persona);
    owned[key] = [...owned[key], picked.index];
    await saveOwned(persona, owned);
    const look = { ...look0, [key]: picked.index };
    await saveLook(persona, look);
    const before = relOf(c.id);
    await saveRelation(c.id, { ...before, perk: { ...(before.perk || {}), gift: dayKey() } });
    saveInteractionMemory({
        characterId: c.id, sourceApp: 'dating', sourceType: 'interaction', sourceSubtype: 'dating',
        content: `${c.name}親自挑了${cat.name}「${picked.item.name}」送給${persona?.name || '對方'}。${line.replace(/\n/g, ' ').slice(0, 60)}`,
        metaContent: `挑了${cat.name}「${picked.item.name}」送給${persona?.name || '對方'}`, importance: 0.5
    }).catch(() => {});

    st.busy = false;
    hideWait(container);
    paintWardrobe(container);
    openSheet(container, `<div class="dt-center">
        <div class="dt-reveal">${spriteHtml(look, { scale: 3 })}</div>
        <h3 class="dt-sub">${itemMark(cat, picked.item)} ${esc(picked.item.name)}</h3>
        <p class="dt-muted">${esc(picked.item.desc)}</p>
        <div class="dt-bubble dt-reveal-say">${renderNarration(line)}</div>
        <p class="dt-muted">已經替你戴上了，也可以到「${cat.name}」換掉。</p></div>`, '收下了');
}

// 角色看到新打扮的反應（有 AI 問 AI，沒有就用備用）。每天第一次才記成記憶；衣服沒變就不反應
async function reactToOutfit(container, before, after) {
    const c = st.character;
    if (describeOutfit(before) === describeOutfit(after)) return null;
    st.busy = true;
    showWait(container, `${c.name}正在照鏡子…`);
    const stage = relationStage(relOf(c.id));
    let text = '';
    const raw = await askAI(buildReactPrompt({ charName: c.name, userName: st.persona?.name, outfitText: describeOutfit(after), stage, dates: relOf(c.id).dates }), '你覺得怎麼樣？');
    if (raw) ({ text } = parseReply(raw));
    if (!text) text = fallbackReaction(stage.id, c.name, after.topColor === favoriteColor(c.id)).text;
    const rel = relOf(c.id);
    if (rel.perk?.outfit !== dayKey()) {
        await saveRelation(c.id, { ...rel, perk: { ...(rel.perk || {}), outfit: dayKey() } });
        saveInteractionMemory({
            characterId: c.id, sourceApp: 'dating', sourceType: 'interaction', sourceSubtype: 'dating',
            content: `${st.persona?.name || '對方'}幫${c.name}挑了新的打扮：${describeOutfit(after)}。${c.name}說：${text.replace(/\n/g, ' ').slice(0, 60)}`,
            metaContent: `被幫忙挑了新的打扮：${describeOutfit(after)}`, importance: 0.4
        }).catch(() => {});
    }
    st.busy = false;
    hideWait(container);
    return { text };
}

// 把你挑的外貌穿在角色身上
async function wearOnChar(container) {
    if (st.busy) return;
    const c = st.character, before = partnerLook(c), draft = sanitizeLook(st.draft || before);
    if (JSON.stringify(before) === JSON.stringify(draft)) return;
    await saveRelation(c.id, { ...relOf(c.id), look: draft });
    const r = await reactToOutfit(container, before, draft);
    if (!r) { st.wLine = ''; createToast('外觀已更新'); return paintWardrobe(container); }
    st.wLine = r.text;
    paintWardrobe(container);
}

function headerHtml() {
    const c = st.character, r = relOf(c.id), stage = relationStage(r);
    const sv = souvenirOf(st.scene);
    const mission = !sv ? '' : `<div class="dt-mission">${(r.souvenirs || []).includes(st.scene.id)
        ? `已收藏 ${sv.icon} ${esc(sv.name)}`
        : `<span class="dt-pips">${Array.from({ length: MISSION_TARGET }, (_, i) => i < st.done.size ? '●' : '○').join('')}</span> 做 ${MISSION_TARGET} 件事帶走 ${sv.icon}${esc(sv.name)}`}</div>`;
    return `<div class="dt-head" data-slot="${esc(st.slot.id)}">
      <div class="dt-duo">${figHtml(mePortrait(), spriteHtml(lookOf(st.persona), { scale: 1 }), 'dt-fig-head')}${figHtml(partnerPortrait(c, st.mood), spriteHtml(partnerLook(c), { scale: 1, flip: true }), 'dt-fig-head')}</div>
      <div class="dt-head-info">
        <h3>${esc(c.name)}<span class="dt-chip">${stage.name}</span>${st.mood ? `<span class="dt-chip dt-chip-mood">${moodEmoji(st.mood)} ${esc(st.mood)}</span>` : ''}</h3>
        ${stageBar(r)}
        <small>第 ${r.dates + 1} 次約會</small>
      </div>
      <div class="dt-head-row">
        <div class="dt-badge"><i class="fas ${esc(st.scene.icon)}"></i> ${esc(st.scene.name)} · ${esc(st.slot.name)}</div>
        ${mission}
      </div>
    </div>`;
}

function messageHtml(m) {
    if (m.hidden) return '';
    if (m.role === 'narration') return `<div class="dt-narration${m.milestone ? ' dt-milestone' : ''}">${renderNarration(m.content)}</div>`;
    if (m.role === 'assistant') return `<div class="dt-msg dt-them">${avatarHtml(st.character, 'dt-avatar-sm')}<div class="dt-bubble">${renderNarration(m.content)}</div></div>`;
    return `<div class="dt-msg dt-me"><div class="dt-bubble${m.kind === 'action' ? ' dt-bubble-act' : ''}">${renderNarration(m.content)}</div></div>`;
}

function panelHtml() {
    const rel = relOf(st.character.id);
    return `<div class="dt-panel" id="dt-panel"${st.panel ? '' : ' hidden'}>
      <div class="dt-panel-title">這裡可以做的事</div>
      <div class="dt-chips">${st.scene.activities.map(a => `<button class="dt-act-btn${st.done.has(a.id) ? ' dt-done' : ''}" data-activity="${a.id}"><i class="fas ${esc(a.icon)}"></i> ${esc(a.name)}${st.done.has(a.id) ? ' ✓' : ''}</button>`).join('')}</div>
      ${playsFor(st.scene.id).length ? `<div class="dt-panel-title">這裡可以玩</div>
      <div class="dt-chips">${playsFor(st.scene.id).map(p => `<button class="dt-act-btn dt-play" data-play="${p.id}"><i class="fas ${p.icon}"></i> ${esc(p.label)}</button>`).join('')}</div>` : ''}
      <div class="dt-panel-title">互動</div>
      <div class="dt-chips">${INTERACTIONS.map(i => {
          const lock = checkUnlock(interactionUnlock(i), rel);
          return lock.ok
              ? `<button class="dt-act-btn" data-interaction="${i.id}"><i class="fas ${i.icon}"></i> ${i.name}</button>`
              : `<button class="dt-act-btn dt-locked" disabled title="${esc(lock.missing.join('、'))}"><i class="fas fa-lock"></i> ${i.name}</button>`;
      }).join('')}</div>
      <div class="dt-lock-hint">${(() => { const n = INTERACTIONS.find(i => !checkUnlock(interactionUnlock(i), rel).ok); return n ? `下一個互動「${esc(n.name)}」：${esc(checkUnlock(interactionUnlock(n), rel).missing.join('、'))}` : ''; })()}</div>
      <div class="dt-panel-title">其他</div>
      <div class="dt-chips">
        <button class="dt-act-btn" data-act="gift"><i class="fas fa-gift"></i> 送禮</button>
        <button class="dt-act-btn" data-act="event"><i class="fas fa-dice"></i> 小插曲</button>
        <button class="dt-act-btn dt-end" data-act="end"><i class="fas fa-door-open"></i> 結束約會</button>
      </div></div>`;
}

function viewDate() {
    const d3 = webglOk();
    return `<div class="dt-date${d3 ? ' dt-has3d' : ''}">
      ${d3 ? '<div class="dt-stage3d sx-keep" aria-hidden="true"></div>' : ''}
      ${headerHtml()}
      ${d3 ? '<div class="dt-view3d"></div>' : ''}
      <div class="dt-messages" id="dt-messages">${st.messages.map(messageHtml).join('')}</div>
      ${panelHtml()}
      <div class="dt-input-area">
        <button class="dt-plus" data-act="toggle-panel" aria-label="更多動作"><i class="fas fa-plus"></i></button>
        <input type="text" id="dt-input" placeholder="說點什麼…（也可以用（）描寫動作）" maxlength="500">
        <button class="dt-send" data-act="send" aria-label="送出"><i class="fas fa-paper-plane"></i></button>
      </div></div>`;
}

function viewSummary() {
    const s = st.summary;
    return `<div class="dt-wrap dt-center">
      <div class="dt-summary-icon"><i class="fas ${esc(s.icon)}"></i></div>
      <h2>${esc(s.sceneName)}的約會結束了</h2>
      <p class="dt-muted">${esc(s.slotName)} · ${s.turns} 輪對話</p>
      <div class="dt-memory dt-memory-big"><p>${esc(s.summary)}</p></div>
      <div class="dt-delta">${s.counted ? `這是你們的第 <b>${s.no}</b> 次約會` : `這次聊得比較短（至少 ${MIN_DATE_TURNS} 輪才算一次約會），沒有算進約會次數`}</div>
      ${s.stageUp ? `<div class="dt-stage-up">💞 你們的關係進展到了「${esc(s.stageUp)}」</div>` : ''}
      ${s.souvenir ? `<div class="dt-stage-up">🎁 新的紀念品：${s.souvenir.icon} ${esc(s.souvenir.name)}</div>` : ''}
      <button class="dt-primary" data-act="to-hub"><i class="fas fa-heart"></i> 回到 ${esc(st.character.name)}</button>
    </div>`;
}

// ───── 事件 ─────
// 編輯一套立繪的網址：填錯就帶著剛才填的再開一次，並說明原因。存了回傳 true，取消回傳 false
async function editPortraitSet(id, title, which) {
    let values = setOf(portraits[id], which), hint = `貼上圖片網址。只存網址、不存圖片；PNG 或 WebP 可以是透明背景。圖片載不進來時，會改顯示像素小人。Discord 的圖片網址會過期，建議放在圖床。表情沒填的會用這一套的預設圖。`;
    for (;;) {
        const form = await askForm({ title, fields: portraitFields(values), hint, submitLabel: '儲存' });
        if (!form) return false;
        const { entry, bad } = parsePortraitForm(form);
        if (!bad.length) {
            await savePortrait(id, putSet(portraits[id], which, entry));
            createToast(Object.keys(entry).length ? '立繪已儲存' : '已清除這一套');
            return true;
        }
        values = form;
        hint = `「${bad.join('、')}」不是網址（要以 http:// 或 https:// 開頭），改一下再儲存。`;
    }
}

// 外貌敘述：約會時角色讀的就是這一句。ai = true 時先請 AI 看預設立繪寫一句（按了才花 token），再讓使用者確認或修改；看不到圖就直接讓使用者自己寫
async function editPortraitDesc(id, name, ai) {
    let text = portraitDesc(portraits[id]);
    if (ai) {
        const src = describeUrl(portraits[id]);
        if (!src) { createToast('先設定一張立繪，AI 才有圖可以看', 'error'); return false; }
        try { createToast('AI 看圖中…'); text = await describeImage(src); } catch (e) { createToast(e?.message || '沒有成功，自己寫一句也可以', 'error'); }
    }
    const form = await askForm({
        title: `${name} 的外貌敘述`,
        fields: [{ key: 'desc', label: '外貌敘述（60 字內）', value: text, placeholder: '例：銀色短髮、紅色眼睛、穿水手服的女生' }],
        hint: '約會時，角色會讀這一句，才知道你設的立繪長什麼樣子（AI 只看得懂文字）。清空就是不要。',
        submitLabel: '儲存'
    });
    if (!form) return false;
    await savePortrait(id, putDesc(portraits[id], form.desc));
    createToast(portraitDesc(portraits[id]) ? '外貌敘述已儲存' : '已清除外貌敘述');
    return true;
}

const descOptions = entry => [
    { value: 'desc', label: portraitDesc(entry) ? `外貌敘述・${portraitDesc(entry)}` : '外貌敘述（讓角色知道這張圖長什麼樣）' },
    { value: 'ai', label: '請 AI 看預設立繪，幫我寫外貌敘述' }
];

// 先選要改哪一套（預設，或某種上衣各一套），改完回到選單；關掉選單就回到畫面
async function openPortraitSheet(go, id, name) {
    let changed = false;
    for (;;) {
        const pick = await askForm({
            title: `${name} 的立繪`,
            fields: [{ key: 'which', label: '要編輯哪一套', type: 'select', options: [...portraitSets(portraits[id]), ...descOptions(portraits[id])] }],
            hint: '預設那套是沒有對應衣服時用的。也可以替某種上衣（制服、浴衣…）另外加一套：像素小人在衣櫥穿上那種上衣，立繪就換成那一套。',
            submitLabel: '編輯這一套'
        });
        if (!pick) break;
        if (pick.which === 'desc' || pick.which === 'ai') { if (await editPortraitDesc(id, name, pick.which === 'ai')) changed = true; continue; }
        const label = pick.which === 'base' ? '預設' : `穿「${TOPS[pick.which]}」時`;
        if (await editPortraitSet(id, `${name} 的立繪・${label}`, pick.which)) changed = true;
    }
    if (changed) go(st.view);
}

function bind(container, characters, go) {
    const on = (sel, fn) => container.querySelectorAll(sel).forEach(el => { el.onclick = e => fn(el, e); });

    const pick = async c => {
        st.character = c;
        await refreshRelationHint(c.id);
        st.persona = await resolvePersona(c, relOf(c.id));
    };
    on('[data-char]', async el => {
        const c = characters.find(x => x.id === el.dataset.char) || await CharactersDB.getById(el.dataset.char);
        if (!c) return;
        await pick(c);
        go('hub');
    });
    on('[data-home-pick]', el => { sfx('pop'); st.homeId = el.dataset.homePick; go('select'); });
    on('[data-home]', async el => {
        const what = el.dataset.home;
        if (what === 'sound') {
            // 只換按鈕上的圖示和字：整頁重畫的話，3D 背景會閃一下
            setSound(!soundOn()); sfx('tap');
            const on = soundOn(), icon = el.querySelector('i');
            el.setAttribute('aria-pressed', on);
            icon.className = `fas ${on ? 'fa-volume-up' : 'fa-volume-mute'}`;
            icon.nextSibling.textContent = ` ${on ? '聲音：開' : '聲音：關'}`;
            return;
        }
        sfx(what === 'back' ? 'back' : 'open');
        if (what === 'back') return Router.back();
        if (what === 'imports') {
            openSheet(container, `<h3 class="dt-sub">從聊天室匯入</h3><p class="dt-muted">一次帶入角色、聊天室使用的使用者身分，以及最近的聊天內容（約會時角色會記得）</p><div class="dt-list">${importCards()}</div>`);
            return bind(container, characters, go);
        }
        await pick(homeChar(characters));
        st.from = 'select';
        if (what === 'wardrobe') { st.tab = 'char'; st.draft = partnerLook(st.character); st.wLine = ''; }
        go(what);
    });
    // 從聊天室匯入：角色、那個聊天室用的使用者身分、最近的對話，一次帶入
    on('[data-chat]', async el => {
        const item = (ui.imports || []).find(i => i.chat.id === el.dataset.chat);
        if (!item) return;
        const c = item.char;
        el.closest('.dt-overlay')?.remove();
        await saveRelation(c.id, { ...relOf(c.id), personaId: item.chat.bound_user_id || '', historyChatId: item.chat.id });
        st.character = c;
        await refreshRelationHint(c.id);
        st.persona = await resolvePersona(c, relOf(c.id));
        createToast(`已匯入「${c.name}」${st.persona ? `與「${st.persona.name}」` : ''}的聊天室`);
        go('hub');
    });
    on('[data-act="relation"]', () => openRelationSheet(container, go));
    on('[data-act="to-map"]', () => go('map'));
    on('[data-act="look"]', () => openLookEditor(container, go));
    on('[data-act="portrait"]', () => openPortraitSheet(go, st.character.id, st.character.name));
    on('[data-act="portrait-me"]', () => openPortraitSheet(go, meKey(), st.persona?.name || '你'));
    on('[data-act="import"]', () => openImportSheet(container, go));
    on('[data-act="wardrobe"]', () => { st.tab = 'char'; st.draft = partnerLook(st.character); st.wLine = ''; go('wardrobe'); });
    on('[data-tab]', el => { st.tab = el.dataset.tab; st.wLine = ''; go('wardrobe'); });
    const wbody = container.querySelector('.dt-wbody');
    if (wbody) wbody.onclick = e => wardrobeClick(container, e);
    on('[data-act="to-scenes"]', () => go('scenes'));
    on('[data-act="to-hub"]', () => go('hub'));

    on('[data-scene]', async el => {
        if (el.dataset.scene === 'custom') return askCustomScene(container, scene => startDate(container, go, scene));
        const scene = sceneById(el.dataset.scene);
        if (!scene) return;
        const lock = checkUnlock(scene.unlock, relOf(st.character.id));
        if (!lock.ok) return createToast(`還不能去這裡：${lock.missing.join('、')}`, 'info');
        await startDate(container, go, scene);
    });

    on('[data-act="toggle-panel"]', () => {
        st.panel = !st.panel;
        const p = container.querySelector('#dt-panel');
        if (p) p.hidden = !st.panel;
    });
    on('[data-activity]', async el => {
        const a = st.scene.activities.find(x => x.id === el.dataset.activity);
        if (a) await act(container, { display: `（${a.text}）`, api: `（${a.text}）`, activity: a.id });
    });
    on('[data-interaction]', async el => {
        const i = INTERACTIONS.find(x => x.id === el.dataset.interaction);
        if (i) await act(container, { display: `（${i.text}）`, api: `（${i.text}）` });
    });
    on('[data-play]', el => openPlay(el.dataset.play, sceneCtx(container, el.dataset.play)));
    on('[data-act="gift"]', () => openGifts(container));
    on('[data-act="event"]', async () => {
        const ev = st.scene.events[Math.floor(Math.random() * st.scene.events.length)];
        await act(container, { narration: ev, api: `（旁白：${ev}）` });
    });
    on('[data-act="end"]', async () => {
        if (st.busy) return;
        if (st.turns === 0 || await askConfirm('要結束這場約會嗎？\n會替你們整理一份回憶，並記錄約會次數。', { title: '結束約會', confirmLabel: '結束' })) await endDate(container, go);
    });

    const input = container.querySelector('#dt-input');
    const send = async () => {
        const text = input.value.trim();
        if (!text || st.busy) return;
        input.value = '';
        learnDislikesFromText(text, 'dating');
        await act(container, { display: text, api: text, kind: 'talk' });
    };
    on('[data-act="send"]', send);
    if (input) input.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) send(); };
}

// 關係設定：自動（依約會次數）或直接指定目前的關係，並補充一段說明給角色參考
function openRelationSheet(container, go) {
    const c = st.character, r = relOf(c.id);
    const current = r.autoChat === false || r.stageFloor ? (r.stageFloor || relationStage(r).id) : 'auto';
    const sheet = openSheet(container, `
      <h3 class="dt-sub">和${esc(c.name)}的關係</h3>
      <p class="dt-muted">選「自動」會依約會次數判斷（約會越多越熟悉），也會讀世界書與角色設定裡寫的關係（例如「已婚」）。如果判斷得不對，或你們已經是別的關係，可以直接指定，例如交往中或已婚；指定後會解鎖該階段的場景與互動，並且不再採用世界書的判斷。</p>
      <select id="dt-rel-stage">
        <option value="auto"${current === 'auto' ? ' selected' : ''}>自動（依約會次數）</option>
        ${STAGES.filter(s => s.id !== 'stranger').map(s => `<option value="${s.id}"${current === s.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}
      </select>
      <textarea id="dt-rel-note" rows="3" maxlength="300" placeholder="補充說明（選填），例如：從小一起長大的青梅竹馬，已經同居兩年">${esc(r.note || '')}</textarea>
      <button class="dt-primary" id="dt-rel-save">儲存</button>`);
    sheet.querySelector('#dt-rel-save').onclick = async () => {
        const stageId = sheet.querySelector('#dt-rel-stage').value;
        const note = sheet.querySelector('#dt-rel-note').value;
        if (stageId === 'auto') await refreshRelationHint(c.id);
        await saveRelation(c.id, setRelationship(relOf(c.id), { stageId, note }));
        sheet.closest('.dt-overlay').remove();
        createToast('關係設定已儲存');
        go('hub');
    };
}

function askCustomScene(container, onPick) {
    const sheet = openSheet(container, `
      <h3 class="dt-sub">自訂約會地點</h3>
      <input type="text" id="dt-cs-name" placeholder="地點名稱，例如：小時候的操場" maxlength="20">
      <textarea id="dt-cs-desc" placeholder="描述這個地方的樣子與氣氛（選填）" maxlength="200" rows="3"></textarea>
      <button class="dt-primary" id="dt-cs-go">出發</button>`);
    sheet.querySelector('#dt-cs-go').onclick = () => {
        const scene = customScene(sheet.querySelector('#dt-cs-name').value, sheet.querySelector('#dt-cs-desc').value);
        sheet.closest('.dt-overlay').remove();
        onPick(scene);
    };
}

function openSheet(container, html, closeLabel = '取消') {
    container.querySelector('.dt-overlay')?.remove();
    const overlay = createElement('div', 'dt-overlay');
    overlay.innerHTML = `<div class="dt-sheet">${html}<button class="dt-sheet-close" aria-label="關閉">${closeLabel}</button></div>`;
    overlay.onclick = e => { if (e.target === overlay) overlay.remove(); };
    overlay.querySelector('.dt-sheet-close').onclick = () => overlay.remove();
    container.appendChild(overlay);
    return overlay.querySelector('.dt-sheet');
}

async function openGifts(container) {
    if (st.busy) return;
    const counts = await getInventoryCounts();
    const owned = GIFTS.filter(g => counts[g.id] > 0);
    const sheet = openSheet(container, owned.length
        ? `<h3 class="dt-sub">送一份禮物</h3><div class="dt-chips">${owned.map(g => `<button class="dt-act-btn dt-gift" data-gift="${g.id}">${g.icon} ${esc(g.name)} ×${counts[g.id]}</button>`).join('')}</div>`
        : `<h3 class="dt-sub">送一份禮物</h3><p class="dt-muted">背包裡還沒有禮物。到「禮物商店」買一份再來吧。</p>`);
    sheet.querySelectorAll('[data-gift]').forEach(b => {
        b.onclick = async () => {
            const g = GIFTS.find(x => x.id === b.dataset.gift);
            sheet.closest('.dt-overlay').remove();
            if (!g || !(await consumeGift(g.id))) return createToast('這份禮物已經沒有了', 'error');
            recordGiftGiven({ characterId: st.character.id, charName: st.character.name, gift: g });
            await act(container, { display: `（把${g.icon}${g.name}遞給對方）`, api: `（把${g.name}送給對方）`, kind: 'action', gift: g });
        };
    });
}

// ───── 開始／進行／結束 ─────
async function startDate(container, go, scene) {
    const c = st.character;
    if (scene.cost > 0) {
        // 共同基金夠付的話，先問要不要用基金付（選「從錢包付」就走原本的扣款）
        const { getFund, spendFromFund } = await import('../../core/fund-store.js');
        const fund = await getFund(c.id).catch(() => null);
        const byFund = fund && fund.balance >= scene.cost
            && await askConfirm(`你們的共同基金有 ${formatMoney(fund.balance)}，約會預計花 ${formatMoney(scene.cost)}。\n要用共同基金付嗎？`, { title: '付款方式', confirmLabel: '用共同基金', cancelLabel: '從錢包付' });
        if (!byFund && !(await askConfirm(`在${scene.name}約會預計花費 ${formatMoney(scene.cost)}（從錢包扣款）。\n要出發嗎？`, { title: '出發', confirmLabel: '出發' }))) return;
        try {
            if (byFund) await spendFromFund(c.id, scene.cost, `約會：${scene.name}`);
            else await charge(scene.cost, `約會：${scene.name}`, { category: 'dating' });
        } catch (e) { return createToast(e?.message || '扣款失敗', 'error'); }
    }
    const rel = relOf(c.id);
    const user = await resolvePersona(c, rel);
    st = { ...freshState(), view: 'date', character: c, persona: user, digest: await loadDigest(rel, c, user), appearance: await appearanceText(user), charWorn: await wornAppearance({ get: k => SettingsDB.get(k) }, 'char:' + c.id), homeFacts: ['home', 'newhome'].includes(scene.id) ? await homeFactsFor({ get: k => SettingsDB.get(k) }, c.id, c.name) : '', dayFacts: c.work?.enabled ? await import('../../core/char-schedule-live.js').then(m => m.dayPromptFor(c)).catch(() => '') : '', userName: user?.name || '', scene, slot: timeSlot(), startedAt: Date.now() };
    go('date');
    // 開場：旁白讓角色先反應（這則不顯示）
    st.messages.push({ role: 'user', hidden: true, api: `（旁白：你們約好在${st.slot.name}的${scene.name}見面。見面的瞬間開始。）` });
    await reply(container, { opening: true });
}

// 你今天的樣子（外貌、打扮、戴著的美甲）寫成文字，約會時給角色看
async function appearanceText(persona) {
    const parts = [describeLook(lookOf(persona))];
    try {
        const nails = wornNailsText(await loadSalon({ get: k => SettingsDB.get(k) }, persona?.id || 'me'));
        if (nails) parts.push('美甲：' + nails);
        const worn = await wornAppearance({ get: k => SettingsDB.get(k) }, persona?.id || 'me');
        if (worn) parts.push(worn);
    } catch { /* 沒有美甲、妝容、飾品的資料就算了 */ }
    return parts.join('；');
}

// 場景玩法（菜單、節目單、超市、做飯、美甲店、百貨公司）要用的工具；scene-ui.js 不直接碰別的資料
function sceneCtx(container, playId = '') {
    const c = st.character;
    return {
        c, userName: st.persona?.name || '', scene: st.scene, slotId: st.slot.id,
        day: () => dayKey(), style: () => pickStyle(c.personality || ''), stage: () => relationStage(relOf(c.id)), dates: () => relOf(c.id).dates,
        db: { get: k => SettingsDB.get(k), set: (k, v) => SettingsDB.set(k, v) },
        openSheet: (html, closeLabel) => openSheet(container, html, closeLabel),
        closeSheet: () => container.querySelector('.dt-overlay')?.remove(),
        toast: createToast, askAI,
        charge: async (amount, label) => { try { await charge(amount, label, { category: 'dating' }); return true; } catch (e) { createToast(e?.message || '付款失敗', 'error'); return false; } },
        act: opts => act(container, { activity: playId ? 'play:' + playId : null, ...opts }),
        openDesign: tab => openDesignSheet(container, tab)
    };
}

// 美甲店、百貨公司：在約會裡直接開設計器，做好之後告訴角色現在的樣子
const DESIGN_DONE = { nails: '做好了新的美甲，把手伸給對方看', outfit: '換上新衣服，轉了一圈', jewelry: '戴上新的飾品', makeup: '補好了妝' };
async function openDesignSheet(container, tab) {
    const spec = SPECS[tab], ctx = studioCtx(container, { salon: true });
    const sheet = openSheet(container, '<div class="sc-design">載入中…</div><button class="dt-primary" data-designdone>完成，繼續約會</button>', '先不要');
    await (spec ? designerInit(spec, ctx) : nailsInit(ctx));
    const host = sheet.querySelector('.sc-design');
    if (!host?.isConnected) return;
    host.innerHTML = spec ? designerHtml() : nailsHtml();
    if (spec) designerMount(spec, host.querySelector('.nl'), ctx); else nailsMount(host.querySelector('.nl'), ctx);
    sheet.querySelector('[data-designdone]').onclick = async () => {
        const text = await appearanceText(st.persona);
        sheet.closest('.dt-overlay')?.remove();
        await act(container, { display: `（${DESIGN_DONE[tab]}）`, api: `（${DESIGN_DONE[tab]}。現在的樣子：${text}）`, kind: 'action', activity: 'play:' + tab });
    };
}

async function act(container, { display, narration, api, kind = 'action', gift = null, activity = null, fallback = '' }) {
    if (st.busy) return;
    if (activity) st.done.add(activity);
    if (narration) st.messages.push({ role: 'narration', content: narration, api });
    else st.messages.push({ role: 'user', content: display, api, kind });
    st.turns++;
    st.nextFallback = fallback; // 沒有 AI 時用這句當角色的回應
    refreshMessages(container);
    await reply(container, { gift });
}

function refreshMessages(container) {
    const msgs = container.querySelector('#dt-messages');
    if (!msgs) return;
    msgs.innerHTML = st.messages.map(messageHtml).join('');
    msgs.scrollTop = msgs.scrollHeight;
}

function setBusy(container, busy) {
    st.busy = busy;
    container.querySelectorAll('.dt-input-area button, .dt-input-area input, .dt-panel button').forEach(el => { el.disabled = busy || (el.classList.contains('dt-locked')); });
    const msgs = container.querySelector('#dt-messages');
    if (!msgs) return;
    msgs.querySelector('.dt-typing')?.remove();
    if (busy) {
        const t = document.createElement('div');
        t.className = 'dt-msg dt-them dt-typing';
        t.innerHTML = `${avatarHtml(st.character, 'dt-avatar-sm')}<div class="dt-bubble"><span class="dt-dot"></span><span class="dt-dot"></span><span class="dt-dot"></span></div>`;
        msgs.appendChild(t);
        msgs.scrollTop = msgs.scrollHeight;
    }
}

// 給模型的訊息：旁白與動作都以使用者的話送出（模型只有 user／assistant 兩種角色要處理）；local 是只給畫面看的系統提示，不送出
function apiHistory() {
    return st.messages.filter(m => !m.local).slice(-HISTORY_TURNS).map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.api || m.content }));
}

async function reply(container, { gift = null, opening = false }) {
    const c = st.character;
    setBusy(container, true);
    let text = '', mood = null;
    try {
        const settings = await SettingsDB.getAll();
        if (!settings.api_url || !settings.api_key) throw new Error('NO_API');
        const last = st.messages[st.messages.length - 1];
        const recentText = st.messages.filter(m => !m.local).slice(-4).map(m => m.api || m.content).join('\n');
        const ctx = await buildAppContext({ characterId: c.id, userId: st.persona?.id, userMessage: (last.content || last.api || '').replace(/[（）]/g, ''), keywordText: [recentText, st.scene.name, st.scene.desc, relOf(c.id).note].join('\n') });
        const system = [ctx.systemPrompt, buildDatePrompt({ charName: c.name, userName: st.userName, scene: st.scene, slot: st.slot, dates: relOf(c.id).dates, milestone: milestoneOf(relOf(c.id)), stage: relationStage(relOf(c.id)), note: relOf(c.id).note, worldFacts: formatWorldFacts(ctx.worldInfo), cardFacts: [c.personality && `性格：${String(c.personality).slice(0, 600)}`, c.scenario && `背景：${String(c.scenario).slice(0, 600)}`].filter(Boolean).join('\n'), chatHistory: st.digest, appearance: [st.appearance, portraitDesc(portraits[meKey()]) && `長相：${portraitDesc(portraits[meKey()])}`].filter(Boolean).join('；'), charLook: portraitDesc(portraits[c.id]), homeFacts: st.homeFacts, dayFacts: st.dayFacts, wearing: wornNames(lookOf(st.persona)), charOutfit: st.charWorn || (relOf(c.id).look ? describeOutfit(partnerLook(c)) : ''), mood: st.mood, turns: opening ? 0 : st.turns, gift })].filter(Boolean).join('\n\n');
        const raw = await APIClient.complete([{ role: 'system', content: system }, ...apiHistory()], { temperature: 0.9, maxTokens: 800 });
        ({ text, mood } = parseReply(raw));
    } catch (e) {
        if (e?.message !== 'NO_API') createToast('取得回應失敗：' + (e?.message || e), 'error');
        else if (!st.notedApi) { st.notedApi = true; createToast('還沒設定 AI，先用預設的回應（到設定 → API 設定）', 'info'); }
        text = takeFallback(opening);
    }
    if (!text) text = takeFallback(opening);
    const said = { role: 'assistant', content: text };
    st.messages.push(said);
    if (mood) st.mood = mood;

    if (!opening) {
        const claim = claimSouvenir(relOf(c.id), st.scene, st.done.size);
        if (claim.souvenir) {
            await saveRelation(c.id, claim.relation);
            st.gotSouvenir = claim.souvenir;
            st.messages.push({ role: 'narration', local: true, milestone: true, content: `🎁 帶走了紀念品：${claim.souvenir.icon} ${claim.souvenir.name}` });
        }
    }

    setBusy(container, false);
    const el = container.querySelector('.dt-date');
    if (el && st.view === 'date') {
        el.querySelector('.dt-head').outerHTML = headerHtml();
        el.querySelector('#dt-panel').outerHTML = panelHtml();
        if (el.querySelector('#dt-panel')) el.querySelector('#dt-panel').hidden = !st.panel;
        refreshMessages(container);
        rebindPanel(container);
    }
}

// 面板內容重畫後，按鈕要重新綁事件
function rebindPanel(container) {
    bind(container, ui.characters, ui.go);
}

function takeFallback(opening) {
    const f = st.nextFallback;
    st.nextFallback = '';
    return f || fallbackLine(opening);
}

function fallbackLine(opening) {
    const c = st.character, stage = relationStage(relOf(c.id));
    if (opening) return `（${c.name}早一步到了，看見你便微微揚起嘴角）「來了啊。${st.scene.name}的氣氛還不錯，我們慢慢逛吧。」`;
    const pool = {
        stranger: [`（${c.name}禮貌地點點頭）「嗯，我明白你的意思。」`, `（${c.name}看向周圍，輕輕笑了笑）「這裡的感覺不錯呢。」`],
        friend: [`（${c.name}笑著看你）「哈哈，你這個人真有趣。」`, `（${c.name}放鬆地靠近了一點）「跟你在一起很自在。」`],
        close: [`（${c.name}別開視線，耳根有些泛紅）「……你這樣說，我會不好意思的。」`, `（${c.name}偷偷看了你一眼）「我也很喜歡今天。」`],
        lover: [`（${c.name}自然地靠近你）「有你在身邊，我就很安心。」`, `（${c.name}握緊了你的手）「今天真的很幸福。」`]
    }[stage.id] || ['（對方笑了笑）「嗯。」'];
    return pool[Math.floor(Math.random() * pool.length)];
}

async function endDate(container, go, { offline = false } = {}) {
    const c = st.character, scene = st.scene, slot = st.slot, turns = st.turns;
    if (!c || !scene) { if (go) go('hub'); return; }
    const rel0 = relOf(c.id);
    const counted = turns >= MIN_DATE_TURNS, no = counted ? (rel0.dates || 0) + 1 : 0;
    const stageAfter = relationStage({ ...rel0, dates: no });
    const stageUp = counted && stageAfter.id !== relationStage(rel0).id ? stageAfter.name : '';
    let summary = localSummary({ scene, slot, turns });

    if (turns > 0 && !offline) {
        const wait = container?.querySelector('.dt-date');
        if (wait) wait.insertAdjacentHTML('beforeend', '<div class="dt-overlay dt-wait"><div class="dt-sheet dt-center">正在整理這次約會的回憶…</div></div>');
        st.busy = true;
        try {
            const settings = await SettingsDB.getAll();
            if (settings.api_url && settings.api_key) {
                const transcript = st.messages.filter(m => !m.hidden).slice(-24).map(m => `${m.role === 'assistant' ? c.name : '對方'}：${(m.api || m.content).slice(0, 200)}`).join('\n');
                const out = await APIClient.complete([
                    { role: 'system', content: `你是「${c.name}」。請以第一人稱，用 2 到 3 句話寫下今天和${st.userName || '對方'}在${scene.name}（${slot.name}）約會的回憶：要有具體發生的事與你當下的感受，語氣符合你的個性。只輸出回憶本身。` },
                    { role: 'user', content: transcript }
                ], { temperature: 0.7, maxTokens: 300 });
                if (out.trim()) summary = out.trim();
            }
        } catch (_) { /* 摘要失敗就用本地的 */ }
        st.busy = false;
    }

    if (turns > 0) {
        const entry = { id: 'd' + Date.now(), sceneId: scene.id, sceneName: scene.name, icon: scene.icon, startedAt: st.startedAt, endedAt: Date.now(), turns, no, summary };
        await saveRelation(c.id, finishDate(relOf(c.id), entry));
        // 一場約會只記一則記憶（不是每句話都記）；關係進展時更重要
        await saveInteractionMemory({
            characterId: c.id, sourceApp: 'dating', sourceType: 'interaction', sourceSubtype: 'dating',
            content: `和${st.userName || '對方'}在${scene.name}約會（${slot.name}）。${summary}${counted ? `（第 ${no} 次約會${stageUp ? `，關係進展到「${stageUp}」` : ''}）` : ''}`,
            metaContent: `在${scene.name}約會：${summary.slice(0, 40)}`,
            importance: stageUp ? 0.65 : 0.5
        }).catch(() => {});
    }

    const summaryData = { sceneName: scene.name, icon: scene.icon, slotName: slot.name, turns, summary, counted, no, stageUp, souvenir: st.gotSouvenir };
    const character = c;
    st = { ...freshState(), view: 'summary', character, persona: st.persona, summary: summaryData };
    if (go) go(turns > 0 ? 'summary' : 'hub');
}

export default {
    id: 'dating',
    name: '約會',
    icon: 'heart_plus',
    routes: [{ path: '/dating', render: renderDating }],
    navItem: { label: '約會', icon: 'heart_plus', path: '/dating', showInNav: true, order: 110 },
    stylesPath: 'js/apps/dating/style.css'
};
