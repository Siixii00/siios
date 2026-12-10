// iPhone 模擬測試的共用工具：開 App、種資料、進 3D、讀畫面的像素摘要
import { boot2 } from './qa-boot.mjs';
export const item = (id, name, kind, finish, cat) => `{ id: ${id}, name: '${name}', category: '${cat}', rarity: 'common', price: 30, addedAt: new Date().toISOString(), design: { v: 1, kind: '${kind}', finish: '${finish}', bg: '#fff8f0', layers: [{ id: 1, type: 'emoji', text: '🌙', x: 0.5, y: 0.45, scale: 2, rot: 0, opacity: 1 }] } }`;
export const ITEMS = [item(1, '月亮徽章', 'badge', 'laser', '徽章'), item(2, '月亮杯', 'mug', 'plain', '其他'), item(3, '月亮公仔', 'figure', 'plain', '其他'), item(4, '月亮立牌', 'standee', 'glitter', '立牌'), item(5, '月亮海報', 'poster', 'plain', '其他')];

export function tools(b) {
    const ev = js => b.eval(js);
    const click = t => ev(`(() => { const e = [...document.querySelectorAll('button,summary')].filter(x => x.getBoundingClientRect().width > 0).find(x => x.textContent.trim() === ${JSON.stringify(t)}); if (!e) return 'no:' + ${JSON.stringify(t)}; e.click(); return 'ok'; })()`);
    const stats = async sel => {
        const buf = await b.page.locator(sel).first().screenshot({ type: 'png' });
        return b.page.evaluate(async b64 => {
            const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
            const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
            const d = x.getImageData(0, 0, c.width, c.height).data, bg = [d[0], d[1], d[2]]; let diff = 0; const sum = [0, 0, 0], n = d.length / 4;
            for (let i = 0; i < d.length; i += 4) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 30) diff++; }
            const s = document.createElement('canvas'); s.width = 16; s.height = 16; const sx = s.getContext('2d'); sx.drawImage(img, 0, 0, 16, 16);
            const sd = sx.getImageData(0, 0, 16, 16).data, sig = []; for (let i = 0; i < sd.length; i += 4) sig.push(0.3 * sd[i] + 0.59 * sd[i + 1] + 0.11 * sd[i + 2]);
            return { w: c.width, h: c.height, nonBg: +(diff / n).toFixed(3), mean: sum.map(v => Math.round(v / n)), sig };
        }, buf.toString('base64'));
    };
    const dist = (a, c) => +(a.sig.reduce((s, v, i) => s + Math.abs(v - c.sig[i]), 0) / a.sig.length).toFixed(2);
    return { ev, click, stats, dist };
}

// 開 App 並種好資料；safe 例：[59,0,34,0]（上右下左，模擬 iPhone 的瀏海與底部橫條）會把所有 CSS 裡的 env(safe-area-inset-*) 換成固定值
export async function prepare(b, { safe = null, url = 'http://localhost:8091/siios/', hook = true } = {}) {
    if (safe) {
        const [t, r, bo, l] = safe;
        await b.context.route(/\.css(\?.*)?$/, async route => {
            const res = await route.fetch(); let body = await res.text();
            body = body.replace(/env\(safe-area-inset-top[^)]*\)/g, t + 'px').replace(/env\(safe-area-inset-right[^)]*\)/g, r + 'px').replace(/env\(safe-area-inset-bottom[^)]*\)/g, bo + 'px').replace(/env\(safe-area-inset-left[^)]*\)/g, l + 'px');
            await route.fulfill({ response: res, body });
        });
    }
    await boot2(b, { url });
    await b.eval(`(async () => { const { SettingsDB: S } = await import('/siios/js/db.js'); await S.set('onboarding_state', { done: true, how: 'existing', at: Date.now() }); await S.set('guzi_items', [${ITEMS.join(',')}]);
      window.__dl = []; if (${hook}) HTMLAnchorElement.prototype.click = function () { window.__dl.push({ href: this.href, name: this.download }); }; })()`);
}

export async function open3dDesign(b) {
    const { ev, click } = tools(b);
    await ev(`location.hash = '#/guzi-guide'`); await b.sleep(1500);
    await click('設計'); await b.sleep(900); await click('3D'); await b.sleep(3500);
}
export async function open3dDetail(b, name, cat) {
    const { ev, click } = tools(b);
    await ev(`location.hash = '#/guzi-guide'`); await b.sleep(1500);
    await click('圖鑑'); await b.sleep(900);
    await ev(`[...document.querySelectorAll('button')].find(x => x.textContent.trim().startsWith(${JSON.stringify(cat)})).click()`); await b.sleep(500);
    await ev(`[...document.querySelectorAll('.item-list .item-row')].find(r => r.textContent.includes(${JSON.stringify(name)})).click()`); await b.sleep(1200);
    await click('3D'); await b.sleep(3500);
}
export function checker() {
    let bad = 0;
    const check = (label, ok, extra = '') => { if (!ok) bad++; console.log(ok ? 'PASS' : 'FAIL', label, extra); };
    return { check, summary: () => { console.log(bad ? `有 ${bad} 項失敗` : '全部通過'); return bad; } };
}
export const realErrors = b => b.logs.filter(l => (l.type === 'error' || /Shader|THREE\./.test(l.text)) && !/ERR_|Failed to load resource|tailwind|SW\]|favicon|Button failed to load/.test(l.text)); // 「Button failed to load」是 macOS 版 WebKit 內建影片控制鈕的雜訊
