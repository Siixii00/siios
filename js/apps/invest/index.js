import Router from '../../router.js';
import { createElement, createToast } from '../../components.js';
import { SettingsDB, CharactersDB, UsersDB } from '../../db.js';
import APIClient from '../../api.js';
import { buildAppContext } from '../../core/app-context-builder.js';
import { saveInteractionMemory } from '../../core/memory-saver.js';
import { getBalance, charge, credit, formatMoney, WalletError } from '../../core/wallet.js';
import {askForm, askConfirm } from '../../core/dialogs.js';
import { fetchHeadlines, analyze, sectorBias, localDate } from './world-events.js';
import { ASSETS, FEE_RATE, SELL_COOLDOWN_MS, GAP_SHARE, HIST, metaOf, capFor, assetBias, newMarket, migrateMarket, advance, maxBuy, planBuy, planSell, dividendDue, liquidationValue, change24h } from './market.js';

// 投資模擬器：全部是虛構的標的與模擬行情，買賣直接用「支付」錢包的虛擬餘額，沒有任何真實金流或真實股價。
// 行情引擎、交易規則、配息與倒閉都在 market.js（純函式，有單元測試）；這裡只負責畫面與錢包。
const MARKET_KEY = 'invest_market';
const HOLD_KEY = 'invest_holdings';
const TRADES_KEY = 'invest_trades';
const STATS_KEY = 'invest_stats';
const EVENTS_KEY = 'invest_events';
const TICK_MS = 15000; // App 開著時，每 15 秒檢查一次有沒有新的行情點（行情點是每 5 分鐘一個）

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => formatMoney(Math.round(n));
const fmtPrice = n => n.toFixed(2);
const pct = n => (n >= 0 ? '+' : '') + n.toFixed(2) + '%';
const loadHoldings = async () => (await SettingsDB.get(HOLD_KEY)) || {};
const loadTrades = async () => (await SettingsDB.get(TRADES_KEY)) || [];
const loadStats = async () => ({ realized: 0, dividends: 0, ...((await SettingsDB.get(STATS_KEY)) || {}) });
const fmtWait = ms => (ms >= 3600000 ? Math.ceil(ms / 3600000) + ' 小時' : Math.ceil(ms / 60000) + ' 分鐘');

function spark(hist, w = 90, h = 32) {
    if (hist.length < 2) return '';
    const min = Math.min(...hist), max = Math.max(...hist), span = max - min || 1;
    const pts = hist.map((v, i) => (i / (hist.length - 1) * w).toFixed(1) + ',' + (h - 2 - (v - min) / span * (h - 4)).toFixed(1)).join(' ');
    const up = hist[hist.length - 1] >= hist[0];
    return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" class="iv-spark ${up ? 'up' : 'down'}"><polyline points="${pts}" fill="none" stroke-width="1.6"/></svg>`;
}

async function renderInvest() {
    const container = createElement('div', 'iv-app');
    let alive = true;
    let tab = 'market';
    let detail = null;
    let busy = false;
    let report = '';
    let days = ((await SettingsDB.get(EVENTS_KEY)) || {}).days || {};
    let bias = sectorBias(days);
    let world = { status: 'idle', error: '' };
    // 行情是時間的函數：把沒開 App 期間錯過的行情點一次補上（世界事件的影響依各行情點當天的事件算）
    let biasCache = new Map();
    const biasAt = ts => { const key = localDate(new Date(ts)); if (!biasCache.has(key)) biasCache.set(key, sectorBias(days, new Date(ts))); return biasCache.get(key); };
    let market = migrateMarket(await SettingsDB.get(MARKET_KEY));
    advance(market, Date.now(), biasAt);
    await SettingsDB.set(MARKET_KEY, market);
    let holdings = await loadHoldings();
    for (const h of Object.values(holdings)) { if (h.divAt === undefined) h.divAt = Date.now(); if (h.lastBuy === undefined) h.lastBuy = 0; } // 舊存檔沒有這兩個欄位
    let trades = await loadTrades();
    let stats = await loadStats();
    let cash = await getBalance();
    const user = (await UsersDB.getAll())[0] || null;

    const change = sym => change24h(market.assets[sym]);
    const price = sym => market.assets[sym].price;
    const holdingValue = () => Object.entries(holdings).reduce((s, [sym, h]) => s + h.qty * price(sym), 0);
    const holdingCost = () => Object.values(holdings).reduce((s, h) => s + h.qty * h.avgCost, 0);
    const saveAll = () => Promise.all([SettingsDB.set(HOLD_KEY, holdings), SettingsDB.set(TRADES_KEY, trades), SettingsDB.set(STATS_KEY, stats)]);

    // 倒閉的公司：持股依清算價換成現金（以狀態為準，不靠事件，所以中途關掉 App 也不會漏）
    async function settleDelisted() {
        for (const [sym, h] of Object.entries(holdings)) {
            const meta = metaOf(sym), a = market.assets[sym];
            if (!meta || a.status !== 'delisted') continue;
            const value = liquidationValue(h, a.price);
            if (value > 0) await credit(value, `${meta.name} 倒閉清算 × ${h.qty}`, { category: 'invest' });
            stats.realized += value - h.avgCost * h.qty;
            trades.push({ side: 'delist', sym, qty: h.qty, price: a.price, fee: 0, ts: Date.now() });
            trades = trades.slice(-300);
            delete holdings[sym];
            createToast(`${meta.name} 倒閉了，持股以清算價換回 ${money(value)}`, 'error');
        }
        await saveAll();
        cash = await getBalance();
    }

    // 配息：每滿一天每檔入帳一筆（只算整天，補算最多 30 天）
    async function settleDividends() {
        let total = 0;
        for (const [sym, h] of Object.entries(holdings)) {
            const meta = metaOf(sym);
            if (!meta || market.assets[sym].status !== 'listed') continue;
            const due = dividendDue(h, price(sym), meta);
            if (!due.days) continue;
            h.divAt = due.divAt;
            if (due.amount >= 1) { await credit(due.amount, `配息 ${sym} × ${h.qty}（${due.days} 天）`, { category: 'dividend' }); total += due.amount; stats.dividends += due.amount; }
        }
        if (total) { createToast(`配息入帳 ${money(total)}`, 'success'); cash = await getBalance(); }
        await saveAll();
    }

    function draw() {
        const scroll = container.querySelector('.iv-body')?.scrollTop || 0;
        const opened = [...container.querySelectorAll('details')].map(d => d.open);
        const total = cash + holdingValue();
        const unreal = holdingValue() - holdingCost();
        container.innerHTML = `
        <header class="iv-top"><button class="iv-icon" data-action="back">‹</button><h1>投資模擬器</h1><button class="iv-icon" data-action="reset" title="重置行情與持倉">↺</button></header>
        <section class="iv-summary">
            <div><span>總資產</span><strong>${money(total)}</strong></div>
            <div><span>現金</span><strong>${money(cash)}</strong></div>
            <div><span>未實現損益</span><strong class="${unreal >= 0 ? 'up' : 'down'}">${unreal >= 0 ? '+' : ''}${money(unreal)}</strong></div>
        </section>
        ${detail ? '' : `<nav class="iv-tabs">${[['market', '行情'], ['world', '世界'], ['hold', '持倉'], ['log', '紀錄']].map(([k, l]) => `<button data-action="tab" data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</nav>`}
        <main class="iv-body">${detail ? detailHtml() : tab === 'market' ? marketHtml() : tab === 'world' ? worldHtml() : tab === 'hold' ? holdHtml() : logHtml()}</main>
        <p class="iv-note">虛構標的與模擬行情，使用虛擬錢包，僅供娛樂，不構成任何投資建議。行情每 5 分鐘更新一次（沒開 App 也照算）、手續費 0.1%，每檔有持股上限；整體景氣有起伏，股票有可能倒閉。世界事件來自 Wikipedia 每日時事，對標的的影響是遊戲化的簡化。</p>`;
        container.querySelector('.iv-body').scrollTop = scroll;
        container.querySelectorAll('details').forEach((d, i) => { d.open = !!opened[i]; });
    }

    function rowHtml(m) {
        const a = market.assets[m.sym], c = change(m.sym), t = assetBias(m, bias), gone = a.status === 'delisted';
        return `<button class="iv-row" data-action="open" data-sym="${m.sym}">
            <div class="iv-name"><strong>${m.sym}${gone ? ' <em class="iv-badge">已下市</em>' : Math.abs(t) >= 0.005 ? ` <em class="iv-tag ${t > 0 ? 'up' : 'down'}">🌍${t > 0 ? '▲' : '▼'}</em>` : ''}</strong><span>${esc(m.name)} · ${m.sector}</span></div>
            ${spark(a.hist)}
            <div class="iv-px"><strong>${fmtPrice(a.price)}</strong><span class="${c >= 0 ? 'up' : 'down'}">${pct(c)}</span></div>
        </button>`;
    }

    function marketHtml() {
        const news = market.news.slice(0, 3).map(n => `<div class="iv-news ${n.up ? 'up' : 'down'}">${n.up ? '▲' : '▼'} ${esc(n.text)}</div>`).join('');
        const today = days[localDate()];
        const banner = today?.events?.length ? `<button class="iv-banner" data-action="tab" data-tab="world">🌍 今天有 ${today.events.length} 則世界事件影響市場，點此查看 ›</button>` : '';
        const group = (title, kind) => `<h2 class="iv-group">${title}</h2>` + ASSETS.filter(m => m.kind === kind).map(rowHtml).join('');
        return banner + (news ? `<div class="iv-newsbox">${news}</div>` : '') + group('基金（低風險、低報酬）', 'fund') + group('股票（高風險、高報酬）', 'stock');
    }

    function eventCard(ev) {
        const link = /^https?:\/\//.test(ev.url || '') ? `<a href="${esc(ev.url)}" target="_blank" rel="noopener noreferrer">閱讀來源 ↗</a>` : '';
        return `<article class="iv-event">
            <h3>${esc(ev.zh)}</h3>
            <div class="iv-chips">${ev.impacts.map(i => `<span class="iv-chip ${i.dir > 0 ? 'up' : 'down'}">${i.dir > 0 ? '▲' : '▼'} ${esc(i.sector)} ${'●'.repeat(i.strength)}</span>`).join('')}</div>
            ${ev.why ? `<p class="iv-why">${esc(ev.why)}</p>` : ''}
            ${ev.en ? `<details><summary>原始新聞</summary><p class="iv-en">${esc(ev.en)}</p>${link}</details>` : ''}
        </article>`;
    }

    function worldHtml() {
        const today = localDate(), day = days[today];
        const head = `<div class="iv-worldhead"><div><strong>${today} 世界事件</strong><span class="iv-muted">來源：Wikipedia 每日時事${day ? ' · ' + (day.source === 'ai' ? 'AI 分析' : '規則分析') : ''}</span></div><button class="iv-link" data-action="refresh-world" ${world.status === 'loading' ? 'disabled' : ''}>↻ 重新整理</button></div>`;
        if (world.status === 'loading') return head + '<div class="iv-empty"><div>🌍</div><p class="iv-muted">正在讀取今天的世界新聞並分析…</p></div>';
        if (world.status === 'error' && !day) return head + `<div class="iv-empty"><div>📡</div><p>暫時取不到新聞</p><p class="iv-muted">${esc(world.error)}</p></div>`;
        if (!day) return head + '<div class="iv-empty"><p class="iv-muted">尚未載入</p></div>';
        const note = day.source === 'rules' ? `<p class="iv-tip">${day.aiError ? 'AI 分析失敗（' + esc(day.aiError) + '），已改用關鍵字規則。' : '尚未設定 AI，目前用關鍵字規則分析（標題為英文原文）。到設定填寫 API 後按「重新整理」，就能得到中文摘要與更精準的產業判斷。'}</p>` : '';
        const sectors = Object.entries(bias).filter(([, v]) => Math.abs(v) >= 0.005).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
        const overview = sectors.length ? `<div class="iv-overview"><strong>板塊影響（含前兩天延續）</strong><div class="iv-chips">${sectors.map(([k, v]) => `<span class="iv-chip ${v > 0 ? 'up' : 'down'}">${v > 0 ? '▲' : '▼'} ${esc(k)} ${pct(v * 100)}</span>`).join('')}</div></div>` : '';
        const list = day.events.length ? day.events.map(eventCard).join('') : '<div class="iv-empty"><p class="iv-muted">今天沒有明顯影響市場的事件，行情以隨機波動為主。</p></div>';
        return head + note + overview + list;
    }

    function holdHtml() {
        const rows = Object.entries(holdings).filter(([, h]) => h.qty > 0).map(([sym, h]) => {
            const meta = metaOf(sym);
            const pl = (price(sym) - h.avgCost) * h.qty, plPct = (price(sym) / h.avgCost - 1) * 100;
            return `<button class="iv-row" data-action="open" data-sym="${sym}">
                <div class="iv-name"><strong>${sym}</strong><span>${esc(meta.name)} · ${h.qty} 股 · 均價 ${fmtPrice(h.avgCost)}</span></div>
                <div class="iv-px"><strong>${money(h.qty * price(sym))}</strong><span class="${pl >= 0 ? 'up' : 'down'}">${pl >= 0 ? '+' : ''}${money(pl)}（${pct(plPct)}）</span></div>
            </button>`;
        }).join('');
        return `
        <p class="iv-muted">已實現損益：<strong class="${stats.realized >= 0 ? 'up' : 'down'}">${stats.realized >= 0 ? '+' : ''}${money(stats.realized)}</strong>　累計配息：<strong class="up">${money(stats.dividends)}</strong></p>
        ${rows || '<div class="iv-empty"><div>📈</div><p>還沒有持倉</p><p class="iv-muted">到「行情」挑一檔標的買買看。</p></div>'}
        <button class="iv-primary iv-wide" data-action="review" ${busy ? 'disabled' : ''}>${busy ? '點評中…' : '請朋友點評我的投資組合'}</button>
        ${report ? `<div class="iv-report">${esc(report)}</div>` : ''}`;
    }

    function logHtml() {
        if (!trades.length) return '<div class="iv-empty"><p class="iv-muted">還沒有任何交易</p></div>';
        const label = { buy: ['down', '買入'], sell: ['up', '賣出'], delist: ['down', '清算'] };
        return trades.slice().reverse().map(t => { const [cls, text] = label[t.side] || label.sell; return `<div class="iv-log"><span><strong class="${cls}">${text}</strong> ${t.sym} × ${t.qty} @ ${fmtPrice(t.price)}</span><span class="iv-muted">${new Date(t.ts).toLocaleString('zh-TW', { hour12: false, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div>`; }).join('');
    }

    function detailHtml() {
        const meta = metaOf(detail), a = market.assets[detail], c = change(detail), h = holdings[detail];
        const gone = a.status === 'delisted';
        const wait = h && h.lastBuy ? h.lastBuy + SELL_COOLDOWN_MS - Date.now() : 0;
        const held = h?.qty || 0;
        const cap = capFor(meta), room = Math.max(0, Math.floor(cap / a.price) - held);
        return `
        <button class="iv-link" data-action="close">‹ 回到列表</button>
        <h2 class="iv-title">${detail} <small>${esc(meta.name)}</small></h2>
        <div class="iv-big">${fmtPrice(a.price)} <span class="${c >= 0 ? 'up' : 'down'}">${pct(c)}</span></div>
        <div class="iv-chart">${spark(a.hist, 320, 140)}</div>
        <p class="iv-muted">${meta.sector} · 最近 24 小時 · 區間 ${fmtPrice(Math.min(...a.hist))} ~ ${fmtPrice(Math.max(...a.hist))}</p>
        <p class="iv-info">${meta.kind === 'fund' ? '基金' : '股票'}　持股上限 ${money(cap)}（還能買 ${room} 股）　${meta.yield ? `每天配息約 ${(meta.yield * 100).toFixed(2)}%` : '不配息'}${meta.bankrupt ? '　⚠ 有倒閉風險' : ''}</p>
        ${gone ? '<p class="iv-tip">這家公司已經下市，幾天後會重新上市；原本的持股已依清算價換回現金。</p>' : ''}
        ${relatedHtml(meta)}
        <p>${held ? `持有 <strong>${held}</strong> 股，均價 ${fmtPrice(h.avgCost)}，市值 ${money(held * a.price)}` : '尚未持有'}</p>
        ${wait > 0 ? `<p class="iv-muted">剛買進的標的要再等 ${fmtWait(wait)} 才能賣出。</p>` : ''}
        <div class="iv-trade"><button class="iv-buy" data-action="buy" ${gone ? 'disabled' : ''}>買入</button><button class="iv-sell" data-action="sell" ${held && !gone && wait <= 0 ? '' : 'disabled'}>賣出</button></div>`;
    }

    function relatedHtml(meta) {
        const evs = (days[localDate()]?.events || []).filter(e => e.impacts.some(i => i.sector === meta.key || i.sector === '大盤'));
        return evs.length ? `<div class="iv-related"><strong>今日影響這檔的事件</strong>${evs.map(eventCard).join('')}</div>` : '';
    }

    // 跳空：事件公布當下，先反映一部分目標漲跌幅（每天只做一次）
    function applyGap(date) {
        if (market.gapDate === date || !days[date]) return;
        market.gapDate = date;
        const todayBias = sectorBias({ [date]: days[date] });
        let moved = 0;
        ASSETS.forEach(meta => {
            const t = assetBias(meta, todayBias), a = market.assets[meta.sym];
            if (!t || a.status !== 'listed') return;
            a.price = Math.max(0.5, a.price * (1 + GAP_SHARE * t));
            a.hist.push(a.price);
            if (a.hist.length > HIST) a.hist.shift();
            moved++;
        });
        if (moved) market.news.unshift({ sym: '', up: true, text: '今日世界事件公布，相關板塊跳空反應', ts: Date.now() });
    }

    async function loadWorld(force = false) {
        const today = localDate();
        if (!force && days[today]) { applyGap(today); return; }
        world = { status: 'loading', error: '' };
        if (alive) draw();
        try {
            const res = await analyze(await fetchHeadlines());
            days[today] = { events: res.events, source: res.source, aiError: res.aiError || '', fetchedAt: Date.now() };
            days = Object.fromEntries(Object.keys(days).sort().slice(-7).map(k => [k, days[k]]));
            biasCache = new Map();
            bias = sectorBias(days);
            applyGap(today);
            await Promise.all([SettingsDB.set(EVENTS_KEY, { days }), SettingsDB.set(MARKET_KEY, market)]);
            world = { status: 'ok', error: '' };
        } catch (e) {
            world = { status: 'error', error: e.message };
        }
        if (alive) draw();
    }

    async function trade(side) {
        if (busy) return;
        const sym = detail, meta = metaOf(sym);
        if (market.assets[sym].status !== 'listed') return createToast('這家公司已經下市了', 'error');
        const held = holdings[sym]?.qty || 0;
        const maxQty = side === 'buy' ? maxBuy(meta, price(sym), cash, held) : held;
        const form = await askForm({
            title: (side === 'buy' ? '買入 ' : '賣出 ') + sym,
            hint: `現價 ${fmtPrice(price(sym))} · ${side === 'buy' ? `最多可買 ${maxQty} 股（持股上限 ${money(capFor(meta))}）` : `持有 ${held} 股`} · 手續費 ${FEE_RATE * 100}%`,
            fields: [{ key: 'qty', label: '股數', type: 'number', required: true, placeholder: '輸入股數' }],
            submitLabel: side === 'buy' ? '買入' : '賣出'
        });
        if (!form) return;
        const qty = form.qty;
        busy = true;
        try {
            await settleDividends(); // 先把已經累積的配息領掉，之後才改持股
            cash = await getBalance();
            const p = price(sym); // 以送出當下的價格成交
            const now = Date.now();
            if (side === 'buy') {
                const r = planBuy({ meta, price: p, qty, cash, holding: holdings[sym], now });
                await charge(r.total, `買入 ${sym} × ${qty}`, { category: 'invest' });
                holdings[sym] = r.holding;
                trades.push({ side, sym, qty, price: p, fee: r.fee, ts: now });
            } else {
                const r = planSell({ price: p, qty, holding: holdings[sym], now });
                await credit(r.net, `賣出 ${sym} × ${qty}`, { category: 'invest' });
                stats.realized += r.realized;
                if (r.holding) holdings[sym] = r.holding; else delete holdings[sym];
                trades.push({ side, sym, qty, price: p, fee: r.fee, ts: now });
            }
            trades = trades.slice(-300);
            await saveAll();
            createToast((side === 'buy' ? '已買入 ' : '已賣出 ') + sym + ' × ' + qty, 'success');
        } catch (e) {
            createToast(e instanceof WalletError ? e.message : e.message || '交易失敗', 'error');
        } finally {
            busy = false;
            cash = await getBalance();
            if (alive) draw();
        }
    }

    async function review() {
        const list = Object.entries(holdings).filter(([, h]) => h.qty > 0);
        if (!list.length) return createToast('先買一些標的再請朋友點評', 'error');
        const characters = await CharactersDB.getAll();
        if (!characters.length) return createToast('還沒有角色可以點評', 'error');
        const s = await APIClient.getSettings();
        if (!s.api_url || !s.api_key) return createToast('請先到設定填寫 API', 'error');
        const form = await askForm({ title: '請誰來點評？', fields: [{ key: 'id', label: '朋友', type: 'select', options: characters.map(c => ({ value: c.id, label: c.name })) }], submitLabel: '請 TA 點評' });
        if (!form) return;
        busy = true; draw();
        try {
            const total = cash + holdingValue();
            const lines = list.map(([sym, h]) => `${sym} ${metaOf(sym).name}：${h.qty} 股，均價 ${fmtPrice(h.avgCost)}，現價 ${fmtPrice(price(sym))}（${pct((price(sym) / h.avgCost - 1) * 100)}）`).join('\n');
            const context = await buildAppContext({ characterId: form.id });
            const system = (context.systemPrompt || '') + '\n\n你是這個角色本人，用第一人稱、符合性格與說話方式，使用繁體中文。使用者在玩一個用虛擬金錢、虛構標的的投資模擬遊戲，請以朋友的口吻點評他的投資組合（3~5 句，可以調侃、鼓勵或提醒分散風險），明確把這當成遊戲，不要提供真實投資建議，不要提到自己是 AI。';
            report = await APIClient.complete([{ role: 'system', content: system }, { role: 'user', content: `我的投資組合（總資產 ${money(total)}，現金 ${money(cash)}，已實現損益 ${money(stats.realized)}，累計配息 ${money(stats.dividends)}）：\n${lines}\n你覺得怎麼樣？` }], { temperature: 0.9, maxTokens: 400 });
            const name = context.character?.name || '朋友';
            report = name + '：' + report;
            saveInteractionMemory({ characterId: form.id, userId: user?.id || '', sourceApp: 'invest', sourceType: 'interaction', sourceSubtype: 'social', content: `${user?.name || '使用者'}在投資模擬遊戲裡持有 ${list.map(([s2]) => s2).join('、')}，我點評了他的投資組合。`, importance: 0.3 });
        } catch (e) {
            createToast('點評失敗：' + e.message, 'error');
        } finally { busy = false; if (alive) draw(); }
    }

    async function onClick(e) {
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        const a = btn.dataset.action;
        if (a === 'back') return Router.back();
        if (a === 'tab') { tab = btn.dataset.tab; return draw(); }
        if (a === 'open') { detail = btn.dataset.sym; return draw(); }
        if (a === 'close') { detail = null; return draw(); }
        if (a === 'buy' || a === 'sell') return trade(a);
        if (a === 'review') return review();
        if (a === 'refresh-world') return loadWorld(true);
        if (a === 'reset') {
            if (!await askConfirm('重置行情、持倉與交易紀錄？（錢包餘額不會變動，持股也不會換回現金）')) return;
            market = newMarket(Date.now()); applyGap(localDate()); holdings = {}; trades = []; stats = { realized: 0, dividends: 0 }; report = ''; detail = null;
            await Promise.all([SettingsDB.set(MARKET_KEY, market), SettingsDB.set(HOLD_KEY, holdings), SettingsDB.set(TRADES_KEY, trades), SettingsDB.set(STATS_KEY, stats)]);
            draw();
        }
    }

    let lastDate = localDate();
    let lastDiv = Date.now();
    const timer = setInterval(async () => {
        if (localDate() !== lastDate) { lastDate = localDate(); loadWorld(); }
        const before = market.t;
        advance(market, Date.now(), biasAt);
        if (market.t === before || busy) return;
        await SettingsDB.set(MARKET_KEY, market);
        if (Date.now() - lastDiv > 60000) { lastDiv = Date.now(); await settleDividends().catch(() => {}); }
        await settleDelisted().catch(() => {});
        if (alive) draw();
    }, TICK_MS);

    container.addEventListener('click', onClick);
    await settleDelisted().catch(() => {});
    await settleDividends().catch(() => {});
    draw();
    loadWorld();
    return { element: container, cleanup: () => { alive = false; clearInterval(timer); SettingsDB.set(MARKET_KEY, market); } };
}

export default {
    id: 'invest',
    name: '投資模擬器',
    icon: 'show_chart',
    routes: [{ path: '/invest', render: renderInvest }],
    navItem: { label: '投資模擬器', icon: 'show_chart', path: '/invest', showInNav: true, order: 124 },
    stylesPath: 'js/apps/invest/style.css'
};
