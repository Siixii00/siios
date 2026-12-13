// 產生商店／安裝用的圖片：App 圖示（1024 不透明、可遮罩 512、iOS 主畫面 180）、Chrome 外掛圖示（16／48／128，放在 activity-extension/assets/）、手機截圖（iOS 6.7 吋、Android）、Play 的特色圖。
// 要先有 Playwright（不是本專案的相依套件）：npm i --no-save playwright && npx playwright install webkit chromium
// 用法：node scripts/store/capture-store-assets.mjs [icons] [shots] [graphic]   （不加參數＝全部）
//   沒有 Playwright 的 Chromium 時，可用 CHROME_PATH=C:/Program Files/Google/Chrome/Application/chrome.exe 指定 Chrome
// 截圖用的是這支程式自己建的示範資料（虛構的使用者與角色、SVG 頭像），不含任何真實資料。
// 之後如果桌面 App 的名稱或外觀改了（例如清單第 7 項），重跑這支就會重拍。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { webkit, chromium, devices } from 'playwright';

const ROOT = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const want = new Set(process.argv.slice(2).length ? process.argv.slice(2) : ['icons', 'shots', 'graphic']);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

// ── 圖示：以 assets/icons/icon-512.png（現在主畫面用的那一張）為準，把四個透明的圓角補成同色的實心背景（商店與系統自己會裁圓角；
//    有透明角落的圖示在 iOS 會變成黑角）。1024 是從 512 放大的，沒有原始向量檔；maskable 把圖案縮到 90%，留出安全區。 ──
const ICONS = [['icon-1024.png', 1024, 1], ['icon-maskable-512.png', 512, 0.9], ['apple-touch-icon-180.png', 180, 1]];
const EXT_ICON_SIZES = [16, 48, 128];

// ── 截圖 ──
const SHOTS = [['home', '桌面', '/home'], ['chats', '聊天列表', '/chats'], ['chat', '聊天室', '/chat/{chat}'], ['worldinfo', '世界書', '/world-info'], ['farm', '農場', '/farm'], ['settings', '設定', '/settings']];
const PROFILES = {
    ios: { dir: 'docs/store/screenshots/ios-6.7', engine: webkit, ctx: { ...devices['iPhone 15 Pro Max'], viewport: { width: 430, height: 932 } } }, // 430×932 @3 = 1290×2796（App Store 6.7 吋；Playwright 預設只有 739 高，要明確指定整個螢幕）
    android: { dir: 'docs/store/screenshots/android', engine: chromium, ctx: { ...devices['Pixel 7'], viewport: { width: 360, height: 720 }, deviceScaleFactor: 3 } } // 1080×2160（長邊不超過短邊的 2 倍：Play 的規定）
};

function serve() {
    return new Promise(resolve => {
        const srv = http.createServer((req, res) => {
            let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
            if (!p.startsWith('/siios/')) { res.writeHead(404); return res.end(); }
            p = p.slice('/siios/'.length) || 'index.html'; if (p.endsWith('/')) p += 'index.html';
            const f = path.join(ROOT, p);
            if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
            fs.readFile(f, (e, buf) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(buf); });
        }).listen(0, () => resolve(srv));
    });
}
const launch = engine => engine.launch({ headless: true, ...(engine === chromium && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function renderIcons(browser, base) {
    const page = await (await browser.newContext({ deviceScaleFactor: 1 })).newPage();
    await page.goto(base + 'assets/icons/icon-template.html', { waitUntil: 'domcontentloaded' }); // 同一個來源，canvas 才讀得到圖
    for (const [name, size, k] of ICONS) {
        const dataUrl = await page.evaluate(async ({ src, size, k }) => {
            const img = new Image(); img.src = src; await img.decode();
            const probe = document.createElement('canvas'); probe.width = probe.height = img.width; const pc = probe.getContext('2d'); pc.drawImage(img, 0, 0);
            const [r, g, b] = pc.getImageData(8, img.height >> 1, 1, 1).data; // 原圖左邊緣中間的背景色
            const c = document.createElement('canvas'); c.width = c.height = size; const ctx = c.getContext('2d');
            ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.fillRect(0, 0, size, size);
            ctx.imageSmoothingQuality = 'high'; const s = size * k; ctx.drawImage(img, (size - s) / 2, (size - s) / 2, s, s);
            return c.toDataURL('image/png');
        }, { src: base + 'assets/icons/icon-512.png', size, k });
        fs.writeFileSync(path.join(ROOT, 'assets/icons', name), Buffer.from(dataUrl.split(',')[1], 'base64'));
        console.log('圖示', name, `${size}×${size}`);
    }
    // Chrome 外掛（activity-extension/manifest.json）用的 16／48／128：同一張圖縮小，保留圓角的透明處；一次縮一半，小尺寸才不會鋸齒
    for (const size of EXT_ICON_SIZES) {
        const dataUrl = await page.evaluate(async ({ src, size }) => {
            const img = new Image(); img.src = src; await img.decode();
            let cur = img, w = img.width;
            while (w / 2 > size) { w = Math.round(w / 2); const t = document.createElement('canvas'); t.width = t.height = w; const tc = t.getContext('2d'); tc.imageSmoothingQuality = 'high'; tc.drawImage(cur, 0, 0, w, w); cur = t; }
            const c = document.createElement('canvas'); c.width = c.height = size; const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(cur, 0, 0, size, size);
            return c.toDataURL('image/png');
        }, { src: base + 'assets/icons/icon-512.png', size });
        fs.mkdirSync(path.join(ROOT, 'activity-extension/assets'), { recursive: true });
        fs.writeFileSync(path.join(ROOT, 'activity-extension/assets', `icon${size}.png`), Buffer.from(dataUrl.split(',')[1], 'base64'));
        console.log('外掛圖示', `activity-extension/assets/icon${size}.png`, `${size}×${size}`);
    }
    await page.close();
}

// 第一次開啟 → 年齡確認（填成年的生日）→ 關掉新手引導 → 等鎖定畫面 → 解鎖
async function boot(page, base) {
    await page.goto(base, { waitUntil: 'load' }); await sleep(3000);
    if (await page.evaluate(`!!document.getElementById('ag-y')`)) {
        await page.evaluate(`(() => { const set = (id, v) => { const s = document.getElementById(id); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); }; set('ag-y', '1995'); set('ag-m', '6'); set('ag-d', '15'); [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '確認').click(); })()`);
        await sleep(2500);
    }
    for (let i = 0; i < 12; i++) { if (await page.evaluate(`!!document.getElementById('ob')`)) { await page.evaluate(`document.querySelector('#ob [data-ob=close]')?.click()`); await sleep(800); break; } await sleep(300); }
    for (let i = 0; i < 120 && !(await page.evaluate(`!!document.querySelector('.lock-unlock-hint') && window.App?.isLocked === true`)); i++) await sleep(250);
    for (let round = 0; round < 3; round++) {
        await page.evaluate(`(async () => { if (window.App?.isLocked) await window.App.unlock(); })()`); await sleep(round ? 2500 : 5500);
        if (!(await page.evaluate(`!!document.querySelector('.lock-unlock-hint') || window.App?.isLocked === true || !window.App`))) break;
        for (let i = 0; i < 40 && !(await page.evaluate(`!!document.querySelector('.lock-unlock-hint') && window.App?.isLocked === true`)); i++) await sleep(250);
    }
}

const SEED = base => `(async () => {
  const P = new URL(${JSON.stringify(base)}).pathname, db = await import(P + 'js/db.js'), d = await db.initDB();
  for (const s of ['chats', 'messages', 'characters', 'users']) await d.clear(s);
  const av = (ch, c1, c2) => 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/><text x="100" y="132" font-size="96" text-anchor="middle" fill="white" font-family="sans-serif">' + ch + '</text></svg>');
  const u = await db.UsersDB.create({ name: '小遙', personality: '溫柔、有點慢熱', avatar: av('遙', '#8EC5FC', '#E0C3FC') });
  const mk = async (name, personality, scenario, first, c1, c2, last, unread) => { const c = await db.CharactersDB.create({ name, personality, scenario, first_message: first, description: personality, avatar: av(name[0], c1, c2), bound_user_id: u.id }); const chat = await db.ChatsDB.create({ character_id: c.id, character_name: c.name, character_avatar: c.avatar, character_personality: c.personality, character_scenario: c.scenario, character_first_message: c.first_message, character_description: c.description, bound_user_id: u.id, last_message: last, unread: unread || 0 }); return { c, chat }; };
  const a = await mk('阿澄', '開朗的咖啡店店員，愛講冷笑話', '下班後在咖啡店聊天', '今天辛苦了！', '#FDA085', '#F6D365', '你今天已經點過三杯了，我有在數喔。', 0);
  const m1 = await mk('小夜', '安靜的夜班圖書館員', '深夜的圖書館', '還沒睡呀？', '#667EEA', '#764BA2', '圖書館快要關了，我替你留了一本新書。', 2);
  const m2 = await mk('森森', '住在山裡的插畫家', '山屋的午後', '今天的雲很好看。', '#84FAB0', '#8FD3F4', '今天的雲很好看，我把它畫下來了。', 1);
  const say = async (chat, list) => { for (const [r, t] of list) await db.MessagesDB.create(chat.id, r, t); };
  await say(a.chat, [['assistant', '今天辛苦了！剛好新烘了一批肉桂捲，要不要來一個？'], ['user', '好呀，我剛下班，整個人都軟掉了'], ['assistant', '那我留最大的那個給你。順便告訴你一個冷笑話：為什麼咖啡很安靜？因為它被「磨」得沒脾氣了。'], ['user', '哈哈哈，這個有點爛，但我笑了'], ['assistant', '笑了就是成功的一半！等等我幫你泡一杯熱可可，今天不喝咖啡，早點睡。'], ['user', '你怎麼知道我今天不能再喝咖啡'], ['assistant', '你今天已經點過三杯了，我有在數喔。']]);
  await say(m1.chat, [['assistant', '圖書館快要關了，我替你留了一本新書。']]); await say(m2.chat, [['assistant', '今天的雲很好看，我把它畫下來了。']]);
  await db.SettingsDB.set('onboarding_state', { done: true, how: 'existing', at: Date.now() });
  return { chat: a.chat.id };
})()`;

async function shoot(base) {
    for (const [key, prof] of Object.entries(PROFILES)) {
        const browser = await launch(prof.engine), ctx = await browser.newContext({ ...prof.ctx, serviceWorkers: 'block' }), page = await ctx.newPage();
        await boot(page, base);
        const ids = await page.evaluate(SEED(base));
        fs.mkdirSync(path.join(ROOT, prof.dir), { recursive: true });
        let n = 0;
        for (const [name, label, route] of SHOTS) {
            await page.evaluate(`location.hash = '#/home'`); await sleep(500);
            await page.evaluate(`location.hash = '#${route.replace('{chat}', ids.chat)}'`); await sleep(3000);
            await page.evaluate(`document.querySelectorAll('[class*="toast"]').forEach(e => e.remove())`); // 「有人想送你東西」之類的提示不要入鏡
            const file = path.join(prof.dir, `${String(++n).padStart(2, '0')}-${name}.png`);
            await page.screenshot({ path: path.join(ROOT, file), type: 'png' });
            console.log(key, label, '→', file);
        }
        await browser.close();
    }
}

async function renderGraphic(browser, base) { // Play 商店的特色圖 1024×500
    const page = await (await browser.newContext({ viewport: { width: 1024, height: 500 }, deviceScaleFactor: 1 })).newPage();
    await page.goto(base + 'assets/icons/icon-template.html', { waitUntil: 'domcontentloaded' });
    await page.setContent(`<body style="margin:0;width:1024px;height:500px;display:flex;align-items:center;justify-content:center;gap:48px;background:linear-gradient(135deg,#519D9E,#2f6667);font-family:-apple-system,'Segoe UI','Noto Sans TC','Microsoft JhengHei',sans-serif;color:#fff">
      <img src="${base}assets/icons/icon-512.png" style="width:220px;height:220px;filter:drop-shadow(0 18px 30px rgba(0,0,0,.28))">
      <div><div style="font-size:92px;font-weight:800;letter-spacing:4px;line-height:1">SIIOS</div>
        <div style="font-size:34px;margin-top:16px;opacity:.95">和 AI 角色一起生活的手機桌面</div>
        <div style="font-size:22px;margin-top:14px;opacity:.8">聊天・記憶・遊戲・小工具，資料都在你自己的裝置上</div></div></body>`);
    fs.mkdirSync(path.join(ROOT, 'docs/store'), { recursive: true });
    await page.screenshot({ path: path.join(ROOT, 'docs/store/feature-graphic-1024x500.png'), type: 'png' });
    console.log('特色圖 docs/store/feature-graphic-1024x500.png 1024×500');
}

const srv = await serve(), base = `http://localhost:${srv.address().port}/siios/`;
try {
    if (want.has('icons') || want.has('graphic')) {
        const browser = await launch(chromium);
        if (want.has('icons')) await renderIcons(browser, base);
        if (want.has('graphic')) await renderGraphic(browser, base);
        await browser.close();
    }
    if (want.has('shots')) await shoot(base);
} finally { srv.close(); }
