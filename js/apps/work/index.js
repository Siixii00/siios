import Router from '../../router.js';
import { createElement, createToast } from '../../components.js';
import { SettingsDB, UsersDB } from '../../db.js';
import { getBalance, credit, formatMoney } from '../../core/wallet.js';
import { askConfirm } from '../../core/dialogs.js';
import { JOBS, emptyWork, startShift, shiftStatus, claimShift, abandonShift, workMemoryText } from '../../core/jobs.js';
import { bindRipple } from '../../core/game-fx.js';
import { workHtml, JOB_VIEW, fmtLeft, shiftPct } from './board.js';
import { createDateStage, dateScene, webglOk } from '../dating/date-stage.js';
import { timeSlot } from '../dating/dating-data.js';
import { sanitizeLook } from '../dating/pixel.js';

// 打工：選一份工開工，真實時間倒數（沒開 App 也照算），回來領薪水。純邏輯在 core/jobs.js。
const KEY = 'work_state';
const today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };

async function renderWork() {
    const container = createElement('div', 'wk-app');
    let alive = true, busy = false;
    let state = { ...emptyWork(), ...((await SettingsDB.get(KEY)) || {}) };
    let balance = await getBalance();
    const save = () => SettingsDB.set(KEY, state);
    // 站在場景裡的是約會裡捏的那個小人
    const [users, looks] = await Promise.all([UsersDB.getAll().catch(() => []), SettingsDB.get('dating_looks').catch(() => null)]);
    const look = sanitizeLook(looks?.[users[0]?.id] || looks?.me);
    const stage = createDateStage();
    let selected = JOBS[0].id, shown = '';

    // 換畫面時只換告示板和抬頭，場景那一塊留著，立體畫布才不會閃
    function draw() {
        const html = workHtml({ state, day: today(), selected, balance, status: shiftStatus(state, Date.now()), busy });
        if (!container.firstElementChild) container.innerHTML = html;
        else {
            const next = createElement('div');
            next.innerHTML = html;
            for (const part of ['.wk-board', '.gx-hud', '.wk-left', '.wk-flat-icon']) container.querySelector(part).replaceWith(next.querySelector(part));
        }
        mountScene();
    }

    function mountScene() {
        const jobId = state.current?.jobId || selected, view = JOB_VIEW[jobId];
        if (shown === view.scene) return;
        shown = view.scene;
        if (!webglOk()) return;
        stage.mount(container, dateScene(view.scene, timeSlot().id), [{ key: 'me', look, dx: 0 }])
            .then(() => { if (alive) container.classList.add('wk-3d'); })
            .catch(e => console.warn('[work] 立體場景開不起來', e));
    }

    // 只更新倒數的文字與進度條，不重畫整頁（按鈕才不會在點擊途中被換掉）
    function tick() {
        const st = shiftStatus(state, Date.now());
        if (!st) return;
        if (st.done) { if (!container.querySelector('.wk-now.done')) draw(); return; }
        const clock = container.querySelector('.wk-clock'), bar = container.querySelector('.wk-bar i');
        if (clock) clock.textContent = fmtLeft(st.leftMs);
        if (bar) bar.style.width = shiftPct(st) + '%';
    }

    async function onClick(e) {
        const btn = e.target.closest('[data-act]');
        if (!btn || busy) return;
        const act = btn.dataset.act;
        if (act === 'back') return Router.back();
        if (act === 'pick') { selected = btn.dataset.job; return draw(); }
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
    bindRipple(container, '.gx-key, .gx-round, .wk-poster');
    draw();
    const timer = setInterval(() => { if (alive && !busy) tick(); }, 1000);
    return { element: container, cleanup: () => { alive = false; clearInterval(timer); stage.dispose(); } };
}

export default {
    id: 'work',
    name: '打工',
    icon: 'work',
    routes: [{ path: '/work', render: renderWork }],
    navItem: { label: '打工', icon: 'work', path: '/work', showInNav: true, order: 125 },
    stylesPath: 'js/apps/work/style.css'
};
