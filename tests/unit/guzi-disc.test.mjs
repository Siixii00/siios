import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS } from '../../js/apps/guzi-guide/data.js';
import { isSolid, isDisc, backAspectOf, solidOf } from '../../js/apps/guzi-guide/form3d.js';
import {
    MAX_TRACKS, MAX_NAME, emptyDisc, normalizeDisc, parseTracks, tracksText, secText, totalSeconds, albumToDisc, discText
} from '../../js/apps/guzi-guide/disc-core.js';
import { emptyDesign, normalizeDesign, setKind, describeDesign, aspectOf } from '../../js/apps/guzi-guide/design.js';
import { drawDesign, slotsOf, outlineOf } from '../../js/apps/guzi-guide/canvas-render.js';
import { drawBack } from '../../js/apps/guzi-guide/canvas-disc.js';
import { boundsOf } from '../../js/apps/guzi-guide/outline.js';
import { buildDesignMessages, parseDesignReply } from '../../js/apps/guzi-guide/char-design.js';
import { detailRows } from '../../js/apps/guzi-guide/album-core.js';
import { addSong, createAlbum, addToAlbum, normalizeSongs, normalizeAlbums } from '../../js/core/music-library.js';
import { songSeconds } from '../../js/core/music-compose.js';

const DISC_KINDS = ['cd', 'vinyl', 'cassette'];

test('音樂周邊登記了：三種都在「音樂周邊」分組、是立體商品、有背面的寬高比', () => {
    for (const k of DISC_KINDS) {
        assert.equal(KINDS[k].group, '音樂周邊', k);
        assert.ok(isSolid(k) && isDisc(k), k);
        assert.ok(backAspectOf(k) > 0.5 && backAspectOf(k) < 2, k);
        assert.equal(solidOf(k).face, null, `${k} 的封面是平面的印刷範圍`);
    }
    assert.ok(!isDisc('figure') && !isDisc('badge'));
    assert.equal(backAspectOf('badge'), null);
});

test('normalizeDisc：欄位限縮、空曲名丟掉、最多 12 首、長度只收合理的；字串曲名也收', () => {
    const d = normalizeDisc({ name: '  月光   集 ' + 'x'.repeat(40), artist: 123, tracks: [{ name: '晚安曲', sec: 205.4 }, '只有曲名', { name: '', sec: 10 }, { name: '亂填長度', sec: -5 }, { name: '太長', sec: 999999 }, null, 7, { sec: 9 }] });
    assert.equal(d.name.length, MAX_NAME);
    assert.ok(d.name.startsWith('月光 集 x'), '空白縮成一格');
    assert.equal(d.artist, '123');
    assert.deepEqual(d.tracks, [{ name: '晚安曲', sec: 205 }, { name: '只有曲名', sec: 0 }, { name: '亂填長度', sec: 0 }, { name: '太長', sec: 0 }], '沒有曲名的、數字、null 都丟掉');
    assert.equal(normalizeDisc({ tracks: Array.from({ length: 30 }, (_, i) => '曲' + i) }).tracks.length, MAX_TRACKS);
    assert.deepEqual(normalizeDisc(null), emptyDisc());
    assert.deepEqual(normalizeDisc('壞掉的'), emptyDisc());
});

test('曲目表 ⇄ 文字：一行一首，後面空一格接 m:ss 是長度；轉過去再轉回來一樣', () => {
    const tracks = [{ name: '晚安曲', sec: 205 }, { name: '沒有長度', sec: 0 }, { name: 'Moon Walk', sec: 61 }];
    const text = tracksText(tracks);
    assert.equal(text, '晚安曲 3:25\n沒有長度\nMoon Walk 1:01');
    assert.deepEqual(parseTracks(text), tracks);
    assert.deepEqual(parseTracks('  a  \n\n  b 12:99 \n c 0:07'), [{ name: 'a', sec: 0 }, { name: 'b 12:99', sec: 0 }, { name: 'c', sec: 7 }], '空行略過、分鐘後面超過 59 秒不算長度');
    assert.equal(parseTracks(Array.from({ length: 20 }, (_, i) => '曲' + i).join('\n')).length, MAX_TRACKS);
    assert.deepEqual(parseTracks(null), []);
    assert.equal(secText(3600 + 5), '60:05');
    assert.equal(totalSeconds(tracks), 266);
});

test('albumToDisc：從音樂 App 的專輯複製曲目（依專輯順序、帶長度）；專輯之後改動，複製出來的不跟著變', () => {
    let songs = [];
    const ids = [['晚安曲', { seed: 1 }], ['雨天的旋律', { seed: 2, mode: 'minor' }], ['尾聲', { seed: 3, length: 'short' }]].map(([name, params]) => {
        const r = addSong(songs, { name, params }, 1000 + songs.length); songs = r.songs; return r.song.id;
    });
    let { albums, album } = createAlbum([], { name: '月光集', artist: '小晴' }, 5000);
    for (const id of [ids[2], ids[0], ids[1]]) albums = addToAlbum(albums, album.id, id); // 順序：尾聲、晚安曲、雨天的旋律
    const [a] = normalizeAlbums(albums, normalizeSongs(songs)), ss = normalizeSongs(songs);
    const disc = albumToDisc(a, ss);
    assert.equal(disc.name, '月光集'); assert.equal(disc.artist, '小晴');
    assert.deepEqual(disc.tracks.map(t => t.name), ['尾聲', '晚安曲', '雨天的旋律']);
    assert.deepEqual(disc.tracks.map(t => t.sec), ss.filter(s => s.name === '尾聲' || s.name === '晚安曲' || s.name === '雨天的旋律').sort((x, y) => ['尾聲', '晚安曲', '雨天的旋律'].indexOf(x.name) - ['尾聲', '晚安曲', '雨天的旋律'].indexOf(y.name)).map(s => Math.round(songSeconds(s.params))));
    assert.ok(disc.tracks.every(t => t.sec > 20), '長度是曲子真正的長度');
    assert.deepEqual(albumToDisc({ ...a, songIds: [] }, ss).tracks, [], '空專輯沒有曲目');
    a.name = '改名了'; ss[0].name = '改名的曲子';
    assert.equal(disc.name, '月光集'); assert.ok(!disc.tracks.some(t => t.name === '改名的曲子'));
});

test('discText：專輯名、歌手、曲目；什麼都沒填是空字串', () => {
    assert.equal(discText(emptyDisc()), '');
    assert.equal(discText(normalizeDisc({ name: '月光集', artist: '小晴', tracks: ['A', 'B'] })), '專輯「月光集」（小晴）共 2 首：A、B');
    assert.equal(discText(normalizeDisc({ name: '月光集' })), '專輯「月光集」（還沒填曲目）');
    assert.equal(discText(normalizeDisc({ tracks: ['A'] })), '專輯共 1 首：A');
});

test('設計稿：音樂周邊才有 disc（沒給就是空的專輯），其他商品丟掉；CD、黑膠、卡帶之間換種類專輯資料留著', () => {
    const disc = { name: '月光集', artist: '小晴', tracks: ['A', 'B'] };
    const d = normalizeDesign({ kind: 'cd', disc });
    assert.deepEqual(d.disc, normalizeDisc(disc));
    assert.deepEqual(normalizeDesign({ kind: 'vinyl' }).disc, emptyDisc());
    assert.equal('disc' in normalizeDesign({ kind: 'badge', disc }), false);
    assert.equal('disc' in normalizeDesign({ kind: 'figure', disc }), false);
    assert.deepEqual(normalizeDesign(normalizeDesign({ kind: 'cassette', disc })), normalizeDesign({ kind: 'cassette', disc }), '整理兩次一樣');
    const v = setKind(d, 'vinyl'), c = setKind(v, 'cassette');
    assert.deepEqual(v.disc, d.disc); assert.deepEqual(c.disc, d.disc);
    assert.equal(c.bg, '#fff3d6', '底色還是舊種類的預設就換成新種類的預設');
    assert.equal('disc' in setKind(c, 'plush'), false);
    assert.deepEqual(setKind(emptyDesign('badge'), 'cd').disc, emptyDisc());
    assert.equal('parts' in setKind(c, 'badge'), false);
});

test('describeDesign：音樂周邊把部位與專輯曲目寫成文字，角色逛店與記憶讀得到', () => {
    const d = normalizeDesign({ kind: 'vinyl', disc: { name: '月光集', artist: '小晴', tracks: ['晚安曲', '尾聲'] }, parts: { style: 'in' } });
    const text = describeDesign(d, '月光');
    assert.ok(text.startsWith('月光：一般黑膠唱片（封套底色'), text);
    assert.ok(text.includes('收在封套裡') && text.includes('專輯「月光集」（小晴）共 2 首：晚安曲、尾聲'), text);
    assert.ok(!describeDesign(normalizeDesign({ kind: 'cd' })).includes('專輯'), '空專輯不寫');
});

test('封面的預設位置：每一種音樂周邊都有硬性範圍，在畫布裡，而且就是畫出來的封面（印刷範圍）的外框', () => {
    for (const k of DISC_KINDS) {
        const [s] = slotsOf(k), W = 400, H = Math.round(W / aspectOf(k)), b = boundsOf(outlineOf(k, W, H, 'art')[0].outline);
        assert.ok(s.rx > 0 && s.ry > 0 && s.x - s.rx >= 0 && s.x + s.rx <= 1 && s.y - s.ry >= 0 && s.y + s.ry <= 1, `${k} 的範圍在畫布內`);
        const near = (a, c) => Math.abs(a - c) < 1.5;
        assert.ok(near((s.x - s.rx) * W, b.x0) && near((s.x + s.rx) * W, b.x1) && near((s.y - s.ry) * H, b.y0) && near((s.y + s.ry) * H, b.y1), `${k} 的範圍與畫出來的封面一致`);
        assert.ok(s.ty > s.y - s.ry && s.ty < s.y + s.ry, `${k} 的文字位置在封面裡`);
    }
});

// 假的 2D context：記下方法呼叫與屬性設定，漸層物件只需要 addColorStop
function fakeCtx() {
    const calls = [], sets = [];
    return {
        calls, sets,
        ctx: new Proxy({}, {
            get(t, prop) {
                if (/^create(Linear|Radial|Conic)Gradient$/.test(prop)) return (...a) => { calls.push([prop, a]); return { addColorStop() {} }; };
                if (prop in t) return t[prop];
                return (...a) => { calls.push([prop, a]); };
            },
            set(t, prop, v) { t[prop] = v; sets.push([prop, v]); return true; }
        })
    };
}
const texts = f => f.calls.filter(c => c[0] === 'fillText').map(c => c[1]);
const back = (kind, disc, bg) => { const f = fakeCtx(), W = 400, H = Math.round(W / backAspectOf(kind)); drawBack(f.ctx, { ...normalizeDesign({ kind, disc, bg }) }, W, H); return { f, W, H }; };

test('背面：專輯名、歌手、編號與曲名、長度、總長度都畫出來；字不會畫到畫布外', () => {
    const disc = { name: '月光集', artist: '小晴', tracks: [{ name: '晚安曲', sec: 205 }, { name: '尾聲', sec: 0 }] };
    for (const k of DISC_KINDS) {
        const { f, W, H } = back(k, disc), t = texts(f), words = t.map(a => a[0]);
        for (const w of ['月光集', '小晴', '01', '晚安曲', '3:25', '02', '尾聲', '共 2 首・3:25']) assert.ok(words.includes(w), `${k} 少了「${w}」：${words}`);
        assert.ok(!words.includes('0:00'), '不知道長度的不寫');
        for (const [, x, y] of t) assert.ok(x >= 0 && x <= W && y >= 0 && y <= H, `${k} 的字畫到畫布外 (${x}, ${y})`);
    }
});

test('背面：最多 12 首都放得下；寬的版面（卡帶）分兩欄、欄窄時太長的曲名截斷成「…」；沒填東西畫提示', () => {
    const long = Array.from({ length: 12 }, (_, i) => ({ name: '一首名字非常非常非常長的歌曲第' + (i + 1) + '號', sec: 180 }));
    for (const k of DISC_KINDS) {
        const { f, H } = back(k, { name: '月光集', tracks: long }), t = texts(f);
        assert.equal(t.filter(a => /^\d\d$/.test(a[0])).length, 12, `${k} 的 12 首都要畫`);
        for (const [, , y] of t) assert.ok(y <= H, `${k} 的曲目要在畫布內`);
    }
    assert.ok(texts(back('cassette', { name: 'x', tracks: long }).f).some(a => a[0].endsWith('…')), '卡帶的欄窄，長曲名要截斷');
    const cassetteXs = new Set(texts(back('cassette', { name: 'x', tracks: long.slice(0, 8) }).f).filter(a => /^\d\d$/.test(a[0])).map(a => a[1]));
    assert.equal(cassetteXs.size, 2, '卡帶分兩欄');
    const cdXs = new Set(texts(back('cd', { name: 'x', tracks: long.slice(0, 8) }).f).filter(a => /^\d\d$/.test(a[0])).map(a => a[1]));
    assert.equal(cdXs.size, 1, 'CD 一欄');
    assert.deepEqual(texts(back('vinyl', null).f).map(a => a[0]), ['曲目表印在這裡']);
});

test('背面的字色跟著底色：深色底用淺字、淺色底用深字', () => {
    const ink = bg => back('cd', { name: 'x', tracks: ['a'] }, bg).f.sets.filter(s => s[0] === 'fillStyle').map(s => s[1]).find(c => c !== bg);
    assert.equal(ink('#2f2a26'), '#fff8f0');
    assert.equal(ink('#fff8f0'), '#3a2f28');
});

test('2D 正面：部位真的畫出來（盒子、書脊、唱片顏色、唱片收進去就不畫、外殼）；每種都能畫在所有工藝上', () => {
    const fills = (kind, parts, disc) => { const f = fakeCtx(); drawDesign(f.ctx, normalizeDesign({ kind, parts, disc }), 300, Math.round(300 / aspectOf(kind))); return { f, sets: new Set(f.sets.filter(s => s[0] === 'fillStyle').map(s => s[1])) }; };
    assert.ok(fills('cd', { spine: '#aa0001' }).sets.has('#aa0001'));
    assert.ok(fills('vinyl', { record: '#aa0002' }).sets.has('#aa0002'));
    assert.ok(!fills('vinyl', { record: '#aa0002', style: 'in' }).sets.has('#aa0002'), '收在封套裡不畫唱片');
    assert.ok(fills('vinyl', { label: '#aa0003' }).sets.has('#aa0003'));
    assert.ok(fills('cassette', { shell: '#aa0004' }).sets.has('#aa0004'));
    const look = style => { const { f } = fills('cassette', { style }); return JSON.stringify([f.calls, f.sets]); };
    assert.notEqual(look('solid'), look('clear'), '透明殼用不同的顏色畫');
    const spine = disc => fills('cd', {}, disc).f.calls.filter(c => c[0] === 'fillText').map(c => c[1][0]);
    assert.deepEqual(spine({ name: '月光集' }), ['月光集'], '書脊上印專輯名');
    assert.deepEqual(spine(null), []);
});

test('AI 設計：提示詞教她給 disc；回覆的專輯資料經整理，其他商品帶 disc 會被丟掉', () => {
    const sys = buildDesignMessages({ charName: '小明', state: { balance: 300 } })[0].content;
    for (const k of DISC_KINDS) {
        const line = sys.split('\n').find(l => l.startsWith(`  - ${k}（${KINDS[k].name}）：bg 是`));
        assert.ok(line && line.includes('disc {"name":"專輯名","artist":"歌手","tracks":') && line.includes(`最多 ${MAX_TRACKS} 首`), k);
    }
    assert.ok(!sys.split('\n').find(l => l.startsWith('  - capsule（扭蛋）：bg 是')).includes('disc'), '玩具沒有曲目表');
    const r = parseDesignReply(JSON.stringify({ name: '月光唱片', kind: 'cd', bg: '#FFF8F0', parts: { box: '#112233' }, disc: { name: '月光集', artist: '小明', tracks: ['晚安曲', { name: '尾聲', sec: 190 }, '', 5] },
        layers: [{ type: 'emoji', text: '🌙', x: 0.5, y: 0.5 }] }));
    assert.deepEqual(r.design.disc.tracks, [{ name: '晚安曲', sec: 0 }, { name: '尾聲', sec: 190 }]);
    assert.equal(r.design.parts.box, '#112233');
    const none = parseDesignReply(JSON.stringify({ name: 'x', kind: 'vinyl', layers: [{ type: 'emoji', text: '🌙' }] })).design;
    assert.deepEqual(none.disc, emptyDisc(), '沒給 disc 就是空專輯');
    assert.equal('disc' in parseDesignReply(JSON.stringify({ name: 'x', kind: 'badge', disc: { name: 'x' }, layers: [{ type: 'emoji', text: '🌙' }] })).design, false);
});

test('圖鑑詳情頁：音樂周邊多一列「專輯」（名稱、歌手、曲目），沒填專輯就不列', () => {
    const item = disc => ({ id: 1, name: 'x', kind: 'cd', finish: 'plain', category: '其他', design: normalizeDesign({ kind: 'cd', disc }) });
    const row = rows => rows.find(([k]) => k === '專輯')?.[1];
    assert.equal(row(detailRows(item({ name: '月光集', artist: '小晴', tracks: ['A', 'B'] }))), '月光集（小晴）・共 2 首：A、B');
    assert.equal(row(detailRows(item(null))), undefined);
});
