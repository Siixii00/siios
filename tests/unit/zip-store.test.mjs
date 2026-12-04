import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { zipParts, crc32 } from '../../js/core/zip-store.js';

const concat = parts => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

// 最小的 zip 讀取器：照規格從尾端的目錄找回每個檔案（用來驗證我們寫的格式）
function readZip(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const end = bytes.length - 22;
    assert.equal(v.getUint32(end, true), 0x06054b50, '結尾記錄');
    const count = v.getUint16(end + 10, true), cdOffset = v.getUint32(end + 16, true);
    assert.equal(v.getUint32(end + 12, true) + cdOffset, end, '目錄大小＋位置剛好接到結尾');
    const files = [];
    let p = cdOffset;
    for (let i = 0; i < count; i++) {
        assert.equal(v.getUint32(p, true), 0x02014b50);
        const flag = v.getUint16(p + 8, true), method = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true);
        const size = v.getUint32(p + 24, true), nameLen = v.getUint16(p + 28, true), local = v.getUint32(p + 42, true);
        const name = new TextDecoder().decode(bytes.slice(p + 46, p + 46 + nameLen));
        assert.equal(v.getUint32(local, true), 0x04034b50);
        assert.equal(v.getUint16(local + 6, true), flag);
        assert.equal(v.getUint32(local + 14, true), crc);
        assert.equal(v.getUint32(local + 18, true), size);
        const dataStart = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
        files.push({ name, flag, method, crc, data: bytes.slice(dataStart, dataStart + size) });
        p += 46 + nameLen;
    }
    return files;
}

test('crc32 與 Node 內建的結果一致', () => {
    for (const s of ['', 'a', '123456789', 'hello world'.repeat(100)]) assert.equal(crc32(new TextEncoder().encode(s)), zlib.crc32(s));
    assert.equal(crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
    const big = Uint8Array.from({ length: 100000 }, (_, i) => (i * 31 + 7) & 255);
    assert.equal(crc32(big), zlib.crc32(big));
});

test('zipParts：多個檔案（含中文檔名、空檔案）打包後能照規格讀回，內容與檢查碼都對', () => {
    const files = [
        { name: '01 下雨的咖啡店.wav', data: Uint8Array.from({ length: 5000 }, (_, i) => i & 255) },
        { name: '02 第二首.wav', data: new Uint8Array(0) },
        { name: '03 c.wav', data: new TextEncoder().encode('RIFF....') }
    ];
    const out = readZip(concat(zipParts(files)));
    assert.deepEqual(out.map(f => f.name), files.map(f => f.name));
    out.forEach((f, i) => {
        assert.deepEqual(f.data, files[i].data);
        assert.equal(f.crc, crc32(files[i].data));
        assert.equal(f.method, 0, '只存放不壓縮');
        assert.equal(f.flag & 0x0800, 0x0800, '檔名是 UTF-8');
    });
});

test('zipParts：沒有檔案也是合法的空 zip；回傳的是一串 Uint8Array（可直接交給 Blob）', () => {
    const parts = zipParts([]);
    assert.ok(parts.every(p => p instanceof Uint8Array));
    assert.equal(concat(parts).length, 22);
    assert.deepEqual(readZip(concat(parts)), []);
    const data = new Uint8Array(1000);
    assert.ok(zipParts([{ name: 'a', data }]).includes(data), '資料不會被複製');
});
