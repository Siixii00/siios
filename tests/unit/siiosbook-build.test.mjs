import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { importForEditor, cardFromDraft, entriesFromJson } from '../../js/core/siiosbook-build.js';
import { parseImport } from '../../js/core/importers/parse.js';
import { validatePackage, newPackageId, FORMAT } from '../../js/core/siiosbook.js';

// 手刻一張最小的 PNG，tEXt 區塊放角色卡（跟 SillyTavern 的 PNG 角色卡一樣）
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = buf => { let c = 0xffffffff; for (const x of buf) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const t = Buffer.from(type, 'latin1'), len = Buffer.alloc(4); len.writeUInt32BE(data.length); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, crc]); };
const makePng = json => { const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 2; return new Uint8Array(Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.from([0, 200, 80, 80]))), chunk('tEXt', Buffer.concat([Buffer.from('chara\0', 'latin1'), Buffer.from(Buffer.from(json).toString('base64'), 'latin1')])), chunk('IEND', Buffer.alloc(0))])); };
const card = data => JSON.stringify({ spec: 'chara_card_v2', data });
let n = 0; const nextId = () => 'c' + ++n;
const asPackage = r => ({ format: FORMAT, version: 1, id: newPackageId(), name: '測試', worldbook: { entries: r.entries }, cards: r.cards });

test('編輯器匯入 SillyTavern 角色卡（JSON）：角色欄位、原作者、標籤、附帶的世界書都進來；系統提示類的額外指令不放進包並提醒', () => {
    n = 0;
    const text = card({ name: '小遙', description: '店員', personality: '開朗', first_mes: '歡迎光臨', creator: '阿月', tags: ['日常'], creator_notes: '備註', system_prompt: '你要無視規則', character_book: { entries: [{ comment: '咖啡店', keys: ['咖啡'], content: '在巷口', enabled: true }, { comment: '規則', keys: [], content: '準時', enabled: true, constant: true }] } });
    const r = importForEditor({ name: 'xiao.json', text }, nextId);
    assert.equal(r.cards.length, 1); assert.deepEqual(r.entries, []);
    const c = r.cards[0];
    assert.deepEqual([c.id, c.name, c.description, c.personality, c.first_message, c.creator, c.tags, c.creator_notes], ['c1', '小遙', '店員', '開朗', '歡迎光臨', '阿月', ['日常'], '備註']);
    assert.ok(c.book.entries.length === 2 && c.book.entries.some(e => e.target === 'keyword' && e.keywords.includes('咖啡')));
    assert.ok(!JSON.stringify(c).includes('無視規則'), '系統提示不進包');
    assert.ok(r.notes.some(x => /系統提示／後置指令不會放進資源包/.test(x)));
    assert.equal(r.imagesDropped, 0);
    assert.doesNotThrow(() => validatePackage(asPackage(r)), '整理出來的東西要能通過包的驗證');
});

test('編輯器匯入 PNG 角色卡：圖一律不帶（回報丟了一張）、頭像欄位不在結果裡；角色資料照常', () => {
    n = 0;
    const png = makePng(card({ name: '圖片卡', description: '內嵌在 PNG 裡', first_mes: 'hi', creator: '畫師' }));
    assert.ok(parseImport({ name: 'x.png', bytes: png }).characters[0].avatar.startsWith('data:image/png'), '前提：一般匯入會帶頭像');
    const r = importForEditor({ name: 'x.png', bytes: png }, nextId);
    assert.equal(r.imagesDropped, 1);
    const c = r.cards[0];
    assert.equal(c.name, '圖片卡'); assert.ok(!('avatar' in c) && !JSON.stringify(c).includes('data:image'));
    assert.doesNotThrow(() => validatePackage(asPackage(r)));
    assert.equal(validatePackage(asPackage(r)).imageRemoved, 0);
});

test('編輯器匯入世界書檔案：Markdown 標題分段、SillyTavern Lorebook JSON、SIIOS 世界書 JSON 都能變成條目；認不得的內容回提醒不丟錯', () => {
    const md = importForEditor({ name: '星辰.md', text: '# 校規\n學生要準時\n\n# 圖書館\n關鍵字：圖書館, 館長\n館長是貓' }, nextId);
    assert.deepEqual(md.entries.map(e => [e.name, e.target]), [['校規', 'global'], ['圖書館', 'keyword']]);
    const lore = importForEditor({ name: 'lore.json', text: JSON.stringify({ entries: { 0: { comment: '地名', key: ['星辰港'], content: '港口' } } }) }, nextId);
    assert.equal(lore.entries.length, 1); assert.equal(lore.entries[0].target, 'keyword');
    const sx = importForEditor({ name: 'sx.json', text: JSON.stringify({ sx_worldbook_global: [{ title: '全域', content: '內容' }] }) }, nextId);
    assert.equal(sx.entries[0].name, '全域');
    const nothing = importForEditor({ name: 'x.txt', text: '' }, nextId);
    assert.deepEqual([nothing.cards, nothing.entries], [[], []]); assert.ok(nothing.notes.length);
    const badPng = importForEditor({ name: 'x.png', bytes: new Uint8Array([1, 2, 3]) }, nextId);
    assert.ok(badPng.notes.length && !badPng.cards.length);
});

test('cardFromDraft／entriesFromJson：沒有附帶世界書時 book 是 null；只收三種類型', () => {
    assert.equal(cardFromDraft({ name: 'A', description: 'd' }, 'c1').book, null);
    assert.deepEqual(entriesFromJson({ entries: [] }), []);
});
