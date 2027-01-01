// 街機廳大廳：一台遊戲一座機台。只產生 HTML 字串與挑今日挑戰，事件在 index.js 接。
import { spriteHtml, lookFromSeed } from '../dating/pixel.js';

// 有每日挑戰的遊戲（照大廳機台的順序）
export const DAILY_GAMES = ['memory', 'mines', 'sudoku', 'slide', 'lights', 'bulls'];
export const nextDaily = done => DAILY_GAMES.find(id => !done[id]) || null;

// 每台機台的顏色和螢幕上的圖：art 是一列列的字，一個字一格
const CABINETS = {
    gomoku: { color: '#7fe08a', art: ['.....', '.ox..', '..xo.', '..ox.', '.....'] },
    g2048: { color: '#ffd34d', art: ['24', '8F'] },
    snake: { color: '#6fd6c8', art: ['.....', '.ggg.', '...g.', '...g.', '....r'] },
    memory: { color: '#ff9d5c', art: ['S?', '?S'] },
    mines: { color: '#b9a4e6', art: ['1M', '21'] },
    sudoku: { color: '#f4a6bb', art: ['5.', '37'] },
    slide: { color: '#8fc6f0', art: ['aaab', 'cddb', 'cddb', 'ee.f'] },
    lights: { color: '#fff08a', art: ['ono', 'nnn', 'ono'] },
    bulls: { color: '#a8d86a', art: ['12', 'AB'] }
};
const GLYPH = { o: '', x: '', g: '', r: '', n: '', F: '16', S: '★', M: '●', '.': '' };

const screen = art => `<span class="ar-screen" style="--cols:${art[0].length}" aria-hidden="true" data-no-i18n>${[...art.join('')].map(ch =>
    `<i class="ar-c ar-c-${ch === '.' ? 'none' : ch === '?' ? 'q' : ch}">${ch in GLYPH ? GLYPH[ch] : ch}</i>`).join('')}</span>`;

const cabinet = (g, stars, last, i) => {
    const c = CABINETS[g.id] || { color: '#cccccc', art: ['.'] };
    return `<button class="ar-cab${g.id === last ? ' ar-last' : ''}" data-game="${g.id}" style="--cab:${c.color};--i:${i}">
        <span class="ar-title">${g.name}</span>
        <span class="ar-body">${screen(c.art)}</span>
        <span class="ar-panel"><b></b><b></b></span>
        <small class="ar-stars">${g.store ? `★ ${stars[g.id] || 0} / ${g.total * 3}` : ''}</small>
    </button>`;
};

// stars：{ 遊戲 id: 已拿星數 }；done：{ 遊戲 id: 今天挑戰做完了沒 }；last：上次玩的遊戲
export function lobbyHtml({ games, stars, total, all, gems, done, last }) {
    const machine = games.find(g => g.id === 'gacha');
    const left = DAILY_GAMES.filter(id => !done[id]).length;
    return `<div class="ar-lobby sx-keep">
      <div class="ar-lights" aria-hidden="true"></div>
      <div class="ar-hud">
        <button class="ar-round" data-act="back" aria-label="返回"><i class="fas fa-chevron-left"></i></button>
        <span class="ar-chip ar-chip-star">★ ${total} / ${all}</span>
        <span class="ar-chip"><i class="fas fa-gem"></i> ${gems}</span>
      </div>
      <h2 class="ar-sign">街機廳</h2>
      <div class="ar-grid">${games.filter(g => g !== machine).map((g, i) => cabinet(g, stars, last, i)).join('')}</div>
      <div class="ar-floor">
        <span class="ar-guest" aria-hidden="true">${spriteHtml(lookFromSeed('arcade-left'), { scale: 1.6 })}</span>
        ${machine ? `<button class="ar-machine${last === 'gacha' ? ' ar-last' : ''}" data-game="gacha">
          <span class="ar-dome" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
          <span class="ar-base">祈願機</span>
        </button>` : ''}
        <span class="ar-guest" aria-hidden="true">${spriteHtml(lookFromSeed('arcade-right'), { scale: 1.6, flip: true })}</span>
      </div>
      <div class="ar-dock">
        <button data-act="records">紀錄</button>
        <button class="ar-dock-main${left ? ' fx-beam' : ''}" data-act="daily">今日挑戰${left ? `<small>還有 ${left} 個</small>` : '<small>都完成了</small>'}</button>
        <button data-act="sound" aria-pressed="true">聲音：開</button>
      </div>
    </div>`;
}
