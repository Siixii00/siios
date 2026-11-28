// 通用設計器的介面：妝容、金工飾品、衣服共用（規格在 design-specs.js）。每個設計器自己管狀態，畫在衣櫥畫面的分頁裡。
// ctx 是 index.js 給的工具（和 studio.js 的美甲一樣），這個檔案不直接碰別的 App 的資料。
// 衣服可以替「自己」或「角色」設計：ctx.personaKey 不同（角色的是 'char:角色 id'），收藏與畫面狀態各自獨立。
import {
    SPECS, optionsOf, isVisible, sanitizeValues, sanitizeDesignOf, defaultDesignOf, sanitizeLib, slotOf, wornText, MAX_LIB,
    fallbackCharDesign, buildDesignPrompt, parseDesign, fallbackDesignOpinion, buildDesignOpinionPrompt, outfitToLook
} from './design-specs.js';
import { parseOpinion, newDesignId } from './nails.js';
import { drawFacePreview, drawJewelry } from './design-draw.js';
import { createStage } from './three-stage.js';
import { buildHead, buildJewelry, buildMannequin } from './three-models.js';
import { renderNarration, esc } from './dating-data.js';
import { SKINS, HAIR_COLORS, EYE_COLORS, spriteHtml } from './pixel.js';

const KEY = 'dating_designs'; // { [設計器]: { [使用者 id、'me' 或 'char:角色 id']: { designs, worn, init } } }
const DS = {}; // 每個設計器、每個人的畫面狀態
const skey = (spec, ctx) => `${spec.key}:${ctx.personaKey}`;
const season = () => { const m = new Date().getMonth() + 1; return `${m >= 3 && m <= 5 ? '春天' : m >= 6 && m <= 8 ? '夏天' : m >= 9 && m <= 11 ? '秋天' : '冬天'}（${m} 月）`; };

export async function designerInit(spec, ctx) {
    const all = (await ctx.db.get(KEY)) || {};
    const S = (DS[skey(spec, ctx)] ||= { view: 'flat', say: null, stage: null, busy: false, draft: null });
    S.all = all; S.lib = sanitizeLib(spec, all[spec.key]?.[ctx.personaKey]);
    // 衣櫃一開始只有兩件（日常服、外出服），其他的靠自己設計
    if (spec.key === 'outfit' && !S.lib.init) {
        S.lib.designs.push(...ctx.initial(spec)); S.lib.worn.all = 'init-daily'; S.lib.init = true;
        await saveLib(spec, ctx);
    }
    // 草稿要是複製一份：直接指向收藏裡的那一筆的話，邊改就把收藏裡的原件也改掉了
    if (!S.draft) { const worn = S.lib.designs.find(d => d.id === Object.values(S.lib.worn)[0]); S.draft = worn ? sanitizeDesignOf(spec, worn) : defaultDesignOf(spec); }
}
const saveLib = (spec, ctx) => { const S = DS[skey(spec, ctx)]; (S.all[spec.key] ||= {})[ctx.personaKey] = S.lib; return ctx.db.set(KEY, S.all); };

// 讀出某個人身上戴著的東西（妝容、飾品、衣服），約會時給角色看
export async function wornAppearance(db, personaKey) {
    const all = (await db.get(KEY)) || {};
    return Object.values(SPECS).map(spec => wornText(spec, sanitizeLib(spec, all[spec.key]?.[personaKey]))).filter(Boolean).join('；');
}

export const designerHtml = () => `<div class="nl">
  <div class="nl-prev">
    <div class="nl-viewtabs"><button class="dt-act-btn" data-dview="flat">平面圖</button><button class="dt-act-btn" data-dview="3d">3D</button></div>
    <div class="nl-box"></div>
  </div>
  <div class="nl-ctl"></div>
</div>`;

const chip = (attr, i, label, on) => `<button class="dt-act-btn${on ? ' dt-pick' : ''}" data-${attr}="${i}">${esc(label)}</button>`;

function controls(spec, ctx) {
    const S = DS[skey(spec, ctx)], d = S.draft, c = ctx.c, rel = ctx.rel(), today = ctx.dayKey();
    const slot = slotOf(spec, d.v), worn = S.lib.worn[slot] && S.lib.worn[slot] === d.id;
    let group = '';
    const rows = spec.fields.filter(f => isVisible(f, d.v)).map(f => {
        const head = f.group && f.group !== group ? `<h4 class="nl-h">${esc(f.group)}</h4>` : '';
        group = f.group || group;
        if (f.kind === 'choice') return `${head}<div class="nl-row"><span>${f.label}</span><div class="dt-look-opts">${optionsOf(f, d.v).map((n, i) => chip('dopt', `${f.key}:${i}`, n, d.v[f.key] === i)).join('')}</div></div>`;
        if (f.kind === 'color') return `${head}<div class="nl-row"><span>${f.label}</span><div class="nl-sws">${f.palette.map(p => `<button class="dt-sw${d.v[f.key] === p.hex ? ' on' : ''}" data-dcolor="${f.key}:${p.hex}" style="background:${p.hex}" aria-label="${esc(p.name)}" title="${esc(p.name)}"></button>`).join('')}${f.noCustom ? '' : `<input type="color" class="nl-pick" data-dcustom="${f.key}" value="${d.v[f.key]}" aria-label="自訂顏色">`}</div></div>`;
        return `${head}<div class="nl-row"><span>${f.label}</span><input type="text" class="nl-name" data-dtext="${f.key}" maxlength="${f.max || 8}" placeholder="${esc(f.placeholder || '')}" value="${esc(d.v[f.key])}"></div>`;
    }).join('');
    const lib = S.lib.designs, isWorn = id => Object.values(S.lib.worn).includes(id);
    const verb = spec.key === 'makeup' ? '化上這個妝' : spec.key === 'outfit' ? (ctx.wearer === 'char' ? `讓${c.name}穿上` : '穿上') : '戴上';
    const forChar = ctx.wearer === 'char'; // 替角色設計衣服：不用請角色設計自己的衣服，穿上之後角色會有反應
    return `${rows}
    <div class="nl-save">
      <input type="text" class="nl-name" data-dname maxlength="20" placeholder="設計名稱" value="${esc(d.name)}">
      <div class="nl-actions">
        <button class="dt-act-btn" data-dsave><i class="fas fa-bookmark"></i> 存進收藏</button>
        <button class="dt-act-btn" data-dwear><i class="fas fa-${spec.key === 'makeup' ? 'magic' : spec.key === 'outfit' ? 'tshirt' : 'ring'}"></i> ${verb}</button>
        ${worn ? '<button class="dt-act-btn" data-dunwear><i class="fas fa-eraser"></i> 取下標記</button>' : ''}
      </div>
      <p class="dt-muted">${esc(spec.describe(d.v))}</p>
      ${spec.key === 'outfit' ? '<p class="dt-muted">這段文字會一起存下來，模型看不到圖，但看得到每一個細節。</p>' : ''}
    </div>
    <div class="nl-char">
      ${forChar ? `<h4 class="nl-h">${esc(c.name)}的反應</h4><p class="dt-muted">讓${esc(c.name)}穿上新衣服，${esc(c.name)}會有反應；每天第一次才會影響好感度。</p>` : `<h4 class="nl-h">請${esc(c.name)}幫忙</h4>
      <div class="nl-actions">
        <button class="dt-act-btn dt-ask" data-dchar${rel.perk?.[spec.key + 'Char'] === today ? ' disabled' : ''}><i class="fas fa-heart"></i> 請${esc(c.name)}替我設計</button>
        <button class="dt-act-btn dt-ask" data-dask${rel.perk?.[spec.key + 'Opinion'] === today ? ' disabled' : ''}><i class="fas fa-comment-dots"></i> 問問${esc(c.name)}的意見</button>
      </div>
      <p class="dt-muted">${esc(c.name)}會依照自己的個性、你們的關係和你現在的樣子來挑。每天各一次。</p>`}
      ${S.say ? `<div class="dt-bubble nl-say">${renderNarration(S.say.line || S.say.note || '')}${S.say.note && S.say.line ? `<div class="dt-muted nl-note">${esc(S.say.note)}</div>` : ''}${S.say.score ? `<div class="nl-score">${'★'.repeat(S.say.score)}${'☆'.repeat(5 - S.say.score)}</div>` : ''}${S.say.gain ? `<div class="dt-gain ${S.say.gain > 0 ? 'dt-gain-up' : 'dt-gain-down'}">♥ ${S.say.gain > 0 ? '+' : ''}${S.say.gain}</div>` : ''}</div>` : ''}
    </div>
    <h4 class="nl-h">${spec.key === 'outfit' ? '衣櫃' : '我的收藏'} <small class="dt-muted">${lib.length}/${MAX_LIB}</small></h4>
    ${lib.length ? `<div class="dg-lib">${lib.map(x => `<div class="nl-card${isWorn(x.id) ? ' on' : ''}">
        <div class="nl-cname">${esc(x.name)}${x.by === 'char' ? ' 💞' : ''}${isWorn(x.id) ? ' <small>（穿著／戴著）</small>' : ''}</div>
        <div class="dt-muted dg-desc">${esc(spec.describe(x.v))}</div>
        <div class="nl-cbtn"><button class="dt-act-btn" data-dlib="${x.id}">載入</button><button class="dt-act-btn" data-ddel="${x.id}">刪除</button></div>
      </div>`).join('')}</div>` : '<p class="dt-muted">還沒有收藏。設計好就存起來吧。</p>'}
    <button class="dt-act-btn" data-dnew><i class="fas fa-plus"></i> 新的空白設計</button>`;
}

function drawPreview(spec, root, ctx) {
    const S = DS[skey(spec, ctx)], box = root.querySelector('.nl-box');
    root.querySelectorAll('[data-dview]').forEach(b => b.classList.toggle('dt-pick', b.dataset.dview === S.view));
    const v = sanitizeValues(spec, S.draft.v), look = ctx.look();
    if (S.view === 'flat') {
        if (spec.key === 'outfit') { box.innerHTML = `<div class="dg-sprite">${spriteHtml({ ...look, ...outfitToLook(v) }, { scale: 3.5 })}</div>`; S.stage = null; return; }
        let cv = box.querySelector('canvas.nl-chart');
        if (!cv) { box.innerHTML = '<canvas class="nl-chart"></canvas>'; cv = box.firstChild; S.stage = null; }
        if (spec.key === 'makeup') drawFacePreview(cv, v, { skin: SKINS[look.skin], eye: EYE_COLORS[look.eyeColor], hair: HAIR_COLORS[look.hairColor] });
        else drawJewelry(cv, v);
        return;
    }
    let host = box.querySelector('.nl-stage');
    if (!host) { box.innerHTML = '<div class="nl-stage">3D 載入中…</div>'; host = box.firstChild; S.stage = null; }
    const model = THREE => (spec.key === 'makeup' ? buildHead(THREE, v, look) : spec.key === 'outfit' ? buildMannequin(THREE, v, look) : buildJewelry(THREE, v));
    if (S.stage && host.contains(S.stage.renderer.domElement)) { S.stage.show(model(S.stage.THREE)); return; }
    const cam = spec.key === 'makeup' ? [0, 0.4, 9.5] : spec.key === 'outfit' ? [0, 0.3, 13.5] : v.type === 2 ? [0, 0, 11] : [0, 0, 8];
    createStage(host, { height: spec.key === 'outfit' ? 340 : 300, cam, look: [0, spec.key === 'makeup' ? 0.4 : spec.key === 'outfit' ? 0.3 : 0, 0] })
        .then(stage => { S.stage = stage; stage.show(model(stage.THREE)); })
        .catch(e => { console.warn('[Dating] 3D 預覽失敗：', e); S.view = 'flat'; drawPreview(spec, root, ctx); ctx.toast('這台裝置暫時開不了 3D，先用平面圖', 'info'); });
}

function refresh(spec, root, ctx, { controlsToo = true } = {}) {
    if (controlsToo) root.querySelector('.nl-ctl').innerHTML = controls(spec, ctx);
    drawPreview(spec, root, ctx);
}

export function designerMount(spec, root, ctx) {
    refresh(spec, root, ctx);
    root.addEventListener('click', e => onClick(spec, e, root, ctx));
    root.addEventListener('input', e => onInput(spec, e, root, ctx));
    root.addEventListener('change', e => { if (e.target.matches('[data-dcustom]')) refresh(spec, root, ctx); });
}

function setValue(spec, ctx, key, val) {
    const S = DS[skey(spec, ctx)];
    S.draft.v = sanitizeValues(spec, { ...S.draft.v, [key]: val });
    S.say = null;
}

function onInput(spec, e, root, ctx) {
    const S = DS[skey(spec, ctx)], t = e.target;
    if (t.matches('[data-dname]')) S.draft.name = t.value;
    else if (t.matches('[data-dtext]')) { setValue(spec, ctx, t.dataset.dtext, t.value); drawPreview(spec, root, ctx); }
    else if (t.matches('[data-dcustom]')) { setValue(spec, ctx, t.dataset.dcustom, t.value); drawPreview(spec, root, ctx); }
}

async function onClick(spec, e, root, ctx) {
    const S = DS[skey(spec, ctx)], t = e.target.closest('button');
    if (!t || t.disabled) return;
    const d = t.dataset;
    if (d.dview) { S.view = d.dview; S.stage = null; root.querySelector('.nl-box').innerHTML = ''; return drawPreview(spec, root, ctx); }
    if (d.dopt) { const [k, i] = d.dopt.split(':'); setValue(spec, ctx, k, Number(i)); }
    else if (d.dcolor) { const [k, hex] = d.dcolor.split(':'); setValue(spec, ctx, k, hex); }
    else if (d.dnew !== undefined) { S.draft = defaultDesignOf(spec); S.say = null; }
    else if (d.dlib) { const x = S.lib.designs.find(y => y.id === d.dlib); if (x) { S.draft = sanitizeDesignOf(spec, x); S.say = null; } }
    else if (d.ddel) { S.lib.designs = S.lib.designs.filter(y => y.id !== d.ddel); const init = S.lib.init; S.lib = sanitizeLib(spec, S.lib); S.lib.init = init; await saveLib(spec, ctx); await afterWear(spec, ctx, false); }
    else if (d.dsave !== undefined) { if (await saveDraft(spec, ctx)) ctx.toast('已存進收藏'); }
    else if (d.dwear !== undefined) { if (await saveDraft(spec, ctx)) { S.lib.worn[slotOf(spec, S.draft.v)] = S.draft.id; await saveLib(spec, ctx); await afterWear(spec, ctx, true); ctx.toast(spec.key === 'makeup' ? '已經化上這個妝' : spec.key === 'outfit' ? '已經換上了' : '已經戴上了'); } }
    else if (d.dunwear !== undefined) { delete S.lib.worn[slotOf(spec, S.draft.v)]; await saveLib(spec, ctx); await afterWear(spec, ctx, false); }
    else if (d.dchar !== undefined) return charDesign(spec, root, ctx);
    else if (d.dask !== undefined) return askOpinion(spec, root, ctx);
    else return;
    refresh(spec, root, ctx);
}

async function saveDraft(spec, ctx) {
    const S = DS[skey(spec, ctx)];
    // 初始衣櫃那兩件（id 以 init- 開頭）不會被改掉：拿它當底稿改了再存，會存成新的一件
    const copy = sanitizeDesignOf(spec, { ...S.draft, id: S.draft.id && !S.draft.id.startsWith('init-') ? S.draft.id : newDesignId() });
    const i = S.lib.designs.findIndex(x => x.id === copy.id);
    if (i < 0 && S.lib.designs.length >= MAX_LIB) { ctx.toast(`收藏滿了（最多 ${MAX_LIB} 組），先刪掉一些`, 'error'); return false; }
    if (i >= 0) S.lib.designs[i] = copy; else S.lib.designs.unshift(copy);
    S.draft.id = copy.id;
    await saveLib(spec, ctx);
    return true;
}

// 戴上、取下之後：妝容改小人的唇色與腮紅；衣服換到小人身上（穿在角色身上時，角色會有反應）
async function afterWear(spec, ctx, wearing) {
    const S = DS[skey(spec, ctx)], cur = S.lib.designs.find(d => d.id === S.lib.worn.all);
    if (spec.key === 'makeup') await ctx.setLook({ lipColor: cur && cur.v.lips ? cur.v.lipColor : '', blushColor: cur && cur.v.blush ? cur.v.blushColor : '' });
    else if (spec.key === 'outfit' && wearing && cur) {
        const before = ctx.look();
        await ctx.applyOutfit(cur);
        if (ctx.wearer === 'char') { const r = await ctx.onWearChar(before, ctx.look()); if (r) S.say = { line: r.line, gain: r.gain }; }
    }
}

async function charDesign(spec, root, ctx) {
    const S = DS[skey(spec, ctx)];
    if (S.busy) return;
    const rel = ctx.rel(), c = ctx.c, day = ctx.dayKey(), stage = ctx.stage(), aff = ctx.affection(), perk = spec.key + 'Char';
    if (rel.perk?.[perk] === day) return ctx.toast(`今天已經請${c.name}設計過了，明天再來吧`, 'info');
    S.busy = true; ctx.wait(true, `${c.name}正在替你設計${spec.name}…`);
    const raw = await ctx.askAI(buildDesignPrompt(spec, { charName: c.name, userName: ctx.userName, personality: c.personality, stage, affection: aff, userLook: ctx.userLookText(), season: season() }), '請替我設計吧。');
    const fb = fallbackCharDesign(spec, { charId: c.id, personality: c.personality, charName: c.name, userName: ctx.userName, day, stageId: stage.id });
    const res = (raw && parseDesign(spec, raw)) || fb;
    const gain = await ctx.reward(perk, 1);
    S.draft = { ...res.design, id: '' }; S.say = { line: res.line || fb.line, note: res.note || fb.note, gain };
    ctx.memory(`${c.name}用自己的眼光替${ctx.userName || '對方'}設計了${spec.name}「${res.design.name}」：${spec.describe(res.design.v)}`, `替${ctx.userName || '對方'}設計了${spec.name}「${res.design.name}」`, 0.55);
    S.busy = false; ctx.wait(false);
    if (root.isConnected) refresh(spec, root, ctx);
}

async function askOpinion(spec, root, ctx) {
    const S = DS[skey(spec, ctx)];
    if (S.busy) return;
    const rel = ctx.rel(), c = ctx.c, day = ctx.dayKey(), stage = ctx.stage(), aff = ctx.affection(), perk = spec.key + 'Opinion';
    if (rel.perk?.[perk] === day) return ctx.toast(`今天已經問過${c.name}的意見了，明天再來吧`, 'info');
    S.busy = true; ctx.wait(true, `${c.name}正在看你的設計…`);
    const design = sanitizeDesignOf(spec, S.draft), text = spec.describe(design.v);
    const raw = await ctx.askAI(buildDesignOpinionPrompt(spec, { charName: c.name, userName: ctx.userName, designText: text, stage, affection: aff }), '你覺得怎麼樣？');
    const fb = fallbackDesignOpinion(spec, { personality: c.personality, design, charName: c.name, stageId: stage.id });
    const ai = raw ? parseOpinion(raw) : null;
    const line = ai?.line || fb.line, score = ai?.line ? (ai.score ?? fb.score) : fb.score, delta = ai?.line ? (ai.delta ?? fb.delta) : fb.delta;
    const gain = await ctx.reward(perk, delta);
    S.say = { line, score, gain };
    ctx.memory(`${ctx.userName || '對方'}設計了${spec.name}「${design.name}」（${text}），問${c.name}的意見。${c.name}說：${line.replace(/\n/g, ' ').slice(0, 60)}`, `對方問了${spec.name}設計的意見`, 0.45);
    S.busy = false; ctx.wait(false);
    if (root.isConnected) refresh(spec, root, ctx);
}
