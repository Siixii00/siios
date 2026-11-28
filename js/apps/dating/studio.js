// 裝扮工坊：美甲設計器（之後還有妝容、金工飾品、衣服）。每個設計器自己管狀態，畫在衣櫥畫面的分頁裡。
// ctx 是 index.js 給的工具：角色與使用者、關係紀錄、資料庫、問 AI、提示訊息等，這個檔案不直接碰別的 App 的資料。
import {
    FINGERS, SHAPES, LENGTHS, PATTERNS, FINISHES, DECORS, PALETTE, defaultDesign, sanitizeDesign, describeNails, newDesignId, sanitizeNailLib, MAX_DESIGNS,
    nailColorOf, buildNailPrompt, parseNailDesign, fallbackDesign, buildOpinionPrompt, parseOpinion, fallbackOpinion
} from './nails.js';
import { drawChart } from './nail-draw.js';
import { createStage, buildHand } from './three-stage.js';
import { renderNarration, esc } from './dating-data.js';

const NAILS_KEY = 'dating_nails'; // { [使用者 id 或 'me']: { designs: [...], current: id } }

const chip = (attr, i, label, on) => `<button class="dt-act-btn${on ? ' dt-pick' : ''}" data-${attr}="${i}">${esc(label)}</button>`;
const swatch = (kind, hex, name, on) => `<button class="dt-sw${on ? ' on' : ''}" data-ncolor="${kind}:${hex}" style="background:${hex}" aria-label="${esc(name)}" title="${esc(name)}"></button>`;
const season = () => { const d = new Date(), m = d.getMonth() + 1; return `${m >= 3 && m <= 5 ? '春天' : m >= 6 && m <= 8 ? '夏天' : m >= 9 && m <= 11 ? '秋天' : '冬天'}（${m} 月）`; };

// ───── 美甲 ─────
let N = null; // { draft, sel, view, lib, all, say, stage, busy }

export async function nailsInit(ctx) {
    const all = (await ctx.db.get(NAILS_KEY)) || {};
    const lib = sanitizeNailLib(all[ctx.personaKey]);
    if (!N) N = { sel: 2, view: 'flat', say: null, stage: null, busy: false, draft: null };
    N.lib = lib; N.all = all;
    if (!N.draft) { const cur = lib.designs.find(d => d.id === lib.current); N.draft = cur ? sanitizeDesign(cur) : defaultDesign(); } // 複製一份，不然邊改就改到收藏裡的原件
}
const saveLib = ctx => { N.all[ctx.personaKey] = N.lib; return ctx.db.set(NAILS_KEY, N.all); };

export const nailsHtml = () => `<div class="nl">
  <div class="nl-prev">
    <div class="nl-viewtabs"><button class="dt-act-btn" data-nview="flat">平面圖</button><button class="dt-act-btn" data-nview="3d">3D 手</button></div>
    <div class="nl-box"></div>
  </div>
  <div class="nl-ctl"></div>
</div>`;

function controls(ctx) {
    const d = N.draft, f = d.fingers[N.sel], c = ctx.c, rel = ctx.rel(), today = ctx.dayKey();
    const colors = kind => `<div class="nl-sws">${PALETTE.map(p => swatch(kind, p.hex, p.name, f[kind].toLowerCase() === p.hex)).join('')}<input type="color" class="nl-pick" data-ncustom="${kind}" value="${f[kind]}" aria-label="自訂顏色"></div>`;
    const lib = N.lib.designs;
    return `
    <div class="nl-fingers">${FINGERS.map((n, i) => chip('nf', i, n, i === N.sel)).join('')}</div>
    <div class="nl-row"><span>形狀</span><div class="dt-look-opts">${SHAPES.map((n, i) => chip('nshape', i, n, d.shape === i)).join('')}</div></div>
    <div class="nl-row"><span>長度</span><div class="dt-look-opts">${LENGTHS.map((n, i) => chip('nlen', i, n, d.length === i)).join('')}</div></div>
    <h4 class="nl-h">${FINGERS[N.sel]}</h4>
    <div class="nl-row"><span>底色</span>${colors('base')}</div>
    <div class="nl-row"><span>花紋</span><div class="dt-look-opts">${PATTERNS.map((n, i) => chip('npat', i, n, f.pattern === i)).join('')}</div></div>
    ${f.pattern || f.decor ? `<div class="nl-row"><span>配色</span>${colors('accent')}</div>` : ''}
    <div class="nl-row"><span>質感</span><div class="dt-look-opts">${FINISHES.map((n, i) => chip('nfin', i, n, f.finish === i)).join('')}</div></div>
    <div class="nl-row"><span>裝飾</span><div class="dt-look-opts">${DECORS.map((n, i) => chip('ndec', i, n, f.decor === i)).join('')}</div></div>
    <button class="dt-act-btn" data-nall><i class="fas fa-clone"></i> 把${FINGERS[N.sel]}的設計套用到全部手指</button>
    <div class="nl-save">
      <input type="text" class="nl-name" data-nname maxlength="20" placeholder="設計名稱" value="${esc(d.name)}">
      <div class="nl-actions">
        <button class="dt-act-btn" data-nsave><i class="fas fa-bookmark"></i> 存進收藏</button>
        <button class="dt-act-btn" data-nwear><i class="fas fa-hand-sparkles"></i> 戴上這組</button>
        <button class="dt-act-btn" data-ndl><i class="fas fa-download"></i> 下載設計圖</button>
      </div>
      <p class="dt-muted">設計圖會列出每根手指的顏色、花紋與步驟，可以照著畫在自己的手上。</p>
    </div>
    <div class="nl-char">
      <h4 class="nl-h">請${esc(c.name)}幫忙</h4>
      <div class="nl-actions">
        <button class="dt-act-btn dt-ask" data-nchar${rel.perk?.nails === today ? ' disabled' : ''}><i class="fas fa-heart"></i> 請${esc(c.name)}替我設計</button>
        <button class="dt-act-btn dt-ask" data-nask${rel.perk?.nailsOpinion === today ? ' disabled' : ''}><i class="fas fa-comment-dots"></i> 問問${esc(c.name)}的意見</button>
      </div>
      <p class="dt-muted">${esc(c.name)}會依照自己的個性、你們的關係和你現在的樣子來挑。每天各一次。</p>
      ${N.say ? `<div class="dt-bubble nl-say">${renderNarration(N.say.line || N.say.note || '')}${N.say.note && N.say.line ? `<div class="dt-muted nl-note">${esc(N.say.note)}</div>` : ''}${N.say.score ? `<div class="nl-score">${'★'.repeat(N.say.score)}${'☆'.repeat(5 - N.say.score)}</div>` : ''}${N.say.gain ? `<div class="dt-gain dt-gain-up">♥ +${N.say.gain}</div>` : ''}</div>` : ''}
    </div>
    <h4 class="nl-h">我的收藏 <small class="dt-muted">${lib.length}/${MAX_DESIGNS}</small></h4>
    ${lib.length ? `<div class="nl-lib">${lib.map(x => `<div class="nl-card${x.id === N.lib.current ? ' on' : ''}">
        <canvas data-thumb="${x.id}"></canvas>
        <div class="nl-cname">${esc(x.name)}${x.by === 'char' ? ' 💞' : ''}${x.id === N.lib.current ? ' <small>（戴著）</small>' : ''}</div>
        <div class="nl-cbtn"><button class="dt-act-btn" data-nlib="${x.id}">載入</button><button class="dt-act-btn" data-ndel="${x.id}">刪除</button></div>
      </div>`).join('')}</div>` : '<p class="dt-muted">還沒有收藏。設計好一組就存起來吧。</p>'}
    <button class="dt-act-btn" data-nnew><i class="fas fa-plus"></i> 新的空白設計</button>`;
}

function drawPreview(root, ctx) {
    const box = root.querySelector('.nl-box');
    root.querySelectorAll('[data-nview]').forEach(b => b.classList.toggle('dt-pick', b.dataset.nview === N.view));
    if (N.view === 'flat') {
        let cv = box.querySelector('canvas.nl-chart');
        if (!cv) { box.innerHTML = '<canvas class="nl-chart"></canvas>'; cv = box.firstChild; N.stage = null; }
        drawChart(cv, N.draft, { selected: N.sel });
        return;
    }
    let host = box.querySelector('.nl-stage');
    if (!host) { box.innerHTML = '<div class="nl-stage">3D 載入中…</div>'; host = box.firstChild; N.stage = null; }
    if (N.stage && host.isConnected && host.contains(N.stage.renderer.domElement)) { N.stage.show(buildHand(N.stage.THREE, sanitizeDesign(N.draft), ctx.skin())); return; }
    createStage(host, { height: 300, cam: [0, 1.5, 6.8], look: [0, 1.5, 0] })
        .then(stage => { N.stage = stage; stage.show(buildHand(stage.THREE, sanitizeDesign(N.draft), ctx.skin())); })
        .catch(e => { console.warn('[Dating] 3D 預覽失敗：', e); N.view = 'flat'; drawPreview(root, ctx); ctx.toast('這台裝置暫時開不了 3D，先用平面圖', 'info'); });
}

function paintThumbs(root) {
    root.querySelectorAll('canvas[data-thumb]').forEach(cv => { const d = N.lib.designs.find(x => x.id === cv.dataset.thumb); if (d) drawChart(cv, d); });
}

function refresh(root, ctx, { controlsToo = true } = {}) {
    if (controlsToo) { root.querySelector('.nl-ctl').innerHTML = controls(ctx); paintThumbs(root); }
    drawPreview(root, ctx);
}

export function nailsMount(root, ctx) {
    refresh(root, ctx);
    root.addEventListener('click', e => onClick(e, root, ctx));
    root.addEventListener('input', e => onInput(e, root, ctx));
    root.addEventListener('change', e => { if (e.target.matches('[data-ncustom]')) refresh(root, ctx); });
}

function setFinger(patch) { N.draft.fingers[N.sel] = { ...N.draft.fingers[N.sel], ...patch }; N.say = null; }

function onInput(e, root, ctx) {
    const t = e.target;
    if (t.matches('[data-nname]')) N.draft.name = t.value;
    else if (t.matches('[data-ncustom]')) { setFinger({ [t.dataset.ncustom]: t.value }); drawPreview(root, ctx); }
}

async function onClick(e, root, ctx) {
    const cv = e.target.closest('canvas.nl-chart');
    if (cv) { const r = cv.getBoundingClientRect(); N.sel = Math.max(0, Math.min(4, Math.floor((e.clientX - r.left) / r.width * 5))); return refresh(root, ctx); }
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    const d = t.dataset;
    if (d.nview) { N.view = d.nview; N.stage = null; root.querySelector('.nl-box').innerHTML = ''; return drawPreview(root, ctx); }
    if (d.nf !== undefined) { N.sel = Number(d.nf); return refresh(root, ctx); }
    if (d.nshape !== undefined) N.draft.shape = Number(d.nshape);
    else if (d.nlen !== undefined) N.draft.length = Number(d.nlen);
    else if (d.ncolor) { const [kind, hex] = d.ncolor.split(':'); setFinger({ [kind]: hex }); }
    else if (d.npat !== undefined) setFinger({ pattern: Number(d.npat) });
    else if (d.nfin !== undefined) setFinger({ finish: Number(d.nfin) });
    else if (d.ndec !== undefined) setFinger({ decor: Number(d.ndec) });
    else if (d.nall !== undefined) { const f = N.draft.fingers[N.sel]; N.draft.fingers = N.draft.fingers.map(() => ({ ...f })); }
    else if (d.nnew !== undefined) { N.draft = defaultDesign(); N.say = null; N.sel = 2; }
    else if (d.nlib) { const x = N.lib.designs.find(y => y.id === d.nlib); if (x) { N.draft = sanitizeDesign(x); N.say = null; } }
    else if (d.ndel) { N.lib.designs = N.lib.designs.filter(y => y.id !== d.ndel); if (N.lib.current === d.ndel) { N.lib.current = ''; await ctx.setNailColor(''); } await saveLib(ctx); }
    else if (d.nsave !== undefined) { if (await saveDraft(ctx)) ctx.toast('已存進收藏'); }
    else if (d.nwear !== undefined) { if (await saveDraft(ctx)) { N.lib.current = N.draft.id; await saveLib(ctx); await ctx.setNailColor(nailColorOf(N.draft)); ctx.toast('已經戴上這組美甲'); } }
    else if (d.ndl !== undefined) return download();
    else if (d.nchar !== undefined) return charDesign(root, ctx);
    else if (d.nask !== undefined) return askOpinion(root, ctx);
    else return;
    refresh(root, ctx);
}

async function saveDraft(ctx) {
    const copy = sanitizeDesign({ ...N.draft, id: N.draft.id || newDesignId() });
    const i = N.lib.designs.findIndex(x => x.id === copy.id);
    if (i < 0 && N.lib.designs.length >= MAX_DESIGNS) { ctx.toast(`收藏滿了（最多 ${MAX_DESIGNS} 組），先刪掉一些`, 'error'); return false; }
    if (i >= 0) N.lib.designs[i] = copy; else N.lib.designs.unshift(copy);
    N.draft.id = copy.id;
    await saveLib(ctx);
    return true;
}

// 設計圖：照著它就能畫在自己的手上
function download() {
    const cv = document.createElement('canvas');
    drawChart(cv, N.draft, { sheet: { line: N.say?.line || '' } });
    cv.toBlob(b => {
        if (!b) return;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(b); a.download = `美甲設計-${N.draft.name}.png`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
}

// 請角色用自己的眼光替你設計
async function charDesign(root, ctx) {
    if (N.busy) return;
    const rel = ctx.rel(), c = ctx.c, day = ctx.dayKey(), stage = ctx.stage(), aff = ctx.affection();
    if (rel.perk?.nails === day) return ctx.toast(`今天已經請${c.name}設計過了，明天再來吧`, 'info');
    N.busy = true; ctx.wait(true, `${c.name}正在替你設計美甲…`);
    const raw = await ctx.askAI(buildNailPrompt({ charName: c.name, userName: ctx.userName, personality: c.personality, stage, affection: aff, userLook: ctx.userLookText(), season: season() }), '請替我設計吧。');
    const fb = fallbackDesign({ charId: c.id, personality: c.personality, charName: c.name, userName: ctx.userName, day, stageId: stage.id });
    const res = (raw && parseNailDesign(raw)) || fb;
    const line = res.line || fb.line;
    const gain = await ctx.reward('nails', 1);
    N.draft = { ...res.design, id: '' }; N.say = { line, note: res.note || fb.note, gain }; N.sel = 3; // 無名指放特別的心意，先看它
    ctx.memory(`${c.name}用自己的眼光替${ctx.userName || '對方'}設計了美甲「${res.design.name}」：${describeNails(res.design)}`, `替${ctx.userName || '對方'}設計了美甲「${res.design.name}」`, 0.55);
    N.busy = false; ctx.wait(false);
    if (root.isConnected) refresh(root, ctx);
}

// 你自己設計好了，問問角色的意見
async function askOpinion(root, ctx) {
    if (N.busy) return;
    const rel = ctx.rel(), c = ctx.c, day = ctx.dayKey(), stage = ctx.stage(), aff = ctx.affection();
    if (rel.perk?.nailsOpinion === day) return ctx.toast(`今天已經問過${c.name}的意見了，明天再來吧`, 'info');
    N.busy = true; ctx.wait(true, `${c.name}正在看你的設計…`);
    const design = sanitizeDesign(N.draft), text = describeNails(design);
    const raw = await ctx.askAI(buildOpinionPrompt({ charName: c.name, userName: ctx.userName, designText: text, stage, affection: aff }), '你覺得怎麼樣？');
    const fb = fallbackOpinion({ personality: c.personality, design, charName: c.name, stageId: stage.id });
    const ai = raw ? parseOpinion(raw) : null;
    const line = ai?.line || fb.line, score = ai?.line ? (ai.score ?? fb.score) : fb.score, delta = ai?.line ? (ai.delta ?? fb.delta) : fb.delta;
    const gain = await ctx.reward('nailsOpinion', delta);
    N.say = { line, score, gain };
    ctx.memory(`${ctx.userName || '對方'}設計了美甲「${design.name}」（${text}），問${c.name}的意見。${c.name}說：${line.replace(/\n/g, ' ').slice(0, 60)}`, `對方問了美甲設計的意見`, 0.45);
    N.busy = false; ctx.wait(false);
    if (root.isConnected) refresh(root, ctx);
}
