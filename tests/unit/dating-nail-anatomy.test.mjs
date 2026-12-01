import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    PARTS, DIGIT_NAMES, PAIR, bodyOf, BODY_TYPES, nailBase, sanitizeNatural, defaultNatural, NATURAL_PRESETS, LENGTHS, MATERIALS, maxExtension, bestMaterial, extPrice, DECOR_PRICE,
    SHAPES, shapeOf, shapeId, nailGeometry, nailOutline, stressZone, planDigit, lengthOptions, designCost, SEXES, sexKey
} from '../../js/apps/dating/nail-anatomy.js';
import { DECORS } from '../../js/apps/dating/nails.js';

const base = (part = 'hand', i = 2, nat = {}, type) => nailBase(part, type || BODY_TYPES[part][0].id, i, nat);
const geo = (shape, o = {}) => nailGeometry({ w: 10, bedL: 10.5, free: 4, shape, ...o });
const widthAt = (g, f) => 2 * g.halfWidth(g.L * f);

test('手的比例：量測過的拇指、食指、中指，甲長甲寬落在實測範圍，甲寬約佔指寬三分之二', () => {
    const hand = bodyOf('hand', 'std');
    assert.equal(hand.length, 5);
    // 2017 年 20 位女性：拇指 13.5×12.1、食指 11.8×9.1、中指 12.6×10.0（長×寬 mm）
    assert.deepEqual([hand[0].nailL, hand[0].nailW], [13.5, 12.1]);
    assert.deepEqual([hand[1].nailL, hand[1].nailW], [11.8, 9.1]);
    assert.deepEqual([hand[2].nailL, hand[2].nailW], [12.6, 10]);
    for (const f of hand.slice(0, 3)) { const r = f.nailW / f.width; assert.ok(r > 0.62 && r < 0.75, `甲寬／指寬 ${r}`); }
    // 指長：中指最長、無名指略短於中指但比食指長一點點、小指最短（不算拇指）
    const L = hand.map(f => f.len);
    assert.ok(L[2] > L[3] && L[2] > L[1] && L[3] >= L[1] - 1 && L[4] < L[1] && L[0] < L[1]);
    // 拇指最寬、指甲也最寬；越往小指越窄
    assert.ok(hand[0].width > hand[1].width && hand[1].width >= hand[3].width && hand[3].width > hand[4].width);
    assert.ok(hand[0].nailW > hand[2].nailW && hand[2].nailW > hand[4].nailW);
});

test('腳的比例：二到小趾的趾甲比對應的手指甲小，大趾甲和拇指甲差不多大（現實如此），腳的甲面預設比較平', () => {
    const hand = bodyOf('hand', 'std'), foot = bodyOf('foot', 'egypt');
    for (let i = 1; i < 5; i++) assert.ok(foot[i].nailW < hand[i].nailW && foot[i].nailL < hand[i].nailL, DIGIT_NAMES.foot[i]);
    assert.ok(foot[0].nailW > hand[0].nailW * 0.9 && foot[0].nailW < hand[0].nailW * 1.4, '大趾甲和拇指甲差不多大');
    assert.ok(foot[0].nailW > foot[1].nailW * 1.4, '大趾甲明顯比二趾甲大');
    assert.ok(foot[0].width > foot[1].width && foot[1].width > foot[4].width);
    assert.ok(base('foot', 0).curve < base('hand', 0).curve, '腳趾甲比較平');
});

test('手型與足型：修長的手指比較長、比較細；希臘型二趾最長、埃及型大趾最長', () => {
    const std = bodyOf('hand', 'std'), slim = bodyOf('hand', 'slim'), round = bodyOf('hand', 'round');
    for (let i = 0; i < 5; i++) { assert.ok(slim[i].len > std[i].len && slim[i].width < std[i].width, 'slim ' + i); assert.ok(round[i].len < std[i].len && round[i].width > std[i].width, 'round ' + i); }
    const argmax = a => a.indexOf(Math.max(...a));
    assert.equal(argmax(bodyOf('foot', 'egypt').map(t => t.len)), 0);
    assert.equal(argmax(bodyOf('foot', 'greek').map(t => t.len)), 1);
    assert.deepEqual(bodyOf('hand', 'nope'), std, '不認得的手型用標準');
    assert.deepEqual(PARTS, ['hand', 'foot']);
    assert.equal(PAIR, 2);
});

test('自然甲：甲床偏短／偏長改變甲床長度，游離緣與 C 弧各自獨立，壞資料回預設', () => {
    const a = base('hand', 2, { bed: 0 }), b = base('hand', 2, { bed: 1 }), c = base('hand', 2, { bed: 2 });
    assert.ok(a.bedL < b.bedL && b.bedL < c.bedL);
    assert.equal(b.free, 1.5);
    assert.equal(base('hand', 2, { free: 0 }).free, 0);
    assert.equal(base('hand', 2, { free: 3 }).free, 6);
    assert.equal(b.plateL, Math.round((b.bedL + b.free) * 10) / 10);
    // 一般自然甲的總長要和實測的指甲長差不多（中指 12.6 mm）
    assert.ok(Math.abs(b.plateL - 12.6) < 1.2, `中指自然甲 ${b.plateL}`);
    assert.deepEqual(sanitizeNatural({ bed: 99, free: 'x', curve: -1 }, 'hand'), defaultNatural('hand'));
    assert.deepEqual(sanitizeNatural(null, 'foot'), defaultNatural('foot'));
    for (const p of NATURAL_PRESETS) for (const part of PARTS) assert.deepEqual(p.pick(part), sanitizeNatural(p.pick(part), part), p.id);
});

test('甲型：名稱、別名、英文都認得，「方圓形」不會被當成圓形、「橢圓形」不會被當成圓形', () => {
    for (const s of SHAPES) { assert.equal(shapeId(s.id), s.id); assert.equal(shapeId(s.name), s.id, s.name); }
    assert.equal(shapeId('杏仁'), 'almond');
    assert.equal(shapeId('Coffin'), 'ballerina');
    assert.equal(shapeId('棺形'), 'ballerina');
    assert.equal(shapeId('梯形方'), 'tsquare');
    assert.equal(shapeId('Stiletto'), 'stiletto');
    assert.equal(shapeId('方圓'), 'squoval');
    assert.equal(shapeId('完全不是'), 'almond');
    assert.equal(shapeId('完全不是', 'round'), 'round');
    assert.equal(shapeOf('nope').id, 'almond');
    // 至少要有業界常見的幾種
    for (const id of ['round', 'squoval', 'square', 'oval', 'almond', 'ballerina', 'stiletto']) assert.ok(SHAPES.some(s => s.id === id), id);
    assert.equal(new Set(SHAPES.map(s => s.id)).size, SHAPES.length);
});

test('甲型外形：每種形狀都不超出甲寬、左右對稱（唇膏形除外）、長度剛好是甲板長；不會出現 NaN', () => {
    for (const s of SHAPES) for (const free of [0, 1.5, 4, 9, 16]) {
        const g = geo(s.id, { free });
        const pts = nailOutline(g);
        assert.equal(g.L, 10.5 + free);
        for (const [x, y] of pts) {
            assert.ok(Number.isFinite(x) && Number.isFinite(y), `${s.id} ${free}`);
            assert.ok(Math.abs(x) <= 5 + 1e-9, `${s.id} 寬度超出`);
            assert.ok(y >= -1e-9 && y <= g.L + 1e-9, `${s.id} 長度超出`);
        }
        const top = Math.max(...pts.map(p => p[1]));
        if (s.id !== 'lipstick') assert.ok(Math.abs(top - g.L) < 1e-6, `${s.id} 最高點就是甲板長`);
        if (s.id !== 'lipstick') for (const f of [0.1, 0.5, 0.8, 0.95]) assert.equal(g.halfWidth(g.L * f), g.halfWidth(g.L * f), 'halfWidth 要穩定');
    }
});

test('甲型外形：指尖整體寬度 方形＝方圓形 > 梯形方 > 芭蕾形 > 杏仁形 > 尖形；平頭只有方形系與芭蕾形有', () => {
    const tip = id => geo(id, { free: 11 }).tipWidth(), flat = id => geo(id, { free: 11 }).flatWidth();
    assert.equal(tip('square'), 10);
    assert.equal(tip('squoval'), 10, '方圓形只是把方形的直角磨圓，指尖一樣寬');
    assert.ok(tip('squoval') > tip('tsquare') && tip('tsquare') > tip('ballerina') && tip('ballerina') > tip('almond') && tip('almond') > tip('stiletto'));
    assert.ok(tip('tsquare') > 6.5 && tip('tsquare') < 8, '梯形方約收到七成寬');
    assert.ok(flat('square') > flat('squoval'), '方形的平頭比方圓形長（圓角比較小）');
    assert.equal(flat('round'), 0, '圓形沒有平頭');
    assert.equal(flat('oval'), 0);
    assert.ok(flat('almond') === 0 && flat('stiletto') === 0, '杏仁形、尖形的尖端是圓點或尖點');
    assert.ok(flat('ballerina') > 1.5, '芭蕾形的尖端是平的，有一段寬度');
    // 近指尖（距指尖 1.5 mm 處）的寬度：越尖的越窄
    const near = id => { const g = geo(id, { free: 11 }); return 2 * g.halfWidth(g.L - 1.5); };
    assert.ok(near('square') > near('ballerina') && near('ballerina') > near('almond') && near('almond') > near('stiletto'));
});

test('甲型外形：甲板側邊平行、甲根是圓弧；杏仁形從游離緣開始內收，圓形與方形在甲板中段一樣寬', () => {
    for (const id of ['round', 'square', 'almond', 'stiletto']) {
        const g = geo(id, { free: 8 });
        assert.equal(g.halfWidth(0), 0, '甲根最底下是一個點');
        assert.ok(g.halfWidth(0.3) < g.halfWidth(2), '甲根是圓弧：往上越來越寬');
        assert.ok(Math.abs(2 * g.halfWidth(5) - 10) < 1e-6, id + ' 甲板中段是整個甲寬');
    }
    const almond = geo('almond', { free: 8 });
    assert.ok(almond.halfWidth(10.5) < 5, '杏仁形在甲床盡頭之後已經在內收');
    assert.ok(almond.halfWidth(14) < almond.halfWidth(11));
    // 越長越修長：同一個甲型，游離緣越長，距指尖同樣 3 mm 的地方越窄（收得越緩、越尖）
    const w3 = free => { const g = geo('almond', { free }); return 2 * g.halfWidth(g.L - 3); };
    assert.ok(w3(10) < w3(6));
});

test('甲型外形：游離緣不夠長時，要內收的形狀會比較圓（看起來做不出來），夠長才收得滿', () => {
    const w = (id, free) => widthAt(geo(id, { free }), 0.93);
    assert.ok(w('stiletto', 2) > w('stiletto', 10), '尖形太短就不尖');
    assert.ok(w('ballerina', 1) > w('ballerina', 9));
    assert.ok(Math.abs(w('round', 1) - w('round', 1)) < 1e-9);
});

test('唇膏形：尖端是斜的，一邊比另一邊高；其他甲型左右對稱', () => {
    const pts = nailOutline(geo('lipstick', { free: 8 }));
    const left = Math.max(...pts.filter(p => p[0] < -2).map(p => p[1])), right = Math.max(...pts.filter(p => p[0] > 2).map(p => p[1]));
    assert.ok(left - right > 1.5, `左邊 ${left} 右邊 ${right}`);
    const sym = nailOutline(geo('almond', { free: 8 }));
    const l = Math.max(...sym.filter(p => p[0] < -1).map(p => p[1])), r = Math.max(...sym.filter(p => p[0] > 1).map(p => p[1]));
    assert.ok(Math.abs(l - r) < 1e-9);
});

test('壓力點在甲根到指尖的 1/2～2/3，延甲最厚的地方放那裡', () => {
    assert.deepEqual(stressZone(20), [10, 13.4]);
    const [lo, hi] = stressZone(18.2);
    assert.ok(lo > 9 && lo < 9.2 && hi < 12.3);
});

test('延甲材料：甲床越長越能延長；甲床太短，凝膠與水晶都沒有足夠的接合面，只剩貼片', () => {
    const [shortBed, normal, longBed] = [0, 1, 2].map(bed => base('hand', 2, { bed }).bedL);
    assert.ok(shortBed < 9.5 && normal < 11.5 && longBed > 11.5);
    for (const m of MATERIALS) assert.ok(maxExtension(m.id, 'hand', longBed) >= maxExtension(m.id, 'hand', normal), m.id);
    assert.equal(maxExtension('gel', 'hand', 5), 0, '甲床 5 mm 做不了凝膠延長');
    assert.equal(maxExtension('acrylic', 'hand', 4.5), 0);
    assert.ok(maxExtension('tip', 'hand', 4.5) > 0, '貼片整片貼，甲床短也行');
    assert.equal(maxExtension('tip', 'hand', 3), 0, '短到貼片也貼不住');
    // 凝膠延長最多約 1 公分（日系資料：凝膠不適合延長超過 1 cm），水晶最長
    assert.ok(maxExtension('gel', 'hand', 30) <= 10);
    assert.ok(maxExtension('acrylic', 'hand', 30) > maxExtension('gel', 'hand', 30));
    // 腳趾甲更保守
    for (const m of MATERIALS) assert.ok(maxExtension(m.id, 'foot', 12) < maxExtension(m.id, 'hand', 12), m.id);
});

test('建議材料：短的用凝膠、很長用水晶、甲床短用貼片', () => {
    assert.equal(bestMaterial('hand', 10.5, 3), 'gel');
    assert.equal(bestMaterial('hand', 11.5, 12), 'acrylic');
    assert.equal(bestMaterial('hand', 5, 3), 'tip');
    assert.equal(bestMaterial('hand', 10.5, 8), 'acrylic');
    assert.equal(bestMaterial('foot', 6, 2), 'gel');
});

test('價格：延甲依材料與延長的毫米數；不用延甲就是 0；貼飾另算；兩邊（左右手）都算', () => {
    assert.equal(extPrice('gel', 0), 0);
    assert.equal(extPrice('gel', 0.5), 0);
    assert.ok(extPrice('gel', 8) > extPrice('gel', 4));
    assert.ok(extPrice('acrylic', 14) > extPrice('acrylic', 7));
    assert.equal(extPrice('tip', 4), 90 + 15 * 4);
    assert.equal(DECOR_PRICE.length, DECORS.length, '每一種裝飾都有價格');
    assert.equal(DECOR_PRICE[0], 0);
    const b = base('hand', 2, { bed: 2 });
    const plan = planDigit('hand', b, { shape: 'almond', len: 3, mat: 'gel' }); // 長（7 mm）
    assert.ok(plan.need && plan.ext > 3);
    assert.equal(designCost([{ plan, decor: 0 }]).ext, extPrice('gel', plan.ext) * 2);
    assert.deepEqual(designCost([{ plan: planDigit('hand', b, { shape: 'round', len: 1, mat: 'gel' }), decor: 0 }]), { ext: 0, decor: 0, total: 0 });
    assert.equal(designCost([{ plan: null, decor: 1 }, { plan: null, decor: 5 }]).decor, (DECOR_PRICE[1] + DECOR_PRICE[5]) * 2);
    const all = designCost(Array.from({ length: 5 }, () => ({ plan, decor: 1 })));
    assert.equal(all.total, all.ext + all.decor);
});

test('做得到嗎：比自然甲長的要延甲、超過材料上限會被擋下並說明原因、甲型太短會提醒', () => {
    const normal = base('hand', 2, { bed: 1 }); // 甲床約 10.7 mm、游離緣 1.5 mm
    const nat = planDigit('hand', normal, { shape: 'round', len: 1, mat: 'gel' }); // 短 1.5 mm
    assert.deepEqual([nat.need, nat.ext, nat.ok, nat.material], [false, 0, true, null], '自然甲就做得到');
    const short = planDigit('hand', normal, { shape: 'almond', len: 0, mat: 'gel' }); // 磨短到貼指尖
    assert.equal(short.need, false);
    assert.ok(short.tips.some(t => t.includes('杏仁形') && t.includes('游離緣')), '游離緣太短做不出杏仁形，會提醒');
    const ext = planDigit('hand', normal, { shape: 'almond', len: 3, mat: 'gel' }); // 長 7 mm
    assert.equal(ext.need, true);
    assert.equal(ext.ext, 5.5);
    assert.equal(ext.material.id, 'gel');
    assert.ok(ext.ok && ext.free === 7);
    const tooLong = planDigit('hand', normal, { shape: 'stiletto', len: 5, mat: 'gel' }); // 特長 16 mm，凝膠做不到
    assert.equal(tooLong.ok, false);
    assert.ok(tooLong.issues[0].includes('凝膠延長') && tooLong.issues[0].includes('最多再延長'));
    assert.ok(tooLong.free < 16 && tooLong.free === normal.free + tooLong.maxExt, '做不到時，畫面用做得到的最長長度');
    const acrylic = planDigit('hand', base('hand', 2, { bed: 2 }), { shape: 'stiletto', len: 5, mat: 'acrylic' });
    assert.ok(acrylic.ok && acrylic.ext > 12, '甲床長、用水晶，可以做到特長');
    const bitten = planDigit('hand', base('hand', 4, { bed: 0, free: 0 }), { shape: 'almond', len: 3, mat: 'gel' }); // 咬過的小指，甲床約 5 mm
    assert.equal(bitten.ok, false);
    assert.ok(bitten.issues[0].includes('接合面'), '甲床太短：說明是接合面不夠');
    assert.equal(planDigit('hand', base('hand', 4, { bed: 0, free: 0 }), { shape: 'round', len: 2, mat: 'tip' }).ok, true, '改成貼片就行');
});

test('腳趾甲：只能小幅延長；不適合的甲型有提醒（容易斷、勾到襪子），方圓形沒有', () => {
    const toe = base('foot', 0, {});
    assert.ok(planDigit('foot', toe, { shape: 'stiletto', len: 4, mat: 'acrylic' }).tips.some(t => t.includes('腳趾')));
    assert.deepEqual(planDigit('foot', toe, { shape: 'squoval', len: 2, mat: 'gel' }).tips, []);
    const ext = planDigit('foot', toe, { shape: 'squoval', len: 4, mat: 'acrylic' });
    assert.ok(ext.need && ext.ext <= 8 && ext.ok);
    assert.equal(planDigit('foot', toe, { shape: 'squoval', len: 4, mat: 'gel' }).ok, false, '腳趾的凝膠延長最多 4 mm');
});

test('長度選項：每個長度現在做不做得到，需要延幾毫米；材料換了，可選的也會變', () => {
    const b = base('hand', 2, { bed: 1 });
    const gel = lengthOptions('hand', b, 'gel'), acrylic = lengthOptions('hand', b, 'acrylic');
    assert.equal(gel.length, LENGTHS.hand.length);
    assert.deepEqual([gel[0].need, gel[0].ok, gel[1].need, gel[1].ok], [false, true, false, true], '短的不用延甲');
    assert.equal(gel[3].need, true);
    assert.equal(gel[5].ok, false, '凝膠做不到特長');
    assert.equal(acrylic[5].ok, true);
    assert.equal(lengthOptions('hand', base('hand', 2, { bed: 0, free: 0 }), 'gel')[3].ok, false, '甲床太短的人，凝膠不能延長');
    assert.equal(lengthOptions('foot', base('foot', 0), 'acrylic').length, LENGTHS.foot.length);
});

test('男女：男性的手指比較長、比較粗、指甲比較大；男性拇指、食指、中指的指甲與指寬是實測值；沒指定就是女性', () => {
    assert.deepEqual(SEXES.map(s => s.id), ['f', 'm']);
    assert.equal(sexKey('m'), 'm'); assert.equal(sexKey('f'), 'f'); assert.equal(sexKey(''), 'f'); assert.equal(sexKey(undefined), 'f');
    const f = bodyOf('hand', 'std', 'f'), m = bodyOf('hand', 'std', 'm');
    assert.deepEqual(bodyOf('hand', 'std'), f, '沒指定就是女性');
    // 2017 年實測，男 18 人：甲長×甲寬 13.7×13.6、12.3×10.6、13.4×11.4；遠端指間關節寬 19.7、15.4、15.6
    assert.deepEqual(m.slice(0, 3).map(d => [d.nailL, d.nailW, d.width]), [[13.7, 13.6, 19.7], [12.3, 10.6, 15.4], [13.4, 11.4, 15.6]]);
    for (let i = 0; i < 5; i++) {
        assert.ok(m[i].len > f[i].len && m[i].width > f[i].width && m[i].nailW > f[i].nailW, DIGIT_NAMES.hand[i]);
        const r = m[i].nailW / m[i].width; assert.ok(r > 0.55 && r < 0.78, `男性 ${DIGIT_NAMES.hand[i]} 甲寬／指寬 ${r}`);
    }
    assert.ok(m[2].len > m[3].len && m[3].len > m[1].len - 1 && m[1].len > m[4].len, '男性也是中指最長、小指最短');
    const ff = bodyOf('foot', 'egypt', 'f'), fm = bodyOf('foot', 'egypt', 'm');
    for (let i = 0; i < 5; i++) assert.ok(fm[i].len > ff[i].len && fm[i].width > ff[i].width && fm[i].nailW > ff[i].nailW, DIGIT_NAMES.foot[i]);
    assert.ok(fm[1].nailW < m[1].nailW && fm[4].nailW < m[4].nailW, '男性二～小趾的趾甲也比手指甲小');
    // 手型、足型照樣疊在性別上
    assert.ok(bodyOf('hand', 'slim', 'm')[2].len > m[2].len && bodyOf('hand', 'round', 'm')[2].width > m[2].width);
    const argmax = a => a.indexOf(Math.max(...a));
    assert.equal(argmax(bodyOf('foot', 'greek', 'm').map(t => t.len)), 1);
    assert.equal(argmax(bodyOf('foot', 'egypt', 'm').map(t => t.len)), 0);
    // 指甲：男性的甲床、甲寬都比較大；規則（材料上限）照樣用甲床長度算
    const bf = nailBase('hand', 'std', 2, {}, 'f'), bm = nailBase('hand', 'std', 2, {}, 'm');
    assert.ok(bm.w > bf.w && bm.bedL > bf.bedL && bm.finger.width > bf.finger.width);
    assert.deepEqual(nailBase('hand', 'std', 2, {}), bf, '沒指定性別就是女性');
    assert.ok(maxExtension('gel', 'hand', bm.bedL) >= maxExtension('gel', 'hand', bf.bedL));
});
