// 聊天功能測試（iPhone 規格 WebKit、觸控點擊＋真的打字）：開聊天室 → 打字 → 傳送 → 請模擬 AI 回覆 → 長按氣泡選單 → 「＋」功能選單 → 重新整理後訊息還在 → 聯絡人新增
import { launchPw, SP } from './pw-lib.mjs';
import { checker, realErrors } from './lib-studio.mjs';
import { boot2 } from './qa-boot.mjs';
const b = await launchPw();
const { check, summary } = checker();
const J = JSON.stringify, ev = js => b.eval(js);
const mock = (arr) => fetch('http://127.0.0.1:8093/__queue', { method: 'POST', body: J(arr) });
const vis = `const vis = e => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none'; };`;
const tapEl = async (finder, label = '') => {
    const p = await ev(`(() => { ${vis} const e = (${finder}); if (!e) return null; e.scrollIntoView({ block: 'center', inline: 'center' }); const r = e.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2; const t = document.elementFromPoint(cx, cy); return { cx, cy, hit: !!t && (t === e || e.contains(t) || t.contains(e)), cover: t ? t.tagName + '.' + String(t.className).slice(0, 40) : '' }; })()`);
    if (!p) return 'missing:' + label; if (!p.hit) return 'covered:' + p.cover + ':' + label;
    await b.tap(p.cx, p.cy); await b.sleep(600); return 'ok';
};
const byText = (t, scope = 'button') => `[...document.querySelectorAll(${J(scope)})].filter(e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1; }).find(e => e.textContent.trim() === ${J(t)} || e.textContent.trim().endsWith(${J(t)}))`;
const SEED = `(async () => {
  const db = await import('/siios/js/db.js'); const S = db.SettingsDB; const d = await db.initDB();
  for (const s of ['chats', 'messages', 'characters', 'users']) await d.clear(s);
  const u = await db.UsersDB.create({ name: '小遙', personality: '溫柔、有點慢熱' });
  const c1 = await db.CharactersDB.create({ name: '阿澄', personality: '開朗的咖啡店店員', scenario: '下班後聊天', first_message: '今天辛苦了！', description: '開朗', bound_user_id: u.id });
  const chat = await db.ChatsDB.create({ character_id: c1.id, character_name: c1.name, character_personality: c1.personality, character_scenario: c1.scenario, character_first_message: c1.first_message, character_description: c1.description, bound_user_id: u.id });
  await db.MessagesDB.create(chat.id, 'assistant', '今天辛苦了！');
  await S.set('onboarding_state', { done: true, how: 'existing', at: Date.now() });
  await S.set('api_url', 'http://127.0.0.1:8093'); await S.set('api_key', 'test'); await S.set('model', 'mock');
  return { user: u.id, c1: c1.id, chat: chat.id };
})()`;
await boot2(b, { url: 'http://localhost:8091/siios/' });
const ids = await ev(SEED);
const e0 = realErrors(b).length;
const section = async (name, fn) => { console.log(`\n── ${name}`); try { await fn(); } catch (e) { check(`${name}：沒有中途出錯`, false, e.message.split('\n')[0]); } };

await section('聊天列表 → 進聊天室', async () => {
    await ev(`location.hash = '#/chats'`); await b.sleep(2200);
    check('聊天列表有「阿澄」', await ev(`document.body.innerText.includes('阿澄')`));
    const r = await tapEl(`[...document.querySelectorAll('.kakao-chat-cell')].find(e => e.textContent.includes('阿澄'))`, '阿澄');
    await b.sleep(1500);
    check('點聊天列表的「阿澄」：進入聊天室', r === 'ok' && (await ev(`location.hash`)).startsWith('#/chat/'), r + await ev(`location.hash`));
    check('聊天室有輸入框與（停用的）傳送鈕', await ev(`!!document.querySelector('.kakao-chat-textarea') && document.querySelector('.kakao-send-btn').disabled === true`));
    check('聊天室顯示角色的開場白', await ev(`document.body.innerText.includes('今天辛苦了')`));
});

await section('打字、傳送、AI 回覆', async () => {
    await b.page.locator('.kakao-chat-textarea').fill('你好，今天好累');
    check('打字後「傳送」變成可按', await ev(`document.querySelector('.kakao-send-btn').disabled === false`));
    const n0 = await ev(`document.querySelectorAll('.kakao-message-row').length`);
    const r = await tapEl(`document.querySelector('.kakao-send-btn')`, '傳送'); await b.sleep(900);
    check('點「傳送」：多一個氣泡、內容是剛打的字、輸入框清空', r === 'ok' && (await ev(`document.querySelectorAll('.kakao-message-row').length`)) === n0 + 1 && await ev(`[...document.querySelectorAll('.kakao-bubble-text')].some(e => e.textContent.includes('你好，今天好累')) && document.querySelector('.kakao-chat-textarea').value === ''`), r);
    await b.page.locator('.kakao-chat-textarea').fill(''); await b.sleep(200);
    check('輸入框空白時「傳送」又停用', await ev(`document.querySelector('.kakao-send-btn').disabled === true`));
    await mock(['這是第一個模擬回覆。']);
    const g = await tapEl(`document.querySelector('.kakao-generate-btn')`, '生成回應');
    let got = false; for (let i = 0; i < 40 && !got; i++) { await b.sleep(300); got = await ev(`[...document.querySelectorAll('.kakao-bubble-text')].some(e => e.textContent.includes('這是第一個模擬回覆'))`); }
    check('點「生成回應」：模擬 AI 的回覆出現在畫面上', g === 'ok' && got, g);
    await b.shot(`${SP}/shots/chat-after-reply.jpg`, { format: 'jpeg', quality: 55 });
    const calls = await (await fetch('http://127.0.0.1:8093/__calls')).json();
    check('送給 AI 的請求裡有使用者剛打的那句', calls.some(c => String(c.last).includes('今天好累') || JSON.stringify(c).includes('今天好累')), 'calls=' + calls.length);
});

await section('長按氣泡選單', async () => {
    // 觸控長按：dispatch 真實的 TouchEvent（touchstart 後 600 毫秒跳出選單）
    const fired = await ev(`(() => { const el = [...document.querySelectorAll('.kakao-message-row.user')].find(e => e.textContent.includes('你好，今天好累')); if (!el) return 'no-bubble'; el.dispatchEvent(new Event('touchstart', { bubbles: true, cancelable: true })); return 'ok'; })()`);
    await b.sleep(900);
    const labels = await ev(`[...document.querySelectorAll('.kakao-bottom-sheet button, .kakao-bottom-sheet [class*=item], .kakao-bottom-sheet div')].filter(e => e.getBoundingClientRect().height > 20 && e.children.length < 4).map(e => e.textContent.trim()).filter(t => t && t.length < 14)`);
    check('長按使用者氣泡：跳出選單，有「刪除該句聊天」', fired === 'ok' && labels.some(t => t.includes('刪除該句聊天')), fired + J([...new Set(labels)].slice(0, 12)));
    await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`); await b.page.mouse.click(190, 60); await b.sleep(600);
});

await section('「＋」功能選單', async () => {
    const plus = await ev(`(() => { const e = [...document.querySelectorAll('button.text-ios-muted')].find(b => b.getBoundingClientRect().width > 1); if (!e) return null; const r = e.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; })()`);
    if (!plus) { check('找得到「＋」按鈕', false); return; }
    await b.tap(plus.cx, plus.cy); await b.sleep(900);
    const items = await ev(`[...document.querySelectorAll('.kakao-bottom-sheet *')].filter(e => e.children.length === 0 && e.textContent.trim().length > 0 && e.textContent.trim().length < 8).map(e => e.textContent.trim())`);
    const want = ['思維鏈', '心聲', '生成總結', 'Wiki', '相簿', '拍照', '影片', '語音', '檔案', '表情', '分享', '位置', '日程', '轉帳', '禮物', '購物', '外送', '天氣', '地圖', '音樂'];
    const miss = want.filter(w => !items.includes(w));
    check('「＋」選單列出全部 20 個功能', miss.length === 0, '缺：' + J(miss));
    // 點「表情」→ 貼圖選單打開
    const s = await tapEl(`[...document.querySelectorAll('.kakao-bottom-sheet *')].find(e => e.children.length === 0 && e.textContent.trim() === '表情')`, '表情'); await b.sleep(900);
    check('點「表情」：開啟貼圖面板', s === 'ok' && await ev(`document.body.innerText.includes('貼圖')`), s);
    await ev(`location.hash = '#/chats'`); await b.sleep(1200);
});

await section('重新整理後訊息還在', async () => {
    await b.page.reload({ waitUntil: 'domcontentloaded' }); await b.sleep(5000); await ev(`(async () => { if (window.App?.isLocked) await window.App.unlock(); })()`); await b.sleep(2500);
    await ev(`location.hash = '#/chat/${ids.chat}'`); await b.sleep(2500);
    const t = await ev(`document.body.innerText`);
    check('重新整理後再開聊天室：使用者與 AI 的訊息都還在', t.includes('你好，今天好累') && t.includes('這是第一個模擬回覆'));
    await ev(`location.hash = '#/chats'`); await b.sleep(1800);
    check('聊天列表顯示最後一則訊息預覽', await ev(`document.body.innerText.includes('這是第一個模擬回覆')`));
});

await section('聯絡人：建立新角色', async () => {
    await ev(`location.hash = '#/chats/contacts'`); await b.sleep(2000);
    const n0 = await ev(`document.querySelectorAll('.kakao-chat-cell').length`);
    const r = await tapEl(`[...document.querySelectorAll('button')].find(e => e.textContent.trim() === 'person_add')`, '新增聯絡'); await b.sleep(900);
    check('點聯絡人頁右上角：開啟「建立聯絡」表單', r === 'ok' && await ev(`document.querySelectorAll('.kakao-bottom-sheet input, .kakao-bottom-sheet textarea').length >= 2`), r);
    const inputs = await b.page.locator('.kakao-bottom-sheet input, .kakao-bottom-sheet textarea').all();
    const vals = ['小雨', '', '溫柔的鄰居姐姐', '在公園散步', '早安！']; let k = 0;
    for (const el of inputs) { if (await el.isVisible()) { await el.fill(vals[k] ?? '測試'); k++; } }
    const sub = await tapEl(byText('建立聯絡', 'button'), '建立聯絡'); await b.sleep(1500);
    check('填好按「建立聯絡」：新增成功（出現「小雨」）', sub === 'ok' && await ev(`document.body.innerText.includes('小雨')`), sub);
});

const errs = realErrors(b).slice(e0).filter(e => !/ResizeObserver/.test(e.text)); check('聊天測試沒有 console 錯誤（不含已知的 ResizeObserver 問題 B1）', errs.length === 0, J(errs.slice(-3)));
summary(); await b.close();
