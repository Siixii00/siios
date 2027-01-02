// 消消樂選關：糖果櫃。每層木架 5 個玻璃罐；過關的罐子裝滿糖、寫星數，還沒解鎖的蓋著布。純字串，不碰 DOM。
import { starText, totalStars } from '../arcade/games/levels.js';
import { pixelImg } from '../../core/pixel-sprites.js';

const CANDY = ['#ff6b6b', '#ffd23f', '#a678ec', '#ff7fbf', '#ff9a2e', '#7ccf4c'];
const PER_SHELF = 5;

export const hudHtml = (title, chip) =>
    `<div class="gx-hud"><button class="gx-round" data-act="back" aria-label="返回">‹</button><h1 class="gx-sign">${title}</h1><span class="gx-chip">${chip}</span></div>`;

// fruitOf(n)：蒐集關回傳那種水果的像素圖名，貼在罐子上
export function shelfHtml(progress, total, fruitOf = () => '') {
    const current = Math.min(progress.unlocked, total);
    const jars = Array.from({ length: total }, (_, i) => {
        const n = i + 1, locked = n > progress.unlocked, stars = progress.stars[n] || 0;
        const state = locked ? 'locked' : stars ? 'done' : n === current ? 'now' : '';
        const fruit = locked ? '' : fruitOf(n);
        return `<button class="m3-jar${state ? ' ' + state : ''}" data-lv="${n}" style="--candy:${CANDY[i % CANDY.length]}"${locked ? ' disabled' : ''}>` +
            `${fruit ? pixelImg(fruit, 'm3-tag') : ''}<strong>${n}</strong><span>${stars ? starText(stars) : ''}</span></button>`;
    });
    const shelves = [];
    for (let i = 0; i < jars.length; i += PER_SHELF) shelves.push(`<div class="m3-shelf">${jars.slice(i, i + PER_SHELF).join('')}</div>`);
    return `${hudHtml('消消樂', `★ ${totalStars(progress)} / ${total * 3}`)}
        <div class="page"><div class="m3-cabinet">${shelves.join('')}</div></div>
        <div class="m3-dock"><button class="gx-key main fx-beam" data-lv="${current}">開始第 ${current} 關</button></div>`;
}
