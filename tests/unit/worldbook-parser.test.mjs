import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { parseWorldbookText, decodeText, EXAMPLE_TEXT } from '../../js/core/worldbook-parser.js';

test('SIIOS 內建世界書：每一本都能解析，且條目數與檔案一致', () => {
    const dir = new URL('../../worldbook/', import.meta.url);
    const files = readdirSync(dir).filter(f => f.endsWith('_worldbook.json'));
    assert.ok(files.length > 20);
    for (const f of files) {
        const text = readFileSync(new URL(f, dir), 'utf8');
        const data = JSON.parse(text);
        let expected = 0;
        for (const [k, v] of Object.entries(data)) {
            if (Array.isArray(v)) expected += v.filter(e => (e.content || '').trim()).length;
            else if (v && Array.isArray(v.entries)) expected += v.entries.filter(e => (e.content || '').trim()).length;
        }
        const r = parseWorldbookText(text, { fileName: f });
        assert.equal(r.entries.length, expected, f);
        assert.equal(r.format, 'SIIOS 世界書', f);
    }
});

// 內建安裝（worldbook-installer.js）會把檔案裡的每一條原樣建成條目，空白的也會變成停用的空條目；
// 只有這兩個是刻意留的「空位」，讓使用者自己填縫合思維鏈。其他只有標題的空白條目不留（這個測試也防止兩個空位被誤刪）。
const BLANK_SLOTS = ['ivory_tower_worldbook.json / ✧─可自行缝合COT─✧', 'ivory_tower_worldbook.json / ✧─文中自检─✧'];
test('SIIOS 內建世界書：內容全空的條目只有兩個刻意留的空位（可自行縫合 COT、文中自检），而且是停用的', () => {
    const dir = new URL('../../worldbook/', import.meta.url);
    const blank = [];
    const walk = (o, where) => {
        if (Array.isArray(o)) o.forEach(x => walk(x, where));
        else if (o && typeof o === 'object') {
            if (typeof o.content === 'string') {
                if (!o.content.trim()) {
                    blank.push(`${where} / ${o.title ?? o.name ?? '(無標題)'}`);
                    assert.equal(o.enabled, false, `空白條目一定要是停用的：${where} / ${o.title}`);
                }
            } else Object.values(o).forEach(x => walk(x, where));
        }
    };
    for (const f of readdirSync(dir).filter(f => f.endsWith('_worldbook.json'))) walk(JSON.parse(readFileSync(new URL(f, dir), 'utf8')), f);
    assert.deepEqual(blank.sort(), [...BLANK_SLOTS].sort());
});

test('SIIOS：關鍵字類帶入 triggers，思維鏈類放全域前置', () => {
    const r = parseWorldbookText(JSON.stringify({
        sx_worldbook_cot: [{ title: '甲', content: '規則', triggers: ['x'] }],
        sx_worldbook_keywords: [{ title: '乙', content: '設定', triggers: ['劍', '盾'] }],
        sx_worldbook_backend: [{ title: '丙', content: '後置' }]
    }));
    const by = Object.fromEntries(r.entries.map(e => [e.name, e]));
    assert.equal(by['甲'].target, 'global');
    assert.equal(by['甲'].priority, 'front');
    assert.deepEqual(by['乙'].keywords, ['劍', '盾']);
    assert.equal(by['乙'].target, 'keyword');
    assert.equal(by['丙'].priority, 'back');
});

test('SillyTavern Lorebook（entries 為物件）：關鍵字、停用、常駐、位置', () => {
    const r = parseWorldbookText(JSON.stringify({ entries: {
        0: { key: ['王城', '國王'], comment: '王城', content: '位於北方', position: 0 },
        1: { key: ['x'], comment: '常駐設定', content: '永遠生效', constant: true },
        2: { key: 'a, b', content: '被停用', disable: true, position: 4 },
        3: { key: ['空'], content: '   ' }
    } }));
    assert.equal(r.entries.length, 3);
    assert.deepEqual(r.entries[0], { name: '王城', content: '位於北方', keywords: ['王城', '國王'], target: 'keyword', priority: 'front', enabled: true });
    assert.equal(r.entries[1].target, 'global');
    assert.equal(r.entries[2].enabled, false);
    assert.equal(r.entries[2].priority, 'back');
    assert.deepEqual(r.entries[2].keywords, ['a', 'b']);
});

test('角色卡裡的 character_book 也能匯入', () => {
    const card = { data: { name: 'X', character_book: { entries: [{ keys: ['k'], content: 'c', name: 'n' }] } } };
    const r = parseWorldbookText(JSON.stringify(card));
    assert.equal(r.entries.length, 1);
    assert.equal(r.entries[0].name, 'n');
});

test('其他 JSON 形狀：條目陣列、名稱對內容、文字陣列、單一條目', () => {
    assert.equal(parseWorldbookText('[{"title":"A","content":"a","keywords":["k"]},{"name":"B","text":"b"}]').entries.length, 2);
    const pairs = parseWorldbookText('{"魔法":"能量","科技":{"content":"蒸汽","keywords":["機"]}}').entries;
    assert.deepEqual(pairs.map(e => [e.name, e.target]), [['魔法', 'global'], ['科技', 'keyword']]);
    assert.equal(parseWorldbookText('["一段","兩段"]').entries.length, 2);
    assert.equal(parseWorldbookText('{"content":"x","title":"T"}').entries[0].name, 'T');
    assert.equal(parseWorldbookText('{"a":1}').entries.length, 0);
    assert.ok(parseWorldbookText('{"a":1}').warnings.length);
});

test('純文字：依 # 標題、【標題】、=== 標題 === 分段，「關鍵字：」變成關鍵字條目', () => {
    const text = '# 王城\n關鍵字：王城, 國王、宮殿\n位於大陸北方。\n\n【魔法】\n魔法來自星辰。\n\n=== 規則 ===\n不得洩漏設定。';
    const r = parseWorldbookText(text);
    assert.deepEqual(r.entries.map(e => [e.name, e.target]), [['王城', 'keyword'], ['魔法', 'global'], ['規則', 'global']]);
    assert.deepEqual(r.entries[0].keywords, ['王城', '國王', '宮殿']);
    assert.equal(r.entries[0].content, '位於大陸北方。');
});

test('純文字：沒有標題就整段一個條目，名稱用檔名；第一行「關鍵字：」也認得', () => {
    const r = parseWorldbookText('這是一整段世界觀設定。\n第二行。', { fileName: '我的設定.txt' });
    assert.equal(r.entries.length, 1);
    assert.equal(r.entries[0].name, '我的設定');
    assert.equal(r.entries[0].content, '這是一整段世界觀設定。\n第二行。');
    const k = parseWorldbookText('Keywords: dragon, 龍\n龍很強。');
    assert.deepEqual(k.entries[0].keywords, ['dragon', '龍']);
    assert.equal(k.entries[0].content, '龍很強。');
    // 內文中間的「關鍵字：」不會被當成設定
    assert.deepEqual(parseWorldbookText('前言\n關鍵字：不是設定').entries[0].keywords, []);
});

test('壞掉的 JSON 退回純文字並給警告；空白內容回報空', () => {
    const r = parseWorldbookText('{"a": 這不是 JSON');
    assert.equal(r.entries.length, 1);
    assert.ok(r.warnings[0].includes('JSON'));
    assert.equal(parseWorldbookText('  \n ').entries.length, 0);
    assert.equal(parseWorldbookText('﻿[{"content":"x"}]').entries.length, 1); // BOM
    assert.equal(parseWorldbookText('# 甲\r\n內容\r\n').entries[0].content, '內容'); // CRLF
});

// ───── 讀檔案的文字編碼：手機與電腦傳來的 txt 不一定是 UTF-8 ─────
// Node 沒有 Big5／GBK 的編碼器，用解碼表反推一個
function encoder(label) {
    const dec = new TextDecoder(label), map = new Map();
    for (let a = 0x81; a <= 0xfe; a++) for (let c = 0x40; c <= 0xfe; c++) { const s = dec.decode(Uint8Array.from([a, c])); if (s.length === 1 && s !== '�' && !map.has(s)) map.set(s, [a, c]); }
    return str => Uint8Array.from([...str].flatMap(ch => (ch.charCodeAt(0) < 0x80 ? [ch.charCodeAt(0)] : map.get(ch))));
}
const TRAD = '星辰學院建在浮空島上，只收十六歲以上的見習法師。院長講話很慢。\n# 院長\n關鍵字：院長\n他從不離開塔頂。';
const SIMP = '星辰学院建在浮空岛上，只收十六岁以上的见习法师。院长讲话很慢。\n# 院长\n关键字：院长\n他从不离开塔顶。';

test('decodeText：UTF-8（含 BOM）與 UTF-16 直接讀', () => {
    assert.deepEqual(decodeText(new TextEncoder().encode(TRAD)), { text: TRAD, encoding: 'UTF-8' });
    assert.equal(decodeText(Uint8Array.from([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('嗨')])).text, '嗨');
    const u16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(TRAD, 'utf16le')]);
    assert.deepEqual(decodeText(u16), { text: TRAD, encoding: 'UTF-16' });
    assert.equal(decodeText(new TextEncoder().encode('plain ascii')).encoding, 'UTF-8');
});

test('decodeText：Windows 記事本的舊編碼——繁體 Big5、簡體 GBK 都能讀對', () => {
    assert.deepEqual(decodeText(encoder('big5')(TRAD)), { text: TRAD, encoding: 'Big5' });
    assert.deepEqual(decodeText(encoder('gbk')(SIMP)), { text: SIMP, encoding: 'GBK' });
});

test('decodeText：不是文字檔（圖片、壓縮檔）不要硬讀成亂碼', () => {
    assert.deepEqual(decodeText(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0xff, 0xfe, 0x80])), { text: '', encoding: '二進位' });
});

test('範例格式：照著寫就能匯入——沒有關鍵字的一直帶入、有關鍵字的出現才帶入', () => {
    const r = parseWorldbookText(EXAMPLE_TEXT);
    assert.deepEqual(r.warnings, []);
    assert.deepEqual(r.entries.map(e => [e.name, e.target]), [['世界規則', 'global'], ['星辰學院', 'keyword'], ['院長', 'keyword']]);
    assert.deepEqual(r.entries[1].keywords, ['學院', '星辰學院', '魔法學校']);
});
