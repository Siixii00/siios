// 美甲的解剖與規則：手、腳每一根指（趾）的真實尺寸（毫米）、甲型的外形、自然甲的狀況、延甲材料的限制與價格。
// 純資料與純函式，不碰 DOM，方便測試；畫面在 nail-svg.js，設計與推薦在 nail-salon.js。

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const r1 = v => Math.round(v * 10) / 10;
const idx = (list, v, d) => (Number.isInteger(v) && v >= 0 && v < list.length ? v : d);

export const PARTS = ['hand', 'foot'];
export const PART_NAME = { hand: '手', foot: '腳' };
export const DIGIT_NAMES = { hand: ['拇指', '食指', '中指', '無名指', '小指'], foot: ['大趾', '二趾', '三趾', '四趾', '小趾'] };
export const PAIR = 2; // 左右各一：同一款會做在兩隻手（腳）上，延甲與貼飾的費用也算兩邊

// ───── 手與腳的比例（成年女性平均，毫米）─────
// len＝指（趾）的長度、width＝指尖處的寬度、nailW／nailL＝一般自然甲的寬與長。
// 手：拇指、食指、中指的指甲長寬是 2017 年 20 位女性的量測（J Phys Ther Sci 29:1914），指長是 2024 年 32 位女性的量測（Anat Cell Biol 57:172）；
// 無名指、小指沒有公開的量測，依指寬比例估計。腳趾甲沒有找到公開的長寬資料，全部是依解剖常識估計：
// 大趾甲和拇指甲差不多大（甲寬約佔趾寬三分之二），二到小趾的趾甲明顯比對應的手指甲小，而且整體較平、較厚。
const HAND = [
    { len: 48.8, width: 17.5, nailW: 12.1, nailL: 13.5 },
    { len: 62.2, width: 13.8, nailW: 9.1, nailL: 11.8 },
    { len: 67.9, width: 14.0, nailW: 10.0, nailL: 12.6 },
    { len: 62.5, width: 13.2, nailW: 9.0, nailL: 11.9 },
    { len: 50.2, width: 11.6, nailW: 7.4, nailL: 9.8 }
];
// 男性（同一份 2017 年實測，男 18 人）：拇指、食指、中指的指甲長×寬 13.7×13.6、12.3×10.6、13.4×11.4，遠端指間關節寬 19.7、15.4、15.6；
// 無名指、小指依女性的比例推算。指長是用 2024 年研究的「合計」與「女性」數據反推男性（推算值）：比女性長約 8–10%。
const HAND_M = [
    { len: 50.7, width: 19.7, nailW: 13.6, nailL: 13.7 },
    { len: 66.8, width: 15.4, nailW: 10.6, nailL: 12.3 },
    { len: 75.4, width: 15.6, nailW: 11.4, nailL: 13.4 },
    { len: 70.5, width: 14.7, nailW: 10.4, nailL: 12.4 },
    { len: 58.6, width: 12.9, nailW: 8.6, nailL: 10.2 }
];
const FOOT = [
    { len: 46, width: 22, nailW: 14.5, nailL: 13 },
    { len: 41, width: 14.5, nailW: 8.6, nailL: 8.4 },
    { len: 36, width: 13.5, nailW: 7.8, nailL: 7.4 },
    { len: 32, width: 12.5, nailW: 7, nailL: 6.6 },
    { len: 27, width: 11.5, nailW: 5.6, nailL: 5.4 }
];

// 男性的腳沒有公開的量測，全部依女性放大約一成（腳長約 26 cm）。
const FOOT_M = FOOT.map(d => ({ len: d.len, width: r1(d.width * 1.1), nailW: r1(d.nailW * 1.1), nailL: r1(d.nailL * 1.1) }));

export const SEXES = [{ id: 'f', name: '女性' }, { id: 'm', name: '男性' }];
export const sexKey = v => (v === 'm' ? 'm' : 'f'); // 還沒選就當女性來畫

// 手型：指長與指寬的整體比例。足型：五個趾頭的長度（埃及型大趾最長、希臘型二趾最長、羅馬型前三趾差不多長）
export const BODY_TYPES = {
    hand: [
        { id: 'std', name: '標準', desc: '指長與指寬都接近平均', len: 1, wid: 1 },
        { id: 'slim', name: '修長', desc: '手指比較長、比較細', len: 1.1, wid: 0.92 },
        { id: 'round', name: '圓潤', desc: '手指比較短、比較飽滿', len: 0.94, wid: 1.1 }
    ],
    foot: [
        { id: 'egypt', name: '埃及型', desc: '大趾最長，往小趾一路變短', lens: [46, 41, 36, 32, 27] },
        { id: 'greek', name: '希臘型', desc: '二趾比大趾長', lens: [42, 51, 37, 32, 27] },
        { id: 'roman', name: '羅馬型', desc: '前三趾差不多長', lens: [45, 47, 44, 33, 27] }
    ]
};
export const defaultType = part => BODY_TYPES[part][0].id;
export const typeOf = (part, id) => BODY_TYPES[part].find(t => t.id === id) || BODY_TYPES[part][0];

// 這個人的五根指（趾）：回傳 [{ len, width, nailW, nailL }]；sex 是 'm' 或 'f'（沒給就是女性）
export function bodyOf(part, typeId, sex = 'f') {
    const t = typeOf(part, typeId), m = sexKey(sex) === 'm', base = part === 'hand' ? (m ? HAND_M : HAND) : (m ? FOOT_M : FOOT);
    return base.map((d, i) => part === 'hand'
        ? { len: r1(d.len * t.len), width: r1(d.width * t.wid), nailW: r1(d.nailW * t.wid), nailL: r1(d.nailL * Math.sqrt(t.len)) }
        : { ...d, len: r1(t.lens[i] * (m ? 1.1 : 1)) });
}

// ───── 自然甲的狀況（影響能做什麼）─────
// 甲床＝甲板底下粉紅色、黏著指甲的那一段（從甲根到皮下層）；游離緣＝超出指尖、沒有黏著的那一段；C 弧＝甲面橫向的彎曲程度
export const BED_LEVELS = [{ name: '偏短', k: 0.55 }, { name: '標準', k: 0.85 }, { name: '偏長', k: 0.96 }];
export const FREE_LEVELS = {
    hand: [{ name: '貼著指尖', mm: 0 }, { name: '短', mm: 1.5 }, { name: '中', mm: 3.5 }, { name: '養長了', mm: 6 }],
    foot: [{ name: '貼著趾尖', mm: 0 }, { name: '短', mm: 1 }, { name: '中', mm: 2 }, { name: '養長了', mm: 3.5 }]
};
export const CURVE_LEVELS = [{ name: '偏平', c: 0.18 }, { name: '標準', c: 0.32 }, { name: '高弧', c: 0.5 }];
export const defaultNatural = part => ({ bed: 1, free: 1, curve: part === 'foot' ? 0 : 1 }); // 腳趾甲比較平
export const NATURAL_PRESETS = [
    { id: 'normal', name: '一般', hint: '甲床標準、游離緣剪短', pick: part => defaultNatural(part) },
    { id: 'bitten', name: '咬過的短甲', hint: '甲床偏短、貼著指尖，能做的很有限', pick: part => ({ ...defaultNatural(part), bed: 0, free: 0 }) },
    { id: 'longbed', name: '甲床很長', hint: '甲床偏長，指甲看起來修長，也最好延長', pick: part => ({ ...defaultNatural(part), bed: 2 }) },
    { id: 'grown', name: '自己養長了', hint: '游離緣留長，不用延甲就能做長一點的形狀', pick: part => ({ ...defaultNatural(part), free: 3 }) },
    { id: 'curvy', name: '弧度很高', hint: '甲面彎得很明顯（C 弧高），延甲時要小心壓力點', pick: part => ({ ...defaultNatural(part), curve: 2 }) }
];

export function sanitizeNatural(raw, part) {
    const src = raw && typeof raw === 'object' ? raw : {}, d = defaultNatural(part);
    return { bed: idx(BED_LEVELS, src.bed, d.bed), free: idx(FREE_LEVELS[part], src.free, d.free), curve: idx(CURVE_LEVELS, src.curve, d.curve) };
}

// 某一根指（趾）的自然甲：{ w 甲寬, bedL 甲床長, free 游離緣長, curve C 弧, plateL 甲板總長, finger 這根指的尺寸 }
export function nailBase(part, typeId, i, nat, sex = 'f') {
    const n = sanitizeNatural(nat, part), f = bodyOf(part, typeId, sex)[i];
    const bedL = r1(f.nailL * BED_LEVELS[n.bed].k), free = FREE_LEVELS[part][n.free].mm;
    return { w: f.nailW, bedL, free, curve: CURVE_LEVELS[n.curve].c, plateL: r1(bedL + free), finger: f };
}

// ───── 長度 ─────
// free＝做好之後游離緣（超出指尖的部分）要多長。比自然甲長的部分要靠延甲
export const LENGTHS = {
    hand: [{ name: '貼指尖', free: 0 }, { name: '短', free: 1.5 }, { name: '中', free: 4 }, { name: '長', free: 7 }, { name: '超長', free: 11 }, { name: '特長', free: 16 }],
    foot: [{ name: '貼趾尖', free: 0 }, { name: '短', free: 1 }, { name: '標準', free: 2.5 }, { name: '微延長', free: 4.5 }, { name: '延長', free: 7 }]
};
export const defaultLen = () => 1; // 預設是自然甲長度（短），不用延甲

// ───── 延甲的材料 ─────
// minBed＝甲床至少要多長才有足夠的接合面；ratio＝最多能延長到甲床長度的幾倍；cap＝這種材料在手／腳最多延長幾毫米；price＝每一片（base）加每多一毫米（perMm）；
// days＝在手上大約能維持幾天（真實日期；貼片約 2 週、凝膠約 3 週半、水晶約 4 週），之後要補甲
export const MATERIALS = [
    {
        id: 'tip', name: '貼片', full: '貼片延長（軟凝膠甲片）', minBed: 4, ratio: 1.2, cap: { hand: 14, foot: 5 }, price: { base: 90, perMm: 15 }, days: 14,
        how: '整片預先做好的軟凝膠甲片貼在指甲上，再照燈定型。最快、長度靠甲片尺寸，不太吃甲床；但接合處比較脆，撞到容易掉。'
    },
    {
        id: 'gel', name: '凝膠延長', full: '凝膠延長（紙托塑形）', minBed: 6, ratio: 0.9, cap: { hand: 10, foot: 4 }, price: { base: 120, perMm: 20 }, days: 25,
        how: '指尖貼上紙托，把延長用的硬式（厚）凝膠一層層塑成指甲的樣子，每層照燈。形狀自由、看起來自然；但凝膠偏軟，延長超過約 1 公分就容易彎、斷。'
    },
    {
        id: 'acrylic', name: '水晶延長', full: '水晶延長（紙托塑形）', minBed: 5, ratio: 1.7, cap: { hand: 20, foot: 8 }, price: { base: 150, perMm: 18 }, days: 28,
        how: '用液態單體沾水晶粉，在紙托上塑形，自然風乾變硬。最堅固，適合長甲與尖形、芭蕾形；要磨出 C 弧並把最厚的地方放在壓力點上。'
    }
];
export const materialOf = id => MATERIALS.find(m => m.id === id) || MATERIALS[1];
// 這種延甲在手（腳）上大約能維持幾天：腳趾甲長得慢（約手指甲的三分之一），所以是手的兩倍
export const lifeDays = (matId, part) => materialOf(matId).days * (part === 'foot' ? 2 : 1);

// 這個甲床、這種材料，最多能再延長幾毫米（甲床短到不夠接合就是 0）
export function maxExtension(matId, part, bedL) {
    const m = materialOf(matId);
    if (bedL < m.minBed) return 0;
    return r1(Math.min(m.cap[part], bedL * m.ratio));
}

// 需要延長 ext 毫米時，建議用哪種材料：短的用凝膠（自然）、甲床太短用貼片、很長用水晶
export function bestMaterial(part, bedL, ext) {
    const ok = id => maxExtension(id, part, bedL) >= ext;
    if (ext <= 6 && ok('gel')) return 'gel';
    if (ok('acrylic') && ext > 6) return 'acrylic';
    if (ok('gel')) return 'gel';
    if (ok('tip')) return 'tip';
    return ok('acrylic') ? 'acrylic' : 'tip';
}

// 一片的延甲費
export const extPrice = (matId, ext) => (ext < 1 ? 0 : Math.round(materialOf(matId).price.base + materialOf(matId).price.perMm * ext));
// 貼飾（水鑽、珍珠、鉚釘、蝴蝶結、金箔；順序同 nails.js 的 DECORS）每一片
export const DECOR_PRICE = [0, 40, 40, 50, 60, 30];

// ───── 甲型 ─────
// minFree＝游離緣至少要多長才做得出完整的形狀；strength＝自然甲撐得住的程度（5 最穩）；toeOk＝適合腳趾甲
export const SHAPES = [
    { id: 'round', alias: ['圓', 'round'], name: '圓形', en: 'Round', minFree: 0, strength: 5, toeOk: true, desc: '沿著指尖的弧度磨圓，最耐用、短甲最好看，適合常做事的手。' },
    { id: 'squoval', alias: ['方圓', 'squoval', 'square off', 'squareoff'], name: '方圓形', en: 'Squoval', minFree: 1, strength: 5, toeOk: true, desc: '方形再把直角磨圓（日系叫 Square Off）。好整理、不易勾到東西，腳趾甲也最推薦。' },
    { id: 'square', alias: ['方', 'square'], name: '方形', en: 'Square', minFree: 2, strength: 4, toeOk: true, desc: '指尖平直、兩側垂直、轉角是直角，俐落有力；但角容易勾到衣服。' },
    { id: 'tsquare', alias: ['梯形方', 'tapered square', 'tapered'], name: '梯形方形', en: 'Tapered square', minFree: 5, strength: 3, toeOk: false, desc: '平頭，但兩側往指尖微微收窄，比方形修長。' },
    { id: 'oval', alias: ['橢圓', '蛋形', 'oval'], name: '橢圓形', en: 'Oval', minFree: 3, strength: 4, toeOk: false, desc: '像一顆蛋：圓潤、鈍鈍的尖端，介於圓形與杏仁形之間，溫柔顯手指細長。' },
    { id: 'almond', alias: ['杏仁', 'almond'], name: '杏仁形', en: 'Almond', minFree: 5, strength: 3, toeOk: false, desc: '兩側往內收、尖端圓潤，像杏仁；讓手指修長，要有一點游離緣。' },
    { id: 'ballerina', alias: ['芭蕾', '棺', 'ballerina', 'coffin'], name: '芭蕾形', en: 'Ballerina／Coffin', minFree: 7, strength: 2, toeOk: false, desc: '又叫棺形（Coffin）：兩側收窄、尖端平直。游離緣長，通常要延甲才做得出來。' },
    { id: 'lipstick', alias: ['唇膏', '口紅', 'lipstick'], name: '唇膏形', en: 'Lipstick', minFree: 6, strength: 2, toeOk: false, desc: '尖端斜切，像一支剛轉出來的口紅，個性很強。' },
    { id: 'stiletto', alias: ['尖', 'stiletto', 'pointed', 'point'], name: '尖形', en: 'Stiletto', minFree: 9, strength: 1, toeOk: false, desc: '比杏仁形更尖，自然甲幾乎撐不住，通常用水晶延長補強。' }
];
export const shapeOf = id => SHAPES.find(s => s.id === id) || SHAPES[5];
// 名稱、別名、英文都認（模型可能回「杏仁」「杏仁形」「almond」）；比對到好幾個時取最長的別名（「方圓形」不是「圓形」）
export function shapeId(v, d = 'almond') {
    const s = String(v ?? '').trim().toLowerCase();
    if (!s) return d;
    let best = null, len = 0;
    for (const x of SHAPES) for (const a of x.alias) if ((s === x.id || s.includes(a)) && a.length > len) { best = x; len = a.length; }
    return best ? best.id : d;
}

// 末端的外形參數：D＝兩側開始內收的長度、tip＝指尖處的半寬（占甲寬一半的比例）、rx／ry＝尖端轉角的圓弧大小（占甲寬）、
// g＝內收的曲線程度（1＝直線收窄，像芭蕾形；大於 1＝一開始慢慢彎進去，像杏仁形的圓潤側邊）
// 游離緣不夠長時，內收的幅度打折（k），所以「想做杏仁形但指甲太短」會看起來比較圓
const TIPS = {
    round: () => ({ D: 0, tip: 1, rx: 0.5, ry: 0.5 }),
    oval: () => ({ D: 0, tip: 1, rx: 0.5, ry: 0.8 }),
    squoval: () => ({ D: 0, tip: 1, rx: 0.3, ry: 0.3 }),
    square: () => ({ D: 0, tip: 1, rx: 0.1, ry: 0.1 }),
    tsquare: (F, bed) => ({ D: F + 0.25 * bed, tip: 0.72, rx: 0.12, ry: 0.12 }),
    ballerina: (F, bed) => ({ D: F + 0.2 * bed, tip: 0.55, rx: 0.14, ry: 0.14 }),
    almond: (F, bed) => ({ D: F + 0.3 * bed, tip: 0.28, rx: 0.14, ry: 0.36, g: 1.8 }),
    stiletto: (F, bed) => ({ D: F + 0.3 * bed, tip: 0.05, rx: 0.03, ry: 0.07, g: 1.5 }),
    lipstick: () => ({ D: 0, tip: 0.95, rx: 0.12, ry: 0.12, slant: 0.42 })
};

// 一片指甲的外形。座標：x 往右、y 從甲根（0）往指尖（plateL）；halfWidth(y) 是那個高度的半寬
export function nailGeometry({ w, bedL, free, shape }) {
    const s = shapeOf(shape), a = w / 2, F = Math.max(0, free), L = bedL + F;
    const t = TIPS[s.id](F, bedL);
    const k = s.minFree > 0 ? clamp(F / s.minFree, 0.25, 1) : 1;
    const tip = 1 - (1 - t.tip) * k;
    const D = clamp(t.D, 0, L * 0.85), ys = L - D;
    const tipHalf = a * tip;
    const rx = Math.min(t.rx * w, tipHalf), ry = Math.min(t.ry * w, L * 0.9), g = t.g || 1;
    const r0 = Math.min(0.2 * w, L * 0.3); // 甲根的圓弧
    const slant = t.slant ? Math.min(t.slant * w, L * 0.5) : 0;
    const halfWidth = y => {
        if (y <= 0 || y >= L + 1e-9) return y <= 0 ? 0 : (rx >= tipHalf - 1e-9 ? 0 : tipHalf - rx);
        let h = a;
        if (y < r0) h = a * Math.sqrt(Math.max(0, 1 - ((r0 - y) / r0) ** 2));
        if (y > ys && D > 0) h = Math.min(h, a - (a - tipHalf) * ((y - ys) / D) ** g);
        else if (D === 0) h = Math.min(h, a);
        if (y > L - ry && rx > 0) { const q = (y - (L - ry)) / ry; h -= rx * (1 - Math.sqrt(Math.max(0, 1 - q * q))); }
        return Math.max(0, h);
    };
    // tipWidth＝指尖處整體的寬度（含轉角）；flatWidth＝指尖那一段平平的寬度（圓形、橢圓形、杏仁形、尖形是 0）
    return { w, L, a, slant, halfWidth, tipWidth: () => 2 * tipHalf, flatWidth: () => 2 * Math.max(0, tipHalf - rx), shape: s.id };
}

// 外形的取樣點（順時針，從甲根中點開始）：[[x, y], …]。兩端取樣比較密，圓角才平滑
export function nailOutline(geo, n = 40) {
    const ys = Array.from({ length: n + 1 }, (_, i) => geo.L * (1 - Math.cos(Math.PI * i / n)) / 2);
    const cut = (x, y) => (geo.slant ? Math.min(y, geo.L - geo.slant * (x + geo.a) / geo.w) : y);
    const right = ys.map(y => [geo.halfWidth(y), y]).map(([x, y]) => [x, cut(x, y)]);
    const left = ys.map(y => [-geo.halfWidth(y), y]).map(([x, y]) => [x, cut(x, y)]).reverse();
    return [...right, ...left];
}

// 壓力點：甲根到指尖約 1/2～2/3 的地方，延甲最厚的地方（apex）要放在這裡
export function stressZone(plateL) { return [r1(plateL * 0.5), r1(plateL * 0.67)]; }

// ───── 檢查：某一根指（趾）想做的甲型與長度，現在的自然甲做得到嗎 ─────
// 回傳 { free 實際會做出的游離緣, ext 需要延長幾毫米（0＝不用延甲）, need 是否要延甲, maxExt, material, issues 做不到的原因, tips 提醒, ok }
export function planDigit(part, base, { shape, len, mat }) {
    const target = LENGTHS[part][idx(LENGTHS[part], len, defaultLen(part))].free, m = materialOf(mat), s = shapeOf(shape);
    const want = Math.max(0, target - base.free), need = want >= 1, maxExt = maxExtension(m.id, part, base.bedL);
    const issues = [], tips = [];
    let ext = need ? want : 0, free = target;
    if (need && ext > maxExt) {
        issues.push(maxExt <= 0
            ? `甲床只有 ${base.bedL} mm，${m.name}要至少 ${m.minBed} mm 才有足夠的接合面`
            : `${m.name}在這個甲床最多再延長 ${maxExt} mm（想加 ${r1(ext)} mm）`);
        ext = maxExt; free = base.free + maxExt;
    }
    if (free < s.minFree) tips.push(`${s.name}要有至少 ${s.minFree} mm 的游離緣才做得出來（現在 ${r1(free)} mm），所以形狀會比較圓`);
    if (part === 'foot' && !s.toeOk) tips.push(`腳趾甲偏平、又常被鞋壓，${s.name}容易斷、也容易勾到襪子；腳趾最推薦方圓形、方形或圓形`);
    if (base.curve >= 0.5 && need) tips.push('甲面弧度高（高弧），延甲時要把弧度塑好，不然接合處容易翹起');
    return { free: r1(free), ext: r1(ext), need, maxExt, material: need ? m : null, plateL: r1(base.bedL + free), issues, tips, ok: issues.length === 0 };
}

// 長度選項：每一個長度現在做不做得到，需要延幾毫米
export function lengthOptions(part, base, mat) {
    const maxExt = maxExtension(mat, part, base.bedL);
    return LENGTHS[part].map((l, i) => {
        const ext = Math.max(0, l.free - base.free), need = ext >= 1;
        return { i, name: l.name, free: l.free, need, ext: need ? r1(ext) : 0, ok: !need || ext <= maxExt };
    });
}

// 這組設計的費用：digits＝[{ plan, decor }]（decor 是裝飾的編號）；延甲費＋貼飾費。pairs＝要做幾隻（左右同款是 2，左右分開只做一隻是 1）
export function designCost(digits, pairs = PAIR) {
    let ext = 0, decor = 0;
    for (const d of digits) {
        if (d.plan?.need) ext += extPrice(d.plan.material.id, d.plan.ext);
        decor += DECOR_PRICE[d.decor] || 0;
    }
    return { ext: ext * pairs, decor: decor * pairs, total: (ext + decor) * pairs };
}
