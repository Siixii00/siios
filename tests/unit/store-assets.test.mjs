import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const root = new URL('../../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8').replace(/\r\n/g, '\n');
const manifest = JSON.parse(read('manifest.json'));
const local = u => u.replace(/^\/siios\//, '');

// 讀 PNG：尺寸、色彩型態；needAlpha 時把每個像素解開，檢查是不是每個像素都不透明
function readPng(file, needAlpha = false) {
    const buf = readFileSync(new URL(file, root));
    assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${file} 不是 PNG`);
    let o = 8, w = 0, h = 0, depth = 0, type = 0; const idat = [];
    while (o < buf.length) {
        const len = buf.readUInt32BE(o), name = buf.toString('ascii', o + 4, o + 8), data = buf.subarray(o + 8, o + 8 + len);
        if (name === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; type = data[9]; }
        if (name === 'IDAT') idat.push(data);
        o += 12 + len;
    }
    const out = { w, h, type, depth, opaque: type !== 6 && type !== 4 && type !== 3 };
    if (needAlpha && (type === 6 || type === 4) && depth === 8) {
        const bpp = type === 6 ? 4 : 2, stride = w * bpp, raw = inflateSync(Buffer.concat(idat));
        let prev = Buffer.alloc(stride), minAlpha = 255;
        for (let y = 0; y < h; y++) {
            const f = raw[y * (stride + 1)], line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
            for (let x = 0; x < stride; x++) {
                const a = x >= bpp ? line[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
                if (f === 1) line[x] = (line[x] + a) & 255;
                else if (f === 2) line[x] = (line[x] + b) & 255;
                else if (f === 3) line[x] = (line[x] + ((a + b) >> 1)) & 255;
                else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); line[x] = (line[x] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; }
            }
            for (let x = bpp - 1; x < stride; x += bpp) if (line[x] < minAlpha) minAlpha = line[x];
            prev = line;
        }
        out.opaque = minAlpha === 255; out.minAlpha = minAlpha;
    }
    return out;
}
const between = (text, name) => text.split(`<!-- ${name}:start -->`)[1].split(`<!-- ${name}:end -->`)[0].trim();

test('manifest：有 id、中文描述、可遮罩圖示與一般圖示分開（不再用 "any maskable" 同一張圖）', () => {
    assert.equal(manifest.id, '/siios/');
    assert.ok(/[一-鿿]/.test(manifest.description) && manifest.description.length <= 160);
    assert.ok(manifest.icons.every(i => i.purpose !== 'any maskable'));
    const maskable = manifest.icons.filter(i => i.purpose === 'maskable'), any = manifest.icons.filter(i => i.purpose === 'any' && i.type === 'image/png');
    assert.equal(maskable.length, 1); assert.ok(any.some(i => i.sizes === '192x192') && any.some(i => i.sizes === '512x512'));
    assert.deepEqual(manifest.categories, ['entertainment', 'lifestyle', 'social']);
});

test('manifest 的每個 PNG 圖示：檔案存在，實際尺寸和宣告的一樣', () => {
    for (const i of manifest.icons.filter(i => i.type === 'image/png')) {
        const p = readPng(local(i.src)), [w, h] = i.sizes.split('x').map(Number);
        assert.deepEqual([p.w, p.h], [w, h], i.src);
    }
});

test('不透明的圖示（App Store 1024、iOS 主畫面 180、可遮罩 512）：尺寸正確、每個像素都不透明（透明角落在 iOS 會變黑角）', () => {
    for (const [f, size] of [['assets/icons/icon-1024.png', 1024], ['assets/icons/apple-touch-icon-180.png', 180], ['assets/icons/icon-maskable-512.png', 512]]) {
        const p = readPng(f, true);
        assert.deepEqual([p.w, p.h], [size, size], f);
        assert.ok(p.opaque, `${f} 有透明的像素（最小 alpha ${p.minAlpha}）`);
    }
    // 對照：一般圖示（圓角）本來就有透明角落
    assert.equal(readPng('assets/icons/icon-512.png', true).opaque, false);
    assert.ok(read('index.html').includes('rel="apple-touch-icon" sizes="180x180" href="/siios/assets/icons/apple-touch-icon-180.png"'));
});

test('manifest 的截圖：至少 2 張、檔案存在、尺寸和宣告一致、符合 Play／Chrome 的限制（邊長 320～3840、長邊不超過短邊的 2.3 倍）、有說明', () => {
    assert.ok(manifest.screenshots.length >= 2);
    for (const s of manifest.screenshots) {
        const p = readPng(local(s.src)), [w, h] = s.sizes.split('x').map(Number);
        assert.deepEqual([p.w, p.h], [w, h], s.src);
        assert.ok(Math.min(w, h) >= 320 && Math.max(w, h) <= 3840 && Math.max(w, h) / Math.min(w, h) <= 2.3, s.src);
        assert.equal(s.form_factor, 'narrow'); assert.ok(s.label && s.label.length <= 40);
    }
});

test('商店截圖與特色圖：iOS 6.7 吋 1290×2796（6 張）、Android 1080×2160（長邊剛好是短邊的 2 倍，Play 的上限）、特色圖 1024×500', () => {
    for (let n = 1; n <= 6; n++) {
        const ios = readPng(`docs/store/screenshots/ios-6.7/0${n}-${['home', 'chats', 'chat', 'worldinfo', 'farm', 'settings'][n - 1]}.png`);
        const and = readPng(`docs/store/screenshots/android/0${n}-${['home', 'chats', 'chat', 'worldinfo', 'farm', 'settings'][n - 1]}.png`);
        assert.deepEqual([ios.w, ios.h], [1290, 2796]); assert.deepEqual([and.w, and.h], [1080, 2160]);
    }
    const g = readPng('docs/store/feature-graphic-1024x500.png'); assert.deepEqual([g.w, g.h], [1024, 500]);
});

test('index.html 有中文的 <meta name="description">（不超過 160 字）', () => {
    const m = read('index.html').match(/<meta name="description" content="([^"]+)"/);
    assert.ok(m && /[一-鿿]/.test(m[1]) && m[1].length <= 160, m?.[1]);
    assert.equal(m[1], manifest.description);
});

test('商店文字：短描述 ≤ 80 字、完整描述 ≤ 4000 字、關鍵字 ≤ 100 字元；寫了不追蹤、自備 AI 金鑰、AI 內容免責與隱私權政策網址', () => {
    const doc = read('docs/STORE_LISTING.md');
    const short = between(doc, 'short'), long = between(doc, 'long'), kw = between(doc, 'keywords');
    assert.ok([...short].length <= 80, `短描述 ${[...short].length} 字`);
    assert.ok([...long].length <= 4000, `完整描述 ${[...long].length} 字`);
    assert.ok(kw.length <= 100, `關鍵字 ${kw.length} 字元`);
    for (const must of ['沒有帳號、廣告或分析追蹤程式', '自備 AI 服務', 'AI 生成', '虛構', '18 歲', '虛擬', '不是各平台的官方 App', 'CC BY-NC 4.0'])
        assert.ok(long.includes(must), `完整描述應該提到「${must}」`);
    for (const u of ['https://siios-disclaimer.pages.dev/#privacy', 'https://siios-disclaimer.pages.dev/#terms', 'https://siixii00.github.io/siios/credits.html'])
        assert.ok(doc.includes(u));
    assert.ok(existsSync(new URL('legal-site/public/index.html', root)) && existsSync(new URL('legal-site/public/legal-sc.html', root)) && existsSync(new URL('credits.html', root)));
});
