import Router from '../../router.js';
import { createElement } from '../../components.js';
import { searchHelp } from './help-data.js';
import { findQuizAnswer } from './deploy-quiz.js';
import { chineseHelp } from './help-data-en.js';
import { loadHelp } from './help-lang.js';
import { getLang, localText } from '../../core/i18n.js';
import { removedHere } from '../../core/edition.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function renderHelp() {
  const lang = getLang();
  const loaded = lang.startsWith('zh') ? null : await loadHelp(lang);
  // 簡體介面搜尋的是轉換過的資料，打簡體或繁體都找得到
  const all = loaded ? loaded.help : JSON.parse(localText(JSON.stringify(chineseHelp())));
  // 上架版沒有的 App 不列；只在講 AO3／LOFTER 的常見問題也一起拿掉
  const FAQ = removedHere('ao3') ? all.FAQ.filter(f => !/AO3|LOFTER/.test(f.q + f.a)) : all.FAQ;
  const data = { ...all, ENTRIES: all.ENTRIES.filter(e => !removedHere(e.id)), FAQ };
  const openLabel = { en: n => `Open ${n}`, ja: n => `${n}を開く`, ko: n => `${n} 열기`, vi: n => `Mở ${n}`, th: n => `เปิด ${n}` }[lang] || (n => `開啟 ${n}`);
  const { CATEGORIES, DEPLOY_QUIZ } = data;
  const container = createElement('div', 'app-container help-app');
  container.innerHTML = `
    <header class="ios-header">
      <button class="ios-back-btn"><i class="fas fa-chevron-left"></i> 返回</button>
      <h1 class="menu-title">使用說明</h1>
    </header>
    <div class="page">
      <input type="search" class="hp-search" placeholder="搜尋功能，例如「購物」「備份」「深色」">
      <div class="hp-body"></div>
    </div>`;
  container.querySelector('.ios-back-btn').onclick = () => Router.back();
  const body = container.querySelector('.hp-body');
  const input = container.querySelector('.hp-search');

  const entryHtml = e => `
    <details class="hp-entry" id="help-${esc(e.id)}">
      <summary><strong>${esc(e.name)}</strong><span>${esc(e.what)}</span></summary>
      ${e.how?.length ? `<ul>${e.how.map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
      ${e.tips?.length ? `<div class="hp-tips">${e.tips.map(t => `<p>💡 ${esc(t)}</p>`).join('')}</div>` : ''}
      ${e.path ? `<button class="hp-open" data-path="${esc(e.path)}">${esc(openLabel(e.name))}</button>` : ''}
    </details>`;

  let quizPick = '';
  const quizHtml = () => {
    const ans = findQuizAnswer(quizPick, DEPLOY_QUIZ);
    return `<h2 class="hp-h">我該部署哪個？</h2><div class="hp-card hp-quiz"><strong>${esc(DEPLOY_QUIZ.question)}</strong>` +
      DEPLOY_QUIZ.options.map(o => `<button class="hp-quiz-opt${o.id === quizPick ? ' on' : ''}" data-id="${esc(o.id)}">${esc(o.label)}</button>`).join('') +
      (ans ? `<div class="hp-quiz-ans"><b>${esc(ans.need)}</b><ol>${ans.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol>${ans.open ? `<button class="hp-open" data-path="${esc(ans.open.path)}">${esc(ans.open.label)}</button>` : ''}</div>` : '') +
      '</div>';
  };

  const draw = () => {
    const q = input.value.trim();
    const r = searchHelp(localText(q), data);
    const parts = [];
    if (loaded && !q) parts.push(`<p class="hp-a">${esc(loaded.NOTE)}</p>`);
    if (!q) parts.push(quizHtml());
    if (r.quick.length) parts.push(`<h2 class="hp-h">快速開始</h2>` + r.quick.map(s => `<div class="hp-card"><strong>${esc(s.title)}</strong><p>${esc(s.body)}</p></div>`).join(''));
    for (const c of CATEGORIES) {
      const list = r.entries.filter(e => e.cat === c.id);
      if (list.length) parts.push(`<h2 class="hp-h">${esc(c.name)}</h2>` + list.map(entryHtml).join(''));
    }
    if (r.faq.length) parts.push(`<h2 class="hp-h">常見問題</h2>` + r.faq.map(f => `<details class="hp-entry"><summary><strong>${esc(f.q)}</strong></summary><p class="hp-a">${esc(f.a)}</p></details>`).join(''));
    body.innerHTML = parts.join('') || `<p class="hp-empty">找不到「${esc(q)}」。換個關鍵字，或到「常見問題」看看。</p>`;
    // 搜尋時直接展開，比較好找
    if (q) body.querySelectorAll('details').forEach(d => { d.open = true; });
    body.querySelectorAll('.hp-open').forEach(b => { b.onclick = () => Router.navigate(b.dataset.path); });
    body.querySelectorAll('.hp-quiz-opt').forEach(b => { b.onclick = () => { quizPick = quizPick === b.dataset.id ? '' : b.dataset.id; draw(); }; });
  };
  input.oninput = draw;
  draw();
  return { element: container, cleanup: null };
}

export default {
  id: 'help',
  name: '使用說明',
  icon: 'help',
  routes: [{ path: '/help', render: renderHelp }],
  navItem: { label: '說明', icon: 'help', path: '/help', showInNav: true, order: 150 },
  stylesPath: 'js/apps/help/style.css'
};
