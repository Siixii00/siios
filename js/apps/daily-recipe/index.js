import Router from '../../router.js';
import { createElement, createToast } from '../../components.js';
import { SettingsDB, CharactersDB } from '../../db.js';
import APIClient from '../../api.js';
import { askForm } from '../../core/dialogs.js';
import { buildAppContext } from '../../core/app-context-builder.js';
import { saveInteractionMemory } from '../../core/memory-saver.js';
import { RECIPES, CATEGORIES, filterRecipes, todayPick, sampleRecipes, parsePick } from './recipes.js';

const FAVORITES_KEY = 'recipe_favorites';
const CHAR_KEY = 'recipe_char_id';
const PICK_KEY = 'recipe_char_pick'; // 今天角色親口推薦的那道：{ charId, day, line, recipe }

let current = null;      // 目前顯示的食譜（可能是 AI 生成的）

const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

async function loadFavorites() {
  const list = await SettingsDB.get(FAVORITES_KEY);
  return Array.isArray(list) ? list : [];
}

function normalizeRecipe(raw) {
  const arr = v => (Array.isArray(v) ? v.map(x => String(x).trim()).filter(Boolean) : []);
  const r = {
    name: String(raw?.name || '').trim(),
    time: String(raw?.time || '').trim() || '—',
    difficulty: String(raw?.difficulty || '').trim() || '—',
    ingredients: arr(raw?.ingredients),
    steps: arr(raw?.steps)
  };
  return r.name && r.ingredients.length && r.steps.length ? r : null;
}

// 模型有時會在 JSON 前後加說明文字或程式碼框，取出第一個 JSON 物件再解析
function parseRecipeJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const data = JSON.parse(text.slice(start, end + 1));
    const recipe = normalizeRecipe(data);
    return recipe ? { recipe, line: String(data.line || '').trim() } : null;
  } catch { return null; }
}

// 角色的設定、世界書、對使用者的記憶；沒有角色就是空的
async function charContext(char, wish) {
  if (!char) return '';
  const ctx = await buildAppContext({ characterId: char.id, userMessage: wish || '今天吃什麼', keywordText: '料理 做菜 吃飯' });
  return `${ctx.systemPrompt || ''}\n\n# 這次的事\n你是 ${char.name}，正在幫${ctx.user?.name || '對方'}想今天煮什麼。考慮你記得的喜好、過敏、忌口和最近聊過的事（過敏與忌口一定要避開），用你自己的口吻說話，不要提到你是 AI。`;
}

async function pickByChar(char, wish, pool) {
  const list = sampleRecipes(pool, 40);
  const text = await APIClient.complete([
    { role: 'system', content: `${await charContext(char, wish)}\n\n從清單裡挑一道推薦，說一兩句為什麼。只輸出 JSON：{"name":"清單裡的料理名（照抄）","line":"你說的話（40 字以內）"}` },
    { role: 'user', content: `${wish ? '我想吃：' + wish + '\n' : ''}清單：${list.map(r => r.name).join('、')}` }
  ], { maxTokens: 300, temperature: 0.9 });
  const picked = parsePick(text, list);
  if (!picked) throw new Error('這次沒有挑好，再試一次看看');
  return picked;
}

async function generateRecipe(char, wish) {
  const head = char ? `${await charContext(char, wish)}\n\n` : '';
  const text = await APIClient.complete([
    {
      role: 'system',
      content: head + '你是家常料理食譜助手。請產生一道適合在家做的食譜，使用繁體中文。只輸出一個 JSON 物件，不要任何其他文字，格式：{"name":"料理名","time":"30 分鐘","difficulty":"簡單|中等|費工","ingredients":["食材 份量"],"steps":["步驟一","步驟二"]' + (char ? ',"line":"用你的口吻說一句為什麼推薦"' : '') + '}。食材 3 到 10 項、步驟 3 到 8 步，內容必須實際可行。'
    },
    { role: 'user', content: wish ? '我想吃：' + wish : '請推薦一道今天適合吃的家常菜' }
  ], { maxTokens: 900, temperature: 0.9 });
  const result = parseRecipeJson(text);
  if (!result) throw new Error('模型回傳的內容不是有效的食譜，請再試一次');
  return result;
}

function remember(char, recipe, line) {
  if (!char) return;
  saveInteractionMemory({
    characterId: char.id, sourceApp: 'daily-recipe', sourceType: 'interaction', sourceSubtype: 'recommend',
    content: `推薦用戶做「${recipe.name}」${line ? '：' + line : ''}`, importance: 0.3
  }).catch(() => {});
}

async function renderDailyRecipe() {
  const container = createElement('div', 'app-container recipe-app');
  container.innerHTML = `
    <header class="ios-header">
      <button class="ios-back-btn"><i class="fas fa-chevron-left"></i> 返回</button>
      <h1 class="menu-title">每日食譜</h1>
    </header>
    <div class="page">
      <section class="recipe-char">
        <div class="rc-head"><div class="rc-avatar"></div><select class="rc-select" aria-label="誰來推薦"></select><span>的推薦</span></div>
        <p class="rc-line"></p>
        <button class="r-btn rc-ask">請角色親口挑一道</button>
        <p class="rc-note">會呼叫一次 AI（花 token），角色會照你的喜好和忌口挑</p>
      </section>
      <div class="recipe-card"></div>
      <div class="recipe-actions">
        <button class="r-btn r-next">換一道</button>
        <button class="r-btn r-fav"></button>
        <button class="r-btn r-ai">AI 生成</button>
      </div>
      <div class="recipe-browse">
        <h3>全部食譜</h3>
        <input type="search" class="r-search" placeholder="搜尋料理或食材，例如：雞蛋 番茄" aria-label="搜尋料理或食材">
        <div class="r-chips"></div>
        <div class="r-count"></div>
        <div class="r-list"></div>
      </div>
      <div class="recipe-favs"><h3>我的收藏</h3><div class="fav-list"></div></div>
    </div>`;
  container.querySelector('.ios-back-btn').onclick = () => Router.back();
  const $ = sel => container.querySelector(sel);
  const card = $('.recipe-card');
  const favBtn = $('.r-fav');
  const favList = $('.fav-list');
  let favorites = await loadFavorites();
  let category = '', query = '';

  const chars = (await CharactersDB.getAll()).filter(c => c?.id && c.name);
  const savedId = await SettingsDB.get(CHAR_KEY);
  const activeName = await SettingsDB.get('sx_char_name');
  let char = chars.find(c => c.id === savedId) || chars.find(c => c.name === activeName) || chars[0] || null;

  const isFav = r => favorites.some(f => f.name === r.name);
  const pool = () => filterRecipes(RECIPES, { category, query });

  function drawCard(badge) {
    const r = current;
    card.innerHTML = '';
    card.appendChild(createElement('div', 'recipe-badge', { textContent: badge }));
    card.appendChild(createElement('h2', 'recipe-name', { textContent: r.name }));
    const meta = createElement('div', 'recipe-meta');
    meta.append(createElement('span', '', { textContent: '⏱ ' + r.time }), createElement('span', '', { textContent: '📶 ' + r.difficulty }));
    card.appendChild(meta);
    const ing = createElement('div', 'recipe-section');
    ing.appendChild(createElement('h3', '', { textContent: '食材' }));
    const ul = createElement('ul', 'ingredient-list');
    r.ingredients.forEach(i => ul.appendChild(createElement('li', '', { textContent: i })));
    ing.appendChild(ul);
    const steps = createElement('div', 'recipe-section');
    steps.appendChild(createElement('h3', '', { textContent: '步驟' }));
    const ol = createElement('ol', 'step-list');
    r.steps.forEach(s => ol.appendChild(createElement('li', '', { textContent: s })));
    steps.appendChild(ol);
    card.append(ing, steps);
    favBtn.textContent = isFav(r) ? '★ 已收藏' : '☆ 收藏';
  }

  function show(recipe, badge, scroll = false) {
    current = recipe;
    drawCard(badge);
    if (scroll) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function drawCharHead(line) {
    const av = $('.rc-avatar');
    av.textContent = char?.avatar ? '' : (char?.name || '?').slice(0, 1);
    av.style.backgroundImage = char?.avatar ? `url(${JSON.stringify(char.avatar)})` : '';
    $('.rc-line').textContent = line;
  }

  // 今天的推薦：角色親口說過就沿用；沒有就固定挑一道，不呼叫 AI
  async function showToday() {
    if (!char) {
      $('.recipe-char').hidden = true;
      show(todayPick(RECIPES, new Date()), '今日推薦');
      return;
    }
    const saved = await SettingsDB.get(PICK_KEY);
    if (saved?.charId === char.id && saved.day === dayKey() && saved.recipe) {
      drawCharHead(saved.line || `今天做${saved.recipe.name}吧。`);
      show(saved.recipe, `${char.name} 推薦`);
    } else {
      const recipe = todayPick(RECIPES, new Date(), char.id);
      drawCharHead(`今天想推薦你做「${recipe.name}」。`);
      show(recipe, `${char.name} 推薦`);
    }
  }

  async function adopt({ recipe, line }) {
    if (char) {
      await SettingsDB.set(PICK_KEY, { charId: char.id, day: dayKey(), line, recipe });
      drawCharHead(line || `今天做${recipe.name}吧。`);
      remember(char, recipe, line);
    }
    show(recipe, char ? `${char.name} 推薦` : 'AI 生成', true);
  }

  async function busy(btn, label, job) {
    const old = btn.textContent;
    btn.disabled = true;
    btn.textContent = label;
    try { await job(); }
    catch (e) { createToast(e.message || '失敗了，請再試一次', 'error'); }
    finally { btn.disabled = false; btn.textContent = old; }
  }

  function drawList() {
    const list = pool();
    $('.r-count').textContent = list.length ? `${list.length} 道` : '沒有符合的食譜。可以按「AI 生成」請 AI 想一道。';
    const box = $('.r-list');
    box.replaceChildren();
    list.forEach(r => {
      const b = createElement('button', 'r-item', { type: 'button' });
      b.append(createElement('span', 'r-item-name', { textContent: r.name }), createElement('span', 'r-item-meta', { textContent: `${r.time}・${r.difficulty}` }));
      b.onclick = () => show(r, r.category, true);
      box.appendChild(b);
    });
  }

  function drawChips() {
    const box = $('.r-chips');
    box.replaceChildren();
    ['', ...CATEGORIES].forEach(c => {
      const b = createElement('button', 'r-chip' + (c === category ? ' on' : ''), { type: 'button', textContent: c || '全部' });
      b.onclick = () => { category = c; drawChips(); drawList(); };
      box.appendChild(b);
    });
  }

  function drawFavs() {
    favList.replaceChildren();
    if (favorites.length === 0) {
      favList.appendChild(createElement('div', 'empty-fav', { textContent: '還沒有收藏，喜歡的食譜按「收藏」就會出現在這裡' }));
      return;
    }
    favorites.forEach(f => {
      const row = createElement('div', 'fav-row');
      const open = createElement('button', 'fav-open', { textContent: f.name });
      open.onclick = () => show(f, '我的收藏', true);
      const del = createElement('button', 'fav-del', { textContent: '移除', 'aria-label': '移除收藏：' + f.name });
      del.onclick = async () => {
        favorites = favorites.filter(x => x.name !== f.name);
        await SettingsDB.set(FAVORITES_KEY, favorites);
        drawFavs();
        if (current?.name === f.name) favBtn.textContent = '☆ 收藏';
      };
      row.append(open, del);
      favList.appendChild(row);
    });
  }

  const select = $('.rc-select');
  chars.forEach(c => select.appendChild(createElement('option', '', { value: c.id, textContent: c.name })));
  if (char) select.value = char.id;
  select.onchange = async () => {
    char = chars.find(c => String(c.id) === select.value) || char;
    await SettingsDB.set(CHAR_KEY, char.id);
    await showToday();
  };

  const askBtn = $('.rc-ask');
  askBtn.onclick = async () => {
    const form = await askForm({
      title: `請 ${char.name} 挑一道`,
      hint: '可以留白。分類或搜尋有選的話，只從那個範圍挑',
      fields: [{ key: 'wish', label: '今天想吃什麼（選填）', placeholder: '例如：清爽一點、家裡只有雞蛋和番茄' }],
      submitLabel: '問問看'
    });
    if (!form) return;
    await busy(askBtn, `${char.name} 在想…`, async () => adopt(await pickByChar(char, form.wish, pool().length ? pool() : RECIPES)));
  };

  // 「換一道」：從目前的分類／搜尋範圍裡換
  $('.r-next').onclick = () => {
    const list = pool().filter(r => r.name !== current?.name);
    if (!list.length) { createToast('這個範圍沒有別道了'); return; }
    show(list[Math.floor(Math.random() * list.length)], '換一道');
  };
  favBtn.onclick = async () => {
    if (!current) return;
    const adding = !isFav(current);
    favorites = isFav(current) ? favorites.filter(f => f.name !== current.name) : [...favorites, current];
    await SettingsDB.set(FAVORITES_KEY, favorites);
    if (adding) import('../../core/activity-memory.js').then(m => m.rememberActivity({ sourceApp: 'daily-recipe', content: `用戶收藏了食譜「${current.name}」`, importance: 0.3 })).catch(() => {});
    favBtn.textContent = isFav(current) ? '★ 已收藏' : '☆ 收藏';
    drawFavs();
  };
  const aiBtn = $('.r-ai');
  aiBtn.onclick = async () => {
    const form = await askForm({
      title: 'AI 生成食譜',
      hint: '清單裡沒有想吃的時候用。可以留白，讓 AI 隨機想一道（會花 token）',
      fields: [{ key: 'wish', label: '想吃什麼（選填）', placeholder: '例如：清爽的雞肉料理、冰箱剩的高麗菜' }],
      submitLabel: '生成'
    });
    if (!form) return;
    await busy(aiBtn, '生成中…', async () => adopt(await generateRecipe(char, form.wish)));
  };

  let typing;
  $('.r-search').oninput = e => {
    clearTimeout(typing);
    typing = setTimeout(() => { query = e.target.value.trim(); drawList(); }, 200);
  };

  drawChips();
  drawList();
  drawFavs();
  await showToday();
  return { element: container, cleanup: () => { clearTimeout(typing); current = null; } };
}

export default {
  id: 'daily-recipe',
  name: '每日食譜',
  icon: 'soup_kitchen',
  routes: [{ path: '/daily-recipe', render: renderDailyRecipe }],
  navItem: { label: '每日食譜', icon: 'soup_kitchen', path: '/daily-recipe', showInNav: true, order: 121 },
  stylesPath: 'js/apps/daily-recipe/style.css'
};
