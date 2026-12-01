import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    SALON_KEY, MAX_DESIGNS, defaultDigit, sanitizeDigit, defaultDesign, sanitizeDesign, defaultSalon, sanitizeSalon, loadSalon, saveSalon, baseOf, plansOf, costOf, fitDesign, designSig,
    colorText, describeDesign, wornNailsText, nailsPromptFor, nailColorOf, naturalText, OCCASIONS, occasionOf, skinTone, sameExtension, keptDigits, extensionStatus, hasExtension, removeExtension, SIDES, sideKey, sideName, sideState, isSplit, splitSides, mergeSides, forSide,
    fallbackRecommendation, buildRecommendPrompt, parseRecommendation, buildSalonOpinionPrompt, fallbackSalonOpinion
} from '../../js/apps/dating/nail-salon.js';
import { defaultDesign as oldDefault, SHAPES as OLD_SHAPES, PATTERNS, FINISHES, DECORS, PALETTE } from '../../js/apps/dating/nails.js';
import { LENGTHS, MATERIALS, SHAPES, DECOR_PRICE, extPrice, lifeDays, bodyOf, defaultNatural } from '../../js/apps/dating/nail-anatomy.js';
import { STAGES } from '../../js/apps/dating/dating-data.js';
import { SKINS, SKIN_NAMES } from '../../js/apps/dating/pixel.js';

const salonWith = (part, patch, types = {}) => {
    const s = defaultSalon();
    s.natural[part] = s.natural[part].map(n => ({ ...n, ...patch }));
    Object.assign(s.types, types);
    return s;
};
const fakeDb = init => { const m = new Map(Object.entries(init || {})); return { get: async k => m.get(k) ?? null, set: async (k, v) => { m.set(k, JSON.parse(JSON.stringify(v))); }, m }; };

test('一根指（趾）的設計：壞資料補回預設、色名換成色碼、長度編號依手腳不同範圍', () => {
    const d = sanitizeDigit({ shape: '杏仁', len: 99, mat: 'x', base: '酒紅', accent: 'nope', pattern: 99, finish: -1, decor: 'a' }, 'hand');
    assert.deepEqual(d, { shape: 'almond', len: 1, mat: 'gel', base: '#8f2f3f', accent: '#fbf7f0', pattern: 0, finish: 0, decor: 0 });
    assert.equal(sanitizeDigit({ len: 5 }, 'hand').len, 5, '手有 6 個長度');
    assert.equal(sanitizeDigit({ len: 5 }, 'foot').len, 1, '腳只有 5 個長度（0–4），超出就用預設');
    assert.equal(sanitizeDigit({ len: 4 }, 'foot').len, 4);
    assert.deepEqual(sanitizeDigit(null), defaultDigit());
});

test('設計：手、腳各有自己的預設；整理過再整理一次不會變；名稱有上限', () => {
    const hand = defaultDesign('hand'), foot = defaultDesign('foot');
    assert.equal(hand.part, 'hand'); assert.equal(foot.part, 'foot');
    assert.equal(hand.digits.length, 5);
    assert.notEqual(hand.name, foot.name);
    const x = sanitizeDesign({ part: 'foot', name: ' ', id: 'a'.repeat(99), note: 'n'.repeat(500), digits: [{ shape: 'ballerina', len: 3 }], by: 'char' });
    assert.equal(x.part, 'foot'); assert.equal(x.name, foot.name); assert.equal(x.id.length, 40); assert.equal(x.note.length, 200); assert.equal(x.by, 'char');
    assert.equal(x.digits[0].shape, 'ballerina'); assert.equal(x.digits.length, 5);
    assert.deepEqual(sanitizeDesign(sanitizeDesign(x)), x);
    assert.equal(sanitizeDesign(undefined, 'foot').part, 'foot');
});

test('舊版設計轉成新版：甲型對應、顏色花紋保留、長度回到自然甲長度（舊版沒有延甲，也沒付過費）', () => {
    const old = { ...oldDefault(), id: 'n1', name: '櫻花', shape: 4, length: 2, by: 'char', note: '像櫻花', fingers: oldDefault().fingers.map((f, i) => ({ ...f, base: i === 3 ? '#8f2f3f' : '#f7a8c4', pattern: i === 3 ? 6 : 1, finish: 2, decor: i === 3 ? 2 : 0 })) };
    const d = sanitizeDesign(old);
    assert.deepEqual([d.v, d.part, d.id, d.name, d.by, d.note], [2, 'hand', 'n1', '櫻花', 'char', '像櫻花']);
    assert.ok(d.digits.every(x => x.shape === 'stiletto' && x.len === 1), '舊版第 5 種「尖形」→ stiletto，長度一律自然甲');
    assert.equal(d.digits[3].base, '#8f2f3f'); assert.equal(d.digits[3].pattern, 6); assert.equal(d.digits[3].decor, 2); assert.equal(d.digits[0].finish, 2);
    // 舊版六種甲型都能對應到新版
    for (let i = 0; i < OLD_SHAPES.length; i++) assert.ok(SHAPES.some(s => s.id === sanitizeDesign({ ...oldDefault(), id: 'x', shape: i }).digits[0].shape), OLD_SHAPES[i]);
    assert.deepEqual(sanitizeDesign(d), d, '轉過一次之後就是新版，不會再轉');
});

test('美甲店資料：沒有資料就是預設；舊版收藏會轉成手部收藏，戴著的那組也會帶過來', () => {
    assert.deepEqual(sanitizeSalon(undefined), defaultSalon());
    const lib = { designs: [{ ...oldDefault(), id: 'a', name: '甲' }, { ...oldDefault(), id: 'b', name: '乙' }], current: 'b' };
    const s = sanitizeSalon(null, lib);
    assert.deepEqual(s.hand.designs.map(d => d.id), ['a', 'b']);
    assert.equal(s.hand.worn.id, 'b');
    assert.equal(s.hand.worn.part, 'hand');
    assert.deepEqual(s.foot, { designs: [], worn: null, wornAt: 0, left: null });
    assert.equal(sanitizeSalon(null, { designs: [{ ...oldDefault(), id: 'a' }], current: 'zzz' }).hand.worn, null, '戴著的那組要真的存在');
});

test('美甲店資料：壞資料整理好、收藏最多 20 組、沒有 id 與放錯部位的丟掉、手型足型認不得就用預設', () => {
    const mk = (n, part) => Array.from({ length: n }, (_, i) => ({ ...defaultDesign(part), id: 'd' + i }));
    const s = sanitizeSalon({ v: 2, types: { hand: 'slim', foot: 'zzz' }, natural: { hand: [{ bed: 0 }, null, { bed: 99 }], foot: 'x' },
        hand: { designs: [...mk(25, 'hand'), { ...defaultDesign('hand'), id: '' }, { ...defaultDesign('foot'), id: 'foot-in-hand' }], worn: { ...defaultDesign('hand'), id: 'w' } },
        foot: { designs: mk(2, 'foot'), worn: { ...defaultDesign('hand'), id: 'wrong' } } });
    assert.equal(s.hand.designs.length, MAX_DESIGNS);
    assert.ok(!s.hand.designs.some(d => d.part === 'foot'));
    assert.equal(s.types.hand, 'slim'); assert.equal(s.types.foot, 'egypt');
    assert.equal(s.natural.hand[0].bed, 0); assert.equal(s.natural.hand[2].bed, 1, '壞值用預設'); assert.equal(s.natural.hand.length, 5); assert.equal(s.natural.foot.length, 5);
    assert.equal(s.hand.worn.id, 'w'); assert.equal(s.foot.worn, null, '腳戴的不能是手的設計');
    assert.deepEqual(sanitizeSalon(s), s);
});

test('讀寫：新版資料存在 dating_nailsalon；沒有時讀舊版；舊版的資料不被動到', async () => {
    const old = { me: { designs: [{ ...oldDefault(), id: 'o1' }], current: 'o1' } };
    const db = fakeDb({ dating_nails: old });
    const first = await loadSalon(db, 'me');
    assert.equal(first.hand.worn.id, 'o1');
    first.natural.hand[2].bed = 2; first.hand.worn.digits[2].base = '#4a5a9a';
    await saveSalon(db, 'me', first);
    assert.deepEqual(db.m.get('dating_nails'), old, '舊版資料原封不動');
    assert.ok(db.m.get(SALON_KEY).me);
    const again = await loadSalon(db, 'me');
    assert.equal(again.natural.hand[2].bed, 2);
    assert.equal(nailColorOf(again), '#4a5a9a');
    assert.equal((await loadSalon(db, 'other')).hand.worn, null, '別人是空的');
    assert.equal(nailColorOf(defaultSalon()), '');
});

test('做得到嗎、費用：預設設計不用錢；延甲與貼飾要錢；做不到的會被修成做得到', () => {
    const s = defaultSalon(), d = defaultDesign('hand');
    assert.deepEqual(costOf(s, d), { ext: 0, decor: 0, total: 0 });
    d.digits[2] = { ...d.digits[2], len: 3, mat: 'gel', decor: 2 };
    const c = costOf(s, d), p = plansOf(s, d)[2];
    assert.ok(p.need && p.ok);
    assert.equal(c.ext, extPrice('gel', p.ext) * 2);
    assert.equal(c.decor, DECOR_PRICE[2] * 2);
    assert.equal(c.total, c.ext + c.decor);
    // 咬過的短甲想要特長、尖形、凝膠：修正之後每一根都做得到
    const bitten = salonWith('hand', { bed: 0, free: 0 });
    const wild = sanitizeDesign({ part: 'hand', id: 'w', digits: Array.from({ length: 5 }, () => ({ shape: 'stiletto', len: 5, mat: 'gel' })) });
    assert.ok(plansOf(bitten, wild).some(x => !x.ok));
    const fixed = fitDesign(bitten, wild);
    assert.ok(plansOf(bitten, fixed).every(x => x.ok), '修正後都做得到');
    assert.ok(fixed.digits.every(x => x.len < 5));
    assert.equal(fixed.digits[0].shape, 'stiletto', '甲型不動，只改長度與材料');
    assert.notEqual(designSig(fixed), designSig(wild));
    assert.equal(designSig(fixed), designSig(sanitizeDesign(fixed)));
});

test('文字描述：甲型、長度、延甲材料、顏色都寫出來；五根一樣就合併成「五指」；腳趾用趾的名字', () => {
    const s = salonWith('hand', { bed: 2 });
    const d = defaultDesign('hand');
    d.digits = d.digits.map(x => ({ ...x, shape: 'almond', len: 3, mat: 'gel' }));
    d.digits[3] = { ...d.digits[3], base: '#fbf7f0', decor: 2, pattern: 1, accent: '#f7a8c4' };
    const t = describeDesign(d, s);
    for (const w of ['手', '標準手', '左右同款）：', '五指是杏仁形・長', '用凝膠延長接長', '游離緣約 7 mm', '無名指是', '珍珠', '法式邊', '拇指、食指、中指、小指是光澤裸粉底']) assert.ok(t.includes(w), w + '\n' + t);
    const uni = describeDesign(defaultDesign('hand'), defaultSalon());
    assert.ok(uni.includes('五指是方圓形・短') && uni.includes('自己的指甲') && !uni.includes('接長'), uni);
    const f = describeDesign({ ...defaultDesign('foot'), note: '夏天' }, defaultSalon());
    assert.ok(f.startsWith('腳（埃及型腳，左右同款）：') && f.includes('五趾是') && f.endsWith('（設計想法：夏天）'), f);
    const mixed = defaultDesign('foot'); mixed.digits[0].base = '#8f2f3f';
    assert.ok(describeDesign(mixed, defaultSalon()).includes('大趾是光澤酒紅底') && describeDesign(mixed, defaultSalon()).includes('二趾、三趾、四趾、小趾是光澤裸粉底'));
    assert.equal(colorText({ base: '#f2b8b0', accent: '#fbf7f0', pattern: 2, finish: 3, decor: 5 }), '鏡面裸粉底，向指尖漸層成純白，鑲金箔');
});

test('給角色與聊天室看的文字：只有戴著的才會有；沒戴就是空的；改收藏不會讓戴著的變', () => {
    const s = defaultSalon();
    assert.equal(wornNailsText(s), ''); assert.equal(nailsPromptFor(s), '');
    s.hand.worn = { ...defaultDesign('hand'), id: 'h', name: '日常' };
    s.hand.designs = [structuredClone(s.hand.worn)];
    const t = nailsPromptFor(s);
    assert.ok(t.startsWith('# 對方現在的指甲') && t.includes('背景資訊') && t.includes('手（'));
    assert.ok(!t.includes('腳（'));
    s.foot.worn = { ...defaultDesign('foot'), id: 'f' };
    assert.ok(wornNailsText(s).includes('腳（') && wornNailsText(s).includes('手（'));
    s.hand.designs[0].digits[0].base = '#4a5a9a';
    assert.ok(!wornNailsText(s).includes('星空藍'), '收藏裡的原件改了，戴著的不變');
    const n = naturalText(s, 'hand');
    assert.ok(n.includes('甲床標準') && n.includes('凝膠延長最多') && n.includes('貼片最多'));
    assert.ok(naturalText(salonWith('hand', { bed: 0, free: 0 }), 'hand').includes('甲床偏短'));
});

test('膚色：白皙、自然算淺，小麥、蜜褐算中，深褐算深', () => {
    assert.deepEqual(SKINS.map(skinTone), ['fair', 'fair', 'medium', 'medium', 'deep']);
    assert.equal(skinTone('壞掉'), 'fair');
});

const base = { part: 'hand', charId: 'c1', personality: '溫柔體貼', charName: '小夜', userName: '阿明', day: '2026-12-01', stageId: 'lover', occasionId: 'date', skinHex: SKINS[1] };

test('角色挑款式（備案）：同一天固定、每一根都做得到、有三項理由、設計是新版格式、台詞依關係', () => {
    const s = defaultSalon();
    const a = fallbackRecommendation({ ...base, salon: s }), b = fallbackRecommendation({ ...base, salon: s });
    assert.deepEqual(a, b);
    assert.ok(plansOf(s, a.design).every(p => p.ok));
    assert.deepEqual(sanitizeDesign(a.design), a.design);
    assert.equal(a.design.by, 'char');
    assert.ok(a.design.name.includes('小夜') && a.design.name.includes('阿明') && a.design.name.includes('約會'));
    for (const k of ['shape', 'length', 'color']) assert.ok(a.reasons[k].length > 8, k);
    assert.ok(a.reasons.color.includes('你的膚色') && a.reasons.length.includes('約會'));
    assert.ok(a.line.includes('小夜'));
    assert.notEqual(fallbackRecommendation({ ...base, salon: s, stageId: 'stranger' }).line, a.line);
    assert.ok(fallbackRecommendation({ ...base, salon: s, stageId: 'stranger' }).line.includes('我隨便挑的'));
    assert.ok(a.design.digits[3].decor > 0 || a.design.digits[3].pattern > 0, '無名指是戒指指，放特別的心意');
    for (const p of ['溫柔', '冷靜', '活潑', '浪漫', '神秘', '文藝']) for (const o of OCCASIONS) for (const part of ['hand', 'foot']) {
        const r = fallbackRecommendation({ ...base, salon: s, personality: p, occasionId: o.id, part });
        assert.ok(plansOf(s, r.design).every(x => x.ok), `${p} ${o.id} ${part}`);
        assert.equal(r.design.part, part);
    }
});

test('角色挑款式：場合會改變長度與花紋——日常短而素、派對長一點又閃、婚禮用法式與珍珠', () => {
    const s = salonWith('hand', { bed: 2 });
    const rec = o => fallbackRecommendation({ ...base, salon: s, occasionId: o }).design;
    const free = d => LENGTHS.hand[d.digits[2].len].free;
    assert.ok(free(rec('party')) > free(rec('date')) && free(rec('date')) > free(rec('daily')));
    assert.ok(rec('daily').digits.every(x => x.pattern === 0 && x.decor === 0), '日常：素色、沒有裝飾');
    const wedding = rec('wedding');
    assert.ok(wedding.digits.every(x => x.pattern === 1) && wedding.digits[3].decor === 2, '婚禮：法式、無名指珍珠');
    assert.ok(rec('party').digits[3].decor > 0);
    assert.equal(occasionOf('不存在').id, 'date');
});

test('角色挑款式：看你的手與甲床——甲床短不挑尖的長的；圓潤的手挑往內收的甲型；腳只推方圓或圓；做不到的長度不推薦', () => {
    const bitten = salonWith('hand', { bed: 0, free: 0 });
    const r = fallbackRecommendation({ ...base, salon: bitten, personality: '神秘而成熟', occasionId: 'party' });
    assert.ok(['round', 'squoval', 'oval'].includes(r.design.digits[0].shape), r.design.digits[0].shape);
    assert.ok(r.reasons.shape.includes('甲床偏短'));
    assert.ok(plansOf(bitten, r.design).every(p => p.ok));
    const round = fallbackRecommendation({ ...base, salon: salonWith('hand', { bed: 2 }, { hand: 'round' }), personality: '溫柔體貼', occasionId: 'date' });
    assert.ok(['almond', 'oval'].includes(round.design.digits[0].shape), '圓潤的手：往內收的甲型');
    assert.ok(round.reasons.shape.includes('手指比較飽滿'));
    for (const p of ['神秘而成熟', '活潑開朗', '浪漫深情']) {
        const f = fallbackRecommendation({ ...base, salon: defaultSalon(), personality: p, part: 'foot' });
        assert.ok(['round', 'squoval'].includes(f.design.digits[0].shape), p);
        assert.ok(f.reasons.shape.includes('腳趾甲'));
    }
    const long = fallbackRecommendation({ ...base, salon: salonWith('hand', { bed: 2, free: 3 }), occasionId: 'party' }).design;
    assert.ok(LENGTHS.hand[long.digits[2].len].free >= 7, '甲床長又養長了，派對可以做長一點');
});

test('角色挑款式：顏色和膚色要有對比，深膚色不會挑到和膚色糊在一起的裸色', () => {
    const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    for (const skin of SKINS) for (const o of OCCASIONS) {
        const d = fallbackRecommendation({ ...base, salon: defaultSalon(), occasionId: o.id, skinHex: skin }).design;
        assert.ok(Math.abs(lum(d.digits[2].base) - lum(skin)) >= 0.1, `${o.id} ${skin} ${d.digits[2].base}`);
    }
});

test('請角色挑（AI）：提示詞有關係、場合、膚色、手與自然甲、目前的選擇、可用選項與 JSON 格式', () => {
    const s = salonWith('hand', { bed: 0 }, { hand: 'slim' });
    const p = buildRecommendPrompt({ charName: '小夜', userName: '阿明', part: 'hand', salon: s, draftText: '杏仁形・長', occasionId: 'wedding', skinName: SKIN_NAMES[3], stage: STAGES[2], dates: 5, userLook: '粉紫長髮', season: '冬天' });
    for (const w of ['小夜', '阿明', '婚禮／紀念日', '約會過 5 次', SKIN_NAMES[3], '修長手；自然甲：甲床偏短', '杏仁形・長', '粉紫長髮', '冬天', SHAPES[8].name, MATERIALS[2].name, PATTERNS[11], FINISHES[5], DECORS[5], PALETTE[0].name, '"reasons"', '"feature"', '無名指']) assert.ok(p.includes(w), w);
    const foot = buildRecommendPrompt({ charName: '小夜', part: 'foot', salon: defaultSalon(), stage: STAGES[0], dates: 0 });
    assert.ok(foot.includes('腳趾甲偏平') && foot.includes('大拇趾') && foot.includes('微延長') && !foot.includes('尖形、芭蕾形、唇膏形的游離緣很長'));
});

test('請角色挑（AI）：解析模型回的 JSON（可包在 ``` 裡、前後有廢話、帶思考），名字、色名、色碼都接受，特別款放在無名指（大趾）', () => {
    const s = salonWith('hand', { bed: 2 });
    const obj = {
        name: '櫻花の約定', shape: '杏仁', length: '長', material: '凝膠', base: '櫻花粉', accent: '#ffffff', pattern: '法式', finish: '光澤', decor: '無',
        feature: { base: '#fbf7f0', accent: '#f7a8c4', pattern: '花朵', finish: '珠光', decor: '珍珠' },
        reasons: { shape: '杏仁形讓手指更修長', length: '長一點更有氣氛，用凝膠延長', color: '粉色很襯你' }, line: '（遞出設計圖）「給你。」'
    };
    const raw = '<think>想一下</think>好的！\n```json\n' + JSON.stringify(obj) + '\n```\n希望你喜歡。';
    const r = parseRecommendation(raw, { part: 'hand', salon: s });
    assert.equal(r.design.name, '櫻花の約定'); assert.equal(r.design.by, 'char'); assert.equal(r.design.part, 'hand');
    assert.deepEqual([r.design.digits[0].shape, r.design.digits[0].len, r.design.digits[0].mat, r.design.digits[0].base, r.design.digits[0].pattern], ['almond', 3, 'gel', '#f7a8c4', 1]);
    assert.deepEqual([r.design.digits[3].base, r.design.digits[3].pattern, r.design.digits[3].decor, r.design.digits[3].finish], ['#fbf7f0', 7, 2, 4], '無名指是特別款');
    assert.equal(r.reasons.shape, '杏仁形讓手指更修長'); assert.equal(r.line, '（遞出設計圖）「給你。」');
    assert.ok(plansOf(s, r.design).every(p => p.ok));
    const foot = parseRecommendation(JSON.stringify({ ...obj, shape: '方圓', length: '標準' }), { part: 'foot', salon: s });
    assert.equal(foot.design.digits[0].pattern, 7, '腳的特別款是大趾'); assert.equal(foot.design.digits[3].pattern, 1);
    assert.equal(foot.design.part, 'foot');
});

test('請角色挑（AI）：格式不對回傳 null；模型挑了做不到的長度與材料，會被修成做得到的', () => {
    const s = defaultSalon();
    for (const bad of ['', '不是 JSON', '{ 壞掉的', '[1,2]', '{"name":"沒有甲型"}', '{"shape":"杏仁"}']) assert.equal(parseRecommendation(bad, { part: 'hand', salon: s }), null, bad);
    const bitten = salonWith('hand', { bed: 0, free: 0 });
    const wild = parseRecommendation(JSON.stringify({ shape: '尖形', length: '特長', material: '凝膠延長', base: '#8f2f3f', reasons: { shape: '帥' } }), { part: 'hand', salon: bitten });
    assert.ok(plansOf(bitten, wild.design).every(p => p.ok), '修成做得到的');
    assert.ok(wild.design.digits.every(d => d.len < 5));
    assert.ok(wild.design.digits.some(d => d.mat !== 'gel') || wild.design.digits.every(d => d.len <= 2), '凝膠做不到的，換材料或縮短');
    assert.equal(wild.design.name, '角色挑的款式');
});

test('問角色的意見：提示詞帶設計與自然甲的文字；備案有分數與台詞，同樣的輸入結果一樣，做不到的設計分數不高', () => {
    const s = defaultSalon(), d = defaultDesign('hand');
    const p = buildSalonOpinionPrompt({ charName: '小夜', userName: '阿明', design: d, salon: s, occasionId: 'formal', stage: STAGES[1], dates: 3 });
    for (const w of ['小夜', '阿明', '正式場合', '五指是方圓形・短', '自然甲：甲床標準', '約會過 3 次', '<score>']) assert.ok(p.includes(w), w);
    assert.ok(!p.includes('<affection>'));
    const a = fallbackSalonOpinion({ personality: '溫柔', design: d, salon: s, charName: '小夜', stageId: 'friend' });
    assert.deepEqual(a, fallbackSalonOpinion({ personality: '溫柔', design: d, salon: s, charName: '小夜', stageId: 'friend' }));
    assert.ok(a.score >= 2 && a.score <= 5 && a.line.includes('小夜'));
    const bitten = salonWith('hand', { bed: 0, free: 0 });
    const wild = sanitizeDesign({ part: 'hand', id: 'w', digits: Array.from({ length: 5 }, () => ({ shape: 'stiletto', len: 5, mat: 'gel', base: '#f6e08a' })) });
    const low = fallbackSalonOpinion({ personality: '冷靜理性', design: wild, salon: bitten, charName: '小夜', stageId: 'lover' });
    assert.ok(low.score < 4 && low.line.includes('做不到'), low.line);
    const good = { ...d, digits: d.digits.map(x => ({ ...x, base: '#2b2830' })) };
    assert.ok(fallbackSalonOpinion({ personality: '冷靜理性', design: good, salon: s, charName: '小夜', stageId: 'lover', skinHex: SKINS[1] }).score >= 4, '顏色合角色風格、合膚色、做得到');
});

// ───── 延甲的維持時間、補甲、卸甲 ─────
const DAY = 86400000, T0 = Date.UTC(2026, 11, 1, 12);
const longSet = (part = 'hand', mat = 'gel', len = 3) => sanitizeDesign({ part, id: 'x', name: '長', digits: Array.from({ length: 5 }, () => ({ shape: 'almond', len, mat, base: '#8f2f3f', pattern: 1, decor: 2 })) });
const wearing = (salon, design, at = T0) => { salon[design.part] = { designs: [], worn: design, wornAt: at }; return salon; };

test('延甲能維持幾天：貼片約 2 週、凝膠約 3 週半、水晶約 4 週；腳趾甲長得慢，是手的兩倍', () => {
    assert.deepEqual(MATERIALS.map(m => lifeDays(m.id, 'hand')), [14, 25, 28]);
    assert.deepEqual(MATERIALS.map(m => lifeDays(m.id, 'foot')), [28, 50, 56]);
    assert.ok(lifeDays('tip', 'hand') < lifeDays('gel', 'hand') && lifeDays('gel', 'hand') < lifeDays('acrylic', 'hand'));
});

test('做延甲的時間存起來：沒戴東西就是 0，壞值也是 0；整理過再整理一次不變', () => {
    const s = defaultSalon();
    wearing(s, longSet(), T0);
    assert.equal(sanitizeSalon(s).hand.wornAt, T0);
    s.hand.wornAt = 'abc'; assert.equal(sanitizeSalon(s).hand.wornAt, 0);
    s.hand.wornAt = -5; assert.equal(sanitizeSalon(s).hand.wornAt, 0);
    const none = defaultSalon(); none.hand.wornAt = T0;
    assert.equal(sanitizeSalon(none).hand.wornAt, 0, '沒有戴著的設計就沒有時間');
    assert.equal(sanitizeSalon(wearing(defaultSalon(), longSet(), T0)).foot.wornAt, 0);
    const again = sanitizeSalon(wearing(defaultSalon(), longSet(), T0));
    assert.deepEqual(sanitizeSalon(again), again);
});

test('延甲狀態：用真實日期算，3 天內到期是 soon，過了維持時間是 due；沒有延甲、不知道哪天做的就是 null', () => {
    const s = wearing(defaultSalon(), longSet('hand', 'gel'), T0);
    const at = days => extensionStatus(s, 'hand', T0 + days * DAY + 3600000);
    assert.deepEqual([at(0).days, at(0).life, at(0).left, at(0).state], [0, 25, 25, 'ok']);
    assert.equal(at(21).state, 'ok'); assert.equal(at(22).state, 'soon'); assert.equal(at(24).state, 'soon');
    assert.deepEqual([at(25).state, at(25).left], ['due', 0]);
    assert.deepEqual([at(40).state, at(40).left, at(40).days], ['due', -15, 40], '過期只提醒，天數照算');
    assert.equal(extensionStatus(s, 'hand', T0 - DAY).days, 0, '時間倒退不會變負的');
    assert.equal(extensionStatus(s, 'foot', T0), null, '腳沒戴東西');
    assert.equal(extensionStatus(wearing(defaultSalon(), longSet('hand', 'gel', 1), T0), 'hand', T0 + 99 * DAY), null, '自然甲長度沒有延甲，不會過期');
    assert.equal(extensionStatus(wearing(defaultSalon(), longSet(), 0), 'hand', T0), null);
    assert.deepEqual(extensionStatus(s, 'hand', T0).materials, ['凝膠延長']);
});

test('延甲狀態：材料不同用最先到期的；腳的維持時間是兩倍', () => {
    const mixed = longSet('hand', 'acrylic'); mixed.digits[1].mat = 'tip';
    const st = extensionStatus(wearing(defaultSalon(), mixed, T0), 'hand', T0 + 15 * DAY);
    assert.equal(st.life, 14); assert.equal(st.state, 'due'); assert.deepEqual([...st.materials].sort(), ['水晶延長', '貼片']);
    const foot = wearing(defaultSalon(), sanitizeDesign({ part: 'foot', id: 'f', digits: Array.from({ length: 5 }, () => ({ shape: 'squoval', len: 3, mat: 'acrylic' })) }), T0);
    assert.equal(hasExtension(foot, 'foot'), true);
    assert.equal(extensionStatus(foot, 'foot', T0 + 30 * DAY).state, 'ok');
    assert.equal(extensionStatus(foot, 'foot', T0 + 30 * DAY).life, 56);
    assert.equal(hasExtension(defaultSalon(), 'hand'), false);
    assert.equal(hasExtension(wearing(defaultSalon(), defaultDesign('hand')), 'hand'), false);
});

test('改顏色與款式不用再付一次延甲費；甲型、長度、材料有變才算新的延甲；貼飾照算', () => {
    const s = defaultSalon(), owned = longSet('hand', 'gel');
    const full = costOf(s, owned);
    assert.ok(full.ext > 0);
    const recolor = structuredClone(owned); recolor.digits.forEach(d => { d.base = '#cfe3f3'; d.pattern = 3; d.finish = 2; });
    assert.equal(costOf(s, recolor, owned).ext, 0, '只改顏色：延甲已經有了');
    assert.equal(costOf(s, recolor, owned).decor, full.decor, '貼飾還是照算');
    const noDecor = structuredClone(recolor); noDecor.digits.forEach(d => { d.decor = 0; });
    assert.equal(costOf(s, noDecor, owned).total, 0);
    const oneChanged = structuredClone(recolor); oneChanged.digits[2].shape = 'ballerina';
    assert.equal(costOf(s, oneChanged, owned).ext, extPrice('gel', plansOf(s, oneChanged)[2].ext) * 2, '只有改了甲型的那一根要重做');
    const otherMat = structuredClone(recolor); otherMat.digits[0].mat = 'acrylic';
    assert.ok(costOf(s, otherMat, owned).ext > 0 && costOf(s, otherMat, owned).ext < full.ext, '換材料的那一根要重做');
    const longer = structuredClone(recolor); longer.digits[4].len = 4;
    assert.ok(costOf(s, longer, owned).ext > 0, '更長要重做');
    assert.deepEqual(keptDigits(s, recolor, owned), [true, true, true, true, true]);
    assert.deepEqual(keptDigits(s, recolor, null), [false, false, false, false, false]);
    assert.deepEqual(keptDigits(s, recolor, longSet('foot')), [false, false, false, false, false], '腳的延甲不能抵手的');
    assert.equal(sameExtension(owned.digits[0], recolor.digits[0]), true);
    assert.equal(sameExtension(null, owned.digits[0]), false);
});

test('卸甲：長度回到自然甲能做到的最長，甲型、顏色、款式都留著；本來就沒延甲的不動；再卸一次不變', () => {
    const s = defaultSalon(), d = longSet('hand', 'gel');
    d.digits[2].len = 1; // 這一根本來就是自然甲長度
    d.digits[1].mat = 'acrylic';
    const r = removeExtension(s, d);
    assert.ok(plansOf(s, r).every(p => !p.need && p.ok));
    assert.equal(r.digits[0].len, 1, '預設自然甲的游離緣 1.5 mm：最長能做「短」');
    assert.equal(r.digits[2].len, 1);
    for (let i = 0; i < 5; i++) { assert.equal(r.digits[i].shape, 'almond'); assert.equal(r.digits[i].base, '#8f2f3f'); assert.equal(r.digits[i].decor, 2); assert.equal(r.digits[i].pattern, 1); }
    assert.deepEqual(removeExtension(s, r), r);
    assert.equal(r.name, d.name); assert.equal(r.part, 'hand');
    const grown = salonWith('hand', { free: 3 }); // 自己養長了：游離緣 6 mm
    const g = removeExtension(grown, longSet('hand', 'gel', 5));
    assert.ok(plansOf(grown, g).every(p => !p.need));
    assert.equal(LENGTHS.hand[g.digits[0].len].free, 4, '游離緣 6 mm 的人，卸甲後最長是「中」（4 mm），不會超過自己的指甲');
    const foot = removeExtension(defaultSalon(), sanitizeDesign({ part: 'foot', id: 'f', digits: Array.from({ length: 5 }, () => ({ shape: 'squoval', len: 4, mat: 'gel' })) }));
    assert.ok(plansOf(defaultSalon(), foot).every(p => !p.need));
});

test('性別：預設還沒選（先用女性畫、描述裡也不提）；選了存起來，壞值回到沒選；手腳共用；影響指甲尺寸、描述與提示詞', () => {
    const s = defaultSalon();
    assert.equal(s.sex, '');
    assert.equal(sanitizeSalon({ ...s, sex: 'm' }).sex, 'm'); assert.equal(sanitizeSalon({ ...s, sex: 'f' }).sex, 'f');
    for (const bad of ['x', 1, null, 'M', {}]) assert.equal(sanitizeSalon({ ...s, sex: bad }).sex, '', String(bad));
    assert.equal(sanitizeSalon(null, { designs: [], current: '' }).sex, '');
    const m = sanitizeSalon({ ...s, sex: 'm' });
    assert.deepEqual(sanitizeSalon(m), m);
    // 尺寸：男性的甲寬、甲床比較大；沒選就是女性
    assert.ok(baseOf(m, 'hand', 2).w > baseOf(s, 'hand', 2).w);
    assert.equal(baseOf(m, 'foot', 0).finger.width, bodyOf('foot', 'egypt', 'm')[0].width);
    assert.deepEqual(baseOf(s, 'hand', 2), baseOf(sanitizeSalon({ ...s, sex: 'f' }), 'hand', 2));
    // 描述與提示詞
    const d = defaultDesign('hand');
    assert.ok(describeDesign(d, s).startsWith('手（標準手，左右同款）：'), '沒選性別就不提');
    assert.ok(describeDesign(d, m).startsWith('手（男性標準手，左右同款）：'));
    assert.ok(describeDesign(defaultDesign('foot'), sanitizeSalon({ ...s, sex: 'f' })).startsWith('腳（女性埃及型腳，左右同款）：'));
    assert.ok(naturalText(m, 'hand').startsWith('男性標準手；自然甲：'));
    assert.ok(naturalText(s, 'hand').startsWith('標準手；自然甲：'));
    // 男性的甲床比較長，同一種延甲能延長的上限比較高；要延幾毫米只看自然游離緣，所以一樣
    const long = sanitizeDesign({ part: 'hand', id: 'x', digits: Array.from({ length: 5 }, () => ({ shape: 'square', len: 3, mat: 'gel' })) });
    assert.equal(plansOf(m, long)[2].ext, plansOf(s, long)[2].ext);
    assert.ok(plansOf(m, long)[2].maxExt >= plansOf(s, long)[2].maxExt);
});

// ───── 左右手（腳）─────
test('左右：預設同款（沒有 left）；左邊的狀態就是右邊的；分開之後左邊另外存一份，壞資料整理好', () => {
    const s = defaultSalon();
    assert.equal(s.hand.left, null); assert.equal(isSplit(s, 'hand'), false);
    assert.equal(sideState(s, 'hand', 'left'), s.hand, '同款時左邊就是右邊');
    assert.equal(sideState(s, 'hand', 'right'), s.hand);
    assert.equal(sideKey('left'), 'left'); assert.equal(sideKey('x'), 'right'); assert.equal(sideName('hand', 'left'), '左手'); assert.equal(sideName('foot', 'right'), '右腳');
    const d = longSet('hand', 'gel');
    wearing(s, d, T0);
    splitSides(s, 'hand');
    assert.equal(isSplit(s, 'hand'), true);
    assert.deepEqual(s.hand.left, { worn: d, wornAt: T0, natural: s.natural.hand }, '分開時左邊先複製右邊戴的與自然甲');
    assert.notEqual(s.hand.left.worn, s.hand.worn, '是複製，不是同一份');
    assert.equal(isSplit(s, 'foot'), false, '手和腳各自決定要不要分開');
    sideState(s, 'hand', 'left').worn = null;
    const back = sanitizeSalon(s);
    assert.equal(back.hand.left.worn, null); assert.equal(back.hand.left.wornAt, 0); assert.ok(back.hand.worn, '右邊還在');
    assert.deepEqual(sanitizeSalon(back), back);
    assert.equal(sanitizeSalon({ ...s, hand: { ...s.hand, left: 'x' } }).hand.left, null, '壞資料就當成同款');
    assert.equal(sanitizeSalon({ ...s, hand: { ...s.hand, left: { worn: { ...d, part: 'foot' }, wornAt: 5 } } }).hand.left.worn, null, '左手戴的不能是腳的設計');
    const bad = sanitizeSalon({ ...defaultSalon(), foot: { designs: [], worn: null, wornAt: 0, left: { worn: null, wornAt: 'abc' } } });
    assert.deepEqual(bad.foot.left, { worn: null, wornAt: 0, natural: Array.from({ length: 5 }, () => defaultNatural('foot')) });
});

test('左右：合併時以指定的那一邊為準，另一邊丟掉；沒分開就什麼都不做', () => {
    const s = defaultSalon(), a = longSet('hand', 'gel'), b = longSet('hand', 'acrylic');
    wearing(s, a, T0); splitSides(s, 'hand');
    sideState(s, 'hand', 'left').worn = b; sideState(s, 'hand', 'left').wornAt = T0 + DAY;
    const keepRight = structuredClone(s); mergeSides(keepRight, 'hand', 'right');
    assert.equal(keepRight.hand.left, null); assert.equal(keepRight.hand.worn.digits[0].mat, 'gel'); assert.equal(keepRight.hand.wornAt, T0);
    mergeSides(s, 'hand', 'left');
    assert.equal(s.hand.left, null); assert.equal(s.hand.worn.digits[0].mat, 'acrylic'); assert.equal(s.hand.wornAt, T0 + DAY);
    const same = defaultSalon(); mergeSides(same, 'hand', 'left'); splitSides(same, 'foot');
    assert.deepEqual(same.hand, defaultSalon().hand); assert.deepEqual(same.foot.left, { worn: null, wornAt: 0, natural: defaultSalon().natural.foot });
});

test('左右：結帳只算做的那幾隻——同款算兩隻、分開只算一隻；延甲計時各隻各算', () => {
    const s = defaultSalon(), d = longSet('hand', 'gel');
    const both = costOf(s, d), one = costOf(s, d, null, 1);
    assert.ok(one.ext > 0 && both.ext === one.ext * 2 && both.decor === one.decor * 2 && both.total === one.total * 2);
    assert.deepEqual(costOf(s, d, null, 2), both);
    // 延甲計時：右邊 30 天前做的、左邊昨天做的
    wearing(s, d, T0 - 30 * DAY); splitSides(s, 'hand');
    sideState(s, 'hand', 'left').wornAt = T0 - DAY;
    assert.equal(extensionStatus(s, 'hand', T0, 'right').state, 'due');
    assert.equal(extensionStatus(s, 'hand', T0, 'left').state, 'ok');
    assert.equal(extensionStatus(s, 'hand', T0).state, 'due', '沒指定就是右邊');
    assert.equal(hasExtension(s, 'hand', 'left'), true);
    sideState(s, 'hand', 'left').worn = defaultDesign('hand');
    assert.equal(hasExtension(s, 'hand', 'left'), false); assert.equal(hasExtension(s, 'hand', 'right'), true);
    assert.equal(extensionStatus(s, 'hand', T0, 'left'), null, '左手沒有延甲');
    const synced = wearing(defaultSalon(), d, T0 - 30 * DAY);
    assert.equal(extensionStatus(synced, 'hand', T0, 'left').state, 'due', '同款時左邊跟右邊一樣');
});

test('左右：給角色與聊天室的描述——同款一句話「左右同款」；分開就寫右手、左手各是什麼，沒戴的說沒有', () => {
    const s = defaultSalon(), a = defaultDesign('hand'); a.digits.forEach(x => { x.base = '#8f2f3f'; });
    wearing(s, a, 0);
    assert.ok(wornNailsText(s).startsWith('手（標準手，左右同款）：') && !wornNailsText(s).includes('右手'));
    splitSides(s, 'hand');
    sideState(s, 'hand', 'left').worn = null;
    let t = wornNailsText(s);
    assert.ok(t.startsWith('右手（標準手）：') && t.includes('酒紅') && t.includes('左手沒有特別的美甲') && !t.includes('左右同款'), t);
    const b = defaultDesign('hand'); b.digits.forEach(x => { x.base = '#4a5a9a'; });
    sideState(s, 'hand', 'left').worn = b;
    t = wornNailsText(s);
    assert.ok(t.includes('右手（標準手）：') && t.includes('左手（標準手）：') && t.includes('星空藍'), t);
    assert.ok(describeDesign(a, s, '右手').startsWith('右手（標準手）：'));
    assert.equal(wornNailsText(Object.assign(defaultSalon(), { hand: { designs: [], worn: null, wornAt: 0, left: { worn: null, wornAt: 0 } } })), '', '分開了但兩邊都沒戴就沒東西');
    assert.ok(nailsPromptFor(s).includes('左手（標準手）'));
    assert.equal(nailColorOf(s), '#8f2f3f', '小人手上的顏色看右手');
});

// ───── 自然甲也分左右 ─────
test('自然甲分左右：同款時共用；分開時左邊另外存（先複製右邊），改一邊不影響另一邊；forSide 回傳那一邊的資料', () => {
    const s = defaultSalon();
    assert.equal(forSide(s, 'hand', 'left'), s, '同款時就是自己');
    splitSides(s, 'hand');
    assert.deepEqual(s.hand.left.natural, s.natural.hand);
    assert.notEqual(s.hand.left.natural, s.natural.hand, '是複製，不是同一份');
    assert.equal(s.foot.left, null, '腳沒分開，自然甲照樣共用');
    const L = forSide(s, 'hand', 'left'), R = forSide(s, 'hand', 'right');
    assert.equal(R, s); assert.equal(L.natural.hand, s.hand.left.natural, '回傳的是原本那份陣列（改了就改到存檔的資料）');
    assert.equal(L.sex, s.sex); assert.equal(L.types, s.types); assert.equal(L.hand, s.hand); assert.equal(L.natural.foot, s.natural.foot);
    // 左手的中指：咬過的短甲、高弧
    L.natural.hand[2] = { bed: 0, free: 0, curve: 2 };
    assert.deepEqual(s.natural.hand[2], defaultNatural('hand'), '右手不變');
    assert.ok(baseOf(L, 'hand', 2).bedL < baseOf(R, 'hand', 2).bedL && baseOf(L, 'hand', 2).free === 0 && baseOf(L, 'hand', 2).curve > baseOf(R, 'hand', 2).curve);
    // 同一組設計，兩邊做不做得到不一樣：左手中指甲床太短，凝膠延長 7 mm 做不到
    const d = longSet('hand', 'gel');
    assert.equal(plansOf(R, d)[2].ok, true);
    assert.equal(plansOf(L, d)[2].ok, false);
    assert.equal(plansOf(L, d)[1].ok, true, '左手其他指頭沒事');
    assert.ok(fitDesign(L, d).digits[2].len < 3 || fitDesign(L, d).digits[2].mat !== 'gel', '修正時也看這一隻的自然甲');
});

test('自然甲分左右：延甲狀態、描述、提示詞都用那一隻自己的自然甲；合併時自然甲也以留下的那一邊為準', () => {
    const s = defaultSalon(), d = longSet('hand', 'gel', 2); // 中（4 mm）
    wearing(s, d, T0); splitSides(s, 'hand');
    s.hand.left.worn = structuredClone(d); s.hand.left.wornAt = T0;
    s.hand.left.natural = s.hand.left.natural.map(() => ({ bed: 1, free: 3, curve: 1 })); // 左手自己養長了（游離緣 6 mm）
    assert.equal(hasExtension(s, 'hand', 'right'), true, '右手的自然甲短，要延甲');
    assert.equal(hasExtension(s, 'hand', 'left'), false, '左手自己養長了，同樣的長度不用延甲');
    assert.equal(extensionStatus(s, 'hand', T0 + DAY, 'right').state, 'ok');
    assert.equal(extensionStatus(s, 'hand', T0 + DAY, 'left'), null);
    const t = wornNailsText(s);
    assert.ok(/右手（標準手）：[^；]*用凝膠延長接長/.test(t) && /左手（標準手）：[^；]*自己的指甲/.test(t), t);
    assert.ok(naturalText(forSide(s, 'hand', 'left'), 'hand').includes('游離緣養長了'));
    assert.ok(naturalText(s, 'hand').includes('游離緣短'));
    const keepL = structuredClone(s); mergeSides(keepL, 'hand', 'left');
    assert.equal(keepL.hand.left, null); assert.ok(keepL.natural.hand.every(n => n.free === 3), '留左邊：自然甲也變成左邊的');
    const keepR = structuredClone(s); mergeSides(keepR, 'hand', 'right');
    assert.equal(keepR.hand.left, null); assert.ok(keepR.natural.hand.every(n => n.free === 1), '留右邊：自然甲不變');
});

test('自然甲分左右：存檔整理——左邊的自然甲沒存就先跟右邊一樣，壞值回預設，整理過再整理一次不變', () => {
    const s = defaultSalon(); s.natural.hand = s.natural.hand.map(() => ({ bed: 2, free: 2, curve: 0 }));
    const raw = { ...s, hand: { designs: [], worn: null, wornAt: 0, left: { worn: null, wornAt: 0 } } };
    const a = sanitizeSalon(raw);
    assert.deepEqual(a.hand.left.natural, a.natural.hand, '舊資料（沒有存左邊的自然甲）先跟右邊一樣');
    const b = sanitizeSalon({ ...raw, hand: { ...raw.hand, left: { worn: null, wornAt: 0, natural: [{ bed: 0 }, null, { bed: 99, free: 'x' }] } } });
    assert.equal(b.hand.left.natural.length, 5);
    assert.equal(b.hand.left.natural[0].bed, 0);
    assert.deepEqual(b.hand.left.natural[1], a.natural.hand[1], '沒寫的那根跟右邊一樣');
    assert.equal(b.hand.left.natural[2].bed, 1, '壞值用預設');
    assert.deepEqual(sanitizeSalon(b), b);
});

// ───── 戴上（結帳流程）與 review 修正 ─────
import { wearDesign, addToLibrary } from '../../js/apps/dating/nail-salon.js';
const mkIo = ({ confirm = true, charge = true, saveFail = false } = {}) => {
    const log = [];
    return { log, confirm: async () => { log.push('confirm'); return confirm; }, charge: async () => { log.push('charge'); return charge; }, save: async () => { log.push('save'); if (saveFail) throw new Error('quota'); } };
};
const wearIt = (s, d, io, o = {}) => wearDesign(s, 'hand', o.side || 'right', d, { inSalon: o.inSalon ?? true, io, now: T0 });

test('戴上：確認 → 存檔 → 才扣款；成功後戴著、計時、進收藏', async () => {
    const s = defaultSalon(), io = mkIo(), d = longSet();
    const r = await wearIt(s, d, io);
    assert.equal(r.kind, 'done'); assert.deepEqual(io.log, ['confirm', 'save', 'charge'], '先存檔，最後一步才扣款');
    assert.ok(r.cost.total > 0 && r.cost.ext > 0);
    assert.equal(s.hand.worn.name, '長'); assert.equal(s.hand.wornAt, T0); assert.equal(s.hand.designs.length, 1);
});

test('戴上：存檔失敗不會扣款，而且什麼都還原（戴著、時間、收藏、設計 id）', async () => {
    const s = defaultSalon(), io = mkIo({ saveFail: true }), d = { ...longSet(), id: '' };
    const r = await wearIt(s, d, io);
    assert.equal(r.kind, 'error'); assert.ok(!io.log.includes('charge'), '沒有扣款');
    assert.equal(s.hand.worn, null); assert.equal(s.hand.wornAt, 0); assert.equal(s.hand.designs.length, 0); assert.equal(d.id, '');
});

test('戴上：扣款失敗（餘額不足等）或取消確認：還原並重新存檔／什麼都不做', async () => {
    const old = longSet('hand', 'gel', 2), s = wearing(defaultSalon(), old, T0 - 5 * DAY), io = mkIo({ charge: false }), d = { ...longSet('hand', 'gel', 3), id: 'n' };
    const r = await wearIt(s, d, io);
    assert.equal(r.kind, 'cancel'); assert.deepEqual(io.log, ['confirm', 'save', 'charge', 'save'], '還原後重新存一次');
    assert.equal(s.hand.worn, old); assert.equal(s.hand.wornAt, T0 - 5 * DAY); assert.equal(s.hand.designs.length, 0); assert.equal(d.id, 'n');
    const io2 = mkIo({ confirm: false }), r2 = await wearIt(s, d, io2);
    assert.equal(r2.kind, 'cancel'); assert.deepEqual(io2.log, ['confirm'], '取消就沒存也沒扣');
    assert.equal(s.hand.worn, old);
});

test('戴上：在家（不是美甲店）不能延甲，也不能把戴著的延甲悄悄換掉；沒有延甲時照常戴、不收費', async () => {
    const io = mkIo(), ext = longSet('hand', 'gel', 3), s = wearing(defaultSalon(), ext, T0);
    assert.equal(hasExtension(s, 'hand'), true);
    const short = { ...sanitizeDesign({ part: 'hand', name: '短', digits: Array.from({ length: 5 }, () => ({ len: 0 })) }), id: 's' };
    const r = await wearIt(s, short, io, { inSalon: false });
    assert.equal(r.kind, 'info'); assert.ok(/卸甲/.test(r.text)); assert.deepEqual(io.log, []); assert.equal(s.hand.worn, ext, '延甲還在');
    assert.equal((await wearIt(defaultSalon(), ext, io, { inSalon: false })).kind, 'info', '在家不能新做延甲');
    const s2 = defaultSalon(), r2 = await wearIt(s2, short, io, { inSalon: false });
    assert.equal(r2.kind, 'done'); assert.equal(r2.cost.total, 0); assert.deepEqual(io.log, ['save'], '沒有確認也沒有扣款');
    assert.equal(s2.hand.wornAt, 0);
});

test('戴上：只改名字不是新做一次美甲，不收費、不重算延甲時間；名字也一樣就說已經戴著', async () => {
    const d = longSet('hand', 'gel', 3), s = wearing(defaultSalon(), d, T0 - 10 * DAY), io = mkIo();
    assert.equal((await wearIt(s, structuredClone(d), io)).kind, 'info');
    const r = await wearIt(s, { ...structuredClone(d), name: '新名字' }, io);
    assert.equal(r.kind, 'done'); assert.equal(r.renamed, true); assert.equal(r.cost.total, 0);
    assert.deepEqual(io.log, ['save']); assert.equal(s.hand.worn.name, '新名字'); assert.equal(s.hand.wornAt, T0 - 10 * DAY, '延甲時間不重算');
});

test('戴上：做不到的、收藏滿了：直接擋下，不問、不存、不扣', async () => {
    const io = mkIo(), s = defaultSalon();
    s.natural.hand = s.natural.hand.map(n => ({ ...n, bed: 0 })); // 甲床很短，凝膠延不長
    const r = await wearIt(s, longSet('hand', 'gel', 5), io);
    assert.equal(r.kind, 'error'); assert.deepEqual(io.log, []);
    const full = defaultSalon(); full.hand.designs = Array.from({ length: MAX_DESIGNS }, (_, i) => ({ ...longSet(), id: 'd' + i }));
    const r2 = await wearIt(full, { ...longSet(), id: 'new' }, io);
    assert.equal(r2.kind, 'error'); assert.ok(/收藏滿了/.test(r2.text)); assert.deepEqual(io.log, []);
    assert.equal(addToLibrary(full, 'hand', { ...longSet(), id: 'new' }), null);
    assert.equal(addToLibrary(full, 'hand', { ...longSet(), id: 'd3', name: '改過' }).name, '改過', '收藏滿了也可以覆蓋已有的');
});

test('戴上：左右分開時指定哪一隻就寫哪一隻（只算一隻的錢）；結帳中切換畫面也不會寫錯地方', async () => {
    const same = defaultSalon(), both = await wearIt(same, longSet(), mkIo());
    const s = defaultSalon(); splitSides(s, 'hand');
    const one = await wearIt(s, longSet(), mkIo(), { side: 'left' });
    assert.equal(one.kind, 'done'); assert.equal(one.cost.total * 2, both.cost.total, '左右同款算兩隻，分開只算一隻');
    assert.equal(s.hand.left.worn.name, '長'); assert.equal(s.hand.worn, null, '右手沒動'); assert.equal(s.hand.left.wornAt, T0); assert.equal(s.hand.wornAt, 0);
});

test('小人手上的指甲顏色：右手沒戴、只有左手戴時看左手；兩隻都沒戴是空字串', () => {
    const s = defaultSalon(); assert.equal(nailColorOf(s), '');
    splitSides(s, 'hand'); s.hand.left.worn = longSet(); assert.equal(nailColorOf(s), '#8f2f3f');
    s.hand.worn = { ...longSet(), digits: longSet().digits.map(x => ({ ...x, base: '#112233' })) }; assert.equal(nailColorOf(s), '#112233', '右手有戴就看右手');
});

test('forSide 是唯讀的檢視：就地改（splice）會存進去，整個換掉會丟錯而不是悄悄寫到拷貝', () => {
    const s = defaultSalon(); splitSides(s, 'hand');
    const L = forSide(s, 'hand', 'left');
    assert.throws(() => { L.natural.hand = []; }, /唯讀/);
    assert.throws(() => { L.natural.foot = []; }, /唯讀/);
    L.natural.hand.splice(0, 5, ...L.natural.hand.map(() => ({ bed: 0, free: 0, curve: 0 })));
    assert.ok(s.hand.left.natural.every(n => n.bed === 0), '就地改到存檔的資料');
    assert.deepEqual(Object.keys(L.natural), Object.keys(s.natural));
    assert.deepEqual(structuredClone(L).natural.hand, s.hand.left.natural, '複製、轉 JSON 都讀得到');
});
