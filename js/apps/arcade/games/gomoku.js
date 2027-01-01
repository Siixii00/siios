// 角色陪你下五子棋。只有打開「角色邊下邊說話」才會呼叫 AI：開局、有人做出活三或四、分出勝負時各一句
import APIClient from '../../../api.js';
import { SettingsDB, CharactersDB } from '../../../db.js';
import { buildAppContext } from '../../../core/app-context-builder.js';
import { createElement } from '../../../components.js';
import { SIZE, emptyBoard, winLine, isFull, aiMove, threatOf, talkMessages } from './gomoku-core.js';

const KEY = 'gomoku';
const GAP = 4; // 威脅的話至少隔幾手才再講一次，省 token

export async function mount(root) {
    const saved = (await SettingsDB.get(KEY)) || {};
    const characters = await CharactersDB.getAll();
    let charId = characters.some(c => c.id === saved.charId) ? saved.charId : characters[0]?.id ?? null;
    let level = saved.level === 'easy' ? 'easy' : 'hard';
    let talk = saved.talk === true; // 預設關閉
    let board, line, over, waiting, moves, spokeAt, timer = null, game = 0, busy = false;

    const char = () => characters.find(c => c.id === charId);
    const save = () => SettingsDB.set(KEY, { charId, level, talk });

    root.innerHTML = `<div class="ag-wrap">
        <div class="gk-them">
            <span class="gk-face" data-no-i18n></span>
            <div class="gk-say"><strong data-no-i18n></strong><p data-no-i18n></p></div>
        </div>
        <div class="gk-board" style="--n:${SIZE}"></div>
        <div class="gk-me"><i></i><p class="ag-msg"></p><button class="ag-chip" data-act="restart">重新開局</button></div>
        <div class="ag-levels"></div>
        <label class="gk-talk"><input type="checkbox"> <span>角色邊下邊說話（會用到你的 API）</span></label>
        <p class="ag-hint">你是綠色鈕扣，先下。五顆以上連成一線就贏（沒有禁手）</p>
    </div>`;

    const $ = s => root.querySelector(s);
    const options = $('.ag-levels'), say = $('.gk-say p'), status = $('.ag-msg'), grid = $('.gk-board');

    if (characters.length) {
        const select = createElement('select', 'gk-char');
        select.dataset.noI18n = '';
        for (const c of characters) select.add(new Option(c.name || '角色', c.id, false, c.id === charId));
        select.onchange = () => { charId = characters.find(c => String(c.id) === select.value)?.id ?? charId; save(); start(); };
        options.appendChild(select);
    } else {
        $('.gk-talk').hidden = true;
        $('.gk-them').hidden = true;
        options.insertAdjacentHTML('beforeend', '<span class="ag-hint">還沒有角色，先跟電腦下；到「Char 設定」新增後就能找角色陪你</span>');
    }
    options.insertAdjacentHTML('beforeend', '<button class="ag-chip" data-level="easy">讓我一點</button><button class="ag-chip" data-level="hard">認真下</button>');
    const toggle = $('.gk-talk input');
    toggle.checked = talk;
    toggle.onchange = () => { talk = toggle.checked; save(); if (!talk) say.textContent = ''; };

    // 坐在對面的人：有頭像用頭像，沒有就用名字第一個字
    function seat() {
        const c = char(), face = $('.gk-face');
        face.textContent = c?.avatar ? '' : String(c?.name || '').slice(0, 1);
        face.style.backgroundImage = c?.avatar ? `url("${String(c.avatar).replace(/"/g, '%22')}")` : '';
        $('.gk-say strong').textContent = c?.name || '';
    }

    const cells = Array.from({ length: SIZE * SIZE }, (_, i) => {
        const b = createElement('button', 'gk-cell');
        b.type = 'button';
        b.dataset.i = i;
        b.setAttribute('aria-label', `${(i % SIZE) + 1}-${Math.floor(i / SIZE) + 1}`);
        grid.appendChild(b);
        return b;
    });

    function draw(last = -1) {
        cells.forEach((b, i) => {
            b.className = 'gk-cell' + (board[i] ? ' s' + board[i] : '') + (i === last ? ' last' : '') + (line?.includes(i) ? ' win' : '');
        });
        options.querySelectorAll('[data-level]').forEach(b => b.classList.toggle('on', b.dataset.level === level));
    }

    const show = text => { say.textContent = text; };

    async function speak(event, important = false) {
        const c = char();
        if (!talk || !c || (!important && (busy || moves - spokeAt < GAP))) return;
        const mine = game;
        spokeAt = moves;
        busy = true;
        show('…');
        try {
            const ctx = await buildAppContext({ characterId: c.id, userMessage: '一起下五子棋' });
            const text = await APIClient.complete(talkMessages({ systemPrompt: ctx.systemPrompt, userName: ctx.user?.name || '', event }), { temperature: 0.9 });
            if (mine === game && talk) show(text.trim());
        } catch (e) {
            if (mine === game) show(e.message);
        } finally {
            busy = false;
        }
    }

    function finish(result) {
        over = true;
        status.textContent = { userWin: '🎉 你贏了！', aiWin: '😢 你輸了', draw: '和局' }[result];
        status.className = 'ag-msg' + (result === 'userWin' ? ' win' : result === 'aiWin' ? ' lose' : '');
        speak(result, true);
    }

    // 下一手並處理勝負與威脅；回傳棋局是否還在繼續
    function place(i, who) {
        board[i] = who;
        moves++;
        line = winLine(board, i);
        draw(i);
        if (line) { finish(who === 1 ? 'userWin' : 'aiWin'); return false; }
        if (isFull(board)) { finish('draw'); return false; }
        const threat = threatOf(board, i);
        if (threat) speak((who === 1 ? 'user' : 'ai') + (threat === 'four' ? 'Four' : 'Three'));
        return true;
    }

    function start() {
        clearTimeout(timer);
        game++;
        board = emptyBoard(); line = null; over = false; waiting = false; moves = 0; spokeAt = -GAP;
        seat();
        say.textContent = '';
        status.textContent = '輪到你了';
        status.className = 'ag-msg';
        draw();
        speak('start', true);
    }

    grid.addEventListener('click', e => {
        const i = Number(e.target.closest('[data-i]')?.dataset.i ?? -1);
        if (i < 0 || over || waiting || board[i]) return;
        if (!place(i, 1)) return;
        waiting = true;
        status.textContent = '對方思考中…';
        timer = setTimeout(() => {
            waiting = false;
            if (place(aiMove(board, 2, level), 2)) status.textContent = '輪到你了';
        }, 500);
    });
    root.addEventListener('click', e => {
        const lv = e.target.closest('[data-level]')?.dataset.level;
        if (lv && lv !== level) { level = lv; save(); start(); }
        else if (e.target.closest('[data-act="restart"]')) start();
    });

    start();
    return () => { clearTimeout(timer); game++; };
}
