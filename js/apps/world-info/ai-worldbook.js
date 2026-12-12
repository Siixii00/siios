import { createElement, createToast } from '../../components.js';
import APIClient from '../../api.js';
import { SettingsDB } from '../../db.js';
import { KINDS, DEFAULT_KINDS, COUNTS, EXAMPLE_BRIEF, GUIDE, buildWorldbookMessages, cleanAiOutput, maxTokensFor, messagesToPrompt } from '../../core/worldbook-ai.js';

// 版面：間距用 4/8/12/16/24，顏色用專案的設計變數（docs/SKILL_claude.md）；同層元素用 flex + gap，不各自加 margin
const COL = gap => `display:flex;flex-direction:column;gap:${gap}px;`;
const FIELD = 'width:100%;box-sizing:border-box;line-height:1.5;';
const BTN = 'min-height:44px;padding:10px 16px;background:var(--ios-surface);border:1px solid var(--ios-border);font-size:15px;color:var(--ios-text);';
const PRIMARY = 'width:100%;min-height:48px;padding:12px 16px;background:var(--ios-blue);color:#fff;font-size:16px;font-weight:600;';
const HINT = 'font-size:13px;line-height:1.5;color:var(--ios-muted);';
const CARD = 'background:var(--ios-surface);border:1px solid var(--ios-border);padding:12px 16px;';
const hostOf = url => { try { return new URL(url).host; } catch (_) { return url || '（未設定）'; } };

// 「請 AI 撰寫」區塊（教學＋表單＋按鈕）。
// existingNames()：預覽裡已有的條目名稱（再補幾條時請 AI 避開）；onResult(text)：把 AI 寫的文字交給匯入頁解析、放進預覽，回傳加入的條目數
export function createAiSection({ existingNames, onResult }) {
    const box = createElement('div', '');
    box.style.cssText = COL(24) + 'margin-top:16px;';

    // 一個欄位：標題 + 選填說明 + 控制項
    const field = (title, control, hint) => {
        const g = createElement('div', '');
        g.style.cssText = COL(8);
        g.appendChild(createElement('div', '', { textContent: title, style: 'font-size:15px;font-weight:600;' }));
        if (hint) g.appendChild(createElement('div', '', { textContent: hint, style: HINT }));
        g.appendChild(control);
        return g;
    };

    // ── 教學 ──
    const guide = createElement('details', '');
    guide.style.cssText = CARD;
    guide.appendChild(createElement('summary', '', { textContent: '怎麼寫世界書？（先看這個）', style: 'font-weight:600;font-size:15px;cursor:pointer;line-height:1.5;' }));
    const guideBody = createElement('div', '');
    guideBody.style.cssText = COL(16) + 'margin-top:12px;';
    GUIDE.forEach(sec => {
        const g = createElement('div', '');
        g.style.cssText = COL(4);
        g.appendChild(createElement('div', '', { textContent: sec.title, style: 'font-size:14px;font-weight:600;' }));
        sec.lines.forEach(l => g.appendChild(createElement('div', '', { textContent: l, style: HINT + 'font-size:14px;' })));
        guideBody.appendChild(g);
    });
    guide.appendChild(guideBody);
    box.appendChild(guide);

    // ── 表單 ──
    const briefInput = createElement('textarea', 'ios-input', { placeholder: '描述你的世界：類型、時代、地點、最特別的規則、想出現的地點與人物、氣氛。' });
    briefInput.rows = 6;
    briefInput.style.cssText = FIELD + 'resize:vertical;';
    const exampleBtn = createElement('button', 'ios-btn', { textContent: '填入範例簡介' });
    exampleBtn.style.cssText = BTN + 'align-self:flex-start;';
    exampleBtn.addEventListener('click', () => { if (!briefInput.value.trim()) briefInput.value = EXAMPLE_BRIEF; briefInput.focus(); });
    const briefBox = createElement('div', '');
    briefBox.style.cssText = COL(8);
    briefBox.append(briefInput, exampleBtn);

    const kindSet = new Set(DEFAULT_KINDS);
    const kindBox = createElement('div', '');
    kindBox.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;';
    KINDS.forEach(k => {
        const chip = createElement('label', '');
        const cb = createElement('input', '', { type: 'checkbox' });
        cb.checked = kindSet.has(k.id);
        const paint = () => { chip.style.cssText = `display:inline-flex;gap:8px;align-items:center;min-height:40px;padding:8px 12px;font-size:14px;border:1px solid ${cb.checked ? 'var(--ios-blue)' : 'var(--ios-border)'};background:var(--ios-surface);font-weight:${cb.checked ? 600 : 400};`; };
        cb.addEventListener('change', () => { cb.checked ? kindSet.add(k.id) : kindSet.delete(k.id); paint(); });
        paint();
        chip.append(cb, createElement('span', '', { textContent: k.label }));
        kindBox.appendChild(chip);
    });

    const countSel = createElement('select', 'ios-input');
    COUNTS.forEach(n => countSel.appendChild(createElement('option', '', { value: String(n), textContent: `${n} 個條目` })));
    countSel.value = '8';
    countSel.style.cssText = FIELD;

    const extraInput = createElement('input', 'ios-input', { type: 'text', placeholder: '選填：氣氛、想避開的內容、一定要用的名字…' });
    extraInput.style.cssText = FIELD;

    const form = createElement('div', '');
    form.style.cssText = COL(24);
    form.append(
        field('世界簡介', briefBox, '類型、時代、地點，加上 1～3 條最特別的規則。寫得越具體，結果越像你的世界。'),
        field('想要哪些類型的條目', kindBox),
        field('數量', countSel),
        field('補充', extraInput)
    );
    box.appendChild(form);

    const makeMessages = brief => buildWorldbookMessages({ brief, kinds: KINDS.map(k => k.id).filter(id => kindSet.has(id)), count: Number(countSel.value), extra: extraInput.value, existing: existingNames() });

    // ── 送出（用 API） ──
    const note = createElement('div', '', { textContent: '只有按下按鈕才會送出，會用掉一次你設定的 API 額度（條目越多越多）。', style: HINT });
    SettingsDB.getAll().then(s => {
        note.textContent = s.api_url && s.api_key
            ? `只有按下按鈕才會送出：簡介等內容會送到你設定的 API（${hostOf(s.api_url)}），並用掉一次額度（條目越多越多）。`
            : '還沒設定 API：請先到「設定 → 聊天 API 串接」填好，才能請 AI 撰寫。也可以用下面的「複製指令」，不需要 API。';
    }).catch(() => {});
    const GO_LABEL = '請 AI 撰寫';
    const go = createElement('button', 'ios-btn', { textContent: GO_LABEL });
    go.style.cssText = PRIMARY;
    const status = createElement('div', '', { style: 'font-size:14px;line-height:1.5;color:#15803d;' });
    const send = createElement('div', '');
    send.style.cssText = COL(8);
    send.append(go, note, status);
    box.appendChild(send);

    // ── 沒有 API：複製指令去別的 AI，回覆貼回來 ──
    const manual = createElement('details', '');
    manual.style.cssText = CARD;
    manual.appendChild(createElement('summary', '', { textContent: '沒有 API？用其他 AI 生成再貼回來', style: 'font-weight:600;font-size:15px;cursor:pointer;line-height:1.5;' }));
    const steps = createElement('ol', '');
    steps.style.cssText = COL(8) + 'margin:12px 0 0;padding-left:20px;font-size:14px;line-height:1.5;list-style:decimal;';
    ['填好上面的簡介與選項，按「複製指令」。', '貼到任何 AI（ChatGPT、Gemini、Claude…）的對話送出。', '把它的回覆整段貼到下面，按「解析貼上的內容」。']
        .forEach(t => steps.appendChild(createElement('li', '', { textContent: t })));
    const privacy = createElement('div', '', { textContent: '這個做法不會把任何內容送到你設定的 API。', style: HINT });
    const copyBtn = createElement('button', 'ios-btn', { textContent: '複製指令' });
    copyBtn.style.cssText = BTN + 'width:100%;';
    const replyInput = createElement('textarea', 'ios-input', { placeholder: '把其他 AI 的回覆貼在這裡' });
    replyInput.rows = 8;
    replyInput.style.cssText = FIELD + 'resize:vertical;';
    const parseBtn = createElement('button', 'ios-btn', { textContent: '解析貼上的內容' });
    parseBtn.style.cssText = BTN + 'width:100%;';
    const manualBody = createElement('div', '');
    manualBody.style.cssText = COL(12) + 'margin-top:12px;';
    manualBody.append(privacy, copyBtn, replyInput, parseBtn);
    manual.append(steps, manualBody);
    box.appendChild(manual);

    copyBtn.addEventListener('click', async () => {
        const brief = briefInput.value.trim();
        if (!brief) { createToast('先寫幾句這個世界的簡介（可以按「填入範例簡介」看看）', 'error'); return; }
        try { await navigator.clipboard.writeText(messagesToPrompt(makeMessages(brief))); createToast('已複製指令，貼到其他 AI 的對話即可'); }
        catch (_) { createToast('無法複製，請改用瀏覽器允許剪貼簿權限', 'error'); }
    });
    parseBtn.addEventListener('click', () => {
        const text = cleanAiOutput(replyInput.value);
        if (!text) { createToast('先把其他 AI 的回覆貼進來', 'error'); return; }
        const n = onResult(text);
        if (n) { replyInput.value = ''; status.textContent = `已加入預覽 ${n} 條。往下看、檢查後再按「匯入」。`; }
    });

    let busy = false;
    go.addEventListener('click', async () => {
        if (busy) return;
        const brief = briefInput.value.trim();
        if (!brief) { createToast('先寫幾句這個世界的簡介（可以按「填入範例簡介」看看）', 'error'); return; }
        const s = await SettingsDB.getAll();
        if (!s.api_url || !s.api_key) { createToast('請先到「設定 → 聊天 API 串接」填好 API', 'error'); return; }
        const count = Number(countSel.value);
        busy = true; go.disabled = true; go.textContent = '撰寫中…（約十幾秒到一分鐘）'; status.textContent = '';
        try {
            const messages = makeMessages(brief);
            const n = onResult(cleanAiOutput(await APIClient.complete(messages, { temperature: 0.8, maxTokens: maxTokensFor(count) })));
            status.textContent = n ? `已加入預覽 ${n} 條。往下看、檢查後再按「匯入」；不滿意可以改簡介再按一次，新的會追加在後面。` : '';
        } catch (e) {
            createToast('AI 撰寫失敗：' + (e?.message || e), 'error');
        } finally {
            busy = false; go.disabled = false; go.textContent = GO_LABEL;
        }
    });

    return box;
}
