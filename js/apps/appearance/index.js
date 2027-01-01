import Router from '../../router.js';
import { createElement, createToast } from '../../components.js';
import { MODES, UIS, PRESETS, FONTS, SIZES, DEFAULTS, normalize } from '../../core/appearance.js';
import { PALETTES } from '../../core/appearance-palette.js';
import { BUTTON_STYLES } from '../../core/appearance-buttons.js';
import { loadAppearance, saveAppearance, customCssErrors } from '../../core/appearance-dom.js';
import { snippetsFor } from '../../core/appearance-css.js';
import { getAllApps, getNavItems } from '../registry.js';
import { loadIconPrefs, saveIconPrefs, paintIcon, openIconEditor } from '../../core/app-icon-editor.js';
import { normalizeIcons } from '../../core/app-icons.js';
import { askConfirm } from '../../core/dialogs.js';
import { startEditing } from '../../core/appearance-editor.js';
import { getImages, addImageFile, removeImage, fileToDataUrl } from '../../core/appearance-media.js';
import { wallpaperBackground, setWallpaperTheme, setWallpaperImage, resetWallpaper, ownedThemes, currentWallpaperTheme } from '../../core/wallpapers.js';
import { MAX_IMAGES } from '../../core/appearance-rules.js';
import { userFontName, ensureUserFont, saveUserFont, removeUserFont } from '../../core/user-font.js';
import { openTileMaker } from './tile-maker.js';
import { appName } from '../../core/i18n.js';
import { SettingsDB } from '../../db.js';
import { openCropper, rememberSource, sourceFor } from '../../core/image-crop.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function renderAppearance() {
  let s = await loadAppearance();
  const container = createElement('div', 'app-container appearance-app');
  container.innerHTML = `
    <header class="ios-header">
      <button class="ios-back-btn"><i class="fas fa-chevron-left"></i> 返回</button>
      <h1 class="menu-title">外觀設定</h1>
    </header>
    <div class="page">
      <h2 class="section-title">桌布</h2>
      <div class="ap-wall">
        <div class="ap-wall-prev">
          <div class="ap-wall-card" data-k="home"><span>主畫面</span></div>
          <div class="ap-wall-card" data-k="lock"><span>鎖定畫面</span></div>
        </div>
        <button class="ap-wall-pick">選一張照片當桌布</button>
        <div class="ap-wall-actions ap-wall-adjust"></div>
        <button class="ap-mini ap-wall-tile">Q 版圖拼貼桌布（兩張圖斜著排）</button>
        <div class="ap-lib-head">或點一個現成的</div>
        <div class="ap-wall-presets"></div>
        <div class="ap-wall-actions">
          <button class="ap-mini ap-wall-shop">更多桌布（主題商店）</button>
          <button class="ap-mini ap-wall-reset">恢復預設桌布</button>
        </div>
        <p class="ap-hint">選好照片後可以拖曳、縮放，按「完成」就換好；主畫面和鎖定畫面用同一張。想要兩邊不一樣，到「相簿」打開照片，再分別按「桌布」「鎖屏」。</p>
      </div>

      <h2 class="section-title">App 圖示和顏色</h2>
      <p class="ap-hint">點一個 App 換圖示、底色和圖示顏色。在主畫面長按進入編輯後，點圖示也可以。</p>
      <div class="ap-icons sx-keep"></div>
      <button class="ap-mini ap-icons-reset">全部圖示恢復原本</button>

      <h2 class="section-title">桌面風格</h2>
      <div class="ap-seg" data-group="ui">
        ${UIS.map(u => `<button data-v="${u.id}">${u.name}</button>`).join('')}
      </div>
      <p class="ap-hint">iOS：玻璃質感圖示、置中標題。Android：圓形圖示、日期與搜尋列、往上滑打開 App 抽屜（所有 App 依名稱排序，主畫面隱藏的也找得到）、靠左的標題列。切換後回到主畫面就會看到。</p>

      <h2 class="section-title">按鈕樣式</h2>
      <div class="ap-seg" data-group="btn">
        ${BUTTON_STYLES.map(b => `<button data-v="${b.id}">${b.name}</button>`).join('')}
      </div>
      <p class="ap-hint">玻璃：原本的樣子。外框：白色框線。膠囊：圓形白底圖示、膠囊形按鈕。手帳：米白底、深色框和硬陰影。會套用到主畫面圖示和儲存、新增這類主要按鈕；自己改過顏色的圖示保留你選的顏色。</p>

      <h2 class="section-title">模式</h2>
      <div class="ap-seg" data-group="mode">
        ${MODES.map(m => `<button data-v="${m.id}">${m.name}</button>`).join('')}
      </div>
      <p class="ap-hint">深色模式會套用到整個 App；本來就是深色的 App（例如街機廳）和主畫面桌布維持原樣。</p>

      <h2 class="section-title">主題色（色調）</h2>
      <div class="ap-swatches">
        ${PRESETS.map(p => `<button class="ap-swatch sx-keep" data-color="${p.color}" style="background:${p.color}" title="${p.name}" aria-label="${p.name}"></button>`).join('')}
        <label class="ap-swatch ap-custom sx-keep" title="自訂顏色"><input type="color" class="ap-color" value="${s.color}"><span>自訂</span></label>
      </div>
      <label class="ap-row">飽和度 <span class="ap-val" data-for="saturation"></span>
        <input type="range" class="ap-range" data-key="saturation" min="50" max="160" step="5" value="${s.saturation}">
      </label>
      <label class="ap-check"><input type="checkbox" class="ap-danger"> 保留警示用的紅色（刪除、錯誤）</label>
      <p class="ap-hint">會把各個 App 裡飽和的顏色（主色、按鈕、選取狀態）換成你選的顏色，並保留原本的深淺。選預設的綠色就是不換色。灰色、黑白和圖片不受影響；程式動態寫在畫面上的顏色可能不會被換到。</p>

      <h2 class="section-title">頁面配色（約會・宅家・農場）</h2>
      <div class="ap-palettes">
        ${PALETTES.map(p => `<button data-palette="${p.id}"><span class="ap-pdots sx-keep"><i style="background:${p.bg}"></i><i style="background:${p.ink}"></i><i style="background:${p.color}"></i></span>${p.name}</button>`).join('')}
      </div>
      <div class="ap-palrow">
        <label>底色 <input type="color" class="ap-pal" data-k="bg"></label>
        <label>文字色 <input type="color" class="ap-pal" data-k="ink"></label>
        <button class="ap-mini ap-pal-clear">沿用各 App 原本的顏色</button>
      </div>
      <p class="ap-hint">強調色就是上面的「主題色」；選配色組合時，主題色也會一起換。沒指定的顏色，約會、宅家、農場就用各自原本的樣子（農場的田地和動物不受影響）。想要更細，可以到下面的自訂 CSS 改 <code>--sx-bg</code>、<code>--sx-ink</code>、<code>--sx-accent</code>，只寫在某個 App 的範圍就只有那個 App 變。</p>

      <h2 class="section-title">字體</h2>
      <div class="ap-fonts" data-group="font">
        ${FONTS.map(f => `<button data-v="${f.id}" style="font-family:${esc(f.css)}"${f.id === 'user' ? ' hidden' : ''}>${f.name}<small>範例文字 Aa</small></button>`).join('')}
      </div>
      <div class="ap-fontfile">
        <button class="ap-mini ap-font-up">上傳字型檔（TTF／OTF／WOFF）</button>
        <button class="ap-mini ap-font-lib">用金鑰取得書庫的字體</button>
        <button class="ap-mini ap-font-del" hidden>移除我的字體</button>
        <p class="ap-hint">字型檔只存在這台裝置，不會跟著備份。請用你有權使用的字型。</p>
      </div>

      <h2 class="section-title">介面大小</h2>
      <div class="ap-seg" data-group="size">
        ${SIZES.map(z => `<button data-v="${z.id}">${z.name}</button>`).join('')}
      </div>

      <h2 class="section-title">視覺編輯（不用寫程式）</h2>
      <div class="ap-visual">
        <p class="ap-hint">選一個 App，直接在畫面上點選要改的地方（文字、按鈕、卡片、背景），用面板改顏色、大小、圓角、背景圖片；也可以放上圖片貼紙、用手指拖到喜歡的位置。</p>
        <select class="ap-vscope"></select>
        <button class="ap-vstart">開始編輯這個 App</button>
        <div class="ap-lib-head">圖片庫 <small class="ap-lib-count"></small></div>
        <div class="ap-lib"></div>
        <div class="ap-changed"></div>
      </div>

      <h2 class="section-title">自訂 CSS（進階）</h2>
      <div class="ap-css">
        <select class="ap-scope"></select>
        <textarea class="ap-editor" spellcheck="false" placeholder="/* 在這裡寫 CSS，會即時套用 */"></textarea>
        <div class="ap-css-err" hidden></div>
        <div class="ap-snips"></div>
        <div class="ap-css-actions"><button class="ap-go">前往這個 App</button><button class="ap-clear">清除這個範圍</button></div>
        <p class="ap-hint">選「全域」會套用到所有頁面；選某個 App 只會套用在那個 App（會自動加上 <code>body[data-app="…"]</code>）。想知道某個元素叫什麼 class，可以用瀏覽器的開發者工具檢查。不允許 @import 和外部腳本。</p>
      </div>

      <h2 class="section-title">預覽</h2>
      <div class="ap-preview">
        <div class="ap-prev-head">範例標題</div>
        <p>這是預覽文字，用來看目前的字體、大小與顏色。</p>
        <div class="ap-prev-row"><span class="ap-chip">標籤</span><span class="ap-chip ap-chip-on">已選取</span></div>
        <div class="ap-prev-img" style="background-image:linear-gradient(90deg,#f59e0b,#ef4444)">圖片、漸層不受深色影響</div>
      </div>

      <button class="ap-reset">恢復預設外觀</button>
    </div>`;

  const sync = () => {
    container.querySelectorAll('[data-group]').forEach(g => g.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.v === s[g.dataset.group])));
    container.querySelectorAll('.ap-swatch[data-color]').forEach(b => b.classList.toggle('active', b.dataset.color.toLowerCase() === s.color.toLowerCase()));
    const custom = container.querySelector('.ap-custom');
    custom.classList.toggle('active', !PRESETS.some(p => p.color.toLowerCase() === s.color.toLowerCase()));
    custom.style.background = custom.classList.contains('active') ? s.color : '';
    container.querySelector('.ap-color').value = s.color;
    container.querySelector('.ap-range').value = s.saturation;
    container.querySelector('.ap-danger').checked = s.keepDanger;
    const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
    container.querySelectorAll('.ap-pal').forEach(i => { i.value = s[i.dataset.k] || (i.dataset.k === 'bg' ? '#f6f1e7' : '#2a2622'); i.closest('label').classList.toggle('unset', !s[i.dataset.k]); });
    container.querySelectorAll('[data-palette]').forEach(b => { const p = PALETTES.find(x => x.id === b.dataset.palette); b.classList.toggle('active', same(p.bg, s.bg) && same(p.ink, s.ink) && same(p.color, s.color)); });
    container.querySelector('[data-for="saturation"]').textContent = s.saturation + '%';
  };
  // 即時套用並儲存（儲存失敗只提示，畫面仍然已經改了）
  let saving = Promise.resolve();
  const change = patch => {
    s = normalize({ ...s, ...patch });
    sync();
    saving = saving.then(() => saveAppearance(s)).catch(() => createToast('儲存外觀失敗', 'error'));
  };

  container.querySelector('.ios-back-btn').onclick = () => Router.back();
  container.querySelectorAll('[data-group]').forEach(g => g.querySelectorAll('button').forEach(b => { b.onclick = () => change({ [g.dataset.group]: b.dataset.v }); }));
  container.querySelectorAll('.ap-swatch[data-color]').forEach(b => { b.onclick = () => change({ color: b.dataset.color }); });
  const color = container.querySelector('.ap-color');
  color.oninput = () => change({ color: color.value });
  container.querySelector('.ap-danger').onchange = e => change({ keepDanger: e.target.checked });
  container.querySelectorAll('[data-palette]').forEach(b => { b.onclick = () => { const p = PALETTES.find(x => x.id === b.dataset.palette); change({ color: p.color, bg: p.bg, ink: p.ink }); }; });
  container.querySelectorAll('.ap-pal').forEach(i => { i.oninput = () => change({ [i.dataset.k]: i.value }); });
  container.querySelector('.ap-pal-clear').onclick = () => change({ bg: '', ink: '' });
  const range = container.querySelector('.ap-range');
  range.oninput = () => change({ saturation: Number(range.value) });
  container.querySelector('.ap-reset').onclick = () => { change({ ...DEFAULTS, customCss: s.customCss, appCss: s.appCss }); createToast('已恢復預設外觀（自訂 CSS 保留）'); };

  // ── 自訂 CSS 編輯器 ──
  const apps = getAllApps().filter(a => a.id && a.routes?.length);
  const scope = container.querySelector('.ap-scope');
  scope.innerHTML = '<option value="global">全域（所有頁面）</option>' + apps.map(a => `<option value="${esc(a.id)}">${esc(a.name || a.id)}</option>`).join('');
  const editor = container.querySelector('.ap-editor');
  const errBox = container.querySelector('.ap-css-err');
  const cssOf = key => (key === 'global' ? s.customCss : s.appCss[key]) || '';
  const showErr = () => {
    const msg = customCssErrors()[scope.value];
    errBox.hidden = !msg;
    errBox.textContent = msg ? '⚠ ' + msg + (/移除/.test(msg) ? '' : '（這段 CSS 暫時不會套用）') : '';
  };
  const setCss = (key, css) => change(key === 'global' ? { customCss: css } : { appCss: { ...s.appCss, [key]: css } });
  const snips = container.querySelector('.ap-snips');
  const drawSnips = () => {
    const list = snippetsFor(scope.value);
    snips.innerHTML = list.map((n, i) => `<button data-snip="${i}">＋${esc(n.name)}</button>`).join('');
    snips.querySelectorAll('[data-snip]').forEach(b => {
      b.onclick = () => {
        editor.value = (editor.value.trim() ? editor.value.replace(/\s*$/, '\n\n') : '') + list[b.dataset.snip].css + '\n';
        editor.oninput();
      };
    });
  };
  const loadEditor = () => {
    drawSnips();
    editor.value = cssOf(scope.value);
    showErr();
    container.querySelector('.ap-go').style.display = scope.value === 'global' ? 'none' : '';
  };
  let typing = null;
  editor.oninput = () => {
    clearTimeout(typing);
    typing = setTimeout(async () => { setCss(scope.value, editor.value); await saving; showErr(); }, 400);
  };
  scope.onchange = loadEditor;
  container.querySelector('.ap-clear').onclick = () => { editor.value = ''; setCss(scope.value, ''); showErr(); };
  container.querySelector('.ap-go').onclick = () => {
    const a = apps.find(x => x.id === scope.value);
    const p = a?.navItem?.path || a?.routes?.[0]?.path;
    if (p) Router.navigate(p);
  };
  loadEditor();

  // ── 視覺編輯：選 App、圖片庫、已修改的項目 ──
  const vscope = container.querySelector('.ap-vscope');
  vscope.innerHTML = apps.map(a => `<option value="${esc(a.id)}">${esc(a.name || a.id)}</option>`).join('');
  container.querySelector('.ap-vstart').onclick = () => {
    const a = apps.find(x => x.id === vscope.value);
    const p = a?.navItem?.path || a?.routes?.[0]?.path;
    if (!p) return;
    Router.navigate(p);
    setTimeout(() => startEditing({ onDone: () => Router.navigate('/appearance') }), 700);
  };
  const lib = container.querySelector('.ap-lib');
  const changed = container.querySelector('.ap-changed');
  const drawVisual = () => {
    const imgs = getImages();
    container.querySelector('.ap-lib-count').textContent = `${Object.keys(imgs).length} / ${MAX_IMAGES}`;
    lib.innerHTML = '';
    for (const [id, url] of Object.entries(imgs)) {
      const b = createElement('button', 'ap-lib-item');
      b.style.backgroundImage = `url("${url}")`;
      b.title = '點一下刪除這張圖片';
      b.onclick = async () => {
        if (!await askConfirm('刪除這張圖片？用到它的貼紙也會一起移除，背景圖片會失效。', { title: '刪除圖片' })) return;
        await removeImage(id);
        change({ stickers: s.stickers.filter(x => x.img !== id) });
        drawVisual();
      };
      lib.appendChild(b);
    }
    const file = createElement('input'); file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp,image/gif'; file.multiple = true; file.style.display = 'none';
    const add = createElement('button', 'ap-lib-item ap-lib-add', { textContent: '＋上傳' });
    add.onclick = () => file.click();
    file.onchange = async () => {
      for (const f of file.files) {
        try { await addImageFile(f); } catch (e) { createToast(e.message || '上傳失敗', 'error'); break; }
      }
      drawVisual();
    };
    lib.append(add, file);
    // 各 App 已經改過的東西：可以整個重設
    const names = Object.fromEntries(apps.map(a => [a.id, a.name || a.id]));
    const ids = [...new Set([...Object.keys(s.appRules), ...Object.keys(s.appOrders), ...s.stickers.map(x => x.app).filter(x => x !== '*')])];
    changed.innerHTML = ids.length || s.stickers.some(x => x.app === '*') ? '<div class="ap-lib-head">已經修改的地方</div>' : '';
    for (const id of ids) {
      const n = (s.appRules[id] || []).length, st = s.stickers.filter(x => x.app === id).length;
      const row = createElement('div', 'ap-changed-row');
      row.append(createElement('span', '', { textContent: `${names[id] || id}：${n} 處修改、${(s.appOrders[id] || []).length} 處順序、${st} 個貼紙` }));
      const btn = createElement('button', 'ap-mini', { textContent: '重設' });
      btn.onclick = async () => {
        if (!await askConfirm(`把「${names[id] || id}」改過的地方全部還原？`, { title: '重設' })) return;
        const { [id]: _drop, ...rest } = s.appRules;
        const { [id]: _dropOrder, ...restOrders } = s.appOrders;
        change({ appRules: rest, appOrders: restOrders, stickers: s.stickers.filter(x => x.app !== id) });
        drawVisual();
      };
      row.append(btn); changed.appendChild(row);
    }
    if (s.stickers.some(x => x.app === '*')) {
      const row = createElement('div', 'ap-changed-row');
      row.append(createElement('span', '', { textContent: `所有頁面的貼紙：${s.stickers.filter(x => x.app === '*').length} 個` }));
      const btn = createElement('button', 'ap-mini', { textContent: '移除' });
      btn.onclick = () => { change({ stickers: s.stickers.filter(x => x.app !== '*') }); drawVisual(); };
      row.append(btn); changed.appendChild(row);
    }
  };
  drawVisual();

  // ── 桌布：選照片或現成的，一步就換好（主畫面與鎖定畫面）──
  const wall = container.querySelector('.ap-wall');
  const drawWall = async () => {
    for (const k of ['home', 'lock']) wall.querySelector(`[data-k="${k}"]`).style.background = (await wallpaperBackground(k)) || '';
    await drawAdjust();
    const active = await currentWallpaperTheme();
    const box = wall.querySelector('.ap-wall-presets');
    box.replaceChildren();
    for (const t of await ownedThemes()) {
      const b = createElement('button', 'ap-wall-preset' + (t.id === active ? ' active' : ''));
      const sw = createElement('span', 'ap-wall-sw'); sw.style.background = t.css;
      b.append(sw, createElement('span', 'ap-wall-name', { textContent: t.name }));
      b.onclick = async () => { await setWallpaperTheme(t.id); createToast('已換成「' + t.name + '」，回主畫面看看'); drawWall(); };
      box.appendChild(b);
    }
  };
  const wallFile = createElement('input'); wallFile.type = 'file'; wallFile.accept = 'image/png,image/jpeg,image/webp,image/gif'; wallFile.style.display = 'none';
  wall.appendChild(wallFile);
  wall.querySelector('.ap-wall-pick').onclick = () => wallFile.click();
  // 裁成手機畫面的比例；取消回傳 null
  const cropWallpaper = (src, view) => {
    const box = (window.App?.getAppContainer() || document.getElementById('app')).getBoundingClientRect();
    const width = Math.min(1170, Math.max(720, box.width * (window.devicePixelRatio || 1)));
    return openCropper({ src, view, aspect: box.width / box.height, width, title: '調整桌布' });
  };
  wallFile.onchange = async () => {
    const f = wallFile.files[0];
    wallFile.value = '';
    if (!f) return;
    try {
      const src = await fileToDataUrl(f, 2048);
      const done = await cropWallpaper(src);
      if (!done) return;
      await setWallpaperImage(done.url);
      await rememberSource('wallpaper', done.url, src, done.view);
      createToast('桌布換好了，回主畫面看看');
      drawWall();
    }
    catch (e) { createToast(e.message || '這張圖片無法使用', 'error'); }
  };
  // 現在用的桌布是圖片時：可以再調整大小和位置。主畫面和鎖定畫面不一樣（從相簿分別設的）就分開調
  const drawAdjust = async () => {
    const home = await SettingsDB.get('wallpaper_url');
    const lock = await SettingsDB.get('lockscreen_url');
    const button = (label, name, current, both) => {
      const b = createElement('button', 'ap-mini', { textContent: label, type: 'button' });
      b.onclick = async () => {
        const { src, view } = await sourceFor(name, current);
        const done = await cropWallpaper(src, view);
        if (!done) return;
        if (both) await setWallpaperImage(done.url); else await SettingsDB.set(name + '_url', done.url);
        await rememberSource(name, done.url, src, done.view);
        createToast('桌布換好了，回主畫面看看');
        drawWall();
      };
      return b;
    };
    wall.querySelector('.ap-wall-adjust').replaceChildren(...[
      home && button(home === lock ? '調整大小和位置' : '調整主畫面圖片', 'wallpaper', home, home === lock),
      lock && lock !== home && button('調整鎖定畫面圖片', 'lockscreen', lock, false)
    ].filter(Boolean));
  };
  wall.querySelector('.ap-wall-shop').onclick = () => Router.navigate('/theme-shop');
  wall.querySelector('.ap-wall-tile').onclick = () => openTileMaker({
    title: 'Q 版拼貼桌布',
    doneLabel: '設成桌布',
    onDone: async url => { await setWallpaperImage(url); createToast('桌布換好了，回主畫面看看'); drawWall(); }
  });
  wall.querySelector('.ap-wall-reset').onclick = async () => {
    if (!await askConfirm('恢復成預設桌布？（會一併清除相簿設定的桌布與鎖屏圖片）', { title: '恢復預設桌布' })) return;
    await resetWallpaper();
    createToast('已恢復預設桌布');
    drawWall();
  };
  drawWall();

  // ── App 圖示 ──
  let icons = await loadIconPrefs();
  const iconBox = container.querySelector('.ap-icons');
  const navItems = await getNavItems();
  const drawIcons = () => iconBox.replaceChildren(...navItems.map(app => {
    const b = createElement('button', 'ap-icon', { type: 'button' });
    const tile = createElement('div', 'home-app-icon-bg');
    paintIcon(tile, app, icons, 'text-3xl');
    b.append(tile, createElement('span', '', { textContent: appName(app.label) }));
    b.onclick = () => openIconEditor({ app, prefs: icons, onChange: next => { icons = next; drawIcons(); } });
    return b;
  }));
  container.querySelector('.ap-icons-reset').onclick = async () => {
    if (!await askConfirm('把全部 App 的圖示和顏色恢復原本？', { title: '恢復圖示' })) return;
    icons = normalizeIcons(null);
    await saveIconPrefs(icons);
    drawIcons();
  };
  drawIcons();

  // ── 自己上傳的字體 ──
  const fontDel = container.querySelector('.ap-font-del');
  const fontFile = createElement('input'); fontFile.type = 'file'; fontFile.style.display = 'none'; // 不設 accept：iPhone 會把字型檔反灰
  container.querySelector('.ap-fontfile').appendChild(fontFile);
  const drawFont = async () => {
    const name = await userFontName();
    container.querySelector('.ap-fonts [data-v="user"]').hidden = !name;
    fontDel.hidden = !name;
    if (name) await ensureUserFont();
  };
  container.querySelector('.ap-font-up').onclick = () => fontFile.click();
  container.querySelector('.ap-font-lib').onclick = () => Router.navigate('/import-worldbook-key');
  fontFile.onchange = async () => {
    const f = fontFile.files[0];
    fontFile.value = '';
    if (!f) return;
    try { await saveUserFont(f); await drawFont(); change({ font: 'user' }); createToast('字體換好了'); }
    catch (e) { createToast(e.message || '上傳失敗', 'error'); }
  };
  fontDel.onclick = async () => {
    if (!await askConfirm('移除上傳的字體？')) return;
    await removeUserFont();
    if (s.font === 'user') change({ font: 'system' });
    drawFont();
  };
  drawFont();

  sync();
  return { element: container, cleanup: null };
}

export default {
  id: 'appearance',
  name: '外觀設定',
  icon: 'palette',
  routes: [{ path: '/appearance', render: renderAppearance }],
  navItem: { label: '外觀', icon: 'palette', path: '/appearance', showInNav: true, order: 140 },
  stylesPath: 'js/apps/appearance/style.css'
};
