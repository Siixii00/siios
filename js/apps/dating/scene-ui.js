// 場景玩法：菜單（咖啡廳、餐廳、夜市）、電影院節目單、超市買菜、一起做飯、看電視、美甲店與百貨公司（設計器）。
// ctx 是 index.js 給的工具，這個檔案不直接碰別的資料。選好的東西都交給 ctx.act()，變成約會裡的一個動作，由角色自然地回應。
import {
    CAFE_MENU, RESTAURANT_MENU, MARKET_MENU, GROCERY, RECIPES, tvGuide, tasteScore, recommend, fallbackReaction, buildRecommendPrompt, parsePicks,
    orderText, recipeNeeds, canCook, missingFor, cook, addToPantry, sanitizePantry
} from './menus.js';
import { loadNowShowing } from './movies.js';
import { esc, renderNarration } from './dating-data.js';
import { createStage } from './three-stage.js';
import { buildTable } from './three-models.js';

// 每個場景可以玩的東西（出現在約會面板的「這裡可以玩」）
const HOME = [{ id: 'tv', label: '看電視', icon: 'fa-tv' }, { id: 'cook', label: '一起做飯', icon: 'fa-utensils' }];
export const PLAYS = {
    cafe: [{ id: 'cafe', label: '看菜單', icon: 'fa-mug-hot' }],
    restaurant: [{ id: 'restaurant', label: '看菜單', icon: 'fa-utensils' }],
    market: [{ id: 'market', label: '逛攤位', icon: 'fa-store' }],
    cinema: [{ id: 'cinema', label: '看節目單', icon: 'fa-ticket-alt' }],
    supermarket: [{ id: 'grocery', label: '買菜', icon: 'fa-shopping-basket' }],
    nailsalon: [{ id: 'salon', label: '做美甲', icon: 'fa-hand-sparkles' }],
    mall: [{ id: 'shop-outfit', label: '服飾店', icon: 'fa-tshirt' }, { id: 'shop-jewelry', label: '珠寶櫃', icon: 'fa-gem' }, { id: 'shop-makeup', label: '美妝櫃', icon: 'fa-magic' }],
    home: HOME, newhome: HOME
};
export const playsFor = sceneId => PLAYS[sceneId] || [];

export async function openPlay(play, ctx) {
    if (play === 'cafe') return chooser(ctx, { title: `${ctx.scene.name}的菜單`, what: '點餐', verb: '點了', items: CAFE_MENU, maxPick: 4, table: true });
    if (play === 'restaurant') return chooser(ctx, { title: '餐廳的菜單', what: '點餐', verb: '點了', items: RESTAURANT_MENU, maxPick: 5, table: true });
    if (play === 'market') return chooser(ctx, { title: '夜市的小吃', what: '買小吃', verb: '買了', items: MARKET_MENU, maxPick: 5, table: true });
    if (play === 'cinema') return cinema(ctx);
    if (play === 'grocery') return grocery(ctx);
    if (play === 'tv') return chooser(ctx, { title: '今天的電視節目', what: '選節目', verb: '打開電視，看了', items: tvGuide(ctx.day(), ctx.slotId).map(p => ({ ...p, name: `${p.name}`, desc: `${p.group}・${p.desc}`, group: '今晚的節目' })), maxPick: 1, pay: false });
    if (play === 'cook') return cooking(ctx);
    if (play === 'salon') return ctx.openDesign('nails');
    const shop = { 'shop-outfit': 'outfit', 'shop-jewelry': 'jewelry', 'shop-makeup': 'makeup' }[play];
    if (shop) return ctx.openDesign(shop);
}

// 請角色從清單裡挑：有 AI 問 AI，沒有（或挑不出來）就用依口味的備用
async function recommendBy(ctx, items, n, what) {
    const fb = recommend(items, ctx.style(), n, { charId: ctx.c.id, day: ctx.day() });
    const raw = await ctx.askAI(buildRecommendPrompt({ charName: ctx.c.name, userName: ctx.userName, what, items, n, stage: ctx.stage(), affection: ctx.affection(), scene: ctx.scene.name }), '請推薦吧。');
    const r = raw ? parsePicks(raw, items, n) : null;
    return r && r.items.length ? { items: r.items, line: r.line } : { items: fb, line: '' };
}

// 通用的選擇面板：我來選／請角色推薦／我選給角色。o：title、what、verb、items、maxPick、qty（可以選幾份）、pay、perPerson、table（3D 餐桌）、
// modes、footer／bindFooter、onConfirm（自訂確認；沒給就交給 ctx.act）
function chooser(ctx, o) {
    const c = ctx.c, groups = [...new Set(o.items.map(i => i.group))];
    const modes = o.modes || [['me', '我來選'], ['char', `請${c.name}推薦`], ['forchar', `我選給${c.name}`]];
    const S = { mode: 'me', group: groups[0], sel: new Map(), say: '', busy: false, stage: null };
    const sheet = ctx.openSheet(`<div class="sc"><h3 class="dt-sub">${esc(o.title)}</h3>${o.table ? '<div class="sc-stage" hidden></div>' : ''}<div class="sc-body"></div></div>`, '先不要');
    const body = sheet.querySelector('.sc-body');
    const picked = () => [...S.sel.entries()].map(([id, n]) => ({ it: o.items.find(i => i.id === id), n })).filter(x => x.it);
    const amount = () => picked().reduce((s, x) => s + x.it.price * (o.qty ? x.n : 1), 0) * (o.perPerson || 1);
    const count = () => picked().reduce((s, x) => s + (o.qty ? x.n : 1), 0);

    const update3d = () => {
        if (!S.stage) return;
        S.stage.show(buildTable(S.stage.THREE, picked().map(x => x.it)));
    };
    const paint = () => {
        const n = count(), sum = amount();
        body.innerHTML = `
        <div class="sc-modes">${modes.map(([k, l]) => `<button class="dt-act-btn${S.mode === k ? ' dt-pick' : ''}" data-scmode="${k}">${esc(l)}</button>`).join('')}</div>
        ${S.busy ? `<p class="dt-muted dt-center">${esc(c.name)}正在想…</p>` : S.say ? `<div class="dt-bubble sc-say">${renderNarration(S.say)}</div>` : S.mode === 'forchar' ? `<p class="dt-muted">選好之後，看${esc(c.name)}的反應。</p>` : ''}
        ${groups.length > 1 ? `<div class="sc-groups">${groups.map(g => `<button class="dt-act-btn${S.group === g ? ' dt-pick' : ''}" data-scgroup="${esc(g)}">${esc(g)}</button>`).join('')}</div>` : ''}
        <div class="sc-grid">${o.items.filter(i => i.group === S.group).map(it => {
            const q = S.sel.get(it.id) || 0;
            return `<button class="sc-card${q ? ' on' : ''}" data-scitem="${it.id}"><span class="sc-ic">${it.icon}</span><b>${esc(it.name)}</b><small>${it.price ? '$' + it.price : '免費'}${it.tags?.length ? ' · ' + esc(it.tags.join('、')) : ''}</small>${it.desc ? `<em>${esc(it.desc)}</em>` : ''}${q && o.qty ? `<span class="sc-qty">×${q}<i data-scminus="${it.id}">－</i></span>` : q ? '<span class="sc-qty">✓</span>' : ''}</button>`;
        }).join('')}</div>
        <div class="sc-bar"><span>已選 ${n} 樣${sum ? ` · $${sum}${o.perPerson > 1 ? `（${o.perPerson} 人）` : ''}` : ''}</span>${o.table ? `<button class="dt-act-btn" data-sc3d>${S.stage ? '收起餐桌' : '3D 餐桌'}</button>` : ''}<button class="dt-primary sc-ok" data-scok${n && !S.busy ? '' : ' disabled'}>${esc(o.confirmLabel || '就這樣')}</button></div>
        ${o.footer || ''}`;
        o.bindFooter?.(body);
    };

    const setMode = async mode => {
        S.mode = mode; S.sel = new Map(); S.say = '';
        if (mode === 'char') {
            S.busy = true; paint();
            const n = o.recommendCount || Math.min(o.maxPick, 3);
            const r = await recommendBy(ctx, o.items, n, o.what);
            S.busy = false; S.sel = new Map(r.items.map(i => [i.id, 1]));
            S.say = r.line || `（${c.name}想了想）「這幾樣應該不錯。」`;
            S.group = r.items[0]?.group || S.group;
            update3d();
        }
        paint();
    };
    const confirm = async () => {
        const list = picked();
        if (!list.length || S.busy) return;
        const items = list.map(x => x.it), sum = amount();
        S.busy = true; paint();
        if (o.pay !== false && sum > 0 && !(await ctx.charge(sum, `${ctx.scene.name}：${o.what}`))) { S.busy = false; return paint(); }
        const names = o.qty ? list.map(x => `${x.it.name}×${x.n}`).join('、') : items.map(i => i.name).join('、');
        const shown = o.qty ? list.map(x => `${x.it.icon}${x.it.name}×${x.n}`).join('、') : orderText(items);
        if (o.onConfirm) { await o.onConfirm({ list, items, names, shown, amount: sum, mode: S.mode, say: S.say }); S.busy = false; return; }
        let action;
        if (S.mode === 'me') action = { display: `（${o.verb}：${shown}）`, api: `（我${o.verb}：${names}）`, base: 1 };
        else if (S.mode === 'char') action = { display: `（請${c.name}推薦，${o.verb}：${shown}）`, api: `（我請你推薦，我們${o.verb}：${names}。${S.say ? `你推薦的時候說：${S.say.replace(/\n/g, ' ')}` : ''}）`, base: 2 };
        else { const r = fallbackReaction({ items, style: ctx.style(), charName: c.name, stageId: ctx.stage().id }); action = { display: `（替${c.name}選了：${shown}）`, api: `（我替你選了：${names}，想看看你的反應）`, base: r.delta, fallback: r.text }; }
        ctx.closeSheet();
        await ctx.act({ ...action, kind: 'action' });
    };

    sheet.addEventListener('click', async e => {
        if (S.busy) return;
        const minus = e.target.closest('[data-scminus]');
        if (minus) { e.stopPropagation(); const id = minus.dataset.scminus, q = (S.sel.get(id) || 0) - 1; q > 0 ? S.sel.set(id, q) : S.sel.delete(id); update3d(); return paint(); }
        const t = e.target.closest('button');
        if (!t || t.disabled) return;
        const d = t.dataset;
        if (d.scmode) return setMode(d.scmode);
        if (d.scgroup) { S.group = d.scgroup; return paint(); }
        if (d.scok !== undefined) return confirm();
        if (d.sc3d !== undefined) {
            const host = sheet.querySelector('.sc-stage');
            if (S.stage) { S.stage.dispose(); S.stage = null; host.hidden = true; host.innerHTML = ''; return paint(); }
            host.hidden = false; host.textContent = '3D 載入中…';
            try { S.stage = await createStage(host, { height: 210, cam: [0, 3.2, 9.5], look: [0, 0, 0] }); update3d(); } catch (err) { console.warn('[Dating] 3D 餐桌失敗：', err); host.hidden = true; ctx.toast('這台裝置暫時開不了 3D', 'info'); }
            return paint();
        }
        if (d.scitem) {
            const id = d.scitem, q = S.sel.get(id) || 0;
            if (S.mode === 'char') { S.mode = 'me'; S.say = ''; }
            if (o.qty) S.sel.set(id, Math.min(9, q + 1));
            else if (o.maxPick === 1) S.sel = new Map([[id, 1]]);
            else if (q) S.sel.delete(id);
            else if (S.sel.size >= o.maxPick) return ctx.toast(`最多選 ${o.maxPick} 樣`, 'info');
            else S.sel.set(id, 1);
            update3d(); paint();
        }
    });
    paint();
}

// ───── 電影院 ─────
async function cinema(ctx) {
    const { list, source, error } = await loadNowShowing({ db: ctx.db });
    const real = source === 'tmdb';
    chooser(ctx, {
        title: real ? '電影院・這週上映中' : '電影院・這週的片單（經典重映）', what: '選片', verb: '買了票，一起看', items: list.map(m => ({ ...m, group: '這週的片單' })), maxPick: 1, perPerson: 2, confirmLabel: '買兩張票',
        footer: `<details class="sc-tmdb"><summary>${real ? '片單來源：TMDB（一週更新一次）' : '想看真實上映中的電影？'}</summary>
            <p class="dt-muted">${error ? `暫時取不到上映中的片單（${esc(error)}），先用經典片單。` : ''}到 themoviedb.org 免費申請 API 金鑰（設定 → API），貼在這裡，片單就會換成這一週真正上映中的電影。金鑰只存在這支手機裡，只會送給 TMDB。</p>
            <input type="text" id="sc-tmdb" placeholder="TMDB API 金鑰（v3）" autocomplete="off" spellcheck="false"><button class="dt-act-btn" id="sc-tmdb-save">儲存並更新</button></details>`,
        bindFooter: body => {
            const save = body.querySelector('#sc-tmdb-save');
            if (save) save.onclick = async () => {
                await ctx.db.set('tmdb_api_key', body.querySelector('#sc-tmdb').value.trim());
                await ctx.db.set('cinema_cache', null);
                ctx.closeSheet(); cinema(ctx);
            };
        }
    });
}

// ───── 超市：買的食材放進儲藏，回家可以做飯 ─────
async function grocery(ctx) {
    const pantry = sanitizePantry(await ctx.db.get('dating_pantry'));
    const have = Object.entries(pantry).map(([id, n]) => `${GROCERY.find(g => g.id === id)?.name}×${n}`).join('、');
    chooser(ctx, {
        title: '超市', what: '買菜', verb: '買了', items: GROCERY, maxPick: 9, qty: true, recommendCount: 4, confirmLabel: '結帳',
        modes: [['me', '我來挑'], ['char', `請${ctx.c.name}推薦`]],
        footer: `<p class="dt-muted">家裡的儲藏：${esc(have || '空的')}。買的食材會放進去，回家可以一起做飯。</p>`,
        onConfirm: async ({ list, names, shown, mode, say }) => {
            const next = addToPantry(sanitizePantry(await ctx.db.get('dating_pantry')), Object.fromEntries(list.map(x => [x.it.id, x.n])));
            await ctx.db.set('dating_pantry', next);
            ctx.closeSheet();
            await ctx.act({ display: `（${mode === 'char' ? `請${ctx.c.name}推薦，` : ''}一起買了：${shown}）`, api: `（我們在超市買了：${names}，打算帶回家做飯。${mode === 'char' && say ? `你推薦的時候說：${say.replace(/\n/g, ' ')}` : ''}）`, base: 2, kind: 'action' });
        }
    });
}

// ───── 在家一起做飯 ─────
async function cooking(ctx) {
    const c = ctx.c, pantry = sanitizePantry(await ctx.db.get('dating_pantry'));
    const S = { recipe: null, who: 'together' };
    const sheet = ctx.openSheet('<div class="sc"><h3 class="dt-sub">一起做飯</h3><div class="sc-body"></div></div>', '先不要');
    const body = sheet.querySelector('.sc-body');
    const have = Object.entries(pantry).map(([id, n]) => `${GROCERY.find(g => g.id === id)?.name}×${n}`).join('、');
    const paint = () => {
        body.innerHTML = `
        <p class="dt-muted">家裡的儲藏：${esc(have || '空的（到超市買食材，或做最簡單的泡麵）')}</p>
        <div class="sc-grid">${RECIPES.map(r => {
            const ok = canCook(r, pantry), miss = missingFor(r, pantry);
            return `<button class="sc-card${S.recipe === r.id ? ' on' : ''}${ok ? '' : ' sc-off'}" data-recipe="${r.id}"${ok ? '' : ' disabled'}><span class="sc-ic">${r.icon}</span><b>${esc(r.name)}</b><small>${recipeNeeds(r).map(x => `${x.name}×${x.n}`).join('、') || '什麼食材都不用'}</small><em>${ok ? esc(r.desc) : `還缺：${esc(miss.join('、'))}`}</em></button>`;
        }).join('')}</div>
        <div class="sc-modes">${[['me', '我來做'], ['char', `${c.name}來做`], ['together', '一起做']].map(([k, l]) => `<button class="dt-act-btn${S.who === k ? ' dt-pick' : ''}" data-who="${k}">${esc(l)}</button>`).join('')}</div>
        <div class="sc-bar"><span>${S.recipe ? esc(RECIPES.find(r => r.id === S.recipe).name) : '選一道菜'}</span><button class="dt-primary sc-ok" data-cook${S.recipe ? '' : ' disabled'}>開始做</button></div>`;
    };
    sheet.addEventListener('click', async e => {
        const t = e.target.closest('button');
        if (!t || t.disabled) return;
        if (t.dataset.recipe) { S.recipe = t.dataset.recipe; return paint(); }
        if (t.dataset.who) { S.who = t.dataset.who; return paint(); }
        if (t.dataset.cook === undefined || !S.recipe) return;
        const r = RECIPES.find(x => x.id === S.recipe);
        await ctx.db.set('dating_pantry', cook(pantry, r));
        const who = { me: ['我做', '我下廚，你在旁邊看'], char: [`${c.name}做`, '你下廚，我在旁邊看'], together: ['一起做', '我們一起下廚'] }[S.who];
        const liked = tasteScore([r], ctx.style()) > 0.25;
        ctx.closeSheet();
        await ctx.act({ display: `（${who[0]}了${r.icon}${r.name}）`, api: `（${who[1]}，做了${r.name}。${r.desc}。）`, base: 2, kind: 'action', fallback: `（${c.name}把${r.name}端上桌，嚐了一口）「${liked ? '好吃！你的手藝真好。' : '嗯，還不錯。'}」` });
    });
    paint();
}
