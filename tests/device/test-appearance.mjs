// 外觀設定與安卓桌面（iPhone 規格 WebKit、全部用真實觸控點擊）：
// A) 模式（淺色／深色／跟隨系統）、主題色、飽和度、警示紅、頁面配色、字體、介面大小、自訂 CSS、視覺編輯、圖片庫、恢復預設
// B) 桌面風格改成 Android：狀態列、下拉通知（6 個快速設定）、導覽列（返回／主畫面／最近使用）、App 抽屜與搜尋、水波紋、各 App 有沒有被狀態列／導覽列蓋住
import { launchPw, SP } from './pw-lib.mjs';
import { prepare, checker, realErrors } from './lib-studio.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
mkdirSync(`${process.env.SP_OUT || process.cwd()}/files`, { recursive: true });
const b = await launchPw();
const { check, summary } = checker();
const J = JSON.stringify;
const ev = js => b.eval(js);
const vis = `const vis = e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none'; };`;
// 真實觸控點擊：finder 是回傳元素的 JS 運算式
const tapEl = async (finder, label = '') => {
    const p = await ev(`(() => { ${vis} const e = (${finder}); if (!e) return null; e.scrollIntoView({ block: 'center', inline: 'center' }); const r = e.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const t = document.elementFromPoint(cx, cy); return { cx, cy, hit: !!t && (t === e || e.contains(t) || t.contains(e)), cover: t ? t.tagName + '.' + String(t.className).slice(0, 40) : '' }; })()`);
    if (!p) return 'missing:' + label; if (!p.hit) return 'covered:' + p.cover + ':' + label;
    await b.tap(p.cx, p.cy); await b.sleep(550); return 'ok';
};
const sel = (s, i = 0) => `[...document.querySelectorAll(${J(s)})].filter(e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; })[${i}]`;
const byText = (t, scope = 'button') => `[...document.querySelectorAll(${J(scope)})].filter(e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; }).find(e => e.textContent.trim() === ${J(t)})`;
const A = () => ev(`(async () => { const m = await import('/siios/js/core/appearance-dom.js'); const c = m.currentAppearance(); return { ui: c.ui, mode: c.mode, color: c.color, bg: c.bg, ink: c.ink, font: c.font, size: c.size, sat: c.saturation, danger: c.keepDanger, css: c.customCss }; })()`);
const dark = () => ev(`document.documentElement.dataset.sxDark`);
const lum = async () => { const buf = await b.page.screenshot({ type: 'jpeg', quality: 40 }); return b.page.evaluate(async b64 => { const img = new Image(); img.src = 'data:image/jpeg;base64,' + b64; await img.decode(); const c = document.createElement('canvas'); c.width = 48; c.height = 96; const x = c.getContext('2d'); x.drawImage(img, 0, 0, 48, 96); const d = x.getImageData(0, 0, 48, 96).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; return +(s / (d.length / 4) / 255).toFixed(3); }, buf.toString('base64')); };
const go = async hash => { await ev(`location.hash = '#/home'`); await b.sleep(300); await ev(`location.hash = '#${hash}'`); await b.sleep(1500); };
const shot = name => b.shot(`${SP}/shots/ap-${name}.jpg`, { format: 'jpeg', quality: 55 });
const section = async (name, fn) => { console.log(`\n── ${name}`); try { await fn(); } catch (e) { check(`${name}：沒有中途出錯`, false, e.message.split('\n')[0]); } };

await prepare(b);
const e0 = realErrors(b).length;

// ═════════ A) 外觀設定 ═════════
await section('A1 模式：淺色／深色／跟隨系統', async () => {
    await go('/appearance');
    const lightLum = await lum(); await shot('light');
    check('預設是淺色、iOS 桌面風格', (await A()).mode === 'light' && (await A()).ui === 'ios' && (await dark()) === '0');
    check('點「深色」：設定變 dark、頁面變暗', (await tapEl(sel('.ap-seg[data-group=mode] button[data-v=dark]'), '深色')) === 'ok' && (await A()).mode === 'dark' && (await dark()) === '1');
    await b.sleep(500); const darkLum = await lum(); await shot('dark');
    check('深色：整頁平均亮度明顯降低', darkLum < lightLum - 0.25, `淺 ${lightLum} → 深 ${darkLum}`);
    check('深色：「深色」按鈕亮起、「淺色」按鈕不亮', await ev(`${sel('.ap-seg[data-group=mode] button[data-v=dark]')}.classList.contains('active') && !${sel('.ap-seg[data-group=mode] button[data-v=light]')}.classList.contains('active')`));
    check('點「淺色」：回到淺色', (await tapEl(sel('.ap-seg[data-group=mode] button[data-v=light]'), '淺色')) === 'ok' && (await dark()) === '0');
    check('點「跟隨系統」', (await tapEl(sel('.ap-seg[data-group=mode] button[data-v=auto]'), '跟隨系統')) === 'ok' && (await A()).mode === 'auto');
    await b.page.emulateMedia({ colorScheme: 'dark' }); await b.sleep(800);
    check('跟隨系統＋系統是深色 → 變深色', (await dark()) === '1');
    await b.page.emulateMedia({ colorScheme: 'light' }); await b.sleep(800);
    check('跟隨系統＋系統是淺色 → 變淺色', (await dark()) === '0');
    await b.page.emulateMedia({ colorScheme: null });
    await tapEl(sel('.ap-seg[data-group=mode] button[data-v=dark]'), '深色'); await b.sleep(400);
    await b.page.reload({ waitUntil: 'domcontentloaded' }); await b.sleep(5000); await ev(`(async () => { if (window.App?.isLocked) await window.App.unlock(); })()`); await b.sleep(2500);
    check('深色重新整理後還在（設定有存起來）', (await A()).mode === 'dark' && (await dark()) === '1', J(await A()));
    await tapEl(sel('.ap-seg[data-group=mode] button[data-v=light]'), '淺色');
});

await section('A2 主題色、飽和度、警示紅', async () => {
    await go('/appearance');
    const colors = await ev(`[...document.querySelectorAll('.ap-swatch[data-color]')].map(e => e.dataset.color)`);
    check('有 6 個預設主題色', colors.length === 6, J(colors));
    for (const c of colors) {
        const r = await tapEl(sel(`.ap-swatch[data-color="${c}"]`), c);
        check(`點主題色 ${c}：設定改變、色票亮起`, r === 'ok' && (await A()).color.toLowerCase() === c.toLowerCase() && await ev(`${sel(`.ap-swatch[data-color="${c}"]`)}.classList.contains('active')`), r);
    }
    await tapEl(sel('.ap-swatch[data-color="#EC4899"]'), '粉'); await b.sleep(500); await shot('pink');
    await ev(`(() => { const i = document.querySelector('.ap-color'); i.value = '#123456'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`); await b.sleep(400);
    check('自訂顏色（色盤 input）：設定變 #123456、「自訂」亮起', (await A()).color.toLowerCase() === '#123456' && await ev(`document.querySelector('.ap-custom').classList.contains('active')`));
    // 飽和度：用滑鼠在滑桿上點（WebKit 模擬裝置不支援拖曳觸控，點擊會直接跳到該位置）
    const rr = await ev(`(() => { const e = document.querySelector('.ap-range'); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width }; })()`);
    await b.page.mouse.click(rr.x + rr.w * 0.1, rr.y); await b.sleep(500);
    const s1 = (await A()).sat; check('飽和度滑桿點左邊：數值變小（< 100）', s1 < 100, 'sat=' + s1);
    await b.page.mouse.click(rr.x + rr.w * 0.95, rr.y); await b.sleep(500);
    const s2 = (await A()).sat; check('飽和度滑桿點右邊：數值變大（> 100）', s2 > 100, 'sat=' + s2);
    check('飽和度數字有顯示（%）', await ev(`/%$/.test(document.querySelector('[data-for=saturation]').textContent)`));
    const d0 = (await A()).danger; const r3 = await tapEl(sel('.ap-danger'), '警示紅');
    check('點「保留警示用的紅色」核取方塊：狀態切換', r3 === 'ok' && (await A()).danger !== d0, r3);
});

await section('A3 頁面配色、字體、介面大小', async () => {
    await go('/appearance');
    const pals = await ev(`[...document.querySelectorAll('[data-palette]')].map(e => e.dataset.palette)`);
    check('有頁面配色組合', pals.length >= 3, J(pals));
    for (const p of pals) { const r = await tapEl(sel(`[data-palette="${p}"]`), p); const a = await A(); check(`頁面配色「${p}」：底色與文字色有設定、按鈕亮起`, r === 'ok' && !!a.bg && !!a.ink && await ev(`${sel(`[data-palette="${p}"]`)}.classList.contains('active')`), r + J([a.bg, a.ink])); }
    const r1 = await tapEl(sel('.ap-pal-clear'), '沿用原本顏色'); const a1 = await A();
    check('「沿用各 App 原本的顏色」：底色與文字色清空', r1 === 'ok' && a1.bg === '' && a1.ink === '', r1);
    const fonts = await ev(`[...document.querySelectorAll('.ap-fonts button')].map(e => e.dataset.v)`);
    const fam = {};
    for (const f of fonts) { const r = await tapEl(sel(`.ap-fonts button[data-v="${f}"]`), f); fam[f] = await ev(`getComputedStyle(document.querySelector('.ap-prev-head')).fontFamily`); check(`字體「${f}」：設定改變`, r === 'ok' && (await A()).font === f, r); }
    check('四種字體的 font-family 彼此不同', new Set(Object.values(fam)).size === fonts.length, J(fam));
    await tapEl(sel('.ap-fonts button[data-v="system"]'), 'system');
    const zoom = {};
    for (const z of ['small', 'medium', 'large']) { const r = await tapEl(sel(`.ap-seg[data-group=size] button[data-v=${z}]`), z); await b.sleep(300); zoom[z] = await ev(`(() => { const a = getComputedStyle(document.getElementById('app')).zoom, h = getComputedStyle(document.documentElement).zoom, bd = getComputedStyle(document.body).zoom; return [a, h, bd].join('/'); })()`); check(`介面大小「${z}」：設定改變`, r === 'ok' && (await A()).size === z, r); }
    check('三種介面大小的縮放彼此不同', new Set(Object.values(zoom)).size === 3, J(zoom));
});

await section('A4 自訂 CSS、視覺編輯、圖片庫、恢復預設', async () => {
    await go('/appearance');
    await b.page.locator('.ap-editor').fill('.ap-prev-head { color: rgb(255, 0, 0) !important; }'); await b.sleep(1200);
    check('自訂 CSS（全域）：預覽標題變紅', await ev(`getComputedStyle(document.querySelector('.ap-prev-head')).color`) === 'rgb(255, 0, 0)');
    check('自訂 CSS：設定有存起來', /255, 0, 0/.test((await A()).css));
    await b.page.locator('.ap-editor').fill('@import url("https://example.com/x.css"); .ap-prev-head { color: blue; }'); await b.sleep(1200);
    check('含 @import 的 CSS：顯示警告（不允許）', await ev(`!document.querySelector('.ap-css-err').hidden && document.querySelector('.ap-css-err').textContent.length > 3`), await ev(`document.querySelector('.ap-css-err').textContent`));
    check('點「清除這個範圍」：編輯器清空、預覽標題恢復', (await tapEl(sel('.ap-clear'), '清除')) === 'ok' && await ev(`document.querySelector('.ap-editor').value === '' && getComputedStyle(document.querySelector('.ap-prev-head')).color !== 'rgb(255, 0, 0)'`));
    const snip = await tapEl(sel('[data-snip]'), '範例片段');
    check('點範例片段：編輯器加入內容', snip === 'ok' && await ev(`document.querySelector('.ap-editor').value.length > 5`), snip);
    await tapEl(sel('.ap-clear'), '清除');
    // 切到某個 App 的範圍再前往
    await ev(`(() => { const s = document.querySelector('.ap-scope'); s.value = 'weather'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`); await b.sleep(400);
    check('範圍選「天氣」後出現「前往這個 App」', await ev(`getComputedStyle(document.querySelector('.ap-go')).display !== 'none'`));
    check('點「前往這個 App」：進入天氣', (await tapEl(sel('.ap-go'), '前往')) === 'ok' && (await ev(`location.hash`)) === '#/weather');
    await go('/appearance');
    for (let i = 0; i < 40 && !(await ev(`!!document.querySelector('.ap-vscope')`)); i++) await b.sleep(250); // 雲端機器慢，頁面要等一下才畫好
    // 視覺編輯
    await ev(`(() => { const s = document.querySelector('.ap-vscope'); s.value = 'pomodoro'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    check('點「開始編輯這個 App」：進入該 App 並出現編輯器', (await tapEl(sel('.ap-vstart'), '開始編輯')) === 'ok' && (await b.sleep(1500), true) && (await ev(`location.hash`)) === '#/pomodoro' && await ev(`!!document.querySelector('#sx-editor, .sxe-bar, .sxe-done')`));
    await shot('editor');
    const done = await tapEl(byText('完成', 'button'), '完成');
    check('點編輯器的「完成」：回到外觀設定', done === 'ok' && (await (b.sleep(700), ev(`location.hash`))) === '#/appearance', done);
    // 圖片庫：上傳一張圖、點它刪除
    const png = await b.page.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#e91e63'; x.fillRect(0, 0, 64, 64); const blob = await new Promise(r => c.toBlob(r, 'image/png')); return [...new Uint8Array(await blob.arrayBuffer())]; });
    writeFileSync(`${SP}/files/ap-test.png`, Buffer.from(png));
    const before = await ev(`document.querySelectorAll('.ap-lib-item:not(.ap-lib-add)').length`);
    await b.page.locator('.ap-lib input[type=file]').setInputFiles(`${SP}/files/ap-test.png`); await b.sleep(1200);
    const after = await ev(`document.querySelectorAll('.ap-lib-item:not(.ap-lib-add)').length`);
    check('圖片庫：上傳後多一張', after === before + 1, `${before}→${after}`);
    const del = await tapEl(sel('.ap-lib-item:not(.ap-lib-add)'), '圖片'); await b.sleep(500);
    const confirmBtn = await ev(`[...document.querySelectorAll('button')].filter(e => e.getBoundingClientRect().width > 1).map(e => e.textContent.trim()).filter(t => /^(確定|確認|刪除|是|好)$/.test(t))`);
    check('點圖片：跳出確認刪除的對話框', del === 'ok' && confirmBtn.length > 0, J(confirmBtn));
    if (confirmBtn.length) { await tapEl(byText(confirmBtn.includes('確定') ? '確定' : confirmBtn[0]), '確認'); await b.sleep(900); check('確認後圖片被刪除', (await ev(`document.querySelectorAll('.ap-lib-item:not(.ap-lib-add)').length`)) === before); }
    // 恢復預設
    await tapEl(sel('.ap-seg[data-group=mode] button[data-v=dark]'), '深色'); await tapEl(sel('.ap-swatch[data-color="#3B82F6"]'), '藍');
    const rst = await tapEl(sel('.ap-reset'), '恢復預設'); await b.sleep(600); const a = await A();
    check('點「恢復預設外觀」：模式、主題色、字體、大小回到預設', rst === 'ok' && a.mode === 'light' && a.color.toLowerCase() === '#16a34a' && a.font === 'system' && a.size === 'medium', rst + J(a));
});

// ═════════ B) Android 桌面風格 ═════════
const tile = t => `[...document.querySelectorAll('.sx-tile')].find(e => e.lastElementChild && e.lastElementChild.textContent.trim() === ${J(t)})`;
const nav = t => sel(`.sx-navbar .sx-nav-btn[title="${t}"]`);
await section('B1 切換成 Android', async () => {
    await go('/appearance');
    check('切換前：iOS，沒有狀態列與導覽列', (await A()).ui === 'ios' && (await ev(`!document.querySelector('.sx-statusbar') && !document.querySelector('.sx-navbar')`)));
    const r = await tapEl(sel('.ap-seg[data-group=ui] button[data-v=android]'), 'Android'); await b.sleep(1200);
    check('點「Android」：設定改變、body 有 sx-android', r === 'ok' && (await A()).ui === 'android' && await ev(`document.body.classList.contains('sx-android') && document.documentElement.dataset.sxUi === 'android'`), r);
    check('出現狀態列（含時間 HH:MM）與導覽列（3 顆按鈕）', await ev(`/^\\d\\d:\\d\\d$/.test(document.querySelector('.sx-sb-time')?.textContent || '') && document.querySelectorAll('.sx-navbar .sx-nav-btn').length === 3`));
    await shot('android-appearance');
    const rr = await tapEl(nav('主畫面'), '主畫面'); await b.sleep(1500);
    check('點導覽列「主畫面」：回到桌面', rr === 'ok' && (await ev(`location.hash`)) === '#/home', rr);
    const home = await ev(`(() => { const ic = document.querySelector('.home-app-icon-bg'); const r = ic.getBoundingClientRect(); return { radius: parseFloat(getComputedStyle(ic).borderTopLeftRadius), w: r.width, search: !!document.querySelector('.home-search'), glance: !!document.querySelector('.home-glance-date, [class*=glance]'), icons: document.querySelectorAll('.home-app-icon').length }; })()`);
    check('Android 桌面：圖示是圓形（圓角 ≥ 寬度一半）、有搜尋列', home.radius >= home.w * 0.45 && home.search, J(home));
    check('Android 桌面：有日期區塊', home.glance, J(home));
    await shot('android-home');
});

await section('B2 App 抽屜與搜尋', async () => {
    await go('/home');
    const r = await tapEl(sel('.home-search'), '搜尋列'); await b.sleep(900);
    check('點搜尋列：App 抽屜升起', r === 'ok' && await ev(`!!document.querySelector('.home-drawer.open')`), r);
    const n = await ev(`document.querySelectorAll('.home-drawer .home-app-icon').length`);
    check('抽屜裡列出所有 App（≥ 50 個）', n >= 50, 'n=' + n);
    await b.page.locator('.home-drawer-search').fill('天氣'); await b.sleep(500);
    const f = await ev(`[...document.querySelectorAll('.home-drawer .home-app-icon')].filter(e => e.getBoundingClientRect().height > 0).map(e => e.textContent.trim())`);
    check('搜尋「天氣」：結果變少且包含天氣', f.length > 0 && f.length < 5 && f.some(t => /天氣|Weather/i.test(t)), J(f));
    await b.page.locator('.home-drawer-search').fill('zzzzqqq'); await b.sleep(400);
    check('搜尋不到：顯示「沒有符合的 App」', await ev(`!!document.querySelector('.home-drawer-empty')`));
    await b.page.locator('.home-drawer-search').fill('天氣'); await b.sleep(400);
    const open = await tapEl(sel('.home-drawer .home-app-icon'), '抽屜裡的天氣'); await b.sleep(1200);
    check('點抽屜裡的 App：進入該 App、抽屜關掉', open === 'ok' && (await ev(`location.hash`)) === '#/weather' && await ev(`!document.querySelector('.home-drawer')`), open + (await ev(`location.hash`)));
    await go('/home'); await tapEl(sel('.home-search'), '搜尋列'); await b.sleep(700);
    const h = await tapEl(sel('.home-drawer-handle'), '抽屜把手'); await b.sleep(700);
    check('點抽屜把手：收起', h === 'ok' && await ev(`!document.querySelector('.home-drawer')`), h);
});

await section('B3 下拉通知與快速設定', async () => {
    await go('/home');
    const r = await tapEl(sel('.sx-statusbar'), '狀態列'); await b.sleep(900);
    check('點狀態列：下拉通知面板打開', r === 'ok' && await ev(`!!document.querySelector('.sx-shade.open')`), r);
    const tiles = await ev(`[...document.querySelectorAll('.sx-tile')].map(e => e.textContent.trim())`);
    check('快速設定有 6 個磚塊', tiles.length === 6, J(tiles));
    check('面板有時間、日期與通知區', await ev(`/\\d\\d:\\d\\d/.test(document.querySelector('.sx-shade-time').textContent) && document.querySelector('.sx-shade-date').textContent.length > 3 && !!document.querySelector('.sx-notes')`));
    await shot('android-shade');
    const dk = await tapEl(tile('深色模式'), '深色模式磚塊'); await b.sleep(700);
    check('點「深色模式」磚塊：變深色、磚塊亮起', dk === 'ok' && (await dark()) === '1' && (await A()).mode === 'dark' && await ev(`[...document.querySelectorAll('.sx-tile')].find(e => e.textContent.includes('深色模式')).classList.contains('on')`), dk);
    const lk = await tapEl(tile('深色模式'), '深色模式磚塊'); await b.sleep(700);
    check('再點一次：回到淺色', lk === 'ok' && (await dark()) === '0' && (await A()).mode === 'light', lk);
    const cl = await tapEl(sel('.sx-shade-close'), '關閉'); await b.sleep(700);
    check('點面板的關閉按鈕：面板收起', cl === 'ok' && await ev(`!document.querySelector('.sx-shade.open')`), cl);
    await tapEl(sel('.sx-statusbar'), '狀態列'); await b.sleep(700);
    const ap = await tapEl(tile('外觀設定'), '外觀設定磚塊'); await b.sleep(1200);
    check('點「外觀設定」磚塊：面板收起、進入外觀設定', ap === 'ok' && (await ev(`location.hash`)) === '#/appearance' && await ev(`!document.querySelector('.sx-shade.open')`), ap);
    await tapEl(sel('.sx-statusbar'), '狀態列'); await b.sleep(700);
    const st = await tapEl(tile('設定'), '設定磚塊'); await b.sleep(1200);
    check('點「設定」磚塊：進入設定', st === 'ok' && (await ev(`location.hash`)) === '#/settings', st);
    await tapEl(sel('.sx-statusbar'), '狀態列'); await b.sleep(700);
    const hm = await tapEl(tile('主畫面'), '主畫面磚塊'); await b.sleep(1200);
    check('點「主畫面」磚塊：回到桌面', hm === 'ok' && (await ev(`location.hash`)) === '#/home', hm);
    // 往上滑關閉：用滑鼠拖曳（pointer 事件）
    await tapEl(sel('.sx-statusbar'), '狀態列'); await b.sleep(700);
    const vh = await ev(`innerHeight`); await b.page.mouse.move(200, vh * 0.6); await b.page.mouse.down(); await b.page.mouse.move(200, vh * 0.2, { steps: 8 }); await b.page.mouse.up(); await b.sleep(700);
    check('在面板上往上滑：面板收起', await ev(`!document.querySelector('.sx-shade.open')`));
    await tapEl(sel('.sx-statusbar'), '狀態列'); await b.sleep(700);
    const lock = await tapEl(tile('鎖定螢幕'), '鎖定磚塊'); await b.sleep(1500);
    check('點「鎖定螢幕」磚塊：出現鎖定畫面', lock === 'ok' && await ev(`window.App.isLocked === true`), lock);
    await ev(`(async () => { await window.App.unlock(); })()`); await b.sleep(2000);
    await go('/home');
});

await section('B4 導覽列：返回／最近使用', async () => {
    for (const p of ['/settings', '/weather', '/guzi-guide']) await go(p);
    const rc = await tapEl(nav('最近使用'), '最近使用'); await b.sleep(900);
    check('點「最近使用」：出現最近使用的卡片', rc === 'ok' && await ev(`document.querySelectorAll('.sx-recent-card').length >= 2`), rc + await ev(`document.querySelectorAll('.sx-recent-card').length`));
    await shot('android-recents');
    const card = await tapEl(sel('.sx-recent-card'), '最近卡片'); await b.sleep(1300);
    check('點卡片：進入該 App、最近使用關閉', card === 'ok' && !(await ev(`!!document.querySelector('.sx-recents')`)) && /^#\/(guzi-guide|weather|settings)/.test(await ev(`location.hash`)), card + await ev(`location.hash`));
    await tapEl(nav('最近使用'), '最近使用'); await b.sleep(700);
    const clr = await tapEl(sel('.sx-recents-clear'), '全部清除'); await b.sleep(600);
    check('點「全部清除」：關閉並清空記錄', clr === 'ok' && await ev(`!document.querySelector('.sx-recents') && JSON.parse(localStorage.getItem('sx_recents') || '[]').length === 0`), clr);
    await tapEl(nav('最近使用'), '最近使用'); await b.sleep(700);
    check('沒有記錄時顯示「沒有最近使用的 App」', await ev(`!!document.querySelector('.sx-recents-empty')`));
    await b.page.mouse.click(30, 30); await b.sleep(500);
    await go('/weather'); await go('/settings');
    const back = await tapEl(nav('返回'), '返回'); await b.sleep(1300);
    check('在設定頁點「返回」：離開設定頁', back === 'ok' && (await ev(`location.hash`)) !== '#/settings', back + await ev(`location.hash`));
    await go('/home');
    const hb = await tapEl(nav('返回'), '返回'); await b.sleep(600);
    check('在桌面點「返回」：留在桌面、不會壞掉', hb === 'ok' && (await ev(`location.hash`)) === '#/home');
});

await section('B5 水波紋', async () => {
    await go('/settings');
    const p = await ev(`(() => { const e = document.querySelector('.ios-list-cell'); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await b.page.mouse.move(p.x, p.y); await b.page.mouse.down(); await b.sleep(120);
    const rip = await ev(`!!document.querySelector('.sx-ripple-host, .sx-ripple')`); await b.page.mouse.up();
    check('按住列表項目：出現水波紋', rip);
    await go('/settings');
});

await section('B6 各 App 在 Android 模式：內容有沒有被狀態列／導覽列蓋住', async () => {
    const routes = ['/chats', '/chats/contacts', '/settings', '/guzi-guide', '/weather', '/farm', '/dating', '/music', '/album', '/memory', '/pomodoro', '/work', '/timetree', '/appearance', '/help', '/widget', '/arcade', '/world-info', '/twitter', '/youtube'];
    const bad = [];
    for (const r of routes) {
        await go(r);
        const res = await ev(`(() => { ${vis}
          const under = (e, q) => { const r = e.getBoundingClientRect(); const cx = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1), cy = Math.min(Math.max(r.top + r.height / 2, 1), innerHeight - 1); const t = document.elementFromPoint(cx, cy); return !!t && !!t.closest(q); };
          const scrollers = [...document.querySelectorAll('#app *')].filter(e => e.scrollHeight > e.clientHeight + 20 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
          const list = () => [...document.querySelectorAll('#app button, #app a[href], #app input, #app select, #app textarea, #app h1, #app .menu-title')].filter(e => vis(e) && !clipped(e) && e.getBoundingClientRect().top < innerHeight && e.getBoundingClientRect().bottom > 0);
          const name = e => (e.textContent || e.placeholder || e.tagName).trim().slice(0, 14);
          const clipped = e => { const r = e.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; for (let p = e.parentElement; p && p.id !== 'app'; p = p.parentElement) { const o = getComputedStyle(p); if (o.overflowY !== 'visible' || o.overflowX !== 'visible') { const q = p.getBoundingClientRect(); if (cx < q.left || cx > q.right || cy < q.top || cy > q.bottom || q.height < 2) return true; } } return false; };
          scrollers.forEach(e => { e.scrollTop = 0; }); window.scrollTo(0, 0);
          const top = list().filter(e => under(e, '.sx-statusbar')).map(name);
          scrollers.forEach(e => { e.scrollTop = e.scrollHeight; }); window.scrollTo(0, document.body.scrollHeight);
          const els = list(); const bottom = els.filter(e => under(e, '.sx-navbar')).map(name);
          return { n: els.length, hidden: [...top.map(x => '上:' + x), ...bottom.map(x => '下:' + x)].slice(0, 6) };
        })()`);
        console.log(`   ${r}：${res.n} 個元素，被蓋住 ${res.hidden.length}`);
        if (res.hidden.length) bad.push(r + '→' + res.hidden.join('/'));
        if (['/chats', '/settings', '/guzi-guide', '/farm'].includes(r)) await shot('android' + r.replace(/\//g, '_'));
    }
    check('20 個 App 的頁面：頁首沒被狀態列蓋住、捲到底沒被導覽列蓋住', bad.length === 0, J(bad));
});

await section('B7 Android＋深色模式', async () => {
    await go('/home'); await tapEl(sel('.sx-statusbar'), '狀態列'); await b.sleep(700);
    await tapEl(tile('深色模式'), '深色'); await b.sleep(700); await tapEl(sel('.sx-shade-close'), '關閉'); await b.sleep(600);
    check('Android 下切深色：dark=1、仍是 Android', (await dark()) === '1' && (await A()).ui === 'android');
    for (const r of ['/home', '/settings', '/chats', '/guzi-guide']) { await go(r); await shot('android-dark' + r.replace(/\//g, '_')); const l = await lum(); console.log(`   ${r} 深色亮度 ${l}`); if (r !== '/home') check(`Android 深色 ${r}：整頁偏暗（亮度 < 0.5）`, l < 0.5, 'lum=' + l); }
    await go('/home'); await tapEl(sel('.sx-statusbar'), '狀態列'); await b.sleep(700);
    const ios = await tapEl(tile('改成 iOS'), '改成 iOS'); await b.sleep(1500);
    check('點「改成 iOS」磚塊：回到 iOS（狀態列與導覽列消失、回到桌面）', ios === 'ok' && (await A()).ui === 'ios' && await ev(`!document.querySelector('.sx-statusbar') && !document.querySelector('.sx-navbar') && !document.body.classList.contains('sx-android')`) && (await ev(`location.hash`)) === '#/home', ios);
    await tapEl(sel('.ap-seg[data-group=mode] button[data-v=light]'), '淺色').catch(() => {});
});

const errs = realErrors(b).slice(e0); check('整個外觀／安卓測試沒有 console 錯誤', errs.length === 0, J(errs.slice(-4)));
summary(); await b.close();
