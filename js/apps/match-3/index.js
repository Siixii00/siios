import Router from '../../router.js';
import { createElement, createToast } from '../../components.js';
import { SIZE, FRUITS, LEVEL_COUNT, levelConfig, makeBoard, findMatches, adjacent, validMoves, clearMatches, applyGravity, reshuffle, starsFor } from './engine.js';
import { loadProgress, completeLevel, starText } from '../arcade/games/levels.js';
import { shelfHtml, hudHtml } from './shelf.js';
import { pixelImg, FRUIT_SPRITES } from '../../core/pixel-sprites.js';
import { bindRipple } from '../../core/game-fx.js';

const GAME = 'match3';
const STEP_MS = 260;
const wait = ms => new Promise(r => setTimeout(r, ms));

// 這一步消除後，每個格子的方塊要往下掉幾格（動畫用）：留下來的方塊掉到空位，新補上的從上方進場
function fallMap(cleared) {
  const out = {};
  for (let c = 0; c < SIZE; c++) {
    const gone = [], stay = [];
    for (let r = 0; r < SIZE; r++) (cleared.has(r * SIZE + c) ? gone : stay).push(r);
    const k = gone.length;
    stay.forEach((r, j) => { if (k + j !== r) out[(k + j) * SIZE + c] = k + j - r; });
    for (let r = 0; r < k; r++) out[r * SIZE + c] = k;
  }
  return out;
}
// 交換兩格時，每個方塊要從哪裡滑過來（以格為單位的位移）
const swapFx = (a, b) => {
  const dx = (b % SIZE) - (a % SIZE), dy = Math.floor(b / SIZE) - Math.floor(a / SIZE);
  return { [a]: [dx, dy], [b]: [-dx, -dy] };
};
// 一次消得越多、連鎖越多，稱讚越大聲
const praiseFor = (size, chain) => (chain >= 3 ? 'Divine!' : chain === 2 ? 'Delicious!' : size >= 5 ? 'Tasty!' : size >= 4 ? 'Sweet!' : '');

async function renderMatch3() {
  const container = createElement('div', 'app-container match3-app');
  let alive = true;
  let progress = await loadProgress(GAME);
  let cfg = null, board = [], score = 0, collected = 0, moves = 0;
  let selected = null, busy = false, hintPair = null, clearing = new Set(), result = null;
  let fx = {}, praise = '', praiseAt = 0; // 動畫用：下落／滑動的位移（畫一次就清掉）、稱讚字樣與出現時間

  const progressValue = () => (cfg.collect ? collected : score);

  const wireBack = () => { container.querySelector('[data-act=back]').onclick = () => (cfg ? showLevels() : Router.back()); };
  function frame(inner, title, chip) {
    container.innerHTML = `${hudHtml(title, chip)}
      <div class="page">${inner}</div>`;
    wireBack();
  }

  // 每次換關／回選單就加一；進行中的連鎖動畫醒來後發現局號變了就直接放棄，不去碰新的棋盤
  let gen = 0;

  function showLevels() {
    gen++;
    cfg = null; result = null;
    container.innerHTML = shelfHtml(progress, LEVEL_COUNT, n => { const c = levelConfig(n); return c.collect ? FRUIT_SPRITES[c.fruit] : ''; });
    wireBack();
    container.querySelectorAll('[data-lv]').forEach(b => { b.onclick = () => startLevel(+b.dataset.lv); });
    container.querySelector('.m3-jar.now')?.scrollIntoView?.({ block: 'nearest' });
  }

  function startLevel(n) {
    gen++;
    cfg = levelConfig(n);
    board = makeBoard(cfg.types);
    score = 0; collected = 0; moves = cfg.moves;
    selected = null; busy = false; hintPair = null; clearing = new Set(); result = null;
    fx = {}; praise = '';
    draw();
  }

  function goalHtml() {
    const done = Math.min(progressValue(), cfg.goal);
    const label = cfg.collect ? `${pixelImg(FRUIT_SPRITES[cfg.fruit])}<span>× ${cfg.goal}</span>` : `<span>得分 ${cfg.goal}</span>`;
    return `<div class="goal">${label}<div class="goal-bar"><i style="width:${done / cfg.goal * 100}%"></i></div><span>${done}/${cfg.goal}</span></div>`;
  }

  // 一個方塊：data-f 是水果編號（CSS 依它上糖果色），文字仍是水果表情；drop／slide 帶位移，播一次下落／滑動動畫
  function tileHtml(f, i) {
    const cls = ['tile', selected === i && 'selected', hintPair && hintPair.includes(i) && 'hint', clearing.has(i) && 'clearing', fx.fall && fx.fall[i] && 'drop', fx.swap && fx.swap[i] && 'slide'].filter(Boolean).join(' ');
    const style = fx.fall && fx.fall[i] ? ` style="--fall:${fx.fall[i]}"` : fx.swap && fx.swap[i] ? ` style="--sx:${fx.swap[i][0]};--sy:${fx.swap[i][1]}"` : '';
    return `<button class="${cls}" data-idx="${i}" data-f="${f}"${style}${f >= 0 ? ` aria-label="${FRUITS[f]}"` : ''}>${f >= 0 ? pixelImg(FRUIT_SPRITES[f]) : ''}</button>`;
  }

  function draw() {
    frame(`
      <div class="game-info">
        <div class="info-item"><span class="info-label">關卡</span><span class="info-value">${cfg.level}</span></div>
        <div class="info-item"><span class="info-label">分數</span><span class="info-value">${score}</span></div>
        <div class="info-item"><span class="info-label">步數</span><span class="info-value moves-value">${moves}</span></div>
      </div>
      ${goalHtml()}
      <div class="board-wrap">
        <div class="match-board" style="grid-template-columns: repeat(${SIZE}, 1fr);">${board.map(tileHtml).join('')}</div>
        ${praise && Date.now() - praiseAt < 900 ? `<div class="m3-praise" style="animation-delay:-${Date.now() - praiseAt}ms">${praise}</div>` : ''}
      </div>
      <div class="m3-actions"><button class="gx-key" data-act="hint">💡 提示</button><button class="gx-key" data-act="restart">重新開始</button></div>
      ${result ? overlayHtml() : ''}`, '第 ' + cfg.level + ' 關', starText(progress.stars[cfg.level] || 0));
    fx = {}; // 下落／滑動的動畫只在這次畫面播一次，之後的重畫不要重播
    container.querySelectorAll('.tile').forEach(t => { t.onclick = () => onTile(+t.dataset.idx); });
    container.querySelector('[data-act=hint]').onclick = showHint;
    container.querySelector('[data-act=restart]').onclick = () => startLevel(cfg.level);
    container.querySelectorAll('[data-ov]').forEach(b => { b.onclick = () => overlayAction(b.dataset.ov); });
  }

  function overlayHtml() {
    if (result.won) {
      return `<div class="m3-overlay"><div class="m3-card"><h2>🎉 過關！</h2><p class="m3-stars">${starText(result.stars)}</p><p>得分 ${score}${cfg.collect ? '，蒐集 ' + collected : ''}，剩 ${moves} 步</p>
        <div class="m3-btns">${cfg.level < LEVEL_COUNT ? '<button data-ov="next">下一關</button>' : ''}<button data-ov="again">再玩一次</button><button data-ov="levels">選關</button></div></div></div>`;
    }
    return `<div class="m3-overlay"><div class="m3-card"><h2>😢 步數用完了</h2><p>還差 ${cfg.goal - progressValue()} ${cfg.collect ? '個' + FRUITS[cfg.fruit] : '分'}</p>
      <div class="m3-btns"><button data-ov="again">再試一次</button><button data-ov="levels">選關</button></div></div></div>`;
  }

  function overlayAction(a) {
    if (a === 'next') startLevel(cfg.level + 1);
    else if (a === 'again') startLevel(cfg.level);
    else showLevels();
  }

  function showHint() {
    if (busy || result) return;
    const list = validMoves(board).sort((x, y) => y.size - x.size);
    if (!list.length) return;
    hintPair = [list[0].a, list[0].b];
    draw();
    setTimeout(() => { hintPair = null; if (alive && cfg && !result) draw(); }, 1500);
  }

  async function onTile(i) {
    if (busy || result) return;
    hintPair = null;
    if (selected === null) { selected = i; return draw(); }
    if (selected === i) { selected = null; return draw(); }
    if (!adjacent(selected, i)) { selected = i; return draw(); }
    const a = selected;
    selected = null;
    busy = true;
    const mine = gen;
    [board[a], board[i]] = [board[i], board[a]];
    fx.swap = swapFx(a, i);
    if (!findMatches(board).size) { // 沒有形成消除：換過去、再換回來
      draw(); await wait(180);
      if (!alive || mine !== gen) return;
      [board[a], board[i]] = [board[i], board[a]];
      fx.swap = swapFx(a, i);
      busy = false;
      if (alive) draw();
      return;
    }
    moves--;
    let chain = 0;
    for (;;) {
      const m = findMatches(board);
      if (!m.size) break;
      chain++;
      score += m.size * 10 * chain;
      clearing = new Set(m);
      praise = praiseFor(m.size, chain); praiseAt = Date.now();
      draw(); await wait(STEP_MS);
      if (!alive || mine !== gen) return;
      const counts = clearMatches(board, m);
      collected += counts[cfg.fruit] || 0;
      clearing = new Set();
      applyGravity(board, cfg.types);
      fx.fall = fallMap(m);
      draw(); await wait(STEP_MS);
      if (!alive || mine !== gen) return;
    }
    if (progressValue() >= cfg.goal) {
      const stars = starsFor(cfg, progressValue());
      const level = cfg.level;
      const updated = await completeLevel(GAME, level, Math.max(1, stars), LEVEL_COUNT); // 過關進度照樣記下來，即使畫面已切走
      if (!alive || mine !== gen) { progress = updated; return; }
      progress = updated;
      result = { won: true, stars: Math.max(1, stars) };
    } else if (moves <= 0) {
      result = { won: false };
    } else if (!validMoves(board).length) {
      reshuffle(board, cfg.types);
      createToast('沒有可以移動的方塊了，已重新洗牌');
    }
    busy = false;
    if (alive) draw();
  }

  bindRipple(container, '.gx-key, .gx-round');
  showLevels();
  return { element: container, cleanup: () => { alive = false; } };
}

export default {
  id: 'match-3',
  name: '消消樂',
  icon: 'extension',
  routes: [{ path: '/match-3', render: renderMatch3 }],
  navItem: { label: '消消樂', icon: 'extension', path: '/match-3', showInNav: true, order: 101 },
  stylesPath: 'js/apps/match-3/style.css'
};
