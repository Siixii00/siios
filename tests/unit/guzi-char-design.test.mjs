import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDesignMessages, parseDesignReply, parseDesignReplies, VERSIONS, costOf, designMemoryText } from '../../js/apps/guzi-guide/char-design.js';
import { KINDS, FINISHES, priceOf, selectable } from '../../js/apps/guzi-guide/data.js';
import { MAX_LAYERS, designCost, layerBox } from '../../js/apps/guzi-guide/design.js';
import { slotsOf } from '../../js/apps/guzi-guide/canvas-render.js';

const good = {
    name: '晚安月亮', why: '睡前想看見的東西', kind: 'standee', finish: 'glitter', bg: '#FFF1E0',
    layers: [{ type: 'shape', shape: 'circle', x: 0.5, y: 0.45, scale: 3, color: '#f4d9a6', opacity: 0.6 }, { type: 'emoji', text: '🌙', x: 0.5, y: 0.4, scale: 2 }, { type: 'text', text: '晚安', x: 0.5, y: 0.8, rot: -6 }]
};

test('提示詞：有零用錢、價格表、座標規則、輸出格式；沒有頭像就叫她不要用 avatar', () => {
    const noAvatar = buildDesignMessages({ systemPrompt: '你是小明。', charName: '小明', state: { balance: 180 }, hasAvatar: false });
    const sys = noAvatar[0].content;
    assert.match(sys, /你是小明。/);
    assert.match(sys, /零用錢 \$180/);
    for (const [id, k] of Object.entries(KINDS)) assert.equal(sys.includes(`${id}（${k.name}）$${k.base}`), selectable(id), id); // 舊款（公仔、絨毛玩偶）不再讓 AI 選
    for (const [id, f] of Object.entries(FINISHES)) assert.ok(sys.includes(`${id}（${f.name}）×${f.mult}`), id);
    assert.match(sys, new RegExp(`最多 ${MAX_LAYERS} 個圖層`));
    assert.match(sys, /你沒有設定頭像，不要用 avatar 圖層/);
    assert.match(sys, /不要把「用戶」的真實金錢/);
    assert.match(sys, /"layers"/);
    const withAvatar = buildDesignMessages({ charName: '小明', state: { balance: 180 }, hasAvatar: true, theme: '雨天' });
    assert.match(withAvatar[0].content, /放上你自己的頭像/);
    assert.match(withAvatar[0].content, /靈感提示：雨天/);
    assert.equal(withAvatar[1].role, 'user');
});

test('提示詞：版面固定的種類（拍立得家族、應援扇）帶上每個位置、scale 上限與文字位置，一般的種類不帶', () => {
    const sys = buildDesignMessages({ charName: '小明', state: { balance: 180 } })[0].content;
    for (const id of Object.keys(KINDS)) assert.equal(sys.includes(`  - ${id}（${KINDS[id].name}）：`), selectable(id) && slotsOf(id) !== null, id);
    const lines = id => sys.split('\n').find(l => l.startsWith(`  - ${id}（`));
    assert.equal(lines('polaroid_4').split('　').length, 4); // 四格：四個位置
    assert.equal(lines('polaroid_collage').split('　').length, 3);
    assert.match(lines('polaroid_4'), /1\. 圖案中心 \(0\.30, 0\.22\)、scale 不超過 1\.2、文字 y 0\.30/); // 1.25 無條件捨去成 1.2
    assert.match(lines('fan'), /圖案中心 \(0\.50, 0\.38\)、文字 y 0\.56$/); // 扇面沒有 scale 上限
});

test('parseDesignReply：版面固定的種類，越界的圖層被移進窗裡（放在正中央的窗縫與白邊的都救得回來）；一般的種類不動', () => {
    const reply = kind => JSON.stringify({ name: '合照', why: '想留著', kind, finish: 'plain', bg: '#ffffff', layers: [
        { type: 'shape', shape: 'circle', x: 0.5, y: 0.5, scale: 3 }, { type: 'emoji', text: '🌙', x: 0.5, y: 0.5, scale: 2 }, { type: 'text', text: '晚安', x: 0.5, y: 0.8 }] });
    const four = parseDesignReply(reply('polaroid_4')).design, slots = slotsOf('polaroid_4');
    for (const l of four.layers) {
        assert.ok(slots.some(s => Math.abs(l.x - s.x) <= s.rx && Math.abs(l.y - s.y) <= s.ry), `${l.type} 的中心沒落在任何窗裡`);
        if (l.type !== 'text') assert.ok(layerBox(l).w <= slots[0].fit + 1e-9, `${l.type} 比窗大`);
    }
    const badge = parseDesignReply(reply('badge')).design;
    assert.deepEqual(badge.layers.map(l => [l.x, l.y, l.scale]), [[0.5, 0.5, 3], [0.5, 0.5, 2], [0.5, 0.8, 1]]);
    const free = parseDesignReply(reply('polaroid_free')).design; // 滿版：整張都能印，不動
    assert.deepEqual(free.layers.map(l => [l.x, l.y]), [[0.5, 0.5], [0.5, 0.5], [0.5, 0.8]]);
});

test('parseDesignReply：正常的草稿整理成合法設計（包在說明文字與 ``` 裡也行）', () => {
    const r = parseDesignReply('好的\n```json\n' + JSON.stringify(good) + '\n```', {});
    assert.equal(r.name, '晚安月亮');
    assert.equal(r.why, '睡前想看見的東西');
    assert.equal(r.design.kind, 'standee');
    assert.equal(r.design.finish, 'glitter');
    assert.equal(r.design.bg, '#fff1e0');
    assert.deepEqual(r.design.layers.map(l => l.type), ['shape', 'emoji', 'text']);
});

test('parseDesignReply：avatar 圖層——沒頭像就丟掉；有頭像一律指向這個角色；圖片圖層一律丟掉', () => {
    const raw = { ...good, layers: [...good.layers, { type: 'avatar', ref: 'someone-else', x: 0.5, y: 0.5 }, { type: 'image', src: 'data:image/png;base64,iVBORw0KGgo=' }] };
    assert.equal(parseDesignReply(JSON.stringify(raw), { hasAvatar: false }).design.layers.length, 3);
    const r = parseDesignReply(JSON.stringify(raw), { hasAvatar: true, avatarRef: 'c1' });
    assert.equal(r.design.layers.length, 4);
    assert.equal(r.design.layers[3].type, 'avatar');
    assert.equal(r.design.layers[3].ref, 'c1');
    assert.ok(!r.design.layers.some(l => l.type === 'image'));
});

test('parseDesignReply：亂寫的欄位被整理掉；讀不出來或沒有任何合法圖層回傳 null', () => {
    const r = parseDesignReply(JSON.stringify({ name: 'x'.repeat(40), kind: 'dragon', finish: 'lava', layers: [{ type: 'emoji', text: '⭐', x: 9, scale: 99 }] }));
    assert.equal(r.name.length, 14);
    assert.equal(r.design.kind, 'badge');
    assert.equal(r.design.finish, 'plain');
    assert.equal(r.design.layers[0].x, 1);
    assert.equal(r.design.layers[0].scale, 4);
    for (const bad of ['', '沒有 JSON', '[1]', null, undefined, JSON.stringify({ name: 'a', layers: [] }), JSON.stringify({ layers: [{ type: 'text', text: '' }] })]) assert.equal(parseDesignReply(bad), null);
    assert.equal(parseDesignReply(JSON.stringify({ layers: [{ type: 'emoji', text: '⭐' }] })).name, '無題');
});

test('costOf：費用看種類與工藝；比較零用錢', () => {
    const d = parseDesignReply(JSON.stringify(good)).design;
    const cost = priceOf('standee', 'glitter', 'common');
    assert.equal(designCost(d), cost);
    assert.deepEqual(costOf(d, cost), { price: cost, affordable: true });
    assert.deepEqual(costOf(d, cost - 1), { price: cost, affordable: false });
});

test('designMemoryText：說得出作品名、工藝、種類與花費', () => {
    const d = parseDesignReply(JSON.stringify(good)).design;
    assert.equal(designMemoryText('小明', '晚安月亮', d, 63), '小明自己設計並訂製了谷子「晚安月亮」（閃粉立牌，花 $63）。');
});

test('一次設計好幾個版本：提示詞要求不同的版本與 versions 格式；一個版本時提示詞不變', () => {
    const one = buildDesignMessages({ charName: '小明', state: { balance: 180 } });
    assert.doesNotMatch(one[0].content, /versions/);
    assert.match(one[1].content, /設計一件你想做的谷子/);
    const many = buildDesignMessages({ charName: '小明', state: { balance: 180 }, count: VERSIONS });
    assert.match(many[0].content, new RegExp(`一次設計 ${VERSIONS} 個不同的版本`));
    assert.match(many[0].content, /"versions":\[/);
    assert.match(many[1].content, new RegExp(`設計 ${VERSIONS} 個`));
});

test('parseDesignReplies：{ versions }、純陣列、只給一份都收；壞掉的版本略過；最多留 max 個', () => {
    const other = { ...good, name: '早安太陽', kind: 'badge', layers: [{ type: 'emoji', text: '☀️', x: 0.5, y: 0.5, scale: 2 }] };
    const bad = { name: '空的', layers: [] };
    const three = parseDesignReplies('好的\n```json\n' + JSON.stringify({ versions: [good, bad, other, good] }) + '\n```');
    assert.deepEqual(three.map(r => r.name), ['晚安月亮', '早安太陽', '晚安月亮']); // 壞的略過，第四個超過上限
    assert.equal(three[1].design.kind, 'badge');
    assert.equal(parseDesignReplies(JSON.stringify([good, other]), { max: 1 }).length, 1);
    assert.equal(parseDesignReplies(JSON.stringify(good)).length, 1); // 只給一份：當成一個版本
    for (const nothing of ['', '沒有 JSON', JSON.stringify({ versions: [bad] }), JSON.stringify([1, null, 'x'])]) assert.deepEqual(parseDesignReplies(nothing), []);
});

test('parseDesignReplies：每個版本各自整理（avatar 規則、越界移回窗裡）', () => {
    const raw = { ...good, kind: 'polaroid_4', layers: [{ type: 'emoji', text: '⭐', x: 0.5, y: 0.5, scale: 4 }, { type: 'avatar', x: 0.5, y: 0.5 }, { type: 'image', src: 'data:image/png;base64,xx' }] };
    const [a, b] = parseDesignReplies(JSON.stringify({ versions: [raw, raw] }), { hasAvatar: true, avatarRef: 'c1' });
    for (const r of [a, b]) {
        assert.equal(r.design.layers.length, 2); // 圖片圖層丟掉
        assert.equal(r.design.layers.find(l => l.type === 'avatar').ref, 'c1');
        const l = r.design.layers.find(x => x.type === 'emoji'), slots = slotsOf('polaroid_4');
        assert.ok(slots.some(s => Math.abs(l.x - s.x) <= s.rx && Math.abs(l.y - s.y) <= s.ry), '移進了某一格');
    }
    assert.equal(parseDesignReplies(JSON.stringify({ versions: [raw] }), { hasAvatar: false })[0].design.layers.some(l => l.type === 'avatar'), false);
});
