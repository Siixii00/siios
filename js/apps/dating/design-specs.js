// 設計器的規格：妝容、金工飾品。每個設計器是一份「欄位清單」，通用的介面、收藏、角色推薦、問意見都靠它運作；
// 這裡也放文字描述（模型看不到圖，只看得到字）與沒有 AI 時依個性的備用設計。純資料與純函式，不碰 DOM。
import {
    hashStr, TOPS, OUTERS, ONEPIECE, BOTTOMS, SHOES, SOCKS, PATTERNS as PAT, HEADGEAR, NECKWEAR, BAGS, OUTFIT_COLORS, OUTFIT_COLOR_NAMES, sanitizeLook, inactiveReason, GEAR_COLORED
} from './pixel.js';
import { pickStyle, seeded, nameColor, matchName } from './nails.js';
import { stageGroup } from './wardrobe.js';

const P = (...pairs) => pairs.map(([name, hex]) => ({ name, hex }));
const isHex = s => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);

// ───── 妝容 ─────
const BLUSH_COLORS = P(['蜜桃', '#f4a6a0'], ['珊瑚', '#f08a8a'], ['玫瑰', '#e8788a'], ['杏橘', '#f6b48a'], ['乾燥玫瑰', '#d98aa0'], ['莓果', '#c8365a']);
const SHADOW_COLORS = P(['裸杏', '#e8c4b8'], ['奶茶棕', '#d9a07a'], ['玫瑰粉', '#c98a8a'], ['薰衣草', '#b9a6e0'], ['霧藍', '#8fb3c9'], ['苔綠', '#6b8a6b'], ['可可', '#7a5a4a'], ['墨黑', '#2b2830'], ['香檳金', '#e6c15a']);
const LIP_COLORS = P(['豆沙', '#e89a9a'], ['玫瑰', '#d9707a'], ['正紅', '#c8365a'], ['莓果', '#a02848'], ['酒紅', '#8f2f3f'], ['蜜桃', '#f0a890'], ['焦糖', '#c8786a'], ['紫莓', '#b06a8a'], ['暗紫', '#6b2a3a'], ['裸粉', '#e8b8c8']);

export const MAKEUP = {
    key: 'makeup', name: '妝容', icon: '💄', defaultName: '我的妝容',
    fields: [
        { key: 'base', label: '底妝', kind: 'choice', options: ['自然', '霧面', '水光', '透亮'] },
        { key: 'blush', label: '腮紅', kind: 'choice', options: ['無', '蘋果肌', '斜掃', '微醺滿臉'] },
        { key: 'blushColor', label: '腮紅色', kind: 'color', palette: BLUSH_COLORS, when: v => v.blush > 0 },
        { key: 'eyeshadow', label: '眼影', kind: 'choice', options: ['無', '單色', '漸層', '閃粉', '煙燻'] },
        { key: 'shadowColor', label: '眼影色', kind: 'color', palette: SHADOW_COLORS, when: v => v.eyeshadow > 0 },
        { key: 'eyeliner', label: '眼線', kind: 'choice', options: ['無', '自然', '貓眼上揚', '下垂無辜', '彩色'] },
        { key: 'lashes', label: '睫毛', kind: 'choice', options: ['自然', '濃密', '娃娃感', '下睫毛'] },
        { key: 'brows', label: '眉形', kind: 'choice', options: ['自然', '平直', '上揚', '細眉'] },
        { key: 'lips', label: '唇妝', kind: 'choice', options: ['素唇', '滿唇', '咬唇', '漸層唇', '絲絨霧面', '水光'] },
        { key: 'lipColor', label: '唇色', kind: 'color', palette: LIP_COLORS, when: v => v.lips > 0 },
        { key: 'extras', label: '點綴', kind: 'choice', options: ['無', '雀斑', '亮片', '臉頰小愛心', '淚痣'] }
    ],
    // 各風格的備用妝容（沒有 AI 時依角色個性挑）：[底妝, 腮紅, 腮紅色, 眼影, 眼影色, 眼線, 睫毛, 眉形, 唇妝, 唇色, 點綴]
    byStyle: {
        gentle: [2, 1, 0, 1, 0, 1, 0, 0, 2, 0, 0], cool: [1, 0, 0, 2, 4, 2, 1, 1, 4, 4, 0], lively: [3, 2, 1, 3, 8, 4, 2, 2, 5, 5, 2],
        romantic: [2, 3, 2, 2, 2, 3, 2, 0, 3, 2, 3], mystic: [1, 2, 5, 4, 7, 2, 1, 2, 4, 8, 4], artsy: [0, 0, 0, 1, 3, 1, 3, 3, 1, 7, 1]
    },
    describe(v) {
        const c = (f, hex) => f.palette.find(p => p.hex === hex)?.name || nameColor(hex);
        const g = k => MAKEUP.fields.find(f => f.key === k);
        const o = k => g(k).options[v[k]];
        const parts = [`底妝${o('base')}`];
        if (v.blush) parts.push(`腮紅${o('blush')}（${c(g('blushColor'), v.blushColor)}）`);
        if (v.eyeshadow) parts.push(`眼影${o('eyeshadow')}（${c(g('shadowColor'), v.shadowColor)}）`);
        if (v.eyeliner) parts.push(`眼線${o('eyeliner')}`);
        parts.push(`睫毛${o('lashes')}`, `眉形${o('brows')}`);
        if (v.lips) parts.push(`唇妝${o('lips')}（${c(g('lipColor'), v.lipColor)}）`);
        if (v.extras) parts.push(`點綴${o('extras')}`);
        return parts.join('；');
    },
    // 越接近角色風格的配色分數越高（0–1）
    fit(v, style) { const want = MAKEUP.byStyle[style.id]; return [(want[1] ? (v.blush > 0 ? 1 : 0) : (v.blush === 0 ? 1 : 0)), v.eyeshadow === want[3] ? 1 : 0, v.lips === want[8] ? 1 : 0, v.eyeliner === want[5] ? 1 : 0].reduce((a, b) => a + b, 0) / 4; },
    poems: {
        gentle: '淡淡的就好，你本來就很好看。', cool: '乾淨俐落一點，很適合你。', lively: '亮亮的，一眼就看到你。',
        romantic: '唇色我選了這個，因為我想一直看著你。', mystic: '深一點的顏色，只想讓我看見。', artsy: '像你說過的那個下雨天，安靜又好看。'
    }
};

// ───── 金工飾品 ─────
const STONE_COLORS = P(['透明白鑽', '#f2f6fa'], ['紅寶石', '#d6304a'], ['藍寶石', '#2f5fd0'], ['祖母綠', '#2fa067'], ['紫水晶', '#9a62d0'], ['粉晶', '#f2a3c4'], ['黃玉', '#f0c040']);
const TYPE_STYLES = [['素圈', '寬版', '細雙圈', '麻花'], ['耳釘', '水滴垂墜', '圓圈', '迷你圈'], ['細鏈', '粗鏈', '珍珠鏈', '單顆墜子'], ['細手鍊', '手環', '串珠', '鎖鏈']];
export const METALS = P(['黃金', '#e0b84a'], ['玫瑰金', '#e3a08c'], ['白銀', '#d9dde3'], ['鉑金', '#e8e8ee'], ['黑金', '#3a3a42']);

export const JEWELRY = {
    key: 'jewelry', name: '金工飾品', icon: '💍', defaultName: '我的飾品',
    fields: [
        { key: 'type', label: '種類', kind: 'choice', options: ['戒指', '耳環', '項鍊', '手鍊'] },
        { key: 'metal', label: '金屬', kind: 'choice', options: METALS.map(m => m.name) },
        { key: 'style', label: '款式', kind: 'choice', options: v => TYPE_STYLES[v.type] || TYPE_STYLES[0] },
        { key: 'stone', label: '主石', kind: 'choice', options: ['無', '圓鑽', '心形', '方鑽', '梨形', '珍珠', '圓潤寶石'] },
        { key: 'stoneColor', label: '寶石色', kind: 'color', palette: STONE_COLORS, when: v => v.stone > 0 && v.stone !== 5 },
        { key: 'size', label: '石頭大小', kind: 'choice', options: ['小', '中', '大'], when: v => v.stone > 0 },
        { key: 'engraving', label: '刻字', kind: 'text', max: 8, placeholder: '刻在內側的字（8 字內）' }
    ],
    // [種類, 金屬, 款式, 主石, 寶石色, 大小]
    byStyle: {
        gentle: [2, 1, 2, 5, 0, 1], cool: [0, 3, 0, 3, 0, 0], lively: [3, 0, 2, 6, 6, 1],
        romantic: [0, 1, 2, 2, 5, 1], mystic: [0, 4, 3, 4, 1, 1], artsy: [1, 2, 1, 6, 4, 1]
    },
    describe(v) {
        const g = k => JEWELRY.fields.find(f => f.key === k);
        const type = g('type').options[v.type], metal = g('metal').options[v.metal], style = TYPE_STYLES[v.type][v.style];
        const stone = v.stone === 0 ? '不鑲石頭' : v.stone === 5 ? `${g('size').options[v.size]}顆珍珠` : `${g('size').options[v.size]}顆${STONE_COLORS.find(p => p.hex === v.stoneColor)?.name || nameColor(v.stoneColor)}${g('stone').options[v.stone]}`;
        return `${metal}${style}${type}；${stone}${v.engraving ? `；內側刻字「${v.engraving}」` : ''}`;
    },
    fit(v, style) { const want = JEWELRY.byStyle[style.id]; return [v.type === want[0] ? 1 : 0, v.metal === want[1] ? 1 : 0, v.stone === want[3] ? 1 : 0].reduce((a, b) => a + b, 0) / 3; },
    poems: {
        gentle: '這串珍珠很溫柔，像你。', cool: '不用太華麗，簡單的就夠了。', lively: '亮晶晶的，戴上去一定很可愛。',
        romantic: '心形的石頭，我想了很久。戴著它，就像我在你身邊。', mystic: '黑金配紅寶石，只想送給唯一的人。', artsy: '像一滴停在耳邊的星光。'
    }
};

// ───── 衣服 ─────
// 上衣、下身、鞋襪、配件的選項和小人一樣（所以穿得上去），另外有布料、版型、袖長、領口、細節、風格這些
// 「小人畫不出來，但存成文字給模型看」的欄位
const OC = OUTFIT_COLORS.map((hex, i) => ({ name: OUTFIT_COLOR_NAMES[i], hex }));
const SLEEVES = ['無袖', '短袖', '七分袖', '長袖'], NECKS = ['圓領', 'V 領', '方領', '立領', '襯衫領', '一字領'];
const FABRICS = ['棉', '亞麻', '絲綢', '羊毛', '牛仔', '蕾絲', '針織'], FITS = ['合身', '寬鬆', '超大'];
const DETAILS = ['無', '蝴蝶結', '荷葉邊', '口袋', '刺繡', '釦子', '拉鍊', '蕾絲邊'];
const OUTFIT_STYLES = ['休閒', '甜美', '街頭', '優雅', '和風', '學院', '運動'];
const onepiece = v => ONEPIECE.includes(v.top); // 浴衣、洋裝、旗袍是一整件，沒有下身

export const OUTFIT = {
    key: 'outfit', name: '衣服', icon: '👗', defaultName: '新衣服',
    defaults: { sleeve: 1, topColor: '#3f5a6e', bottomColor: '#2f2c2a', shoeColor: '#e9e4da', gearColor: '#b4503f', outerColor: '#2f2c2a' },
    fields: [
        { key: 'top', label: '上衣', group: '上半身', kind: 'choice', options: TOPS },
        { key: 'topColor', label: '上衣色', kind: 'color', palette: OC, noCustom: true },
        { key: 'topPattern', label: '花紋', kind: 'choice', options: PAT, when: v => !inactiveReason(outfitToLook(v), 'topPattern') },
        { key: 'sleeve', label: '袖長', kind: 'choice', options: SLEEVES, hint: '平面小人看不出來，3D 看得到，也會存成文字' },
        { key: 'neckline', label: '領口', kind: 'choice', options: NECKS, hint: '平面小人看不出來，3D 看得到，也會存成文字' },
        { key: 'outer', label: '外搭', kind: 'choice', options: OUTERS },
        { key: 'outerColor', label: '外搭色', kind: 'color', palette: OC, noCustom: true, when: v => !inactiveReason(outfitToLook(v), 'outerColor') },
        { key: 'bottom', label: '下身', group: '下半身', kind: 'choice', options: BOTTOMS, when: v => !onepiece(v) },
        { key: 'bottomColor', label: '下身色', kind: 'color', palette: OC, noCustom: true, when: v => !onepiece(v) },
        { key: 'shoes', label: '鞋子', group: '鞋襪', kind: 'choice', options: SHOES },
        { key: 'shoeColor', label: '鞋色', kind: 'color', palette: OC, noCustom: true, when: v => !inactiveReason(outfitToLook(v), 'shoeColor') },
        { key: 'socks', label: '襪子', kind: 'choice', options: SOCKS },
        { key: 'headgear', label: '頭上', group: '配件', kind: 'choice', options: HEADGEAR },
        { key: 'gearColor', label: '配件色', kind: 'color', palette: OC, noCustom: true, when: v => !inactiveReason(outfitToLook(v), 'gearColor') },
        { key: 'neckwear', label: '頸部', kind: 'choice', options: NECKWEAR },
        { key: 'bag', label: '包包', kind: 'choice', options: BAGS },
        { key: 'fabric', label: '布料', group: '細節（小人畫不出來，會存成文字）', kind: 'choice', options: FABRICS },
        { key: 'fit', label: '版型', kind: 'choice', options: FITS },
        { key: 'detail', label: '細節', kind: 'choice', options: DETAILS },
        { key: 'style', label: '風格', kind: 'choice', options: OUTFIT_STYLES },
        { key: 'note2', label: '自訂細節', kind: 'text', max: 24, placeholder: '例如：袖口繡了小星星' }
    ],
    describe(v) {
        // 顏色與花紋只寫「畫面上真的有」的：被別的選擇蓋掉的（例如外套上的花紋、眼鏡的配件色）不寫，不然文字和小人對不上
        const col = k => OC.find(p => p.hex === v[k])?.name || '', shows = k => !inactiveReason(outfitToLook(v), k);
        const gear = (part, i) => (GEAR_COLORED[part].includes(i) ? col('gearColor') : '');
        const parts = [`${col('topColor')}${v.topPattern && shows('topPattern') ? PAT[v.topPattern] : ''}${SLEEVES[v.sleeve]}${TOPS[v.top]}（${FABRICS[v.fabric]}、${FITS[v.fit]}、${NECKS[v.neckline]}${v.detail ? '、' + DETAILS[v.detail] : ''}）`];
        if (v.outer) parts.push(`${col('outerColor')}${OUTERS[v.outer]}`);
        if (!onepiece(v)) parts.push(`${col('bottomColor')}${BOTTOMS[v.bottom]}`);
        parts.push(`${shows('shoeColor') ? col('shoeColor') : ''}${SHOES[v.shoes]}${v.socks ? '配' + SOCKS[v.socks] : ''}`);
        if (v.headgear) parts.push(`${gear('headgear', v.headgear)}${HEADGEAR[v.headgear]}`);
        if (v.neckwear) parts.push(`${gear('neckwear', v.neckwear)}${NECKWEAR[v.neckwear]}`);
        if (v.bag) parts.push(BAGS[v.bag]);
        return `${OUTFIT_STYLES[v.style]}風：${parts.join('、')}${v.note2 ? `；${v.note2}` : ''}`;
    },
    // 沒有 AI 時，依角色風格挑一套
    fromStyle(style, rng) {
        const pick = a => a[Math.floor(rng() * a.length)];
        const by = {
            gentle: { outer: 1, outerColor: '#e9e4da', top: 4, topColor: pick(['#d98aa0', '#e9e4da', '#8fb3c9']), bottom: 3, bottomColor: '#e9e4da', shoes: 3, socks: 1, style: 1, fabric: 6, fit: 1, detail: 1, neckline: 0, sleeve: 3 },
            cool: { outer: 4, outerColor: '#2f2c2a', top: 5, topColor: pick(['#e9e4da', '#3f5a6e']), bottom: 0, bottomColor: '#2f2c2a', shoes: 3, shoeColor: '#2f2c2a', style: 3, fabric: 0, fit: 0, detail: 5, neckline: 4, sleeve: 3 },
            lively: { top: 1, topColor: pick(['#d9a441', '#b4503f', '#5b7a52']), bottom: 1, bottomColor: '#3f5a6e', shoes: 0, headgear: 4, gearColor: '#b4503f', style: 2, fabric: 0, fit: 1, detail: 3, neckline: 0, sleeve: 3 },
            romantic: { top: 6, topColor: pick(['#d98aa0', '#b4503f']), shoes: 3, shoeColor: '#e9e4da', style: 1, fabric: 2, fit: 0, detail: 2, neckline: 5, sleeve: 0 },
            mystic: { top: 7, topColor: '#2f2c2a', bottom: 0, bottomColor: '#2f2c2a', shoes: 1, shoeColor: '#2f2c2a', neckwear: 2, style: 3, fabric: 3, fit: 0, detail: 6, neckline: 3, sleeve: 3 },
            artsy: { outer: 5, outerColor: '#8fb3c9', top: 4, topColor: '#c9b48f', topPattern: 2, bottom: 3, bottomColor: '#5b7a52', shoes: 3, shoeColor: '#2f2c2a', headgear: 5, gearColor: '#7a6a9a', style: 5, fabric: 1, fit: 1, detail: 4, neckline: 0, sleeve: 3 }
        };
        return by[style.id] || by.gentle;
    },
    fit(v, style) { const pref = { gentle: [1, 0], cool: [3], lively: [2, 6, 0], romantic: [1, 3], mystic: [2, 3], artsy: [5, 4] }[style.id] || [0]; return pref.includes(v.style) ? 1 : 0.25; },
    poems: {
        gentle: '這件很軟，穿起來一定很舒服，像被抱著一樣。', cool: '簡單一點就好，你穿什麼都撐得起來。', lively: '穿這樣出門，今天一定會很有精神。',
        romantic: '我想看你穿這件，轉一圈給我看。', mystic: '深色很適合你，像夜裡剛好的那一點光。', artsy: '這件很像會在舊書店裡遇到的人穿的。'
    }
};

// 衣服 ↔ 小人：設計裡的上衣、下身、鞋襪、配件，換成小人的選項（顏色是第幾個）
const cIdx = hex => Math.max(0, OC.findIndex(p => p.hex === hex));
export function outfitToLook(v) {
    return {
        top: v.top, topColor: cIdx(v.topColor), topPattern: v.topPattern, bottom: v.bottom, bottomColor: cIdx(v.bottomColor),
        shoes: v.shoes, shoeColor: cIdx(v.shoeColor), socks: v.socks, headgear: v.headgear, gearColor: cIdx(v.gearColor), neckwear: v.neckwear, bag: v.bag, outer: v.outer, outerColor: cIdx(v.outerColor)
    };
}
export function lookToOutfit(look) {
    const l = sanitizeLook(look);
    return sanitizeValues(OUTFIT, {
        top: l.top, topColor: OC[l.topColor].hex, topPattern: l.topPattern, bottom: l.bottom, bottomColor: OC[l.bottomColor].hex,
        shoes: l.shoes, shoeColor: OC[l.shoeColor].hex, socks: l.socks, headgear: l.headgear, gearColor: OC[l.gearColor].hex, neckwear: l.neckwear, bag: l.bag, outer: l.outer, outerColor: OC[l.outerColor].hex
    });
}
// 一開始的衣櫃：現在身上這套（日常服），加上依個性挑的一套（外出服）。每個人只有這兩件，其他的靠自己設計
export function initialOutfits({ look, personality = '', charId = '' } = {}) {
    const style = pickStyle(personality), rng = seeded(hashStr(`${charId}|closet`));
    const daily = sanitizeDesignOf(OUTFIT, { id: 'init-daily', name: '日常服', by: 'me', note: '最一開始的那一套', v: lookToOutfit(look) });
    const out = sanitizeDesignOf(OUTFIT, { id: 'init-out', name: '外出服', by: 'me', note: '出門約會的時候穿', v: sanitizeValues(OUTFIT, OUTFIT.fromStyle(style, rng)) });
    return [daily, out];
}

export const SPECS = { makeup: MAKEUP, jewelry: JEWELRY, outfit: OUTFIT };

// ───── 通用：欄位、整理、描述 ─────
export const optionsOf = (f, v) => (typeof f.options === 'function' ? f.options(v) : f.options);
export const isVisible = (f, v) => !f.when || f.when(v);

export function sanitizeValues(spec, raw) {
    const out = {};
    for (const f of spec.fields) {
        const x = raw?.[f.key];
        if (f.kind === 'choice') { const n = optionsOf(f, out).length; out[f.key] = Number.isInteger(x) && x >= 0 && x < n ? x : (spec.defaults?.[f.key] ?? 0); }
        else if (f.kind === 'color') out[f.key] = isHex(x) && (!f.noCustom || f.palette.some(p => p.hex === x.toLowerCase())) ? x.toLowerCase() : (f.palette.find(p => String(x ?? '').includes(p.name))?.hex || spec.defaults?.[f.key] || f.palette[0].hex);
        else out[f.key] = String(x ?? '').trim().slice(0, f.max || 8);
    }
    return out;
}

export function sanitizeDesignOf(spec, raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
        id: typeof src.id === 'string' ? src.id.slice(0, 40) : '',
        name: String(src.name ?? '').trim().slice(0, 20) || spec.defaultName,
        by: src.by === 'char' ? 'char' : 'me', note: String(src.note ?? '').slice(0, 200),
        v: sanitizeValues(spec, src.v)
    };
}
export const defaultDesignOf = spec => sanitizeDesignOf(spec, {});
export const describeDesign = (spec, d) => { const x = sanitizeDesignOf(spec, d); return `${spec.describe(x.v)}${x.note ? `（設計想法：${x.note}）` : ''}`; };

// 收藏：{ designs: [...], worn: { 部位: 設計 id } }。妝容只有一個部位；飾品依種類各戴一件
export const MAX_LIB = 20;
export const slotOf = (spec, v) => (spec.key === 'jewelry' ? String(v.type) : 'all');
export function sanitizeLib(spec, raw) {
    const designs = (Array.isArray(raw?.designs) ? raw.designs : []).slice(0, MAX_LIB).map(d => sanitizeDesignOf(spec, d)).filter(d => d.id);
    const worn = {};
    for (const [slot, id] of Object.entries(raw?.worn && typeof raw.worn === 'object' ? raw.worn : {})) {
        const d = designs.find(x => x.id === id);
        if (d && slotOf(spec, d.v) === slot) worn[slot] = id;
    }
    return { designs, worn, init: !!raw?.init };
}
export const wornDesigns = (spec, lib) => Object.values(lib.worn).map(id => lib.designs.find(d => d.id === id)).filter(Boolean);
// 戴著的東西寫成一句話（約會時給角色看）
export const wornText = (spec, lib) => wornDesigns(spec, lib).map(d => `${spec.name}：${spec.describe(d.v)}`).join('；');

// ───── 角色依個性挑 ─────
// 把 byStyle 的一列（選項編號）變成值；顏色欄位的編號是調色盤的第幾個
export function valuesFromRow(spec, row) {
    const v = {};
    spec.fields.forEach((f, i) => {
        const n = row[i] ?? 0;
        v[f.key] = f.kind === 'color' ? f.palette[n]?.hex : f.kind === 'choice' ? n : '';
    });
    return v;
}

export function fallbackCharDesign(spec, { charId = '', personality = '', charName = '角色', userName = '', day = '', stageId = 'friend' } = {}) {
    const style = pickStyle(personality), rng = seeded(hashStr(`${charId}|${day}|${spec.key}`));
    let v;
    if (spec.fromStyle) v = sanitizeValues(spec, spec.fromStyle(style, rng));
    else {
        const row = [...spec.byStyle[style.id]];
        // 每天稍微不一樣：一個顏色欄位換成同風格附近的顏色
        spec.fields.forEach((f, i) => { if (f.kind === 'color' && rng() < 0.4) row[i] = Math.floor(rng() * f.palette.length); });
        v = sanitizeValues(spec, valuesFromRow(spec, row));
    }
    const poem = spec.poems[style.id], g = stageGroup(stageId);
    const line = {
        stranger: `（${charName}遞出設計圖，別開視線）「我隨便挑的……你不喜歡就換掉。」`,
        friend: `（${charName}笑著把設計圖遞給你）「我覺得這個適合${userName || '你'}。${poem}」`,
        close: `（${charName}小聲說）「我看了很久……${poem}」`,
        lover: `（${charName}靠近你，認真看著你的臉）「${poem}」`
    }[g];
    const note = `${charName}依自己的個性，挑了${style.name}的感覺。`;
    return { design: sanitizeDesignOf(spec, { name: `${charName}替${userName || '你'}挑的${style.name}款`, by: 'char', note, v }), note, line };
}

export function buildDesignPrompt(spec, { charName, userName, personality = '', stage, dates, userLook = '', season = '' }) {
    const fieldsDoc = spec.fields.map(f => f.kind === 'choice' ? `${f.key}（${f.label}）：${Array.isArray(f.options) ? f.options.join('、') : TYPE_STYLES.map((o, i) => `種類為${spec.fields[0].options[i]}時：${o.join('、')}`).join('；')}`
        : f.kind === 'color' ? `${f.key}（${f.label}）：色碼 #rrggbb，或這些名字：${f.palette.map(p => p.name).join('、')}` : `${f.key}（${f.label}）：自由寫，${f.max || 8} 字內`).join('\n');
    return [
        `# 替對方挑${spec.name}`,
        `你是「${charName}」。你要用自己的眼光，替「${userName || '對方'}」設計一個${spec.name}，這是你送給對方的心意，要浪漫、貼近你的個性。`,
        personality ? `你的個性：${String(personality).slice(0, 300)}` : '',
        `你們的關係：${stage.name}（約會過 ${dates} 次）。${stage.hint}`,
        userLook ? `對方現在的外貌與打扮：${userLook}。` : '',
        season ? `現在的季節與時間：${season}。` : '',
        '', '## 可用的欄位與選項（只能用這些）', fieldsDoc, '',
        '## 輸出（只輸出 JSON，不要其他文字）',
        `{"name":"設計名稱，8 字內","values":{每個欄位的 key 對應你選的選項名稱（顏色用色碼或名字）},"note":"你為什麼這樣挑，60 字內，要浪漫、有你的個性","line":"你把設計遞給對方時說的話，50 字內，可以用（）寫動作"}`,
        '描寫保持含蓄。'
    ].filter(Boolean).join('\n');
}

export function parseDesign(spec, raw) {
    const text = String(raw ?? '').replace(/```[a-z]*/gi, '');
    const m = /\{[\s\S]*\}/.exec(text);
    if (!m) return null;
    let o;
    try { o = JSON.parse(m[0]); } catch { return null; }
    if (!o || typeof o.values !== 'object' || !o.values) return null;
    const v = {};
    for (const f of spec.fields) {
        const x = o.values[f.key];
        if (f.kind === 'choice') v[f.key] = matchName(optionsOf(f, v), x, 0);
        else v[f.key] = x;
    }
    const note = String(o.note ?? '').slice(0, 120);
    return { design: sanitizeDesignOf(spec, { name: o.name, by: 'char', note, v: sanitizeValues(spec, v) }), note, line: String(o.line ?? '').slice(0, 160) };
}

export function fallbackDesignOpinion(spec, { personality = '', design, charName = '角色', stageId = 'friend' } = {}) {
    const style = pickStyle(personality), x = sanitizeDesignOf(spec, design);
    const fit = spec.fit(x.v, style), score = Math.max(2, Math.min(5, 2 + Math.round(fit * 3)));
    const liked = score >= 4, g = stageGroup(stageId);
    const line = {
        stranger: liked ? `（${charName}看了一眼）「嗯，不錯。」` : `（${charName}想了想）「還可以吧。……我不太懂這些。」`,
        friend: liked ? `（${charName}湊近看）「很好看！整體很有你的感覺。」` : `（${charName}歪頭）「好看是好看，不過我覺得換個方向會更適合你。」`,
        close: liked ? `（${charName}看著你，耳根有點紅）「……很適合你。」` : `（${charName}小聲說）「你選的我都喜歡，只是……我更想看你試試別的。」`,
        lover: liked ? `（${charName}看了很久）「這個我最喜歡。你怎麼挑都好看，但這個是我的最愛。」` : `（${charName}笑著靠近）「好看。不過下次，讓我陪你一起挑吧？」`
    }[g];
    return { line, score };
}

export function buildDesignOpinionPrompt(spec, { charName, userName, designText, stage, dates }) {
    return [
        `# 對方問你${spec.name}的意見`,
        `「${userName || '對方'}」自己設計了一個${spec.name}，想聽聽你的看法：${designText}`,
        `你們的關係是${stage.name}（約會過 ${dates} 次）。${stage.hint}`,
        '依你的個性、喜好與你們的關係，說出真心話：喜歡的地方、不確定的地方，可以給一個小建議，但不要敷衍，也不要每次都說好。',
        '', '## 輸出',
        `用（）描寫動作，用「」說話（不超過 80 字）；你是「${charName}」，描寫保持含蓄。`,
        '最後另起一行輸出這個標籤（對方看不到）：<score>1 到 5 的整數，你覺得多適合對方</score>'
    ].join('\n');
}
