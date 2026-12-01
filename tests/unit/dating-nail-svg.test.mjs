import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bodySvg, closeupSvg, sideSvg, miniSvg, mix } from '../../js/apps/dating/nail-svg.js';
import { defaultSalon, defaultDesign, sanitizeDesign, baseOf, splitSides, forSide } from '../../js/apps/dating/nail-salon.js';
import { SHAPES, LENGTHS, MATERIALS, BODY_TYPES, SEXES, sexKey } from '../../js/apps/dating/nail-anatomy.js';
import { PATTERNS, FINISHES, DECORS } from '../../js/apps/dating/nails.js';
import { SKINS } from '../../js/apps/dating/pixel.js';

// 「破圖」的自動檢查：SVG 要是合法的、id 不重複、每個 url(#…)／href="#…" 都找得到、沒有 NaN／undefined、
// 沒有重複的屬性、fill／stroke 不直接放 var()（iPhone 的 Safari 不保證吃得到）
function problems(svg) {
    const out = [];
    if (/NaN|undefined|Infinity|\bnull\b/.test(svg)) out.push('有 NaN／undefined／Infinity／null');
    const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    if (new Set(ids).size !== ids.length) out.push('id 重複：' + ids.filter((x, i) => ids.indexOf(x) !== i)[0]);
    const refs = [...svg.matchAll(/url\(#([^)]+)\)/g)].map(m => m[1]).concat([...svg.matchAll(/href="#([^"]+)"/g)].map(m => m[1]));
    const missing = refs.find(r => !ids.includes(r));
    if (missing) out.push('參照不到：' + missing);
    if (/(?:fill|stroke)="var\(/.test(svg)) out.push('fill／stroke 屬性裡有 var()');
    const stack = [];
    for (const m of svg.matchAll(/<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g)) {
        const [, close, name, attrs, self] = m;
        if (close) { if (stack.pop() !== name) { out.push(`標籤沒對上 </${name}>`); break; } continue; }
        const names = [...attrs.matchAll(/\s([\w:-]+)=/g)].map(x => x[1]);
        if (new Set(names).size !== names.length) out.push(`<${name}> 有重複的屬性：${names.filter((x, i) => names.indexOf(x) !== i)[0]}`);
        if (!self) stack.push(name);
    }
    if (stack.length) out.push('標籤沒關：' + stack.join(','));
    const vb = /viewBox="([^"]+)"/.exec(svg)?.[1].split(' ').map(Number);
    if (!vb || vb.length !== 4 || vb.some(n => !Number.isFinite(n)) || vb[2] <= 0 || vb[3] <= 0) out.push('viewBox 不對：' + vb);
    return out;
}

const salonOf = (sex, part, type) => { const s = defaultSalon(); s.sex = sex; if (type) s.types[part] = type; return s; };
const designOf = (part, k) => sanitizeDesign({
    part, id: 'x', name: `款 ${k} & <b>`, digits: Array.from({ length: 5 }, (_, i) => ({
        shape: SHAPES[(k + i) % SHAPES.length].id, len: (k * 2 + i) % LENGTHS[part].length, mat: MATERIALS[(k + i) % 3].id, base: ['#f2b8b0', '#2b2830', '#fbf7f0', '#4a5a9a'][(k + i) % 4],
        accent: '#e6c15a', pattern: (k + i * 3) % PATTERNS.length, finish: (k + i) % FINISHES.length, decor: (k + i) % DECORS.length
    }))
});

test('整隻手與腳：每一種性別、手型（足型）、膚色、款式組合出來的 SVG 都合法，沒有破圖', () => {
    let n = 0;
    for (const part of ['hand', 'foot']) for (const sex of ['', 'f', 'm']) for (const type of BODY_TYPES[part].map(t => t.id)) for (const skin of SKINS) {
        const salon = salonOf(sex, part, type);
        for (let k = 0; k < 6; k++) {
            const d = designOf(part, k), sel = k % 5;
            const svg = bodySvg({ part, design: d, salon, skin, sel });
            const bad = problems(svg);
            assert.deepEqual(bad, [], `${part} ${sex} ${type} ${k}：${bad.join('；')}`);
            assert.equal((svg.match(/data-d="/g) || []).length, 5, '五根指頭都可以點');
            n++;
        }
    }
    assert.ok(n > 300);
});

test('特寫、側面剖面與縮圖：每一根指、每一種甲型、長度與材料都合法', () => {
    for (const part of ['hand', 'foot']) for (const sex of ['f', 'm']) {
        const salon = salonOf(sex, part);
        for (let k = 0; k < 9; k++) {
            const d = designOf(part, k);
            for (let i = 0; i < 5; i++) {
                for (const [name, svg] of [['特寫', closeupSvg({ part, i, design: d, salon, skin: SKINS[1] })], ['側面', sideSvg({ part, i, design: d, salon })]]) {
                    const bad = problems(svg);
                    assert.deepEqual(bad, [], `${name} ${part} ${sex} ${k} ${i}：${bad.join('；')}`);
                }
            }
            const bad = problems(miniSvg({ design: d, salon, skin: SKINS[2] }));
            assert.deepEqual(bad, [], `縮圖 ${part} ${k}：${bad.join('；')}`);
        }
    }
});

test('改長度、改甲型、選哪一根，整隻手（腳）的畫面範圍不變，才不會一調整就縮放跳動', () => {
    const vb = svg => /viewBox="([^"]+)"/.exec(svg)[1];
    for (const part of ['hand', 'foot']) for (const sex of ['f', 'm']) {
        const salon = salonOf(sex, part), base = vb(bodySvg({ part, design: designOf(part, 0), salon, skin: SKINS[1], sel: 0 }));
        for (let k = 1; k < 8; k++) assert.equal(vb(bodySvg({ part, design: designOf(part, k), salon, skin: SKINS[1], sel: k % 5 })), base, `${part} ${sex} ${k}`);
        const shortD = defaultDesign(part), longD = defaultDesign(part);
        longD.digits.forEach(d => { d.len = LENGTHS[part].length - 1; });
        assert.equal(vb(bodySvg({ part, design: longD, salon, skin: SKINS[1] })), vb(bodySvg({ part, design: shortD, salon, skin: SKINS[1] })));
    }
});

test('男性的手與腳畫得比女性大：畫面範圍的寬與高都不同；還沒選性別就用女性的比例', () => {
    const size = svg => /viewBox="([^"]+)"/.exec(svg)[1].split(' ').map(Number).slice(2);
    for (const part of ['hand', 'foot']) {
        const d = defaultDesign(part), f = size(bodySvg({ part, design: d, salon: salonOf('f', part), skin: SKINS[1] })), m = size(bodySvg({ part, design: d, salon: salonOf('m', part), skin: SKINS[1] }));
        assert.ok(m[0] > f[0] || m[1] > f[1], `${part} 男性應該比較大`);
        assert.deepEqual(size(bodySvg({ part, design: d, salon: salonOf('', part), skin: SKINS[1] })), f, '沒選就是女性');
    }
    assert.deepEqual(SEXES.map(s => s.id), ['f', 'm']);
    assert.equal(sexKey('m'), 'm'); assert.equal(sexKey(''), 'f'); assert.equal(sexKey('x'), 'f');
});

test('指甲畫在指頭上：甲寬小於指寬又不會太窄；選取框只畫指尖那一段，不選就沒有', () => {
    for (const part of ['hand', 'foot']) for (const sex of ['f', 'm']) {
        const salon = salonOf(sex, part);
        for (let i = 0; i < 5; i++) { const b = baseOf(salon, part, i); assert.ok(b.w < b.finger.width, `${part} ${sex} ${i}：甲寬 ${b.w} 要小於指寬 ${b.finger.width}`); assert.ok(b.w / b.finger.width > 0.45); }
    }
    const svg = bodySvg({ part: 'hand', design: defaultDesign('hand'), salon: salonOf('f', 'hand'), skin: SKINS[1], sel: 2 });
    assert.equal((svg.match(/clip-path="url\(#[^"]*h2\)"/g) || []).length, 1, '只有選中的那一根有選取框');
    assert.ok(!bodySvg({ part: 'hand', design: defaultDesign('hand'), salon: salonOf('f', 'hand'), skin: SKINS[1], sel: -1 }).includes('stroke:var(--dt-primary'));
});

test('混色：mix 回傳色碼、0 和 1 就是兩端', () => {
    assert.equal(mix('#000000', '#ffffff', 0.5), '#808080');
    assert.equal(mix('#102030', '#ffffff', 0), '#102030');
    assert.equal(mix('#102030', '#ffffff', 1), '#ffffff');
});

test('檢查器本身要抓得到問題（不然「全部通過」沒有意義）', () => {
    const ok = '<svg viewBox="0 0 10 10"><defs><linearGradient id="a"/></defs><rect fill="url(#a)"/></svg>';
    assert.deepEqual(problems(ok), []);
    assert.ok(problems(ok.replace('url(#a)', 'url(#b)')).some(x => x.includes('參照不到')));
    assert.ok(problems(ok.replace('<rect', '<rect id="a"')).some(x => x.includes('id 重複')));
    assert.ok(problems(ok.replace('</svg>', '')).some(x => x.includes('沒關')));
    assert.ok(problems(ok.replace('<rect fill="url(#a)"/>', '<rect fill="url(#a)" x="NaN"/>')).some(x => x.includes('NaN')));
    assert.ok(problems(ok.replace('<rect fill="url(#a)"/>', '<rect fill="url(#a)" fill="red"/>')).some(x => x.includes('重複的屬性')));
    assert.ok(problems(ok.replace('<rect fill="url(#a)"/>', '<rect fill="var(--x)"/>')).some(x => x.includes('var()')));
    assert.ok(problems(ok.replace('0 0 10 10', '0 0 0 10')).some(x => x.includes('viewBox')));
    assert.ok(problems('<svg viewBox="0 0 1 1"><g></svg>').length > 0);
});

test('左手（腳）是右手（腳）整個左右翻過來：合法、畫面範圍的寬高一樣只是 x 反過來；特寫的鏡像也合法', () => {
    const vb = svg => /viewBox="([^"]+)"/.exec(svg)[1].split(' ').map(Number);
    for (const part of ['hand', 'foot']) for (const sex of ['f', 'm']) {
        const salon = salonOf(sex, part);
        for (let k = 0; k < 4; k++) {
            const d = designOf(part, k);
            const r = bodySvg({ part, design: d, salon, skin: SKINS[1], sel: k, side: 'right' }), l = bodySvg({ part, design: d, salon, skin: SKINS[1], sel: k, side: 'left' });
            assert.deepEqual(problems(l), [], `${part} ${sex} 左 ${k}`);
            const [rx, ry, rw, rh] = vb(r), [lx, ly, lw, lh] = vb(l);
            assert.ok(Math.abs(lx + (rx + rw)) < 0.02 && ly === ry && lw === rw && lh === rh, `${part} ${sex}：左的畫面範圍是右的鏡像`);
            assert.ok(l.includes('scale(-1 1)') && !r.includes('scale(-1 1)'));
            assert.equal((l.match(/data-d="/g) || []).length, 5);
            for (let i = 0; i < 5; i++) assert.deepEqual(problems(closeupSvg({ part, i, design: d, salon, skin: SKINS[2], mirror: true })), [], `特寫鏡像 ${part} ${i}`);
        }
    }
    // 唇膏形的斜面：左手要和右手相反
    const lip = sanitizeDesign({ part: 'hand', id: 'x', digits: Array.from({ length: 5 }, () => ({ shape: 'lipstick', len: 3, mat: 'gel' })) });
    const salon = salonOf('f', 'hand');
    assert.notEqual(closeupSvg({ part: 'hand', i: 2, design: lip, salon, skin: SKINS[1] }), closeupSvg({ part: 'hand', i: 2, design: lip, salon, skin: SKINS[1], mirror: true }));
});

test('左右的自然甲不一樣時：用那一隻自己的自然甲畫，畫面合法；游離緣不同，指甲伸出指尖的長度就不同', () => {
    const salon = salonOf('f', 'hand'); splitSides(salon, 'hand');
    salon.hand.left.natural = salon.hand.left.natural.map(() => ({ bed: 2, free: 3, curve: 1 }));
    const d = designOf('hand', 2);
    const right = bodySvg({ part: 'hand', design: d, salon: forSide(salon, 'hand', 'right'), skin: SKINS[1], side: 'right' });
    const left = bodySvg({ part: 'hand', design: d, salon: forSide(salon, 'hand', 'left'), skin: SKINS[1], side: 'left' });
    assert.deepEqual(problems(right), []); assert.deepEqual(problems(left), []);
    const rb = baseOf(forSide(salon, 'hand', 'right'), 'hand', 2), lb = baseOf(forSide(salon, 'hand', 'left'), 'hand', 2);
    assert.ok(lb.free > rb.free && lb.bedL > rb.bedL);
    assert.deepEqual(problems(closeupSvg({ part: 'hand', i: 2, design: d, salon: forSide(salon, 'hand', 'left'), skin: SKINS[1], mirror: true })), []);
    assert.deepEqual(problems(sideSvg({ part: 'hand', i: 2, design: d, salon: forSide(salon, 'hand', 'left') })), []);
});
