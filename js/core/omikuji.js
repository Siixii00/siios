// 抽籤：籤的內容與內建文字、重抽、存檔整理、版面與飄落動畫的算法。純函式（可在 node 測試）；畫圖在 apps/omikuji/draw.js。
// 設計存在設定庫：{ slips: [1～4 支], bg: { color, image }, fx: { petals, sparkle, snow, draw } }

export const RANKS = ['大吉', '中吉', '小吉', '吉', '末吉', '凶', '大凶'];
export const MAX_SLIPS = 4;
export const LABELS = ['緣分', '願望', '提醒'];
export const ACCENTS = ['#9b4f6a', '#3f6f8f', '#5b7a4a', '#a8692a', '#6b5a9e', '#c2566b', '#2f6a66', '#7a4a3a'];
const PAPER = '#fbf7ef';
const BG = '#e9ded0';

export const POEMS = {
    good: [
        ['春風先到我窗前', '一樹繁花為你開'], ['晴光照水浪聲輕', '遠處來人笑眼明'], ['久等的信今天到', '拆開滿紙是好音'], ['雲開忽見千山翠', '腳下新路正寬平'],
        ['枝頭果熟香盈袖', '伸手便得一顆甜'], ['夜行自有月相隨', '歸處燈火為你留'], ['小舟恰遇順風起', '不費划槳到彼岸'], ['偶然一遇成知己', '往後笑聲多一人']
    ],
    mild: [
        ['細雨慢落青石路', '不急趕路自然到'], ['花苞未綻香已近', '再等三日便分明'], ['半開窗子半簾風', '好事還在路途中'], ['淺水行船須緩緩', '過了彎處見寬江'],
        ['今日種下一粒籽', '來月看它冒新芽'], ['霧裡看山山不遠', '走近方知有小徑'], ['微光一盞也夠亮', '照著腳步向前行'], ['半晴半雨尋常日', '帶把傘去也無妨']
    ],
    bad: [
        ['風急浪高莫遠行', '靠岸歇息待天晴'], ['話到嘴邊先停住', '三思之後再開聲'], ['夜深路暗燈油少', '早早歸家最安穩'], ['一時失手打翻墨', '重鋪新紙再落筆'],
        ['強摘青果味猶澀', '留它枝上慢慢熟'], ['烏雲壓頂雷聲近', '簷下等過這一陣'], ['錢包出門須看緊', '衝動之前數到十'], ['熬夜苦想想不出', '睡飽再看自分明']
    ]
};

// 依 LABELS 的順序：緣分、願望、提醒
export const ROW_TEXTS = {
    good: [
        ['想見的人也正想見你', '一句早安會換來很多話', '新認識的人很合得來', '主動一點會有驚喜', '舊朋友忽然傳來消息', '對方把你的話記在心上'],
        ['放手去做就會成', '想要的比預期早到手', '有人願意幫你一把', '第一步踏出去就順了', '堅持的事開始有回音', '三天內會有好消息'],
        ['好運值得分給身邊的人', '把今天的開心寫下來', '穿喜歡的衣服出門', '謝謝一直陪著你的人', '趁手氣好整理一下房間', '記得喝水，保持下去']
    ],
    mild: [
        ['慢慢聊就會熟起來', '先做自己就好', '答案還要再等一陣子', '別猜了，直接問吧', '現在的距離剛剛好', '小事裡看得出真心'],
        ['分成小步慢慢來', '多準備一點就更穩', '方向對了，只是要時間', '先做手邊能做的', '換個做法試試看', '別忘了當初為什麼想要'],
        ['早點睡，明天會更清楚', '出門前看一下天氣', '午後記得喘口氣', '重要的東西收好', '回覆之前再讀一次', '吃一頓熱的']
    ],
    bad: [
        ['今天容易誤會對方意思', '先別急著要答案', '冷靜一晚再回訊息', '別拿別人來比較', '期待放低一點比較好', '有些話當面說比較好'],
        ['今天不適合下重大決定', '先把基礎補起來', '計畫要留一條退路', '太急反而會繞遠路', '暫緩一下並不是放棄', '找人商量再動手'],
        ['重要檔案先備份', '出門多帶一樣雨具', '想買的先放回架上', '今晚別熬夜', '說話慢半拍比較安全', '照顧好自己最要緊']
    ]
};

export const LUCKY = ['藍色髮圈', '第二杯熱茶', '舊車票', '橘子軟糖', '透明雨傘', '口袋裡的小石頭', '白色襪子', '草莓牛奶', '鑰匙圈', '摺好的紙星星',
    '薄荷糖', '窗邊的植物', '原子筆', '耳機', '圓形鈕扣', '毛線手套', '肉桂捲', '明信片', '銀色書籤', '剛洗好的毛巾'];

export const toneOf = rank => {
    if (rank === '小吉' || rank === '末吉') return 'mild';
    return String(rank).includes('凶') ? 'bad' : String(rank).includes('吉') ? 'good' : 'mild';
};

const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];
const keep = s => s;
// 一支籤的文字。t：把內建字換成目前介面語言（簡體介面轉簡體），使用者自己打的字不經過它
const texts = (tone, rnd, t) => ({
    poem: pick(POEMS[tone], rnd).map(s => t(s)),
    rows: LABELS.map((label, i) => ({ label: t(label), text: t(pick(ROW_TEXTS[tone][i], rnd)) })),
    lucky: t(pick(LUCKY, rnd))
});

export function newSlip(rnd = Math.random, t = keep, index = 0) {
    const rank = pick(RANKS, rnd);
    return { name: '', rank, ...texts(toneOf(rank), rnd, t), accent: ACCENTS[index % ACCENTS.length], paper: PAPER, image: '', zoom: 1, x: 0, y: 0, edited: false };
}

// 換籤詩：吉凶不變
export const redraw = (slip, rnd = Math.random, t = keep) => ({ ...slip, ...texts(toneOf(slip.rank), rnd, t), edited: false });

// 抽一支：吉凶和內容都換
export const drawNew = (slip, rnd = Math.random, t = keep) => redraw({ ...slip, rank: pick(RANKS, rnd) }, rnd, t);

// 自己改吉凶：還沒改過字的籤，語氣不同就換一組內容；改過字的不動
export const setRank = (slip, rank, rnd = Math.random, t = keep) =>
    slip.edited || toneOf(rank) === toneOf(slip.rank) ? { ...slip, rank } : redraw({ ...slip, rank }, rnd, t);

// 欄位長度上限（輸入框的 maxLength 也用這份）
export const LIMITS = { name: 12, rank: 4, poem: 16, label: 4, text: 24, lucky: 16 };

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const color = (v, fallback) => (/^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback);
const image = v => (typeof v === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(v) ? v : '');
const num = (v, lo, hi, fallback) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback);

// 讀回存檔（備份匯入的資料可能是任何東西）
export function normalizeDesign(raw, rnd = Math.random, t = keep) {
    const slips = (Array.isArray(raw?.slips) ? raw.slips : []).filter(s => s && typeof s === 'object').slice(0, MAX_SLIPS).map((s, i) => ({
        name: str(s.name, LIMITS.name),
        rank: str(s.rank, LIMITS.rank) || RANKS[0],
        poem: [0, 1].map(k => str(s.poem?.[k], LIMITS.poem)),
        rows: LABELS.map((_, k) => ({ label: str(s.rows?.[k]?.label, LIMITS.label), text: str(s.rows?.[k]?.text, LIMITS.text) })),
        lucky: str(s.lucky, LIMITS.lucky),
        accent: color(s.accent, ACCENTS[i % ACCENTS.length]),
        paper: color(s.paper, PAPER),
        image: image(s.image),
        zoom: num(s.zoom, 1, 3, 1),
        x: num(s.x, -1, 1, 0),
        y: num(s.y, -1, 1, 0),
        edited: Boolean(s.edited)
    }));
    return {
        slips: slips.length ? slips : [newSlip(rnd, t, 0)],
        bg: { color: color(raw?.bg?.color, BG), image: image(raw?.bg?.image) },
        fx: { petals: Boolean(raw?.fx?.petals), sparkle: Boolean(raw?.fx?.sparkle), snow: Boolean(raw?.fx?.snow), draw: Boolean(raw?.fx?.draw) }
    };
}

// ───── 版面（畫布的邏輯座標） ─────
export const SLIP = { w: 360, h: 880, gap: 40, pad: 48, top: 104 }; // top 留給上面的繩子
export const slipX = i => SLIP.pad + i * (SLIP.w + SLIP.gap);
export const sheetSize = n => ({ width: slipX(n - 1) + SLIP.w + SLIP.pad, height: SLIP.top + SLIP.h + SLIP.pad });
export function slipAt(x, n) {
    for (let i = 0; i < n; i++) if (x >= slipX(i) && x <= slipX(i) + SLIP.w) return i;
    return -1;
}

const frac = v => v - Math.floor(v);

// 第 i 顆飄落物在時間 t（0～1 是一個循環）的位置。t=0 和 t=1 一樣，GIF 才接得起來
export function particle(i, t, width, height) {
    const r = k => frac(Math.sin(i * 127.1 + k * 311.7) * 43758.5453);
    const laps = 1 + (i % 2);
    return {
        x: r(2) * width + Math.sin((t + r(3)) * Math.PI * 2) * 22,
        y: frac(r(1) + t * laps) * (height + 40) - 20,
        size: 5 + r(4) * 7,
        spin: (r(5) + t * laps) * Math.PI * 2,
        phase: r(6)
    };
}

// 抽籤出場：p 從 0 到 1；回傳第 i 支還要往下偏多少（1 = 整支在畫面下方，0 = 到位），後面的晚一點出來
export function slideAt(i, n, p) {
    const delay = 0.12, local = Math.min(1, Math.max(0, (p - i * delay) / (1 - (n - 1) * delay)));
    return Math.pow(1 - local, 3);
}

// 有中日韓文字就直書；純英數、越南文橫著寫
export const isVertical = line => /[⺀-鿿가-힣豈-﫿]/.test(line);
