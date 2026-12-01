// 美甲店：手與腳的美甲設計器。在約會的美甲店（要付費延甲）和衣櫥的「美甲」分頁（在家自己弄，不能延甲）共用。
// ctx 是 index.js 給的工具：角色與使用者、關係紀錄、資料庫、問 AI、付款、提示訊息等，這個檔案不直接碰別的 App 的資料。
// 規則與尺寸在 nail-anatomy.js，設計與推薦在 nail-salon.js，畫面的 SVG 在 nail-svg.js。
import { PATTERNS, FINISHES, DECORS, PALETTE } from './nails.js';
import {
    PART_NAME, DIGIT_NAMES, SHAPES, LENGTHS, MATERIALS, BODY_TYPES, BED_LEVELS, FREE_LEVELS, CURVE_LEVELS, NATURAL_PRESETS, DECOR_PRICE, extPrice, shapeOf, lengthOptions, planDigit,
    maxExtension, bestMaterial, sanitizeNatural, materialOf, typeOf, lifeDays, SEXES
} from './nail-anatomy.js';
import {
    loadSalon, saveSalon, defaultDesign, sanitizeDesign, baseOf, plansOf, costOf, designSig, describeDesign, nailColorOf, OCCASIONS, occasionOf, fallbackRecommendation, buildRecommendPrompt,
    parseRecommendation, buildSalonOpinionPrompt, fallbackSalonOpinion, newDesignId, MAX_DESIGNS, keptDigits, extensionStatus, hasExtension, removeExtension,
    SIDES, sideName, sideState, isSplit, splitSides, mergeSides, forSide
} from './nail-salon.js';
import { parseOpinion } from './nails.js';
import { bodySvg, closeupSvg, sideSvg, miniSvg } from './nail-svg.js';
import { renderNarration, esc } from './dating-data.js';
import { SKIN_NAMES } from './pixel.js';
import { formatMoney } from '../../core/wallet.js';

const chip = (attr, v, label, on, dis = false) => `<button class="dt-act-btn${on ? ' dt-pick' : ''}" data-${attr}="${esc(v)}"${dis ? ' disabled' : ''}>${esc(label)}</button>`;
const swatch = (kind, hex, name, on) => `<button class="dt-sw${on ? ' on' : ''}" data-ncolor="${kind}:${hex}" style="background:${hex}" aria-label="${esc(name)}" title="${esc(name)}"></button>`;
const season = () => { const m = new Date().getMonth() + 1; return `${m >= 3 && m <= 5 ? '春天' : m >= 6 && m <= 8 ? '夏天' : m >= 9 && m <= 11 ? '秋天' : '冬天'}（${m} 月）`; };

// 畫面狀態：{ key, part, sel, zoom, say, busy, occasion, drafts: { hand, foot }, natOpen, salon }
let N = null;
const split = () => isSplit(N.salon, N.part);
// 草稿：左右同款只有一份（兩邊一起改）；左右分開之後，左邊另外一份（key 加 L）
const draftKey = () => N.part + (N.side === 'left' && split() ? 'L' : '');
const D = () => N.drafts[draftKey()];
const setD = d => { N.drafts[draftKey()] = d; };
const ST = () => sideState(N.salon, N.part, N.side); // 這一邊現在戴著的 { worn, wornAt }
// 換成「現在這一隻」的自然甲的資料：算長度、畫畫面、寫提示詞都用它（左右分開時左右的自然甲可以不一樣）
const S = () => forSide(N.salon, N.part, N.side);
const who = () => (split() ? sideName(N.part, N.side) : PART_NAME[N.part]); // 稱呼：「右手」（分開時）或「手」（同款時）
const scope = () => (split() ? sideName(N.part, N.side) : `左右${PART_NAME[N.part]}`); // 這次會動到哪裡
const anyDue = p => SIDES.some(side => extensionStatus(N.salon, p, Date.now(), side)?.state === 'due');
const featureAt = part => (part === 'hand' ? 3 : 0); // 無名指、大趾：放特別的設計

export async function nailsInit(ctx) {
    const salon = await loadSalon(ctx.db, ctx.personaKey);
    if (!N || N.key !== ctx.personaKey) N = { key: ctx.personaKey, part: 'hand', side: 'right', sel: 2, zoom: 'close', say: null, busy: false, occasion: 'date', drafts: {}, natOpen: !salon.sex }; // 還沒選性別時，一開始就展開讓你選
    N.salon = salon;
    let stamped = false; // 還沒記下是哪天做的延甲，從現在開始算維持時間
    for (const p of ['hand', 'foot']) for (const side of SIDES) { const st = sideState(salon, p, side); if (st.worn && hasExtension(salon, p, side) && !st.wornAt) { st.wornAt = Date.now(); stamped = true; } }
    if (stamped) await saveSalon(ctx.db, ctx.personaKey, salon);
    // 草稿是複製一份：直接指向收藏或戴著的那份，邊改就改到原件了
    for (const p of ['hand', 'foot']) {
        if (!N.drafts[p]) N.drafts[p] = salon[p].worn ? sanitizeDesign(salon[p].worn) : defaultDesign(p);
        if (salon[p].left && !N.drafts[p + 'L']) N.drafts[p + 'L'] = salon[p].left.worn ? sanitizeDesign(salon[p].left.worn) : defaultDesign(p);
    }
}
const save = ctx => saveSalon(ctx.db, ctx.personaKey, N.salon);

export const nailsHtml = () => `<div class="nl nl-salon">
  <div class="nl-parts dt-ltabs"></div>
  <div class="nl-sides"></div>
  <div class="nl-maint-slot"></div>
  <div class="nl-prev"><div class="nl-box"></div></div>
  <div class="nl-sticky"><div class="nl-chips"></div><div class="nl-zoom"></div></div>
  <div class="nl-ctl"></div>
</div>`;

const digitLine = (part, i, plan, d) => {
    const m = plan.material;
    return `${DIGIT_NAMES[part][i]}：${shapeOf(d.shape).name}・${LENGTHS[part][d.len].name}，游離緣 ${plan.free} mm${plan.need ? `，${m.name} +${plan.ext} mm` : '，用自己的指甲'}`;
};

function paintTop(root, ctx) {
    const part = N.part;
    root.querySelector('.nl-parts').innerHTML = ['hand', 'foot'].map(p => `<button class="dt-ltab${p === part ? ' on' : ''}" data-npart="${p}">${PART_NAME[p]}${anyDue(p) ? ' ⚠' : ''}</button>`).join('');
    root.querySelector('.nl-sides').innerHTML = `<div class="nl-sidebar">${SIDES.map(sd => chip('nside', sd, sideName(part, sd), N.side === sd)).join('')}<button class="dt-act-btn" data-nsplit>${split() ? '合併成左右同款' : '左右分開設計'}</button></div>
    <p class="dt-muted nl-sidehint">${split() ? `左右分開：現在改的是${sideName(part, N.side)}，另一隻不受影響。` : `左右同款：改一隻，另一隻跟著變（${sideName(part, 'left')}是${sideName(part, 'right')}的鏡像）。`}</p>`;
    root.querySelector('.nl-maint-slot').innerHTML = maintHtml(ctx);
    root.querySelector('.nl-box').innerHTML = bodySvg({ part, design: D(), salon: S(), skin: ctx.skin(), sel: N.sel, side: N.side });
    const i = N.sel, plan = planDigit(part, baseOf(S(), part, i), D().digits[i]);
    const svg = N.zoom === 'side' ? sideSvg({ part, i, design: D(), salon: S() }) : closeupSvg({ part, i, design: D(), salon: S(), skin: ctx.skin(), mirror: N.side === 'left' });
    root.querySelector('.nl-chips').innerHTML = `<div class="nl-fingers">${DIGIT_NAMES[part].map((n, k) => chip('nf', k, n, k === i)).join('')}</div>`;
    root.querySelector('.nl-zoom').innerHTML = `${svg}
    <div class="nl-capbar"><p class="dt-muted nl-cap">${esc(digitLine(part, i, plan, D().digits[i]))}</p>${chip('nzoom', N.zoom === 'side' ? 'close' : 'side', N.zoom === 'side' ? '看特寫' : '看側面', false)}</div>`;
}

function controls(ctx) {
    const part = N.part, d = D(), i = N.sel, x = d.digits[i], salon = S(), c = ctx.c, rel = ctx.rel(), today = ctx.dayKey(), inSalon = !!ctx.salon;
    const base = baseOf(salon, part, i), plans = plansOf(salon, d), plan = plans[i], opts = lengthOptions(part, base, x.mat);
    const want = Math.max(0, LENGTHS[part][x.len].free - base.free), needExt = want >= 1;
    const colors = kind => `<div class="nl-sws">${PALETTE.map(p => swatch(kind, p.hex, p.name, x[kind].toLowerCase() === p.hex)).join('')}<input type="color" class="nl-pick" data-ncustom="${kind}" value="${x[kind]}" aria-label="自訂顏色"></div>`;
    const nat = salon.natural[part][i];
    const cost = costOf(salon, d, ST().worn, split() ? 1 : 2), bad = plans.map((p, k) => (p.ok ? null : k)).filter(k => k !== null);
    const notes = [...plan.issues.map(t => `<li class="nl-bad">${esc(t)}</li>`), ...plan.tips.map(t => `<li>${esc(t)}</li>`)];
    if (needExt && !inSalon) notes.unshift('<li class="nl-bad">想延長得到美甲店才能做（約會 → 美甲店）</li>');
    const lib = salon[part].designs, wornSig = designSig(ST().worn);
    const key = part === 'hand' ? '' : 'Foot';
    return `
    <details class="nl-nat"${N.natOpen ? ' open' : ''}><summary>我的${PART_NAME[part]}與指甲狀況（性別、${part === 'hand' ? '手型' : '足型'}、甲床，會影響能做的款式）</summary>
      <div class="nl-row"><span>性別</span><div class="dt-look-opts">${SEXES.map(x => chip('nsex', x.id, x.name, salon.sex === x.id)).join('')}</div></div>
      <p class="dt-muted">${salon.sex ? '男女的手指長短粗細、指甲大小、掌心寬窄都不一樣；手和腳共用這個選擇。' : '還沒選：先用女性的比例來畫。選了之後，手和腳都會照你的性別畫。'}</p>
      <div class="nl-row"><span>${part === 'hand' ? '手型' : '足型'}</span><div class="dt-look-opts">${BODY_TYPES[part].map(t => chip('ntype', t.id, t.name, salon.types[part] === t.id)).join('')}</div></div>
      <p class="dt-muted">${esc(typeOf(part, salon.types[part]).desc)}</p>
      <div class="nl-row"><span>常見</span><div class="dt-look-opts">${NATURAL_PRESETS.map(p => chip('npreset', p.id, p.name, false)).join('')}</div></div>
      <p class="dt-muted">${split() ? `現在設定的是${sideName(part, N.side)}的自然甲，另一隻不受影響。` : '左右同款：自然甲左右共用。想讓左右不一樣（例如左手斷了一根指甲），先按「左右分開設計」。'}</p>
      <h4 class="nl-h">${DIGIT_NAMES[part][i]}的自然甲：甲板約 ${base.w} × ${base.plateL} mm</h4>
      <div class="nl-row"><span>甲床</span><div class="dt-look-opts">${BED_LEVELS.map((l, k) => chip('nbed', k, l.name, nat.bed === k)).join('')}</div></div>
      <div class="nl-row"><span>游離緣</span><div class="dt-look-opts">${FREE_LEVELS[part].map((l, k) => chip('nfree', k, l.name, nat.free === k)).join('')}</div></div>
      <div class="nl-row"><span>C 弧</span><div class="dt-look-opts">${CURVE_LEVELS.map((l, k) => chip('ncurve', k, l.name, nat.curve === k)).join('')}</div></div>
      <button class="dt-act-btn" data-nnatall><i class="fas fa-clone"></i> 把${DIGIT_NAMES[part][i]}的狀況套用到全部</button>
      <p class="dt-muted">甲床＝黏在指甲底下的那一段，越長越好延長；游離緣＝超出${part === 'hand' ? '指' : '趾'}尖的部分；C 弧＝甲面橫向彎曲的程度。</p>
    </details>
    <h4 class="nl-h">${DIGIT_NAMES[part][i]}的甲型與長度</h4>
    <div class="nl-row"><span>甲型</span><div class="dt-look-opts">${SHAPES.map(s => chip('nshape', s.id, s.name, x.shape === s.id)).join('')}</div></div>
    <p class="dt-muted">${esc(shapeOf(x.shape).en)}：${esc(shapeOf(x.shape).desc)}</p>
    <div class="nl-row"><span>長度</span><div class="dt-look-opts">${opts.map(o => chip('nlen', o.i, `${o.name}${o.need ? `（延 +${o.ext}）` : ''}`, x.len === o.i, !o.ok || (o.need && !inSalon))).join('')}</div></div>
    ${needExt ? `<div class="nl-row"><span>延甲</span><div class="dt-look-opts">${MATERIALS.map(m => chip('nmat', m.id, `${m.name}${inSalon ? ` $${extPrice(m.id, want)}` : ''}`, x.mat === m.id, maxExtension(m.id, part, base.bedL) < want || !inSalon)).join('')}</div></div>
    <p class="dt-muted">${esc(materialOf(x.mat).full)}：${esc(materialOf(x.mat).how)} 在${PART_NAME[part]}上約能維持 ${lifeDays(x.mat, part)} 天，到期要回美甲店補甲（免費）。${inSalon ? ` 價格是每一片的價錢（${split() ? '結帳時只算這一隻' : `左右${PART_NAME[part]}各一片，結帳時算兩邊`}）。` : ''}</p>` : ''}
    ${notes.length ? `<ul class="nl-notes">${notes.map(n => (n.startsWith('<li') ? n : `<li>${esc(n)}</li>`)).join('')}</ul>` : ''}
    <h4 class="nl-h">${DIGIT_NAMES[part][i]}的款式</h4>
    <div class="nl-row"><span>底色</span>${colors('base')}</div>
    <div class="nl-row"><span>花紋</span><div class="dt-look-opts">${PATTERNS.map((n, k) => chip('npat', k, n, x.pattern === k)).join('')}</div></div>
    ${x.pattern || x.decor ? `<div class="nl-row"><span>配色</span>${colors('accent')}</div>` : ''}
    <div class="nl-row"><span>質感</span><div class="dt-look-opts">${FINISHES.map((n, k) => chip('nfin', k, n, x.finish === k)).join('')}</div></div>
    <div class="nl-row"><span>裝飾</span><div class="dt-look-opts">${DECORS.map((n, k) => chip('ndec', k, `${n}${inSalon && DECOR_PRICE[k] ? ` $${DECOR_PRICE[k]}` : ''}`, x.decor === k)).join('')}</div></div>
    <div class="nl-actions">
      <button class="dt-act-btn" data-ncopy="all"><i class="fas fa-clone"></i> 全部${part === 'hand' ? '手指' : '腳趾'}同款</button>
      <button class="dt-act-btn" data-ncopy="form">只同步甲型與長度</button>
      <button class="dt-act-btn" data-ncopy="look">只同步款式</button>
    </div>
    <div class="nl-save">
      ${inSalon ? `<div class="nl-cost"><b>${cost.total ? `預估 ${formatMoney(cost.total)}` : '不用另外付費'}</b><span>${cost.total ? `延甲 ${formatMoney(cost.ext)}・貼飾 ${formatMoney(cost.decor)}（${scope()}）` : '基本的修型、上色、彩繪都包含在入場費裡；延甲與貼飾才另外算。'}</span></div>` : '<p class="dt-muted">在家自己做：可以修型與上色，不能延甲；延甲、貼飾要到約會的美甲店。</p>'}
      ${bad.length ? `<p class="nl-bad">${esc(bad.map(k => DIGIT_NAMES[part][k]).join('、'))}現在做不到，先調整長度或延甲材料。</p>` : ''}
      <input type="text" class="nl-name" data-nname maxlength="20" placeholder="設計名稱" value="${esc(d.name)}">
      <div class="nl-actions">
        <button class="dt-act-btn" data-nsave><i class="fas fa-bookmark"></i> 存進收藏</button>
        <button class="dt-act-btn" data-nwear><i class="fas fa-hand-sparkles"></i> ${cost.total && inSalon ? `結帳並戴上 ${formatMoney(cost.total)}` : '戴上這組'}</button>
        <button class="dt-act-btn" data-ndl><i class="fas fa-download"></i> 下載設計圖</button>
      </div>
      <p class="dt-muted">${ST().worn ? `${who()}現在戴著：${esc(ST().worn.name)}${designSig(d) === wornSig ? '（就是這一組）' : ''}。` : `${who()}現在沒有特別的美甲。`}</p>
    </div>
    <div class="nl-char">
      <h4 class="nl-h">請${esc(c.name)}幫忙</h4>
      <div class="nl-row"><span>場合</span><div class="dt-look-opts">${OCCASIONS.map(o => chip('nocc', o.id, o.name, N.occasion === o.id)).join('')}</div></div>
      <div class="nl-actions">
        <button class="dt-act-btn dt-ask" data-nrec${rel.perk?.['nails' + key] === today ? ' disabled' : ''}><i class="fas fa-heart"></i> 請${esc(c.name)}推薦${PART_NAME[part]}的款式</button>
        <button class="dt-act-btn dt-ask" data-nask${rel.perk?.['nails' + key + 'Opinion'] === today ? ' disabled' : ''}><i class="fas fa-comment-dots"></i> 問問${esc(c.name)}的意見</button>
      </div>
      <p class="dt-muted">${esc(c.name)}會依自己的個性、你的膚色與${PART_NAME[part]}型、自然甲的狀況、場合和你現在選的來挑，並說明理由。${PART_NAME[part]}每天各一次。</p>
      ${sayHtml(ctx)}
    </div>
    <h4 class="nl-h">我的收藏（${PART_NAME[part]}） <small class="dt-muted">${lib.length}/${MAX_DESIGNS}</small></h4>
    ${lib.length ? `<div class="nl-lib">${lib.map(y => `<div class="nl-card${ST().worn?.id === y.id ? ' on' : ''}">
        <div class="nl-thumb">${miniSvg({ design: y, salon, skin: ctx.skin() })}</div>
        <div class="nl-cname">${esc(y.name)}${y.by === 'char' ? ' 💞' : ''}${ST().worn?.id === y.id ? ' <small>（戴著）</small>' : ''}</div>
        <div class="nl-cbtn"><button class="dt-act-btn" data-nlib="${y.id}">載入</button><button class="dt-act-btn" data-ndel="${y.id}">刪除</button></div>
      </div>`).join('')}</div>` : '<p class="dt-muted">還沒有收藏。設計好一組就存起來吧。</p>'}
    <button class="dt-act-btn" data-nnew><i class="fas fa-plus"></i> 新的空白設計</button>`;
}

// 延甲的維持時間：只提醒，不會自己脫落；補甲與卸甲在約會的美甲店做，免費
function maintHtml(ctx) {
    const part = N.part, st = extensionStatus(N.salon, part, Date.now(), N.side);
    if (!st) return '';
    const names = st.materials.join('、');
    const msg = st.state === 'due' ? `${names}已經戴了 ${st.days} 天，超過建議的 ${st.life} 天，該補甲了（再放下去會越來越容易翹起）。`
        : st.state === 'soon' ? `${names}戴了 ${st.days} 天，再 ${st.left} 天就該補甲了。` : `${names}戴了 ${st.days} 天，大約還能維持 ${st.left} 天。`;
    const acts = ctx.salon ? `<div class="nl-actions"><button class="dt-act-btn${st.state === 'due' ? ' dt-pick' : ''}" data-nrefill><i class="fas fa-redo"></i> 補甲（免費）</button><button class="dt-act-btn" data-nremove><i class="fas fa-eraser"></i> 卸甲（免費）</button></div>` : '<span>補甲、卸甲要到約會的美甲店才能做。</span>';
    return `<div class="nl-maint nl-${st.state}"><b>${who()}的延甲</b><span>${esc(msg)}</span>${acts}</div>`;
}

function sayHtml(ctx) {
    const s = N.say;
    if (!s) return '';
    if (s.kind === 'rec') {
        const cost = ctx.salon ? costOf(S(), s.design, ST().worn, split() ? 1 : 2) : null;
        return `<div class="dt-bubble nl-say">${renderNarration(s.line)}
        <ul class="nl-reasons"><li><b>甲型</b>${esc(s.reasons.shape)}</li><li><b>長度</b>${esc(s.reasons.length)}</li><li><b>顏色</b>${esc(s.reasons.color)}</li></ul>
        <div class="dt-muted nl-note">「${esc(s.design.name)}」${cost?.total ? `・預估 ${formatMoney(cost.total)}` : ''}</div>
        <button class="dt-act-btn dt-pick" data-nuse><i class="fas fa-check"></i> 採用這組推薦</button></div>`;
    }
    return `<div class="dt-bubble nl-say">${renderNarration(s.line)}${s.score ? `<div class="nl-score">${'★'.repeat(s.score)}${'☆'.repeat(5 - s.score)}</div>` : ''}</div>`;
}

function refresh(root, ctx, { controlsToo = true } = {}) {
    paintTop(root, ctx);
    if (controlsToo) root.querySelector('.nl-ctl').innerHTML = controls(ctx);
}

export function nailsMount(root, ctx) {
    refresh(root, ctx);
    const due = ['hand', 'foot'].filter(anyDue);
    if (due.length) ctx.toast(`${due.map(p => PART_NAME[p]).join('、')}的延甲該補甲了`, 'info');
    root.addEventListener('click', e => onClick(e, root, ctx));
    root.addEventListener('input', e => {
        const t = e.target;
        if (t.matches('[data-nname]')) D().name = t.value;
        else if (t.matches('[data-ncustom]')) { setDigit({ [t.dataset.ncustom]: t.value }); paintTop(root, ctx); }
    });
    root.addEventListener('change', e => { if (e.target.matches('[data-ncustom]')) refresh(root, ctx); });
    root.addEventListener('toggle', e => { if (e.target.matches('.nl-nat')) N.natOpen = e.target.open; }, true);
}

function setDigit(patch) {
    D().digits[N.sel] = { ...D().digits[N.sel], ...patch };
    if (N.say?.kind === 'op') N.say = null; // 意見是對舊的設計說的
}

// 選了比較長的長度，目前的材料做不到的話，換成做得到的
function fixMaterial() {
    const part = N.part, x = D().digits[N.sel], base = baseOf(S(), part, N.sel), want = LENGTHS[part][x.len].free - base.free;
    if (want >= 1 && maxExtension(x.mat, part, base.bedL) < want) setDigit({ mat: bestMaterial(part, base.bedL, want) });
}

async function onClick(e, root, ctx) {
    const dg = e.target.closest('[data-d]');
    if (dg && root.contains(dg)) { N.sel = Number(dg.dataset.d); return refresh(root, ctx); }
    const t = e.target.closest('button');
    if (!t || t.disabled || !root.contains(t)) return;
    const d = t.dataset, part = N.part, salon = N.salon;
    if (d.npart) { N.part = d.npart; N.sel = d.npart === 'hand' ? 2 : 0; N.say = null; return refresh(root, ctx); }
    if (d.nf !== undefined) { N.sel = Number(d.nf); return refresh(root, ctx); }
    if (d.nzoom) { N.zoom = d.nzoom; return paintTop(root, ctx); }
    if (d.nside) { N.side = d.nside === 'left' ? 'left' : 'right'; N.say = null; return refresh(root, ctx); }
    if (d.nsplit !== undefined) {
        if (!split()) {
            N.drafts[part + 'L'] = sanitizeDesign(N.drafts[part]);
            splitSides(salon, part);
            await save(ctx);
            ctx.toast(`${sideName(part, 'right')}和${sideName(part, 'left')}分開了，可以各自設計、各自計費`);
        } else {
            if (!(await ctx.confirm(`合併成左右同款，會以現在看的${sideName(part, N.side)}為準，另一隻的設計會被蓋掉。\n要合併嗎？`, { title: '左右同款', confirmLabel: '合併' }))) return;
            const keep = N.side;
            N.drafts[part] = sanitizeDesign(D());
            delete N.drafts[part + 'L'];
            mergeSides(salon, part, keep);
            await save(ctx);
            ctx.toast('已合併成左右同款');
        }
        return refresh(root, ctx);
    }
    if (d.nshape) setDigit({ shape: d.nshape });
    else if (d.nlen !== undefined) { setDigit({ len: Number(d.nlen) }); fixMaterial(); }
    else if (d.nmat) setDigit({ mat: d.nmat });
    else if (d.ncolor) { const [kind, hex] = d.ncolor.split(':'); setDigit({ [kind]: hex }); }
    else if (d.npat !== undefined) setDigit({ pattern: Number(d.npat) });
    else if (d.nfin !== undefined) setDigit({ finish: Number(d.nfin) });
    else if (d.ndec !== undefined) setDigit({ decor: Number(d.ndec) });
    else if (d.ncopy) {
        const keys = { all: null, form: ['shape', 'len', 'mat'], look: ['base', 'accent', 'pattern', 'finish', 'decor'] }[d.ncopy], src = D().digits[N.sel];
        D().digits = D().digits.map(x => (keys ? { ...x, ...Object.fromEntries(keys.map(k => [k, src[k]])) } : { ...src }));
        if (d.ncopy !== 'look') for (let k = 0; k < 5; k++) { const x = D().digits[k], b = baseOf(S(), part, k), want = LENGTHS[part][x.len].free - b.free; if (want >= 1 && maxExtension(x.mat, part, b.bedL) < want) x.mat = bestMaterial(part, b.bedL, want); }
        N.say = N.say?.kind === 'op' ? null : N.say;
    }
    else if (d.nsex) { salon.sex = d.nsex; await save(ctx); }
    else if (d.ntype) { salon.types[part] = d.ntype; await save(ctx); }
    else if (d.npreset) { const p = NATURAL_PRESETS.find(y => y.id === d.npreset), arr = S().natural[part]; arr.splice(0, 5, ...arr.map(() => p.pick(part))); await save(ctx); } // 直接改陣列（左右分開時它是這一隻自己的那份）
    else if (d.nbed !== undefined || d.nfree !== undefined || d.ncurve !== undefined) {
        const key = d.nbed !== undefined ? 'bed' : d.nfree !== undefined ? 'free' : 'curve';
        const arr = S().natural[part];
        arr[N.sel] = sanitizeNatural({ ...arr[N.sel], [key]: Number(d['n' + key]) }, part);
        await save(ctx);
    }
    else if (d.nnatall !== undefined) { const arr = S().natural[part], src = arr[N.sel]; arr.splice(0, 5, ...arr.map(() => ({ ...src }))); await save(ctx); }
    else if (d.nocc) N.occasion = d.nocc;
    else if (d.nnew !== undefined) { setD(defaultDesign(part)); N.say = null; N.sel = part === 'hand' ? 2 : 0; }
    else if (d.nlib) { const y = salon[part].designs.find(z => z.id === d.nlib); if (y) { setD(sanitizeDesign(y)); N.say = null; } }
    else if (d.ndel) { salon[part].designs = salon[part].designs.filter(y => y.id !== d.ndel); if (D().id === d.ndel) D().id = ''; await save(ctx); }
    else if (d.nsave !== undefined) { if (await saveDraft(ctx)) ctx.toast('已存進收藏'); }
    else if (d.nwear !== undefined) return wear(root, ctx);
    else if (d.nrefill !== undefined) {
        if (!ctx.salon) return;
        ST().wornAt = Date.now();
        await save(ctx);
        ctx.toast(`已補甲，延甲又能維持約 ${extensionStatus(salon, part, Date.now(), N.side)?.life ?? ''} 天`);
    }
    else if (d.nremove !== undefined) {
        if (!ctx.salon || !ST().worn) return;
        if (!(await ctx.confirm('卸掉延甲後，長度會回到你自己的指甲，甲型與顏色不變。\n要卸甲嗎？', { title: '卸甲', confirmLabel: '卸甲' }))) return;
        ST().worn = removeExtension(S(), ST().worn);
        ST().wornAt = 0;
        await save(ctx);
        ctx.toast('已卸甲');
    }
    else if (d.ndl !== undefined) return download(ctx);
    else if (d.nuse !== undefined) { if (N.say?.kind === 'rec') { setD(sanitizeDesign({ ...N.say.design, id: '' })); N.sel = featureAt(part); N.say = null; ctx.toast('已經換成推薦的款式，可以再調整'); } }
    else if (d.nrec !== undefined) return recommend(root, ctx);
    else if (d.nask !== undefined) return askOpinion(root, ctx);
    else return;
    refresh(root, ctx);
}

async function saveDraft(ctx) {
    const part = N.part, L = N.salon[part], copy = sanitizeDesign({ ...D(), id: D().id || newDesignId() });
    const i = L.designs.findIndex(x => x.id === copy.id);
    if (i < 0 && L.designs.length >= MAX_DESIGNS) { ctx.toast(`收藏滿了（最多 ${MAX_DESIGNS} 組），先刪掉一些`, 'error'); return null; }
    if (i >= 0) L.designs[i] = copy; else L.designs.unshift(copy);
    D().id = copy.id;
    await save(ctx);
    return copy;
}

// 戴上：做不到的擋下、先確認收藏放得下、再結帳（錢只在最後一步才扣），做好之後記下來，並換小人手上的顏色
async function wear(root, ctx) {
    const part = N.part, salon = S(), d = sanitizeDesign(D()), plans = plansOf(salon, d), st = ST(), pairs = split() ? 1 : 2;
    const badAt = plans.findIndex(p => !p.ok);
    if (badAt >= 0) return ctx.toast(`${DIGIT_NAMES[part][badAt]}：${plans[badAt].issues[0]}`, 'error');
    if (!ctx.salon && plans.some(p => p.need)) return ctx.toast('想延長得到美甲店才能做（約會 → 美甲店）', 'info');
    if (designSig(d) === designSig(st.worn)) return ctx.toast('現在戴著的就是這一組', 'info');
    if (!salon[part].designs.some(x => x.id === d.id) && salon[part].designs.length >= MAX_DESIGNS) return ctx.toast(`收藏滿了（最多 ${MAX_DESIGNS} 組），先刪掉一些再戴上`, 'error');
    const owned = st.worn, kept = keptDigits(salon, d, owned);
    const cost = ctx.salon ? costOf(salon, d, owned, pairs) : { total: 0 };
    if (cost.total > 0) {
        if (!(await ctx.confirm(`延甲 ${formatMoney(cost.ext)}、貼飾 ${formatMoney(cost.decor)}，共 ${formatMoney(cost.total)}（${scope()}）。\n要結帳嗎？`, { title: '結帳', confirmLabel: '結帳' }))) return;
        if (!(await ctx.charge(cost.total, `美甲店：${who()}的${cost.ext ? '延甲' : ''}${cost.ext && cost.decor ? '與' : ''}${cost.decor ? '貼飾' : ''}`))) return;
    }
    const copy = await saveDraft(ctx);
    // 延甲有新做或改過的就重新計時；只是改顏色與款式（延甲沒動）就接著算；沒有延甲就沒有時間
    const fresh = plans.some((p, i) => p.need && !kept[i]), prevAt = st.wornAt;
    st.worn = sanitizeDesign(copy);
    st.wornAt = plans.some(p => p.need) ? (fresh || !prevAt ? Date.now() : prevAt) : 0;
    await save(ctx);
    await ctx.setNailColor(nailColorOf(salon));
    if (ctx.salon) ctx.memory(`${ctx.userName || '對方'}在美甲店做了${who()}的美甲「${copy.name}」：${describeDesign(copy, salon, split() ? who() : null)}`, `在美甲店做了${who()}的美甲「${copy.name}」`, 0.5);
    ctx.toast(cost.total ? `已結帳，戴上「${copy.name}」` : `已經戴上「${copy.name}」`);
    if (root.isConnected) refresh(root, ctx);
}

// 設計圖：整隻手（腳）加上文字說明，可以照著畫在自己的手上
async function download(ctx) {
    const part = N.part, d = sanitizeDesign(D()), W = 900;
    let svg = bodySvg({ part, design: d, salon: S(), skin: ctx.skin(), sel: -1, side: N.side });
    const vb = /viewBox="([-\d. ]+)"/.exec(svg)[1].split(' ').map(Number), iw = 760, ih = Math.round(iw * vb[3] / vb[2]);
    svg = svg.replace('<svg ', `<svg width="${iw}" height="${ih}" `);
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    try {
        const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
        const lines = [];
        const cv = document.createElement('canvas'), g = cv.getContext('2d');
        const wrap = (text, font, maxW) => { g.font = font; const out = []; let cur = ''; for (const ch of String(text)) { if (g.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch; } else cur += ch; } if (cur) out.push(cur); return out; };
        const text = wrap(describeDesign(d, S()), '24px "Noto Sans TC", system-ui, sans-serif', W - 120);
        for (const l of text) lines.push(l);
        cv.width = W; cv.height = 190 + ih + 40 + lines.length * 36 + 90;
        g.fillStyle = '#f6f1e7'; g.fillRect(0, 0, W, cv.height);
        g.textAlign = 'center'; g.fillStyle = '#2a2622'; g.font = '700 50px "Noto Sans TC", system-ui, sans-serif'; g.fillText(d.name, W / 2, 84);
        g.font = '26px "Noto Sans TC", system-ui, sans-serif'; g.fillStyle = '#6b6258'; g.fillText(`${who()}的美甲・${d.by === 'char' ? '角色替你挑的' : '我自己設計的'}`, W / 2, 132);
        g.fillStyle = '#b4503f'; g.fillRect(W / 2 - 40, 150, 80, 4);
        g.drawImage(img, (W - iw) / 2, 190, iw, ih);
        g.textAlign = 'left'; g.fillStyle = '#2a2622'; g.font = '24px "Noto Sans TC", system-ui, sans-serif';
        lines.forEach((l, k) => g.fillText(l, 60, 190 + ih + 56 + k * 36));
        g.textAlign = 'center'; g.fillStyle = '#9a9186'; g.font = '22px "Noto Sans TC", system-ui, sans-serif'; g.fillText('SIIOS 約會・美甲設計圖（照著上色就能畫在自己的手上）', W / 2, cv.height - 30);
        cv.toBlob(b => {
            if (!b) return;
            const a = document.createElement('a');
            a.href = URL.createObjectURL(b); a.download = `美甲設計-${d.name}.png`;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        }, 'image/png');
    } catch (err) { console.warn('[Dating] 下載設計圖失敗：', err); ctx.toast('這台裝置暫時產生不了設計圖', 'error'); }
    finally { URL.revokeObjectURL(url); }
}

// 請角色依個性、膚色、手型、自然甲、場合與你現在的選擇推薦款式
async function recommend(root, ctx) {
    if (N.busy) return;
    const part = N.part, c = ctx.c, rel = ctx.rel(), day = ctx.dayKey(), key = part === 'hand' ? 'nails' : 'nailsFoot', stage = ctx.stage(), look = ctx.look(), skinHex = ctx.skin();
    if (rel.perk?.[key] === day) return ctx.toast(`今天已經請${c.name}挑過${PART_NAME[part]}的美甲了，明天再來吧`, 'info');
    N.busy = true; ctx.wait(true, `${c.name}正在替你挑${PART_NAME[part]}的美甲…`);
    try {
        const touched = designSig(D()) !== designSig(defaultDesign(part));
        const raw = await ctx.askAI(buildRecommendPrompt({
            charName: c.name, userName: ctx.userName, part, salon: S(), draftText: touched ? describeDesign(D(), S()) : '', occasionId: N.occasion, skinName: SKIN_NAMES[look.skin] || '',
            stage, dates: ctx.dates(), userLook: ctx.userLookText(), season: season()
        }), '請替我挑吧。', { maxTokens: 800 });
        const fb = fallbackRecommendation({ part, salon: S(), charId: c.id, personality: c.personality, charName: c.name, userName: ctx.userName, day, stageId: stage.id, occasionId: N.occasion, skinHex });
        const ai = raw ? parseRecommendation(raw, { part, salon: S() }) : null;
        const res = ai ? { ...ai, reasons: { ...fb.reasons, ...Object.fromEntries(Object.entries(ai.reasons).filter(([, v]) => v)) }, line: ai.line || fb.line } : fb;
        await ctx.markDone(key);
        N.say = { kind: 'rec', ...res };
        ctx.memory(`${c.name}在美甲店依你的膚色、${PART_NAME[part]}型與「${occasionOf(N.occasion).name}」，替${ctx.userName || '對方'}挑了${PART_NAME[part]}的美甲「${res.design.name}」：${describeDesign(res.design, S())}`, `替${ctx.userName || '對方'}挑了${PART_NAME[part]}的美甲「${res.design.name}」`, 0.55);
    } finally { N.busy = false; ctx.wait(false); }
    if (root.isConnected) refresh(root, ctx);
}

// 你自己設計好了，問問角色的意見
async function askOpinion(root, ctx) {
    if (N.busy) return;
    const part = N.part, c = ctx.c, rel = ctx.rel(), day = ctx.dayKey(), key = (part === 'hand' ? 'nails' : 'nailsFoot') + 'Opinion', stage = ctx.stage();
    if (rel.perk?.[key] === day) return ctx.toast(`今天已經問過${c.name}對${PART_NAME[part]}的意見了，明天再來吧`, 'info');
    N.busy = true; ctx.wait(true, `${c.name}正在看你的設計…`);
    try {
        const design = sanitizeDesign(D()), text = describeDesign(design, S());
        const raw = await ctx.askAI(buildSalonOpinionPrompt({ charName: c.name, userName: ctx.userName, design, salon: S(), occasionId: N.occasion, stage, dates: ctx.dates() }), '你覺得怎麼樣？', { maxTokens: 500 });
        const fb = fallbackSalonOpinion({ personality: c.personality, design, salon: S(), charName: c.name, stageId: stage.id, skinHex: ctx.skin() });
        const ai = raw ? parseOpinion(raw) : null;
        const line = ai?.line || fb.line, score = ai?.line ? (ai.score ?? fb.score) : fb.score;
        await ctx.markDone(key);
        N.say = { kind: 'op', line, score };
        ctx.memory(`${ctx.userName || '對方'}設計了${PART_NAME[part]}的美甲「${design.name}」（${text}），問${c.name}的意見。${c.name}說：${line.replace(/\n/g, ' ').slice(0, 60)}`, `對方問了${PART_NAME[part]}的美甲設計的意見`, 0.45);
    } finally { N.busy = false; ctx.wait(false); }
    if (root.isConnected) refresh(root, ctx);
}
