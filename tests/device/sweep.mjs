// 全專案掃描（iPhone 規格 WebKit、真實觸控點擊）：每個路由 → 找出所有可點元素 → 逐一滾到畫面中、檢查有沒有被蓋住、用觸控點下去、看有沒有反應／噴錯；點出彈窗就再點一層。
// 環境變數：UI=ios|android、MODE=light|dark|auto、ONLY／SKIP（路由的正規表示式）、MAXCLICK、BUDGET（每個路由秒數）、DEVICE
import { launchPw, SP } from './pw-lib.mjs';
import { boot2 } from './qa-boot.mjs';
import { ITEMS } from './lib-studio.mjs';
import { mkdirSync, appendFileSync, writeFileSync, readFileSync } from 'node:fs';

const UI = process.env.UI || 'ios', MODE = process.env.MODE || 'light', TAG = process.env.TAG || `${UI}-${MODE}`;
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null, SKIP = process.env.SKIP ? new RegExp(process.env.SKIP) : null;
const MAXCLICK = +(process.env.MAXCLICK || 40), BUDGET = +(process.env.BUDGET || 150) * 1000, DISCOVER = process.env.DISCOVER !== '0', MAXDISC = +(process.env.MAXDISC || 25), DEPTH2 = process.env.DEPTH2 !== '0';
const BASE = 'http://localhost:8091/siios/', OUT = `${SP}/sweep/${TAG}`;
mkdirSync(OUT, { recursive: true });
const issuesFile = `${OUT}/issues.jsonl`; writeFileSync(issuesFile, '');
const J = JSON.stringify;
const DESTRUCTIVE = /刪|清除|清空|重設|重置|恢復預設|登出|移除|匯入|還原|格式化|退出|解除|reset|delete|clear|remove|logout/i;
const NUCLEAR = /全部資料|所有資料|抹除|清除所有|恢復出廠|清除全部/;
const NOISE = /ERR_|Failed to load resource|tailwind|SW\]|favicon|Context (Lost|Restored)/;

const b = await launchPw({ device: process.env.DEVICE || 'iPhone 15 Pro' });
await b.context.addInitScript({ content: readFileSync(new URL('./sweep-page.js', import.meta.url), 'utf8') });
b.dialogs = []; b.popups = []; b.downloads = 0; b.failed = []; b.crashed = false;
b.page.on('dialog', d => { b.dialogs.push(d.type() + ':' + d.message().slice(0, 60)); d.accept(d.type() === 'prompt' ? '測試' : undefined).catch(() => {}); });
b.context.on('page', p => { if (p !== b.page) { b.popups.push(p.url()); setTimeout(() => p.close().catch(() => {}), 300); } });
b.page.on('download', () => { b.downloads++; });
b.page.on('response', r => { if (r.status() >= 400 && r.url().startsWith('http://localhost:8091')) b.failed.push(r.status() + ' ' + r.url().replace('http://localhost:8091', '')); });
b.page.on('crash', () => { b.crashed = true; });
b.chooser = 0; b.page.on('filechooser', () => { b.chooser++; });

const SEED = `(async () => {
  const db = await import('/siios/js/db.js'); const S = db.SettingsDB; const d = await db.initDB();
  for (const s of ['chats', 'messages', 'characters', 'users']) await d.clear(s);
  const u = await db.UsersDB.create({ name: '小遙', personality: '溫柔、有點慢熱，喜歡拉麵和散步' });
  const mk = n => db.CharactersDB.create({ name: n, personality: '開朗的咖啡店店員', scenario: '下班後在咖啡店聊天', first_message: '今天辛苦了！', description: '開朗的咖啡店店員', bound_user_id: u.id });
  const c1 = await mk('阿澄'), c2 = await mk('小雨');
  const chat = await db.ChatsDB.create({ character_id: c1.id, character_name: c1.name, character_personality: c1.personality, character_scenario: c1.scenario, character_first_message: c1.first_message, character_description: c1.description, bound_user_id: u.id });
  await db.MessagesDB.create(chat.id, 'user', '你好，今天好累'); await db.MessagesDB.create(chat.id, 'assistant', '辛苦了，先坐下來喝杯咖啡吧。');
  await S.set('onboarding_state', { done: true, how: 'existing', at: Date.now() });
  await S.set('api_url', 'http://127.0.0.1:8093'); await S.set('api_key', 'test'); await S.set('model', 'mock');
  await S.set('guzi_items', [${ITEMS.join(',')}]);
  return { user: u.id, c1: c1.id, c2: c2.id, chat: chat.id };
})()`;
let ids = {};
const seed = async () => { ids = await b.eval(SEED); };
const applyLook = () => b.eval(`(async () => { const m = await import('/siios/js/core/appearance-dom.js'), a = await import('/siios/js/core/appearance.js'); const cur = await m.loadAppearance(); await m.saveAppearance(a.normalize({ ...cur, ui: '${UI}', mode: '${MODE}' })); })()`);
const ensureLook = async route => { const st = await b.eval(`({ ui: document.documentElement.dataset.sxUi, dark: document.documentElement.dataset.sxDark })`).catch(() => null); if (!st) return; if (st.ui !== UI || st.dark !== (MODE === 'dark' ? '1' : '0')) { issue(route, 'look-drift', '', `外觀被這一頁改掉了：ui=${st.ui}、dark=${st.dark}（要 ${UI}／${MODE}），已重設`); await applyLook(); await b.sleep(600); } };
const boot = async () => { await boot2(b, { url: BASE }); await seed(); if (UI !== 'ios' || MODE !== 'light') { await applyLook(); await b.sleep(800); } };
const alive = async () => { try { return await b.eval(`!!window.App && !window.App.isLocked && location.href.startsWith('${BASE}')`); } catch { return false; } };
const norm = h => String(h).replace(/^#/, '').split('/').map((seg, k) => k && (/%/.test(seg) || /^d+$/.test(seg) || /^[0-9a-f]{8,}[0-9a-f-]*$/.test(seg) || seg.length >= 24) ? ':id' : seg).join('/');
const slug = r => (r.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'root');
const isErr = l => (l.type === 'error' && !NOISE.test(l.text)) || /^PAGEERROR/.test(l.text);

const issues = []; const issue = (route, kind, key, detail) => { const o = { route, kind, key, detail: String(detail).slice(0, 300) }; issues.push(o); appendFileSync(issuesFile, J(o) + '\n'); console.log('  !', kind, route, key || '', '|', o.detail); };
const tap = (x, y) => Promise.race([b.tap(x, y), b.sleep(7000).then(() => { throw new Error('tap timeout'); })]);

async function gotoRoute(route) {
    if (!(await alive())) { await boot(); }
    await b.eval(`document.getElementById('ob')?.remove(); location.hash = '#/home'`); await b.sleep(250);
    await b.eval(`location.hash = '#${route}'`); await b.sleep(900);
    for (let i = 0; i < 20; i++) { if (await b.eval(`!document.querySelector('#app .home-screen') && !!document.body.dataset.app`).catch(() => false)) break; await b.sleep(250); }
    await b.sleep(500);
}
const J2 = s => J(s ?? null);
// 點一個元素；path = 先依序點過的 key（用來重現彈窗狀態），scope = 彈窗的範圍選擇器
async function clickOne(route, path, key, scope, st) {
    const pre = async () => { if (st.dirty) { await gotoRoute(route); for (const k of path) { const q = await b.eval(`window.__sweep.prep(${J(k.key)}, ${J2(k.scope)})`); if (q.found) { await tap(q.cx, q.cy).catch(() => {}); await b.sleep(450); if (k.mark) await b.eval(`window.__sweep.markTop()`); } } st.dirty = false; } };
    await pre();
    let p = await b.eval(`window.__sweep.prep(${J(key)}, ${J2(scope)})`).catch(() => ({ found: false }));
    if (!p.found && !st.dirty) { st.dirty = true; await pre(); p = await b.eval(`window.__sweep.prep(${J(key)}, ${J2(scope)})`).catch(() => ({ found: false })); }
    if (!p.found) return { key, skipped: 'not-found' };
    if (p.off) return { key, skipped: 'offscreen' };
    if (!p.hit && !p.toast && !st.fresh2) { st.dirty = true; st.fresh2 = true; await pre(); p = await b.eval(`window.__sweep.prep(${J(key)}, ${J2(scope)})`).catch(() => ({ found: false })); st.fresh2 = false; if (!p.found) return { key, skipped: 'not-found' }; if (p.off) return { key, skipped: 'offscreen' }; }
    const ch0 = b.chooser, log0 = b.logs.length, dlg0 = b.dialogs.length, pop0 = b.popups.length, dl0 = b.downloads, fail0 = b.failed.length;
    if (!p.hit && !p.toast) { issue(route, 'covered', key, `被 ${p.cover} 蓋住（元素 ${p.el}）`); await b.shot(`${OUT}/covered-${slug(route)}-${issues.length}.jpg`, { format: 'jpeg', quality: 55 }).catch(() => {}); }
    if (p.clipped) issue(route, 'clipped', key, `超出畫面左右邊界（${p.el}）`);
    let tapErr = '';
    try { await tap(p.cx, p.cy); } catch (e) { tapErr = e.message.split('\n')[0]; issue(route, 'tap-fail', key, tapErr); st.dirty = true; }
    await b.sleep(450);
    let a = null; try { a = await b.eval('window.__sweep.after()'); } catch { a = null; }
    const errs = b.logs.slice(log0).filter(isErr);
    for (const e of errs) issue(route, 'console-error', key, e.text);
    if (b.crashed) { issue(route, 'crash', key, '頁面崩潰'); b.crashed = false; st.dirty = true; await boot(); }
    for (const f of b.failed.slice(fail0)) issue(route, 'http-error', key, f);
    const res = { key, el: p.el, w: p.w, h: p.h, small: Math.min(p.w, p.h) < 40 };
    if (!a || !a.alive || a.locked) { st.dirty = true; res.reload = true; if (!(await alive())) await boot(); return res; }
    res.hash = a.hash !== p.hash ? a.hash : ''; res.ov = a.ov - p.ov; res.mut = a.mut;
    const reacted = a.act !== p.act || res.hash || a.ov !== p.ov || a.mut > 0 || a.st !== p.st || b.dialogs.length > dlg0 || b.popups.length > pop0 || b.downloads > dl0 || b.chooser > ch0 || b.logs.length > log0;
    if (!reacted && p.hit && !p.selected && !/^(input|textarea|select)|/.test(key)) issue(route, 'dead', key, `點了完全沒反應（${p.el} ${p.w}×${p.h}）`);
    if (res.hash || res.ov !== 0 || b.dialogs.length > dlg0 || b.popups.length > pop0 || a.mut > 60) st.dirty = true;
    res.popup = b.popups.length > pop0 ? b.popups.at(-1) : ''; res.dialog = b.dialogs.length > dlg0 ? b.dialogs.at(-1) : '';
    if (!a.still && !res.hash && !res.ov) st.dirty = true; // 元素被重畫了，保險起見下一個重來
    return res;
}

const visited = new Set(), summary = [];
async function sweepRoute(route, depth) {
    const t0 = Date.now(); const tag = slug(route);
    console.log(`\n=== ${route}（${TAG}）`);
    await gotoRoute(route);
    const st = { dirty: false };
    let pc; try { pc = await b.eval('window.__sweep.pageCheck()'); } catch (e) { issue(route, 'no-page', '', e.message); return; }
    if (pc.failed) issue(route, 'render-fail', '', pc.failed);
    if (pc.overflow) {
        // 真安卓：用手指橫向滑動，看頁面是不是真的被拖動（body 有 overflow-x: hidden，scrollWidth 大不代表使用者拖得動）
        let pan = '';
        if (b.engine === 'android') {
            try {
                await b.swipe(300, 300, 100, 300, 300); await b.sleep(500);
                const x1 = await b.eval('({ sx: scrollX, vx: visualViewport.pageLeft })');
                pan = `；手指橫向滑動後 scrollX=${x1.sx}、pageLeft=${Math.round(x1.vx)}（大於 0 代表使用者真的能把頁面往旁邊拖）`;
                await b.eval('scrollTo(0, scrollY)');
            } catch (e) { pan = '；橫滑測試失敗：' + String(e.message).split('\n')[0]; }
        }
        issue(route, 'h-scroll', '', `頁面可橫向捲動 scrollWidth=${pc.sw} > ${pc.vw}；超出的元素：${(pc.offenders || []).join(' ; ') || '（找不到，可能是被裁掉但仍撐開的元素）'}` + pan);
        if (pc.geo) console.log('  幾何', route, JSON.stringify(pc.geo));
    }
    if (pc.wide.length) issue(route, 'wide', '', pc.wide.join(' ; '));
    if (pc.brokenImgs.length) issue(route, 'broken-img', '', pc.brokenImgs.join(' ; '));
    if (pc.textLen < 5) issue(route, 'blank', '', '頁面幾乎沒有文字');
    for (const e of b.logs.filter(isErr).slice(-3)) if (!b.__seenErr?.has(e.text)) { (b.__seenErr ||= new Set()).add(e.text); issue(route, 'load-error', '', e.text); }
    await b.shot(`${OUT}/${tag}.jpg`, { format: 'jpeg', quality: 45 }).catch(() => {});
    const list = await b.eval('window.__sweep.gather()');
    const nuke = list.filter(c => NUCLEAR.test(c.text)).map(c => c.key);
    let cands = list.filter(c => !nuke.includes(c.key));
    const normal = cands.filter(c => !DESTRUCTIVE.test(c.text)), destr = cands.filter(c => DESTRUCTIVE.test(c.text));
    cands = [...normal.slice(0, MAXCLICK), ...destr.slice(0, 8)];
    const rec = { route, tag: TAG, found: list.length, tested: 0, small: 0, nuclearSkipped: nuke, overlays: 0, discovered: [], ms: 0 };
    let dirtySeed = false;
    for (const c of cands) {
        if (Date.now() - t0 > BUDGET) { rec.budget = true; console.log('  （超過時間預算，剩下的略過）'); break; }
        const r = await clickOne(route, [], c.key, null, st);
        if (r.skipped) continue;
        rec.tested++; if (r.small) rec.small++;
        if (DESTRUCTIVE.test(c.text)) dirtySeed = true;
        if (r.hash && depth < 2) { const n = norm(r.hash); if (!/^\/(home)?$/.test(n) && !visited.has(n)) rec.discovered.push(r.hash.replace(/^#/, '')); }
        if (r.ov > 0 && DEPTH2) { // 彈窗：再點裡面的按鈕
            rec.overlays++;
            await gotoRoute(route); const q = await b.eval(`window.__sweep.prep(${J(c.key)}, null)`); if (q.found) { await tap(q.cx, q.cy).catch(() => {}); await b.sleep(500); }
            const has = await b.eval(`window.__sweep.markTop()`).catch(() => false);
            if (has) {
                const kids = await b.eval(`window.__sweep.gather('[data-sw-top]')`);
                const kcs = kids.filter(k => !NUCLEAR.test(k.text)); const k1 = [...kcs.filter(k => !DESTRUCTIVE.test(k.text)).slice(0, 20), ...kcs.filter(k => DESTRUCTIVE.test(k.text)).slice(0, 4)];
                console.log(`  ↳ 彈窗「${c.text}」內有 ${kids.length} 個可點元素`);
                const st2 = { dirty: false };
                for (const k of k1) {
                    if (Date.now() - t0 > BUDGET * 1.5) break;
                    const r2 = await clickOne(route, [{ key: c.key, scope: null, mark: true }], k.key, '[data-sw-top]', st2);
                    if (r2.skipped) continue; rec.tested++; if (DESTRUCTIVE.test(k.text)) dirtySeed = true;
                    if (r2.hash && !/^\/(home)?$/.test(norm(r2.hash)) && !visited.has(norm(r2.hash))) rec.discovered.push(r2.hash.replace(/^#/, ''));
                    st2.dirty = true; // 彈窗內每點一個就重現一次彈窗（點了之後常會關掉彈窗）
                }
            }
            st.dirty = true;
        }
    }
    if (dirtySeed) { await seed().catch(() => {}); }
    rec.ms = Date.now() - t0; rec.issues = issues.filter(i => i.route === route).length;
    console.log(`  → 找到 ${rec.found}、點了 ${rec.tested}、小於 40px ${rec.small}、彈窗 ${rec.overlays}、發現新頁 ${rec.discovered.length}、問題 ${rec.issues}、${(rec.ms / 1000).toFixed(0)} 秒`);
    summary.push(rec);
    return rec;
}

await boot();
console.log('起始 hash：', await b.eval('location.hash'), 'ids', J(ids), 'UI', UI, 'MODE', MODE);
const routes = await b.eval(`(async () => { const R = (await import('/siios/js/router.js')).default; return R.routes.map(r => r.pattern); })()`);
const concrete = routes.filter(r => !r.includes(':') && !/^\/(home)?$/.test(r));
const param = [`/chat/${ids.chat}`, `/chats/settings/${ids.chat}`, `/settings/char/${ids.c1}`, `/settings/user/${ids.user}`];
const [pi, pn] = (process.env.PART || '0/1').split('/').map(Number);
const queue = [...concrete, ...param].filter(r => (!ONLY || ONLY.test(r)) && (!SKIP || !SKIP.test(r))).filter((r, i) => i % pn === pi);
console.log('路由', routes.length, 'concrete', concrete.length, 'ONLY', String(ONLY), 'SKIP', String(SKIP), '→ 要掃', queue.length);
const done = []; let discoveredCount = 0;
while (queue.length) {
    const route = queue.shift(); const n = norm(route);
    if (visited.has(n)) continue; visited.add(n);
    let rec = null;
    try { rec = await sweepRoute(route, done.length < 200 ? (concrete.includes(route) || param.includes(route) ? 0 : 1) : 2); } catch (e) { issue(route, 'sweeper-error', '', e.message.split('\n')[0]); try { await boot(); } catch (e2) { console.log('重開失敗', e2.message); } }
    done.push(route);
    await ensureLook(route);
    for (const d of DISCOVER && done.length < 200 && discoveredCount < MAXDISC ? (rec?.discovered || []) : []) { if ((!ONLY || ONLY.test(d)) && !visited.has(norm(d)) && !queue.includes(d)) { console.log('  + 發現新頁', d); queue.push(d); discoveredCount++; } }
    writeFileSync(`${OUT}/summary.json`, J({ tag: TAG, summary, issues }, null, 1));
}
const byKind = {}; for (const i of issues) byKind[i.kind] = (byKind[i.kind] || 0) + 1;
console.log('\n===== 完成', TAG, '路由', summary.length, '點擊', summary.reduce((s, r) => s + r.tested, 0), '問題', issues.length, J(byKind));
await b.close();
