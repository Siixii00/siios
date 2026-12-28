// 書庫的貼圖與字體網址：貼圖只收內嵌點陣圖，字體只收 https 下載網址（書庫不存字型檔）
import test from 'node:test';
import assert from 'node:assert/strict';
import { FORMAT, LIMITS, SiiosBookError, newPackageId, validatePackage, contentFingerprint, assessPackageRisk } from '../../js/core/siiosbook.js';
import { mergeStickers } from '../../js/core/siiosbook-install.js';
import { downloadFont } from '../../js/core/user-font.js';
import { findReservedCards } from '../../books-site/public/app/reserved.js';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const pkg = (over = {}) => ({ format: FORMAT, version: 1, id: newPackageId(), revision: 1, name: '貓貓包', author: '阿月', ...over });
const bad = (over, re) => assert.throws(() => validatePackage(pkg(over)), e => e instanceof SiiosBookError && re.test(e.details.join('|')), re.source);
const sticker = (name = '開心', src = PNG) => ({ name, src });
const font = (name = '手寫體', url = 'https://fonts.example/a.woff2') => ({ name, url });

test('只有貼圖或只有字體的包也合格；沒放的包不會多出這兩個欄位', () => {
    const s = validatePackage(pkg({ stickers: [{ ...sticker(' 開心 '), extra: 1 }] })).package;
    assert.deepEqual(s.stickers, [{ name: '開心', src: PNG }]);
    assert.deepEqual(validatePackage(pkg({ fonts: [font()] })).package.fonts, [font()]);
    const plain = validatePackage(pkg({ worldbook: { entries: [{ name: 'A', content: 'x', target: 'global' }] } })).package;
    assert.equal('stickers' in plain, false); assert.equal('fonts' in plain, false);
});

test('貼圖只收內嵌的 png／jpeg／gif／webp：外部網址、SVG、夾帶引號的都不收', () => {
    for (const src of ['https://x.example/a.png', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:text/html;base64,PGI+', 'data:image/png;base64,AA" onerror="x', ''])
        bad({ stickers: [sticker('a', src)] }, /不是可以用的圖片/);
    bad({ stickers: [sticker('')] }, /沒有名稱/);
    bad({ stickers: [sticker('字'.repeat(21))] }, /名稱超過 20 字/);
    bad({ stickers: [sticker('a', 'data:image/png;base64,' + 'A'.repeat(1_400_000))] }, /太大/);
    bad({ stickers: Array.from({ length: LIMITS.stickers + 1 }, () => sticker()) }, /貼圖超過 100 張/);
    bad({ stickers: 'x' }, /stickers 不是物件清單/);
});

test('字體只收 https 下載網址：http、javascript:、帶帳密的都不收', () => {
    for (const url of ['http://fonts.example/a.ttf', 'javascript:alert(1)', 'https://u:p@fonts.example/a.ttf', 'a.ttf', ''])
        bad({ fonts: [font('a', url)] }, /https/);
    bad({ fonts: [font('')] }, /沒有名稱/);
    bad({ fonts: Array.from({ length: LIMITS.fonts + 1 }, () => font()) }, /字體超過 20 個/);
});

test('內容指紋算貼圖的圖和字體網址，改名字躲不掉', async () => {
    const fp = async over => contentFingerprint(validatePackage(pkg(over)).package);
    const a = await fp({ stickers: [sticker()], fonts: [font()] });
    assert.equal(await fp({ name: '改名', stickers: [sticker('別的名字')], fonts: [font('別的')] }), a);
    assert.notEqual(await fp({ stickers: [sticker('開心', 'data:image/png;base64,AAAA')], fonts: [font()] }), a);
    assert.notEqual(await fp({ stickers: [sticker()], fonts: [font('手寫體', 'https://fonts.example/b.woff2')] }), a);
});

test('貼圖和字體的名稱也要過未成年性內容的掃描', () => {
    for (const over of [{ stickers: [sticker('小學生做愛')] }, { fonts: [font('小學生做愛')] }])
        assert.equal(assessPackageRisk(validatePackage(pkg(over)).package).blocked, true, JSON.stringify(Object.keys(over)));
});

test('艾爾海森：貼圖、字體的名稱，以及貼圖包的書名／簡介出現他的名字都擋', () => {
    const p = over => ({ name: '一包', description: '', cards: [], ...over });
    assert.deepEqual(findReservedCards(p({ stickers: [sticker('アルハイゼン'), sticker('貓')] })), ['アルハイゼン']);
    assert.deepEqual(findReservedCards(p({ fonts: [font('Alhaitham 手寫')] })), ['Alhaitham 手寫']);
    assert.deepEqual(findReservedCards(p({ name: '艾爾海森貼圖', stickers: [sticker()] })), ['艾爾海森貼圖']);
    assert.deepEqual(findReservedCards(p({ description: '알하이탐 팬', stickers: [sticker()] })), ['一包']);
    assert.deepEqual(findReservedCards(p({ name: '艾爾海森的背景', fonts: [font()] })), [], '沒有貼圖的包，書名不擋');
});

test('加進自己的貼圖：同一張圖不重複、超過上限的不加', () => {
    const mine = [{ id: 'cs_1', name: '舊', src: 'data:a' }];
    const r = mergeStickers(mine, [{ name: '舊的同一張', src: 'data:a' }, { name: '新1', src: 'data:b' }, { name: '新2', src: 'data:c' }], 2);
    assert.equal(r.added, 1); assert.equal(r.full, 1);
    assert.deepEqual(r.list.map(s => s.name), ['新1', '舊']);
    assert.match(r.list[0].id, /^cs_/);
});

const res = (bytes, { ok = true, status = 200, length } = {}) => ({ ok, status, headers: { get: () => (length ?? String(bytes.length)) }, arrayBuffer: async () => Uint8Array.from(bytes).buffer });
const WOFF2 = [0x77, 0x4f, 0x46, 0x32, 0, 0];

test('下載字體：認檔頭決定副檔名；不帶 cookie 與來源網址', async () => {
    let init;
    const f = await downloadFont('手寫體', 'https://fonts.example/download?id=1', { fetchImpl: async (_u, i) => { init = i; return res(WOFF2); } });
    assert.equal(f.name, '手寫體.woff2'); assert.equal(f.size, 6); assert.equal((await f.arrayBuffer()).byteLength, 6);
    assert.equal(init.credentials, 'omit'); assert.equal(init.referrerPolicy, 'no-referrer');
    for (const [head, ext] of [[[0, 1, 0, 0], 'ttf'], [[0x4f, 0x54, 0x54, 0x4f], 'otf'], [[0x77, 0x4f, 0x46, 0x46], 'woff']])
        assert.equal((await downloadFont('a', 'https://x.example/f', { fetchImpl: async () => res(head) })).name, 'a.' + ext);
});

test('下載字體失敗要講人話：不是 https、被 CORS 擋、網站回錯誤、抓到網頁、太大', async () => {
    const go = (fetchImpl, url = 'https://x.example/f') => downloadFont('a', url, { fetchImpl });
    await assert.rejects(go(async () => res(WOFF2), 'http://x.example/f'), /https/);
    await assert.rejects(go(async () => { throw new TypeError('Failed to fetch'); }), /不讓別的網頁直接下載.*外觀/);
    await assert.rejects(go(async () => res([], { ok: false, status: 404 })), /404/);
    await assert.rejects(go(async () => res([...'<!doc'].map(c => c.charCodeAt(0)))), /不是字型檔/);
    await assert.rejects(go(async () => res(WOFF2, { length: String(31 * 1024 * 1024) })), /太大/);
});
