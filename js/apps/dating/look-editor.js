// 捏小人的編輯畫面（分頁、每個部位的選項、預覽）。約會（index.js）與第一次使用的引導（core/onboarding.js）共用。
import { spriteHtml, LOOK_GROUPS } from './pixel.js';
import { esc } from './dating-data.js';

export const lookTabs = (active, attr = 'ltab') => `<div class="dt-ltabs">${LOOK_GROUPS.map((g, i) => `<button class="dt-ltab${i === active ? ' on' : ''}" data-${attr}="${i}">${g.name}</button>`).join('')}</div>`;
export const lookRows = (look, attr = 'opt', tab = 0) => LOOK_GROUPS[tab].fields.map(([key, label, list, names]) => `<div class="dt-look-row"><span>${label}</span><div class="dt-look-opts">${list.map((v, i) => v.startsWith('#')
      ? `<button class="dt-sw${look[key] === i ? ' on' : ''}" data-${attr}="${key}" data-i="${i}" style="background:${v}" aria-label="${names?.[i] || label + (i + 1)}" title="${names?.[i] || ''}"></button>`
      : `<button class="dt-act-btn${look[key] === i ? ' dt-pick' : ''}" data-${attr}="${key}" data-i="${i}">${esc(v)}</button>`).join('')}</div></div>`).join('');
export const lookBox = (look, tab = 0) => `<div class="dt-look-prev">${spriteHtml(look, { scale: 3.5 })}</div>${lookTabs(tab)}${lookRows(look, 'opt', tab)}`;
