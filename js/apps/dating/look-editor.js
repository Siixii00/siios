// 捏小人的編輯畫面（分頁、每個部位的選項、預覽）。約會（index.js）與第一次使用的引導（core/onboarding.js）共用。
import { spriteHtml, LOOK_GROUPS, inactiveReason } from './pixel.js';
import { esc } from './dating-data.js';

export const lookTabs = (active, attr = 'ltab') => `<div class="dt-ltabs">${LOOK_GROUPS.map((g, i) => `<button class="dt-ltab${i === active ? ' on' : ''}" data-${attr}="${i}">${g.name}</button>`).join('')}</div>`;
// 現在選了也看不出來的部位（例如沒戴帽子就選配件色）：選項弄灰、不能點，旁邊寫原因，不然會以為選了沒套用。
// 色塊的 sx-keep：深色模式、調整飽和度時不被濾鏡改色，才會跟小人身上的顏色一致
export const lookRows = (look, attr = 'opt', tab = 0) => LOOK_GROUPS[tab].fields.map(([key, label, list, names]) => {
    const why = inactiveReason(look, key), off = why ? ' disabled' : '';
    return `<div class="dt-look-row${why ? ' off' : ''}"><span>${label}</span><div class="dt-look-opts">${list.map((v, i) => v.startsWith('#')
      ? `<button class="dt-sw sx-keep${look[key] === i ? ' on' : ''}" data-${attr}="${key}" data-i="${i}" style="background:${v}" aria-label="${names?.[i] || label + (i + 1)}" title="${names?.[i] || ''}"${off}></button>`
      : `<button class="dt-act-btn${look[key] === i ? ' dt-pick' : ''}" data-${attr}="${key}" data-i="${i}"${off}>${esc(v)}</button>`).join('')}${why ? `<p class="dt-look-why">${esc(why)}</p>` : ''}</div></div>`;
}).join('');
export const lookBox = (look, tab = 0) => `<div class="dt-look-prev">${spriteHtml(look, { scale: 3.5 })}</div>${lookTabs(tab)}${lookRows(look, 'opt', tab)}`;
