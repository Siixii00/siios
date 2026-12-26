// 小樹時光：專注時種樹，離開畫面太久就枯掉，種成的樹留在自己的森林
import Router from '../../router.js';
import { createToast } from '../../components.js';
import { askConfirm } from '../../core/dialogs.js';
import { SPECIES, unlocked, stageOf, resolveSession, forestStats } from '../../core/grove.js';
import { miniPage, loadList, saveList, el, button } from '../mini/shell.js';

const TREES_KEY = 'grove_trees';
const SESSION_KEY = 'grove_session'; // 進行中的那棵放 localStorage：離開畫面的當下要能馬上寫進去
const MINUTES = [10, 15, 25, 45, 60, 90];
const choice = { species: 'sprout', minutes: 25 };

const readSession = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch (_) { return null; } };
const writeSession = s => (s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY));

// 樹是自己畫的 SVG：0 種子、1 嫩芽、2 小樹、3 長成
function tree(species, stage, { size = 160, withered = false } = {}) {
    const leaf = species.leaf;
    const soil = '<ellipse cx="50" cy="90" rx="30" ry="7" fill="#8d6239"/>';
    let body;
    if (withered) body = '<path d="M50 90V52M50 66L36 52M50 60L64 44M50 74L62 66" stroke="#8a7a6a" stroke-width="4" fill="none" stroke-linecap="round"/>';
    else if (stage === 0) body = '<ellipse cx="50" cy="86" rx="7" ry="5" fill="#c99a5b"/>';
    else if (stage === 1) body = `<path d="M50 90V70" stroke="#6b8f3a" stroke-width="3"/><ellipse cx="41" cy="68" rx="10" ry="5" fill="${leaf}" transform="rotate(25 41 68)"/><ellipse cx="59" cy="66" rx="10" ry="5" fill="${leaf}" transform="rotate(-25 59 66)"/>`;
    else {
        const trunk = '<path d="M46 90L48 56h4l2 34z" fill="#7a5236"/>';
        const crown = species.shape === 'pine'
            ? `<path d="M50 10L28 44h11L22 68h56L61 44h11z" fill="${leaf}"/>`
            : species.shape === 'willow'
                ? `<circle cx="50" cy="38" r="22" fill="${leaf}"/><path d="M32 42q-8 18-4 34M42 52q-4 14-2 28M58 52q4 14 2 28M68 42q8 18 4 34" stroke="${leaf}" stroke-width="5" fill="none" stroke-linecap="round"/>`
                : `<circle cx="50" cy="34" r="22" fill="${leaf}"/><circle cx="32" cy="48" r="15" fill="${leaf}"/><circle cx="68" cy="48" r="15" fill="${leaf}"/>`;
        body = stage === 2 ? `<g transform="translate(50 90) scale(.65) translate(-50 -90)">${trunk}${crown}</g>` : trunk + crown;
    }
    const box = el('div');
    box.innerHTML = `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true">${soil}${body}</svg>`;
    return box.firstElementChild;
}

const speciesOf = id => SPECIES.find(s => s.id === id) || SPECIES[0];

async function finish(session, done) {
    writeSession(null);
    const at = Math.min(Date.now(), session.startAt + session.minutes * 60000);
    await saveList(TREES_KEY, [...await loadList(TREES_KEY), { species: session.species, minutes: session.minutes, done, at }]);
    createToast(done ? '種好了！樹已經加進你的森林' : '離開太久，這棵樹枯掉了');
}

async function render() {
    let session = readSession();
    if (session) {
        // 沒有記到離開時間（App 被關掉、重新整理）：用最後一次看到畫面的時間
        session.leftAt ??= session.seenAt ?? session.startAt;
        const state = resolveSession(session);
        if (state === 'running') { delete session.leftAt; writeSession(session); }
        else { await finish(session, state === 'done'); session = null; }
    }
    const { container, main } = miniPage('小樹時光');
    const cleanup = session ? running(main, session) : await idle(main);
    return { element: container, cleanup };
}

async function idle(main) {
    const trees = await loadList(TREES_KEY);
    const stats = forestStats(trees);
    const open = unlocked(stats.total);
    if (!open.some(s => s.id === choice.species)) choice.species = 'sprout';

    const stage = el('div', 'gr-stage');
    const preview = el('div');
    const time = el('div', 'gr-time');
    const show = () => {
        preview.replaceChildren(tree(speciesOf(choice.species), 3));
        time.textContent = `${choice.minutes}:00`;
    };
    const kinds = el('div', 'mn-chips');
    for (const s of SPECIES) {
        const ready = open.includes(s);
        const b = button('mn-btn', ready ? s.name : `🔒 ${s.name}（${s.unlock} 分鐘）`, () => { choice.species = s.id; mark(); show(); });
        b.disabled = !ready;
        b.dataset.id = s.id;
        kinds.appendChild(b);
    }
    const lengths = el('div', 'mn-chips');
    for (const m of MINUTES) {
        const b = button('mn-btn', `${m} 分鐘`, () => { choice.minutes = m; mark(); show(); });
        b.dataset.id = m;
        lengths.appendChild(b);
    }
    const mark = () => {
        for (const b of kinds.children) b.classList.toggle('on', b.dataset.id === choice.species);
        for (const b of lengths.children) b.classList.toggle('on', Number(b.dataset.id) === choice.minutes);
    };
    const start = button('mn-btn mn-primary', '開始種樹', () => {
        writeSession({ species: choice.species, minutes: choice.minutes, startAt: Date.now(), seenAt: Date.now() });
        Router.handleRoute();
    });
    stage.append(preview, time, start);
    main.append(stage, kinds, lengths);
    main.appendChild(el('div', 'mn-sub mb-2', '種樹時請停在這個畫面：切到別的地方或鎖螢幕超過 15 秒，樹就枯了。螢幕會保持亮著。'));
    mark();
    show();

    const card = el('div', 'mn-card mn-stats');
    for (const [value, label] of [[stats.today, '今天（分鐘）'], [stats.total, '累積（分鐘）'], [stats.trees, '棵樹']]) {
        const box = el('div');
        box.append(el('b', '', String(value)), el('span', 'mn-sub', label));
        card.appendChild(box);
    }
    main.appendChild(card);
    if (trees.length) {
        const forest = el('div', 'gr-forest');
        for (const t of trees.slice(-60)) forest.appendChild(tree(speciesOf(t.species), 3, { size: 60, withered: !t.done }));
        main.appendChild(forest);
    }
    return null;
}

function running(main, session) {
    const species = speciesOf(session.species);
    const total = session.minutes * 60000;
    const stage = el('div', 'gr-stage');
    const picture = el('div');
    const time = el('div', 'gr-time');
    stage.append(picture, time, el('div', 'mn-sub', `${species.name}正在長大，先放下手機吧。`), button('mn-btn', '放棄這棵樹', async () => {
        if (!await askConfirm('放棄的話這棵樹會枯掉。')) return;
        const current = readSession();
        if (!current) return;
        await finish(current, false);
        Router.handleRoute();
    }));
    main.appendChild(stage);

    let drawn = -1, lock = null, closed = false;
    const wake = async () => { try { lock = await navigator.wakeLock?.request('screen'); if (closed) lock?.release(); } catch (_) { /* 不支援就算了 */ } };
    const end = async done => {
        const current = readSession();
        if (!current) return;
        await finish(current, done);
        if (location.hash === '#/grove') Router.handleRoute();
    };
    const tick = () => {
        const current = readSession();
        if (!current || document.hidden) return;
        const left = Math.max(0, current.startAt + total - Date.now());
        const now = stageOf(1 - left / total);
        if (now !== drawn) { drawn = now; picture.replaceChildren(tree(species, now)); }
        const seconds = Math.ceil(left / 1000);
        time.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
        if (!left) return end(true);
        writeSession({ ...current, seenAt: Date.now() });
    };
    const leave = () => {
        const current = readSession();
        if (current) writeSession({ ...current, leftAt: current.leftAt ?? Date.now() });
    };
    const onVisibility = () => {
        if (document.hidden) return leave();
        const current = readSession();
        if (!current) return;
        const state = resolveSession(current);
        if (state !== 'running') return end(state === 'done');
        delete current.leftAt;
        writeSession(current);
        wake();
        tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    const timer = setInterval(tick, 1000);
    wake();
    tick();

    return () => {
        closed = true;
        clearInterval(timer);
        document.removeEventListener('visibilitychange', onVisibility);
        lock?.release().catch(() => {});
        leave(); // 換到 App 裡的別頁也算離開；15 秒內回來沒事
    };
}

export default {
    id: 'grove',
    name: '小樹時光',
    icon: 'park',
    routes: [{ path: '/grove', render }],
    navItem: { label: '小樹時光', icon: 'park', path: '/grove', showInNav: true, order: 26 },
    stylesPath: 'js/apps/mini/style.css'
};
