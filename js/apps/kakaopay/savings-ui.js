// 支付 App 裡的「零錢罐」區塊：活存（按時間生利息）與一筆 7 天定存
import { createElement, createToast } from '../../components.js';
import { formatMoney, getBalance } from '../../core/wallet.js';
import { askForm, askConfirm } from '../../core/dialogs.js';
import { loadPot, depositToPot, withdrawFromPot, openFixedDeposit, claimFixedDeposit, breakFixedDeposit } from '../../core/savings-store.js';
import { totalOf, perDay, fixedStatus, RATE_PER_DAY, EARN_CAP, FIXED_DAYS, FIXED_RATE, FIXED_MAX } from '../../core/savings.js';

const pct = n => +(n * 100).toFixed(2) + '%';

export async function renderSavingsSection(onWalletChange) {
    const box = createElement('div', 'fund-box savings-box');

    async function draw() {
        const pot = await loadPot();
        const fx = fixedStatus(pot);
        const fixedHtml = fx
            ? `<div class="sv-fixed"><div><strong>定存 ${formatMoney(fx.amount)}</strong><small>${fx.mature ? '已到期，可以領出了' : '到期日 ' + new Date(fx.end).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}　利息 ${formatMoney(fx.interest)}</small></div>
                <button data-act="${fx.mature ? 'claim' : 'break'}">${fx.mature ? '領出本金＋利息' : '提前解約'}</button></div>`
            : '';
        box.innerHTML = `<h3>零錢罐</h3>
            <div class="balance-card fund-balance"><span class="balance-label">活存（日息 ${pct(RATE_PER_DAY)}，前 ${formatMoney(EARN_CAP)} 生息）</span><span class="balance-amount">${formatMoney(totalOf(pot))}</span>
                <small class="fund-note">每天約 +${formatMoney(perDay(pot))}，利息會滾進去；沒開 App 也照算（最多補 30 天）</small></div>
            <div class="action-buttons"><button class="action-btn sv-dep">存入</button><button class="action-btn sv-wd">領出</button><button class="action-btn sv-fix" ${pot.fixed ? 'disabled' : ''}>開定存</button></div>
            ${fixedHtml}
            <p class="fund-note">定存 ${FIXED_DAYS} 天 +${pct(FIXED_RATE)}（最多 ${formatMoney(FIXED_MAX)}、一次一筆，提前解約只退本金）。遊戲裡的虛擬利率，僅供娛樂。</p>`;
        const guard = async fn => {
            try { await fn(); await draw(); await onWalletChange?.(); }
            catch (e) { createToast(e?.message || '操作失敗', 'error'); }
        };
        box.querySelector('.sv-dep').onclick = async () => {
            const f = await askForm({ title: '存入零錢罐', hint: `錢包餘額 ${formatMoney(await getBalance())}`, fields: [{ key: 'amount', label: '金額', type: 'number', required: true }], submitLabel: '存入' });
            if (f) guard(async () => { await depositToPot(f.amount); createToast(`已存入 ${formatMoney(f.amount)}`); });
        };
        box.querySelector('.sv-wd').onclick = async () => {
            const f = await askForm({ title: '從零錢罐領出', hint: `零錢罐 ${formatMoney(totalOf(pot))}（先領利息）`, fields: [{ key: 'amount', label: '金額', type: 'number', required: true }], submitLabel: '領出' });
            if (f) guard(async () => { await withdrawFromPot(f.amount); createToast(`已領出 ${formatMoney(f.amount)}`); });
        };
        box.querySelector('.sv-fix').onclick = async () => {
            const f = await askForm({ title: '開定存', hint: `${FIXED_DAYS} 天後 +${pct(FIXED_RATE)}。錢包餘額 ${formatMoney(await getBalance())}`, fields: [{ key: 'amount', label: `金額（最多 ${formatMoney(FIXED_MAX)}）`, type: 'number', required: true }], submitLabel: '存入定存' });
            if (f) guard(async () => { await openFixedDeposit(f.amount); createToast(`定存 ${formatMoney(f.amount)}，${FIXED_DAYS} 天後到期`); });
        };
        box.querySelector('.sv-fixed button')?.addEventListener('click', e => {
            const act = e.currentTarget.dataset.act;
            if (act === 'claim') return guard(async () => { const r = await claimFixedDeposit(); createToast(`定存到期，領回 ${formatMoney(r.principal + r.interest)}`, 'success'); });
            askConfirm('提前解約只會退回本金，沒有利息。', { title: '提前解約？', confirmLabel: '解約' }).then(ok => { if (ok) guard(async () => { await breakFixedDeposit(); createToast('已解約，本金退回錢包'); }); });
        });
    }
    await draw();
    return box;
}
