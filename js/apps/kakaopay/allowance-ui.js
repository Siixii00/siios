// 支付 App 裡的「零用錢與紅包」區塊：關係到曖昧以上、最近 14 天有約會過的角色，每週給零用錢；生日、紀念日、節日給紅包
import { createElement, createToast } from '../../components.js';
import { formatMoney } from '../../core/wallet.js';
import { loadDue, claimItem } from '../../core/allowance-store.js';
import { lineFor, WEEKLY_CAP, RECENT_DATE_DAYS } from '../../core/allowance.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STAGE_NAME = { close: '曖昧', lover: '交往中', engaged: '訂婚', married: '已婚' };
const fmtDay = ts => new Date(ts).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' });

export async function renderAllowanceSection(onWalletChange) {
    const box = createElement('div', 'fund-box allowance-box');

    async function draw() {
        const due = await loadDue();
        const eligible = due.status.filter(s => s.eligible);
        const itemsHtml = due.items.map((it, i) => `<div class="al-item"><div><strong>${esc(it.name)} ${it.kind === 'envelope' ? '🧧' : '💌'} ${esc(it.label)}</strong><small>「${esc(lineFor(it.kind, i + it.amount))}」</small></div>
            <button data-i="${i}">收下 ${formatMoney(it.amount)}</button></div>`).join('');
        const rows = eligible.map(s => `<div class="al-row"><span>${esc(s.name)}（${STAGE_NAME[s.stageId] || ''}）</span><span>每週 ${formatMoney(s.weekly)}${s.next ? '，下次 ' + fmtDay(s.next) : ''}</span></div>`).join('');
        box.innerHTML = `<h3>零用錢與紅包</h3>
            ${itemsHtml || '<div class="empty-tx">目前沒有可以收的。</div>'}
            ${rows ? `<div class="al-rows">${rows}</div>` : `<p class="fund-note">和角色約會、關係到「曖昧」以上，而且最近 ${RECENT_DATE_DAYS} 天內有約會過，TA 就會每週給你零用錢，生日、紀念日、節日還有紅包。</p>`}
            <p class="fund-note">全部角色合計，每 7 天最多收 ${formatMoney(WEEKLY_CAP)}（這週還能收 ${formatMoney(due.capLeft)}）。沒開 App 也照算，最多補 2 週。</p>`;
        box.querySelectorAll('.al-item button').forEach(b => {
            b.onclick = async () => {
                const item = due.items[Number(b.dataset.i)];
                b.disabled = true;
                try { const r = await claimItem(item); createToast(`${item.name}：${lineFor(item.kind, r.amount)}　+${formatMoney(r.amount)}`, 'success'); await onWalletChange?.(); }
                catch (e) { createToast(e?.message || '操作失敗', 'error'); }
                await draw();
            };
        });
    }
    await draw();
    return box;
}
