import Router from '../../router.js';
import { createElement, createToast } from '../../components.js';
import { SettingsDB } from '../../db.js';
import { getBalance, credit, formatMoney } from '../../core/wallet.js';
import { askConfirm } from '../../core/dialogs.js';
import { JOBS, DAILY_SHIFTS, emptyWork, shiftsLeft, startShift, shiftStatus, claimShift, abandonShift, workMemoryText } from '../../core/jobs.js';

// 打工：選一份工開工，真實時間倒數（沒開 App 也照算），回來領薪水。純邏輯在 core/jobs.js。
const KEY = 'work_state';
const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
const hours = min => (min >= 60 ? min / 60 + ' 小時' : min + ' 分鐘');
const fmtLeft = ms => {
    const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0');
};

async function renderWork() {
    const container = createElement('div', 'wk-app');
    let alive = true, busy = false;
    let state = { ...emptyWork(), ...((await SettingsDB.get(KEY)) || {}) };
    let balance = await getBalance();
    const save = () => SettingsDB.set(KEY, state);

    function draw() {
        const st = shiftStatus(state, Date.now());
        const left = shiftsLeft(state, today());
        const rate = j => Math.round(j.pay / (j.minutes / 60));
        container.innerHTML = `
        <header class="wk-top"><button class="wk-icon" data-act="back" aria-label="返回">‹</button><h1>打工</h1><span class="wk-bal">${formatMoney(balance)}</span></header>
        <main class="wk-body">
            <section class="wk-summary">
                <div><span>今天剩下</span><strong>${left} / ${DAILY_SHIFTS} 班</strong></div>
                <div><span>累計班數</span><strong>${state.shifts}</strong></div>
                <div><span>累計薪水</span><strong>${formatMoney(state.earned)}</strong></div>
            </section>
            ${st ? shiftHtml(st) : ''}
            <h2 class="wk-h">${st ? '其他工作（上完這班才能再開工）' : '選一份工作'}</h2>
            ${JOBS.map(j => `<div class="wk-job">
                <span class="wk-ic">${j.icon}</span>
                <div class="wk-info"><strong>${j.name}</strong><span>${j.desc}</span><span class="wk-meta">${hours(j.minutes)}　${formatMoney(j.pay)}　時薪約 ${formatMoney(rate(j))}</span></div>
                <button class="wk-go" data-act="start" data-id="${j.id}" ${st || !left || busy ? 'disabled' : ''}>開工</button></div>`).join('')}
            <p class="wk-note">每天最多 ${DAILY_SHIFTS} 班，一次只能做一班。倒數用真實時間計算，沒開 App 也會繼續；回來再領薪水。薪水是遊戲裡的虛擬金錢。</p>
        </main>`;
    }

    function shiftHtml(st) {
        const total = st.end - st.start, pct = Math.min(100, Math.round((1 - st.leftMs / total) * 100));
        return `<section class="wk-now ${st.done ? 'done' : ''}">
            <div class="wk-now-head"><span class="wk-ic">${st.job.icon}</span><div><strong>${st.job.name}</strong><span>${st.done ? '這班結束了，可以領薪水' : '上班中…'}</span></div>
                <b class="wk-clock">${st.done ? '✓' : fmtLeft(st.leftMs)}</b></div>
            <div class="wk-bar"><i style="width:${st.done ? 100 : pct}%"></i></div>
            ${st.done ? `<button class="wk-claim" data-act="claim" ${busy ? 'disabled' : ''}>領薪水 ${formatMoney(st.job.pay)}</button>`
                : '<button class="wk-giveup" data-act="giveup">放棄這班（沒有薪水，今天的班數不退）</button>'}
        </section>`;
    }

    // 只更新倒數的文字與進度條，不重畫整頁（按鈕才不會在點擊途中被換掉）
    function tick() {
        const st = shiftStatus(state, Date.now());
        if (!st) return;
        if (st.done) { if (!container.querySelector('.wk-now.done')) draw(); return; }
        const clock = container.querySelector('.wk-clock'), bar = container.querySelector('.wk-bar i');
        if (clock) clock.textContent = fmtLeft(st.leftMs);
        if (bar) bar.style.width = Math.min(100, Math.round((1 - st.leftMs / (st.end - st.start)) * 100)) + '%';
    }

    async function onClick(e) {
        const btn = e.target.closest('[data-act]');
        if (!btn || busy) return;
        const act = btn.dataset.act;
        if (act === 'back') return Router.back();
        busy = true;
        try {
            if (act === 'start') {
                state = startShift(state, btn.dataset.id, Date.now(), today());
                await save();
                createToast('開工了！時間到再回來領薪水', 'success');
            } else if (act === 'claim') {
                const r = claimShift(state, Date.now());
                state = r.state;
                await save(); // 先記下「已領」，再入帳，連點才不會領兩次
                await credit(r.pay, '打工：' + r.job.name, { category: 'work' });
                import('../../core/activity-memory.js').then(m => m.rememberActivity({ sourceApp: 'work', content: workMemoryText(r.job, r.pay), importance: 0.3 })).catch(() => {});
                balance = await getBalance();
                createToast(`${r.job.lines[Math.floor(Math.random() * r.job.lines.length)]}　+${formatMoney(r.pay)}`, 'success');
            } else if (act === 'giveup') {
                if (!await askConfirm('放棄這班沒有薪水，今天的班數也不會退回。', { title: '放棄這班？', confirmLabel: '放棄' })) return;
                state = abandonShift(state);
                await save();
            }
        } catch (err) {
            createToast(err.message || '操作失敗', 'error');
        } finally {
            busy = false;
            if (alive) draw();
        }
    }

    container.addEventListener('click', onClick);
    draw();
    const timer = setInterval(() => { if (alive && !busy) tick(); }, 1000);
    return { element: container, cleanup: () => { alive = false; clearInterval(timer); } };
}

export default {
    id: 'work',
    name: '打工',
    icon: 'work',
    routes: [{ path: '/work', render: renderWork }],
    navItem: { label: '打工', icon: 'work', path: '/work', showInNav: true, order: 125 },
    stylesPath: 'js/apps/work/style.css'
};
