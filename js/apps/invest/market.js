// 投資模擬器的行情引擎與交易規則（純函式，不碰畫面與資料庫；全部是虛構標的與模擬行情，不是真實股價，也不構成任何投資建議）。
// 行情是「時間的函數」：每 5 分鐘一個點，用種子＋點的編號算出隨機數，所以不管 App 開著、關著、多久開一次，同一個時間點的價格都一樣。
// 沒有固定的「基準價」讓價格被拉回來（舊版的漏洞），也沒有可以盯盤的結構性優勢；賺錢靠長期的正報酬（有風險、有上限）。
export const STEP_MS = 5 * 60000;
export const DAY_MS = 86400000;
export const STEPS_PER_DAY = DAY_MS / STEP_MS; // 288
export const MAX_CATCHUP_DAYS = 60;            // 很久沒開 App，最多補 60 天的行情
export const HIST = STEPS_PER_DAY;             // 走勢圖保留最近 24 小時
export const FEE_RATE = 0.001;
export const SELL_COOLDOWN_MS = 30 * 60000;    // 買進同一檔後 30 分鐘內不能賣出
export const STOCK_CAP = 15000;                // 單一股票的持股市值上限
export const FUND_CAP = 40000;                 // 單一基金的持股市值上限
export const LIQUIDATION = 0.1;                // 公司倒閉：以倒閉前價格的 10% 清算
export const RELIST_DAYS = 3;
export const RELIST_PRICE = 0.6;               // 重新上市的價格 = 原始價 × 0.6
export const GAP_SHARE = 0.4;                  // 世界事件公布當下先反映 40%，其餘 60% 在當天慢慢消化
const MIN_PRICE = 0.5;
const REGIME_KEEP = 0.97, REGIME_NOISE = 0.0007; // 整體景氣（牛熊）：每天一個 AR(1)，半衰期約 23 天
const JUMP_PER_DAY = 0.3;                         // 個股每天平均 0.3 則公司新聞（突然漲跌）
const MAX_STEPS = MAX_CATCHUP_DAYS * STEPS_PER_DAY;

// vol：每天的基本波動（公司新聞的突然漲跌另外加，實際約 1.3～1.5 倍）；drift：每天的期望價格成長；yield：每天的配息率；beta：吃整體景氣的程度；
// bankrupt：每天倒閉的機率；newsBeta：吃世界事件的程度；key：對應世界事件的板塊
// 期望總報酬（drift + yield）：基金 0.55～0.65%／天、股票 0.7～1.1%／天，波動越大報酬越高；零錢罐活存是 0.5%／天（沒有風險、本金上限 $20,000）
export const ASSETS = [
    { sym: 'BOND', name: '安穩債券基金', sector: '債券基金', key: '大盤', kind: 'fund', base: 100, vol: 0.004, drift: 0.004, yield: 0.0015, beta: 0.1, newsBeta: 0.2, bankrupt: 0 },
    { sym: 'BAL', name: '均衡成長基金', sector: '平衡基金', key: '大盤', kind: 'fund', base: 100, vol: 0.010, drift: 0.005, yield: 0.0015, beta: 0.6, newsBeta: 0.6, bankrupt: 0 },
    { sym: 'ETF0', name: '台灣五十 ETF', sector: '指數基金', key: '大盤', kind: 'fund', base: 140, vol: 0.012, drift: 0.0055, yield: 0.001, beta: 0.8, newsBeta: 1, bankrupt: 0 },
    { sym: 'BANK', name: '安穩金控', sector: '金融', key: '金融', kind: 'stock', base: 28, vol: 0.012, drift: 0.006, yield: 0.0012, beta: 1, bankrupt: 0 },
    { sym: 'FOOD', name: '好食光', sector: '食品', key: '食品', kind: 'stock', base: 85, vol: 0.015, drift: 0.0062, yield: 0.001, beta: 1, bankrupt: 0 },
    { sym: 'TSMX', name: '晶芯科技', sector: '半導體', key: '半導體', kind: 'stock', base: 580, vol: 0.025, drift: 0.008, yield: 0, beta: 1, bankrupt: 0 },
    { sym: 'DEFN', name: '盾牌國防', sector: '國防軍工', key: '國防', kind: 'stock', base: 120, vol: 0.025, drift: 0.007, yield: 0.001, beta: 1, bankrupt: 0 },
    { sym: 'OILX', name: '海港能源', sector: '能源', key: '能源', kind: 'stock', base: 42, vol: 0.03, drift: 0.008, yield: 0.001, beta: 1, bankrupt: 0 },
    { sym: 'METL', name: '鐵礦重工', sector: '原物料（重金屬）', key: '原物料', kind: 'stock', base: 95, vol: 0.03, drift: 0.009, yield: 0, beta: 1, bankrupt: 0 },
    { sym: 'EVAU', name: '電馳車業', sector: '電動車', key: '電動車', kind: 'stock', base: 330, vol: 0.04, drift: 0.01, yield: 0, beta: 1, bankrupt: 0.002 },
    { sym: 'GAME', name: '星野遊戲', sector: '遊戲', key: '遊戲', kind: 'stock', base: 210, vol: 0.045, drift: 0.0105, yield: 0, beta: 1, bankrupt: 0.002 },
    { sym: 'PHAR', name: '青禾生技', sector: '生技', key: '生技', kind: 'stock', base: 66, vol: 0.05, drift: 0.011, yield: 0, beta: 1, bankrupt: 0.002 }
];
export const metaOf = sym => ASSETS.find(m => m.sym === sym) || null;
export const capFor = meta => (meta.kind === 'fund' ? FUND_CAP : STOCK_CAP);

const NEWS = {
    up: ['財報優於預期', '獲得大型訂單', '分析師調升評等', '新產品發表受好評', '宣布擴大回購'],
    down: ['財報不如預期', '主要客戶減單', '分析師調降評等', '產品出現瑕疵召回', '高層異動引發疑慮']
};

// 某檔標的受世界事件影響的目標幅度：自己的板塊，加上一半的大盤情緒（指數與基金吃大盤）
export const assetBias = (meta, bias) => ((bias[meta.key] || 0) + (meta.key === '大盤' ? 0 : 0.5 * (bias['大盤'] || 0))) * (meta.newsBeta ?? 1);

// ───── 確定性的隨機數：同一組 (種子, 標的, 點編號, 用途) 永遠得到同一個數 ─────
const mix = h => { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; };
function rnd(seed, i, k, salt) { return (mix((mix((mix((seed | 0) + Math.imul(i + 1, 0x9e3779b1)) + k) >>> 0) + Math.imul(salt + 1, 0x27d4eb2f)) >>> 0) + 0.5) / 4294967296; }
const normal = (seed, i, k) => Math.sqrt(-2 * Math.log(rnd(seed, i, k, 1))) * Math.cos(2 * Math.PI * rnd(seed, i, k, 2));

// ───── 市場狀態 ─────
export function newMarket(now = Date.now(), seed = Math.floor(Math.random() * 2 ** 31), prices = {}) {
    const assets = {};
    ASSETS.forEach(m => {
        const p = Number(prices[m.sym]);
        const price = Number.isFinite(p) && p > 0 ? Math.min(m.base * 5, Math.max(m.base * 0.2, p)) : m.base;
        assets[m.sym] = { price, hist: [price], status: 'listed' };
    });
    return { v: 2, seed, t: Math.floor(now / STEP_MS) * STEP_MS, regime: { day: Math.floor(now / DAY_MS), r: 0 }, assets, news: [] };
}

// 舊版（固定基準價、每 5 秒一個點）的存檔：沿用價格與跳空日期，行情改用新引擎
export function migrateMarket(saved, now = Date.now()) {
    if (saved && saved.v === 2 && saved.assets) {
        ASSETS.forEach(m => { if (!saved.assets[m.sym]) saved.assets[m.sym] = { price: m.base, hist: [m.base], status: 'listed' }; });
        return saved;
    }
    const prices = {};
    for (const [sym, a] of Object.entries(saved?.assets || {})) prices[sym] = a?.price;
    const m = newMarket(now, undefined, prices);
    if (saved?.gapDate) m.gapDate = saved.gapDate;
    return m;
}

// 把行情推進到 now（直接修改 m）。biasAt(ts)：那個時間的世界事件目標漲跌幅（沒有就給 null）。
// 回傳這段時間發生的事件：{ type: 'news' | 'delist' | 'relist', sym, ts, up?, text, price? }
export function advance(m, now = Date.now(), biasAt = null) {
    const events = [];
    const endK = Math.floor(now / STEP_MS);
    let k = Math.floor(m.t / STEP_MS) + 1;
    if (k > endK) return events;
    if (endK - k + 1 > MAX_STEPS) k = endK - MAX_STEPS + 1;
    const dt = 1 / STEPS_PER_DAY, sq = Math.sqrt(dt);
    for (; k <= endK; k++) {
        const ts = k * STEP_MS, day = Math.floor(ts / DAY_MS);
        if (day - m.regime.day > MAX_CATCHUP_DAYS + 1) m.regime.day = day - 1; // 離開太久：略過的日子不再算景氣與倒閉
        while (m.regime.day < day) { // 新的一天：景氣換一個值，標的有可能倒閉
            m.regime.day++;
            m.regime.r = REGIME_KEEP * m.regime.r + REGIME_NOISE * normal(m.seed, 99, m.regime.day);
            ASSETS.forEach((meta, ai) => {
                const a = m.assets[meta.sym];
                if (!meta.bankrupt || a.status !== 'listed' || rnd(m.seed, ai, m.regime.day, 7) >= meta.bankrupt) return;
                a.status = 'delisted'; a.delistedAt = m.regime.day * DAY_MS;
                a.price = Math.max(MIN_PRICE, a.price * LIQUIDATION);
                a.hist.push(a.price);
                events.push({ type: 'delist', sym: meta.sym, ts: a.delistedAt, price: a.price, text: `${meta.name} 宣告倒閉，股票以 ${Math.round(LIQUIDATION * 100)}% 清算` });
            });
        }
        const bias = biasAt ? biasAt(ts) : null;
        ASSETS.forEach((meta, ai) => {
            const a = m.assets[meta.sym];
            if (a.status === 'delisted') {
                if (ts < a.delistedAt + RELIST_DAYS * DAY_MS) return;
                a.status = 'listed'; a.delistedAt = undefined; a.price = meta.base * RELIST_PRICE; a.hist = [a.price];
                events.push({ type: 'relist', sym: meta.sym, ts, text: `${meta.name} 重新上市` });
                return;
            }
            const news = bias ? Math.log(1 + (1 - GAP_SHARE) * assetBias(meta, bias)) : 0;
            const mu = meta.drift + meta.beta * m.regime.r + news;
            let move = (mu - 0.5 * meta.vol * meta.vol) * dt + meta.vol * sq * normal(m.seed, ai, k);
            if (meta.kind === 'stock' && rnd(m.seed, ai, k, 3) < JUMP_PER_DAY * dt) { // 公司新聞：突然漲跌
                const up = rnd(m.seed, ai, k, 4) < 0.5;
                move += (up ? 1 : -1) * (1 + rnd(m.seed, ai, k, 5)) * meta.vol;
                events.push({ type: 'news', sym: meta.sym, ts, up, text: meta.name + '：' + NEWS[up ? 'up' : 'down'][Math.floor(rnd(m.seed, ai, k, 6) * 5)] });
            }
            a.price = Math.max(MIN_PRICE, a.price * Math.exp(move));
            a.hist.push(a.price);
            if (a.hist.length > HIST + 1000) a.hist = a.hist.slice(-HIST);
        });
    }
    ASSETS.forEach(meta => { const a = m.assets[meta.sym]; if (a.hist.length > HIST) a.hist = a.hist.slice(-HIST); });
    m.t = endK * STEP_MS;
    m.news = [...[...events].sort((x, y) => y.ts - x.ts).map(e => ({ sym: e.sym, up: e.type === 'news' ? e.up : e.type === 'relist', text: e.text, ts: e.ts })), ...(m.news || [])].slice(0, 20);
    return events;
}

// ───── 交易規則 ─────
export const grossOf = (price, qty) => Math.round(price * qty);
export const feeOf = gross => Math.max(1, Math.round(gross * FEE_RATE));

// 還能買幾股：看現金（含手續費），也看這一檔的持股市值上限
export function maxBuy(meta, price, cash, heldQty = 0) {
    const byCash = Math.floor(cash / (price * (1 + FEE_RATE)));
    const byCap = Math.max(0, Math.floor(capFor(meta) / price) - heldQty);
    return Math.max(0, Math.min(byCash, byCap));
}

const intQty = q => { const n = Math.floor(Number(q)); if (!Number.isFinite(n) || n < 1) throw new Error('股數至少要 1'); return n; };

// holding：{ qty, avgCost, lastBuy, divAt }。回傳 { gross, fee, total, holding }
export function planBuy({ meta, price, qty, cash, holding = null, now = Date.now() }) {
    const n = intQty(qty), h = holding || { qty: 0, avgCost: 0 };
    const gross = grossOf(price, n), fee = feeOf(gross), total = gross + fee;
    if (total > cash) throw new Error(`現金不夠（需要 $${total.toLocaleString()}，目前 $${Math.floor(cash).toLocaleString()}）`);
    if ((h.qty + n) * price > capFor(meta)) throw new Error(`${meta.sym} 的持股上限是 $${capFor(meta).toLocaleString()}（現在最多還能買 ${Math.max(0, Math.floor(capFor(meta) / price) - h.qty)} 股）`);
    return { gross, fee, total, holding: { qty: h.qty + n, avgCost: (h.qty * h.avgCost + total) / (h.qty + n), lastBuy: now, divAt: h.divAt ?? now } };
}

// 回傳 { gross, fee, net, realized, holding }（賣光時 holding 為 null）
export function planSell({ price, qty, holding, now = Date.now() }) {
    const n = intQty(qty);
    if (!holding || holding.qty < n) throw new Error(`持股不足（持有 ${holding?.qty || 0} 股）`);
    const wait = (holding.lastBuy || 0) + SELL_COOLDOWN_MS - now;
    if (wait > 0) throw new Error(`剛買進的標的要等 ${Math.ceil(wait / 60000)} 分鐘才能賣出`);
    const gross = grossOf(price, n), fee = feeOf(gross), net = Math.max(1, gross - fee);
    const left = holding.qty - n;
    return { gross, fee, net, realized: net - holding.avgCost * n, holding: left ? { ...holding, qty: left } : null };
}

// 配息：每滿一天算一次（只算整天，補算最多 30 天）。回傳 { amount, days, divAt }，divAt 是更新後的計息起點
export function dividendDue(holding, price, meta, now = Date.now()) {
    const start = holding?.divAt ?? now, elapsed = Math.max(0, now - start);
    const days = Math.min(30, Math.floor(elapsed / DAY_MS));
    const divAt = elapsed > 30 * DAY_MS ? now : start + days * DAY_MS;
    return { amount: days && meta.yield && holding ? Math.floor(holding.qty * price * meta.yield * days) : 0, days, divAt };
}

// 倒閉清算：持股依清算價換成現金
export const liquidationValue = (holding, price) => Math.floor(holding.qty * price);

export const change24h = asset => { const h = asset.hist; return h.length > 1 ? (h[h.length - 1] / h[0] - 1) * 100 : 0; };
