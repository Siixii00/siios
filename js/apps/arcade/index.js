import Router from '../../router.js';
import { createElement, createToast } from '../../components.js';
import { isRestricted } from '../../core/age-gate.js';
import { SettingsDB } from '../../db.js';
import { getBalance, charge, formatMoney, WalletError } from '../../core/wallet.js';
import { loadProgress, totalStars, GEMS_PER_STAR, loadStreak, loadDaily } from './games/levels.js';
import { lobbyHtml, nextDaily, DAILY_GAMES } from './lobby.js';
import { sfx, soundOn, setSound } from '../../core/game-sfx.js';
import { bindRipple } from '../../core/game-fx.js';
import { openWish } from './gacha-wish.js';
import { PITY4, rate5At, rateInfo, pick5, upOf, recentHistory } from './gacha-rates.js';
import { LEVELS as L2048 } from './games/g2048-core.js';
import { LEVEL_COUNT as LSNAKE } from './games/snake-core.js';
import { LEVELS as LMEMORY } from './games/memory-core.js';
import { LEVELS as LMINES } from './games/mines-core.js';
import { LEVELS as LSUDOKU } from './games/sudoku-core.js';
import { LEVELS as LSLIDE } from './games/slide-core.js';
import { LEVELS as LLIGHTS } from './games/lights-core.js';
import { LEVELS as LBULLS } from './games/bulls-core.js';

// rarity5＝常駐 5★（歪了會從這裡隨機出）；limited5＝限定 5★（可以選一位當 UP，依實裝先後，可能沒跟上最新版本）
const GACHA_CONFIGS = {
  genshin: {
    name: '原神',
    currency: '原石',
    pullCost: 160,
    pity: 90,
    rates: { rarity5: 0.006, rarity4: 0.051, rarity3: 0.943 },
    pool: {
      rarity5: ['刻晴', '莫娜', '七七', '迪盧克', '琴', '提納里', '迪希雅', '夢見月瑞希'],
      limited5: ['溫迪', '可莉', '達達利亞', '鍾離', '甘雨', '阿貝多', '魈', '胡桃', '優菈', '楓原萬葉', '神里綾華', '宵宮', '雷電將軍', '珊瑚宮心海', '荒瀧一斗', '八重神子', '申鶴', '神里綾人', '夜蘭', '納西妲', '流浪者', '艾爾海森', '白朮', '林尼', '那維萊特', '芙寧娜', '娜維婭', '閒雲', '千織', '阿蕾奇諾', '克洛琳德', '希格雯', '瑪拉妮', '基尼奇', '希諾寧', '恰斯卡', '瑪薇卡'],
      rarity4: ['芭芭拉', '菲謝爾', '香菱', '行秋', '諾艾爾', '凝光', '班尼特', '砂糖'],
      rarity3: ['冷刃', '黎明神劍', '鴉羽弓']
    }
  },
  starrail: {
    name: '崩壞：星穹鐵道',
    currency: '星瓊',
    pullCost: 160,
    pity: 90,
    rates: { rarity5: 0.006, rarity4: 0.051, rarity3: 0.943 },
    pool: {
      rarity5: ['姬子', '瓦爾特', '布洛妮婭', '傑帕德', '克拉拉', '彥卿', '白露'],
      limited5: ['希兒', '符玄', '景元', '刃', '銀狼', '卡芙卡', '鏡流', '丹恆•飲月', '羅剎', '藿藿', '阮•梅', '黃泉', '花火', '黑天鵝', '砂金', '知更鳥', '真理醫生', '銀枝', '托帕&帳帳', '流螢', '波提歐', '翡翠', '靈砂', '星期日', '飛霄', '椒丘', '雲璃', '忘歸人', '亂破', '緹寶', '遐蝶', '阿格萊雅', '那刻夏', '風堇', '賽飛兒', '白厄', '萬敵', '大黑塔'],
      rarity4: ['艾絲妲', '黑塔', '丹恆', '娜塔莎', '佩拉', '素裳', '虎克'],
      rarity3: ['琥珀', '鋒鏑', '天傾']
    }
  },
  zzz: {
    name: '絕區零',
    currency: '菲林',
    pullCost: 160,
    pity: 90,
    rates: { rarity5: 0.006, rarity4: 0.051, rarity3: 0.943 },
    pool: {
      rarity5: ['萊卡恩', '格莉絲', '珂蕾妲', '麗娜', '11號'],
      limited5: ['艾蓮', '朱鳶', '貓又', '青衣', '簡', '柳', '柏妮思', '星見雅', '耀嘉音', '伊芙琳', '凱撒', '萊特', '悠真', '薇薇安', '儀玄'],
      rarity4: ['妮可', '安比', '比利', '蒼角', '本', '安東'],
      rarity3: ['都市街頭球', '新手刀', '基礎音擎']
    }
  }
};

let gachaState = {
  currentGame: 'genshin',
  pity5: 0,
  pity4: 0,
  guarantee: false, // 大保底：上一個 5★ 歪了，下一個 5★ 一定是 UP
  upChar: {}, // 每個遊戲選的 UP 角色：{ genshin: '胡桃', … }
  currency: 16000,
  totalSpent: 0,
  stats: { total: 0, rarity5: 0, rarity4: 0, rarity3: 0 },
  history: [],
  lastCheckin: ''
};

const EXCHANGE = { cost: 100, gems: 160 }; // $100 虛擬錢包 = 160 貨幣
const DAILY_GEMS = 1600;
const todayStr = () => new Date().toDateString();

async function loadGachaState() {
  const saved = await SettingsDB.get('arcade_gacha');
  if (saved) {
    gachaState = { ...gachaState, ...saved };
  }
}

async function saveGachaState() {
  await SettingsDB.set('arcade_gacha', {
    ...gachaState,
    history: recentHistory(gachaState.history)
  });
}

function getRandomRarity(config, n) { // n：距離上一個 5★ 的第幾抽（1 起算），軟保底靠它
  const p5 = rate5At(config.rates.rarity5, n);
  const rand = Math.random();
  if (rand < p5) return 5;
  if (rand < p5 + config.rates.rarity4) return 4;
  return 3;
}

function pull(config) {
  let rarity = getRandomRarity(config, gachaState.pity5 + 1);
  
  if (gachaState.pity5 >= config.pity - 1) {
    rarity = 5;
  } else if (gachaState.pity4 >= PITY4 - 1) {
    rarity = Math.max(rarity, 4);
  }
  
  if (rarity === 5) {
    gachaState.pity5 = 0;
  } else {
    gachaState.pity5++;
  }
  
  if (rarity === 4) {
    gachaState.pity4 = 0;
  } else {
    gachaState.pity4++;
  }
  
  let item, tag;
  if (rarity === 5) {
    const r = pick5(config, upOf(config, gachaState.upChar?.[gachaState.currentGame]), gachaState.guarantee);
    gachaState.guarantee = r.guarantee;
    item = r.name; tag = r.tag;
  } else {
    const items = config.pool[`rarity${rarity}`];
    item = items[Math.floor(Math.random() * items.length)];
  }
  
  gachaState.stats.total++;
  gachaState.stats[`rarity${rarity}`]++;
  
  return tag ? { name: item, rarity, tag } : { name: item, rarity };
}

// 抽一次或十次：扣款、抽、記錄；貨幣不夠回傳 null（已跳提示）。結果照抽到的順序
let closeWish = null; // 祈願畫面開著時的關閉函式

async function doPull(count) {
  const config = GACHA_CONFIGS[gachaState.currentGame];
  const cost = config.pullCost * count;
  if (gachaState.currency < cost) {
    createToast('貨幣不足！可以每日簽到，或用錢包兌換', 'error');
    return null;
  }
  gachaState.currency -= cost;
  gachaState.totalSpent += cost;
  const results = [];
  for (let i = 0; i < count; i++) {
    const result = pull(config);
    gachaState.history.push(result);
    results.push(result);
  }
  await saveGachaState();
  return results;
}

// 補貨幣：每日簽到、用錢包兌換
async function doRefill(kind) {
  if (kind === 'daily') {
    if (gachaState.lastCheckin === todayStr()) return;
    gachaState.currency += DAILY_GEMS;
    gachaState.lastCheckin = todayStr();
    createToast('簽到成功，+' + DAILY_GEMS, 'success');
  } else {
    try {
      await charge(EXCHANGE.cost, '街機廳：兌換貨幣', { category: 'arcade' });
    } catch (e) {
      createToast(e instanceof WalletError ? e.message : '兌換失敗', 'error');
      return;
    }
    gachaState.currency += EXCHANGE.gems;
    createToast('已兌換 ' + EXCHANGE.gems, 'success');
  }
  await saveGachaState();
}

// 抽卡分頁：入口卡片＋統計與紀錄；真正抽卡在全螢幕的祈願畫面（gacha-wish.js），可以轉成橫式
function renderGachaGame(container) {
  const config = GACHA_CONFIGS[gachaState.currentGame];

  container.innerHTML = `
    <div class="gacha-container">
      <div class="gacha-header">
        <div class="game-tabs">
          ${Object.entries(GACHA_CONFIGS).map(([key, cfg]) => `
            <button class="game-tab ${key === gachaState.currentGame ? 'active' : ''}" data-game="${key}">${cfg.name}</button>
          `).join('')}
        </div>
      </div>

      <button class="wish-entry" data-act="open-wish">
        <span class="we-kicker">${config.name}・限定祈願</span>
        <span class="we-title">進入祈願</span>
        <span class="we-sub">全螢幕星空介面・可以轉成橫式</span>
      </button>

      <div class="gacha-info">
        <div class="currency-display">
          <i class="fas fa-gem"></i>
          <span class="currency-amount">${gachaState.currency}</span>
          <span class="currency-name">${config.currency}</span>
        </div>
        <div class="pity-info">
          <span>保底進度: ${gachaState.pity5}/${config.pity}</span><br>
          <span>${rateInfo(config).line}</span>
        </div>
      </div>

      <div class="gacha-stats">
        <div class="stat-item">
          <span class="stat-label">總抽數</span>
          <span class="stat-value">${gachaState.stats.total}</span>
        </div>
        <div class="stat-item rarity-5">
          <span class="stat-label">5★</span>
          <span class="stat-value">${gachaState.stats.rarity5}</span>
        </div>
        <div class="stat-item rarity-4">
          <span class="stat-label">4★</span>
          <span class="stat-value">${gachaState.stats.rarity4}</span>
        </div>
      </div>

      <div class="gacha-history">
        <h3>最近抽卡紀錄</h3>
        <div class="history-list">
          ${gachaState.history.slice(-10).reverse().map(h => `
            <div class="history-item rarity-${h.rarity}">
              <span class="history-rarity">${h.rarity}★</span>
              <span class="history-name">${h.name}</span>
            </div>
          `).join('') || '<div class="empty-history">尚無紀錄</div>'}
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('.game-tab').forEach(tab => {
    tab.onclick = async () => {
      gachaState.currentGame = tab.dataset.game;
      gachaState.pity5 = 0;
      gachaState.pity4 = 0;
      gachaState.guarantee = false;
      await saveGachaState();
      renderGachaGame(container);
    };
  });

  container.querySelector('[data-act="open-wish"]').onclick = () => { closeWish = openWish(container.closest('.arcade-app'), {
    configs: GACHA_CONFIGS,
    getState: () => gachaState,
    pull: doPull,
    refill: doRefill,
    switchGame: async key => {
      gachaState.currentGame = key;
      gachaState.pity5 = 0;
      gachaState.pity4 = 0;
      gachaState.guarantee = false;
      await saveGachaState();
    },
    setUp: async name => {
      gachaState.upChar = { ...gachaState.upChar, [gachaState.currentGame]: name };
      await saveGachaState();
    },
    money: formatMoney,
    EXCHANGE,
    DAILY_GEMS,
    todayStr,
    onClose: () => { closeWish = null; renderGachaGame(container); }
  }); };
}

// total：關卡數（累計星數的分母）；store：關卡進度存在 SettingsDB 的哪個鍵（見 games/levels.js 的 key）
const GAMES = [
  { id: 'gacha', name: '抽卡模擬' },
  { id: 'gomoku', name: '五子棋' },
  { id: 'g2048', name: '2048', store: '2048', total: L2048.length },
  { id: 'snake', name: '貪吃蛇', store: 'snake', total: LSNAKE },
  { id: 'memory', name: '翻牌配對', store: 'memory', total: LMEMORY.length },
  { id: 'mines', name: '踩地雷', store: 'mines', total: LMINES.length },
  { id: 'sudoku', name: '數獨', store: 'sudoku', total: LSUDOKU.length },
  { id: 'slide', name: '華容道', store: 'slide', total: LSLIDE.length },
  { id: 'lights', name: '關燈', store: 'lights', total: LLIGHTS.length },
  { id: 'bulls', name: '猜數字', store: 'bulls', total: LBULLS.length }
];

// 各遊戲累計的星星（不含消消樂，它有自己的 App）
async function starSummary() {
  let got = 0, all = 0;
  const stars = {};
  for (const g of GAMES) {
    if (!g.store) continue;
    stars[g.id] = totalStars(await loadProgress(g.store));
    got += stars[g.id];
    all += g.total * 3;
  }
  return { got, all, stars };
}

async function renderArcade(params) {
  await loadGachaState();
  
  const container = createElement('div', 'app-container arcade-app');
  
  container.innerHTML = `
    <header class="ios-header">
      <button class="ios-back-btn">
        <i class="fas fa-chevron-left"></i> 返回
      </button>
      <h1 class="menu-title">街機廳</h1>
    </header>
    
    <div class="page">
      <p class="arcade-summary" id="arcade-summary"></p>
      <div id="arcade-content"></div>
    </div>
  `;
  
  const backBtn = container.querySelector('.ios-back-btn');
  const title = container.querySelector('.menu-title');
  
  let content = container.querySelector('#arcade-content');
  let stopGame = null;
  let token = 0;
  let lastGame = (await SettingsDB.get('arcade_last_game')) || '';
  let inGame = false;
  bindRipple(container, '.ar-cab, .ar-machine, .ar-dock button, .ar-round');
  // 遊戲裡按返回回大廳；大廳按返回才離開街機廳
  backBtn.onclick = () => { sfx('back'); inGame ? showLobby() : Router.back(); };

  function freshContent() {
    const fresh = document.createElement('div');
    fresh.id = 'arcade-content';
    content.replaceWith(fresh);
    content = fresh;
    return fresh;
  }
  async function dailyDone() {
    const done = {};
    for (const id of DAILY_GAMES) done[id] = !!(await loadDaily(id));
    return done;
  }

  async function showLobby() {
    const mine = ++token;
    if (stopGame) { stopGame(); stopGame = null; }
    inGame = false;
    await loadGachaState();
    const [{ got, all, stars }, done] = await Promise.all([starSummary(), dailyDone()]);
    if (mine !== token) return;
    container.classList.add('ar-home');
    const target = freshContent();
    target.innerHTML = lobbyHtml({ games: GAMES, stars, total: got, all, gems: gachaState.currency, done, last: lastGame });
    target.querySelectorAll('[data-game]').forEach(b => { b.onclick = () => { sfx('open'); show(b.dataset.game); }; });
    target.querySelector('[data-act="back"]').onclick = () => { sfx('back'); Router.back(); };
    target.querySelector('[data-act="records"]').onclick = () => { sfx('pop'); showRecords(target); };
    const sound = target.querySelector('[data-act="sound"]');
    const paintSound = () => { sound.setAttribute('aria-pressed', String(soundOn())); sound.textContent = soundOn() ? '聲音：開' : '聲音：關'; };
    paintSound();
    sound.onclick = () => { setSound(!soundOn()); paintSound(); sfx('tap'); };
    target.querySelector('[data-act="daily"]').onclick = async () => {
      sfx('open');
      const id = nextDaily(await dailyDone());
      if (!id) return createToast('今天的挑戰都完成了，明天再來', 'info');
      show(id);
    };
  }

  // 紀錄：各遊戲的星星、每日挑戰連續天數、抽卡總抽數
  async function showRecords(target) {
    const [{ got, all, stars }, streak] = await Promise.all([starSummary(), loadStreak()]);
    const sheet = document.createElement('div');
    sheet.className = 'ar-sheet';
    sheet.innerHTML = `<div class="ar-card"><h3>紀錄</h3>
      <ul>${GAMES.filter(g => g.store).map(g => `<li><span>${g.name}</span><b>★ ${stars[g.id]} / ${g.total * 3}</b></li>`).join('')}
        <li><span>累計星星</span><b>★ ${got} / ${all}</b></li>
        <li><span>每日挑戰連續天數</span><b>${streak}</b></li>
        <li><span>抽卡總抽數</span><b>${gachaState.stats.total}</b></li></ul>
      <button class="ar-close">關閉</button></div>`;
    sheet.onclick = e => { if (e.target === sheet || e.target.closest('.ar-close')) sheet.remove(); };
    target.querySelector('.ar-lobby')?.appendChild(sheet);
  }

  async function refreshSummary() {
    const { got, all } = await starSummary();
    const el = container.querySelector('#arcade-summary');
    const streak = await loadStreak();
    if (el) el.textContent = `累計 ★ ${got} / ${all} · 每拿到一顆新的星星，抽卡貨幣 +${GEMS_PER_STAR}${streak ? ` · 📅 每日挑戰連續 ${streak} 天` : ''}`;
  }

  async function show(id) {
    const mine = ++token;
    if (stopGame) { stopGame(); stopGame = null; }
    inGame = true;
    lastGame = id;
    container.classList.remove('ar-home');
    title.textContent = GAMES.find(g => g.id === id)?.name || '街機廳';
    refreshSummary();
    // 每個遊戲用全新的容器：各遊戲會在容器上綁點擊事件，換遊戲時舊的事件如果還在，會和新遊戲互相干擾（例如貪吃蛇的方向按鈕會被別的遊戲的 data-d 觸發）
    const target = freshContent(); // 之後有 await，使用者可能已經切到別的遊戲，所以不能再讀 content
    target.className = 'fx-screen';
    SettingsDB.set('arcade_last_game', id);
    if (id === 'gacha') {
      if (isRestricted('gacha')) {
        target.innerHTML = '<div class="ag-wrap"><div style="font-size:48px">🔒</div><p class="ag-msg">抽卡模擬僅限 18 歲以上，滿 18 歲後會自動開放。</p></div>';
        return;
      }
      await loadGachaState(); // 玩小遊戲拿到的獎勵貨幣寫在資料庫裡，回來抽卡前要重新讀
      if (mine !== token) return;
      return renderGachaGame(target);
    }
    const mod = await import('./games/' + (id === 'g2048' ? 'g2048' : id) + '.js');
    const stop = await mod.mount(target);
    if (mine !== token) stop?.(); else stopGame = stop;
  }

  showLobby();

  return { element: container, cleanup: () => { token++; if (stopGame) stopGame(); closeWish?.(false); closeWish = null; } };
}

export default {
  id: 'arcade',
  name: '街機廳',
  icon: 'gamepad',
  routes: [{ path: '/arcade', render: renderArcade }],
  navItem: { label: '街機廳', icon: 'gamepad', path: '/arcade', showInNav: true, order: 100 },
  stylesPath: 'js/apps/arcade/style.css'
};