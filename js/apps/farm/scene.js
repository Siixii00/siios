// 農場畫面的靜態部分：像素場景（只建一次，之後不重畫，動畫才不會被打斷）和外框。純字串，不碰 DOM。
import { pixelImg } from '../../core/pixel-sprites.js';

// 像素圖塊來自 Kenney Tiny Farm（CC0，assets/farm/tiny-farm.png）。圖塊用素材表上的 [欄, 列] 表示，一格 16px、間隔 1px。
// size 省略時用外層的 --t（場景裡一格的大小），面板裡要給像素大小
export const tl = ([c, r], size = 0) => `<i class="fpx" style="--c:${c};--r:${r}${size ? ';--t:' + size + 'px' : ''}"></i>`;

// 依真實時間決定夜色遮罩的透明度
export function nightFor(h) {
  if (h >= 21 || h < 5) return 0.5;
  if (h < 8) return 0.18;
  if (h < 17) return 0;
  if (h < 20) return 0.15;
  return 0.35;
}
// 路燈和螢火蟲有多亮：天越黑越亮
export const lampFor = h => Math.min(1, nightFor(h) * 2.5);

// 場景是 7 格寬、10 格高的俯視地圖：piece 把 w×h 塊圖塊擺在第 (x, y) 格
const piece = ([c, r], w, h, x, y, cls = '') => `<div class="fm-obj ${cls}" style="--w:${w};--x:${x};--y:${y}">${Array.from({ length: w * h }, (_, i) => tl([c + i % w, r + Math.floor(i / w)])).join('')}</div>`;
const lamp = (x, y) => `<div class="fm-lamp" style="--x:${x};--y:${y}"><b></b><i></i></div>`;
// 螢火蟲：位置（%）和晃動的起跑時間
const FIREFLIES = [[10, 22], [30, 14], [46, 74], [82, 68], [68, 38], [18, 60], [90, 86]]
  .map(([x, y], i) => `<i class="fm-firefly" style="left:${x}%;top:${y}%;--dl:${-i * 0.7}s"></i>`).join('');

export const SCENE = `
  <div class="fm-grass"></div>
  ${piece([3, 1], 1, 1, 0, 0)}${piece([3, 0], 1, 1, 1, 1)}${piece([3, 2], 1, 1, 0, 2)}${piece([3, 3], 1, 1, 3, 0)}
  ${piece([6, 7], 3, 4, 4, 0)}
  <div class="fm-smoke"><i></i><i></i><i></i></div>
  ${piece([0, 8], 1, 1, 2, 3)}${piece([1, 9], 1, 1, 3, 3, 'fm-farmer')}
  ${piece([2, 9], 2, 1, 5, 4)}${piece([11, 0], 1, 1, 5, 5)}${piece([3, 10], 1, 1, 6, 5)}${piece([0, 6], 1, 1, 5, 6)}
  <div class="fm-field"></div>
  <button class="fm-visitor" data-act="open" data-sheet="visitor" type="button">${tl([0, 9], 40)}<b>!</b></button>
  <div class="fm-pen"><span class="fm-pen-sign">牧場</span><div class="fm-animals"></div></div>
  <div class="fm-rain"></div>
  <div class="fm-night"></div>
  <div class="fm-lights">${lamp(0.1, 4.3)}${lamp(4.15, 4.3)}${FIREFLIES}</div>
  <div class="fm-fx"></div>`;

const key = (attrs, icon, label, extra = '', cls = '') => `<button class="gx-key${cls}" ${attrs}>${pixelImg(icon)}<span>${label}</span>${extra}</button>`;

export const farmHtml = fertPrice => `
    <div class="gx-hud fm-head"><button class="gx-round" data-act="back" aria-label="返回">‹</button><h1 class="gx-sign">農場</h1><span class="gx-chip coins"><span class="farm-balance"></span></span></div>
    <div class="fm-wrap">
      <div class="fm-stage">
      <div class="fm-hud"><b class="hud-lv"></b><div class="fm-xp"><i></i></div><span class="hud-xp"></span><span class="hud-weather"></span><button class="fm-snd" data-act="sound" type="button" aria-label="音效"></button></div>
      <div class="fm-world sx-keep">${SCENE}</div>
      <div class="fm-hint"></div>
      </div>
      <div class="fm-bar">
      <div class="fm-seedbar"></div>
      <div class="fm-tools">
        ${key('data-act="mode" data-mode="plant"', 'seed', '種植')}
        ${key('data-act="mode" data-mode="water"', 'can', '澆水')}
        ${key('data-act="mode" data-mode="fert"', 'fert', `施肥 ${fertPrice}`)}
        ${key('data-act="harvestall"', 'basket', '全部收成', '<i></i>', ' hv')}
      </div>
      <div class="fm-dock">
        ${key('data-act="open" data-sheet="stock"', 'crate', '倉庫', '<i data-badge="stock"></i>')}
        ${key('data-act="open" data-sheet="orders"', 'note', '今日', '<i data-badge="orders"></i>')}
        ${key('data-act="open" data-sheet="animals"', 'paw', '牧場商店')}
        ${key('data-act="open" data-sheet="book"', 'book', '圖鑑')}
      </div>
      <p class="fm-credit">像素素材：Kenney.nl（CC0）</p>
      </div>
    </div>
    <div class="fm-sheet-host"></div>`;
