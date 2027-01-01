// 打工的畫面：上面是那份工作的立體場景（小人在裡面），下面是釘著徵人單的告示板；上班中換成打卡單。純字串，不碰 DOM。
import { formatMoney } from '../../core/wallet.js';
import { JOBS, DAILY_SHIFTS, jobById, shiftsLeft } from '../../core/jobs.js';
import { pixelImg } from '../../core/pixel-sprites.js';

// 每份工作在哪裡上班（約會的立體場景）、用哪張像素圖
export const JOB_VIEW = {
    flyer: { scene: 'park', icon: 'megaphone' },
    cafe: { scene: 'cafe', icon: 'cup' },
    books: { scene: 'bookstore', icon: 'books' }
};

const hours = min => (min >= 60 ? min / 60 + ' 小時' : min + ' 分鐘');
export const fmtLeft = ms => {
    const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0');
};
export const shiftPct = st => st.done ? 100 : Math.min(100, Math.round((1 - st.leftMs / (st.end - st.start)) * 100));

function timeCard(status, busy) {
    return `<section class="wk-now ${status.done ? 'done' : ''}">
        <div class="wk-now-head">${pixelImg(JOB_VIEW[status.job.id].icon)}<div><strong>${status.job.name}</strong><span>${status.done ? '這班結束了，可以領薪水' : '上班中…'}</span></div></div>
        <b class="wk-clock">${status.done ? '✓' : fmtLeft(status.leftMs)}</b>
        <div class="wk-bar"><i style="width:${shiftPct(status)}%"></i></div>
        ${status.done ? `<button class="gx-key main fx-beam" data-act="claim" ${busy ? 'disabled' : ''}>領薪水 ${formatMoney(status.job.pay)}</button>`
            : '<button class="wk-giveup" data-act="giveup">放棄這班（沒有薪水，今天的班數不退）</button>'}
    </section>`;
}

function posters(job, left, busy) {
    return `<h2 class="wk-h">選一份工作</h2>
        <div class="wk-posters">${JOBS.map(j => `<button class="wk-poster" data-act="pick" data-job="${j.id}" aria-pressed="${j.id === job.id}">
            ${pixelImg(JOB_VIEW[j.id].icon)}<strong>${j.name}</strong><b>${formatMoney(j.pay)}</b></button>`).join('')}</div>
        <p class="wk-desc"><span>${job.desc}</span><span class="wk-meta">${hours(job.minutes)}　${formatMoney(job.pay)}　時薪約 ${formatMoney(Math.round(job.pay / (job.minutes / 60)))}</span></p>
        <button class="gx-key main${left ? ' fx-beam' : ''}" data-act="start" data-id="${job.id}"${!left || busy ? ' disabled' : ''}>開工</button>`;
}

// status 是 shiftStatus() 的結果（沒在上班是 null）；selected 是告示板上選中的工作
export function workHtml({ state, day, selected, balance, status, busy = false }) {
    const left = shiftsLeft(state, day);
    return `
    <div class="wk-scene">
        <div class="dt-stage3d"></div>
        <div class="dt-view3d">${pixelImg(JOB_VIEW[(state.current?.jobId) || selected]?.icon || 'megaphone', 'wk-flat-icon')}</div>
        <div class="gx-hud"><button class="gx-round" data-act="back" aria-label="返回">‹</button><h1 class="gx-sign">打工</h1><span class="gx-chip">${formatMoney(balance)}</span></div>
        <div class="gx-chip wk-left"><span>今天剩下</span> <strong>${left} / ${DAILY_SHIFTS} 班</strong></div>
    </div>
    <main class="wk-board">
        ${status ? timeCard(status, busy) : posters(jobById(selected) || JOBS[0], left, busy)}
        <div class="wk-total"><span>累計班數</span><strong>${state.shifts}</strong><span>累計薪水</span><strong>${formatMoney(state.earned)}</strong></div>
        <p class="wk-note">每天最多 ${DAILY_SHIFTS} 班，一次只能做一班。倒數用真實時間計算，沒開 App 也會繼續；回來再領薪水。薪水是遊戲裡的虛擬金錢。</p>
    </main>`;
}
