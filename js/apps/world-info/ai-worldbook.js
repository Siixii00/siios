import { createElement, createToast } from '../../components.js';
import APIClient from '../../api.js';
import { SettingsDB } from '../../db.js';
import { KINDS, DEFAULT_KINDS, COUNTS, EXAMPLE_BRIEF, GUIDE, buildWorldbookMessages, cleanAiOutput, maxTokensFor, messagesToPrompt } from '../../core/worldbook-ai.js';

const FIELD = 'width:100%;padding:10px;border:1px solid #ddd;border-radius:8px;box-sizing:border-box;font-size:15px;background:#fff;';
const BTN = 'padding:10px 14px;border-radius:8px;background:#fff;border:1px solid #ddd;font-size:15px;';
const hostOf = url => { try { return new URL(url).host; } catch (_) { return url || '（未設定）'; } };

// 「請 AI 撰寫」區塊（教學＋表單＋按鈕）。
// existingNames()：預覽裡已有的條目名稱（再補幾條時請 AI 避開）；onResult(text)：把 AI 寫的文字交給匯入頁解析、放進預覽，回傳加入的條目數
export function createAiSection({ existingNames, onResult }) {
    const box = createElement('div', '');

    // ── 教學 ──
    const guide = createElement('details', '');
    guide.style.cssText = 'background:#fff;border:1px solid #ddd;border-radius:8px;padding:10px 12px;margin-top:12px;';
    guide.appendChild(createElement('summary', '', { textContent: '怎麼寫世界書？（先看這個）', style: 'font-weight:600;font-size:15px;cursor:pointer;' }));
    GUIDE.forEach(sec => {
        guide.appendChild(createElement('div', 'text-sm', { textContent: sec.title, style: 'font-weight:600;margin-top:12px;' }));
        sec.lines.forEach(l => guide.appendChild(createElement('div', 'text-sm text-ios-muted', { textContent: l, style: 'margin-top:4px;' })));
    });
    box.appendChild(guide);

    // ── 表單 ──
    const label = text => createElement('div', 'text-sm', { textContent: text, style: 'font-weight:600;margin:16px 0 6px;' });
    const briefInput = createElement('textarea', 'ios-input', { placeholder: '描述你的世界：類型、時代、地點、最特別的規則、想出現的地點與人物、氣氛。' });
    briefInput.rows = 6;
    briefInput.style.cssText = FIELD + 'resize:vertical;';
    const exampleBtn = createElement('button', 'ios-btn', { textContent: '填入範例簡介' });
    exampleBtn.style.cssText = BTN + 'margin-top:8px;';
    exampleBtn.addEventListener('click', () => { if (!briefInput.value.trim()) briefInput.value = EXAMPLE_BRIEF; briefInput.focus(); });
    box.append(label('世界簡介'), briefInput, exampleBtn);

    const kindSet = new Set(DEFAULT_KINDS);
    const kindBox = createElement('div', '');
    kindBox.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;';
    KINDS.forEach(k => {
        const chip = createElement('label', 'text-sm');
        const cb = createElement('input', '', { type: 'checkbox' });
        cb.checked = kindSet.has(k.id);
        const paint = () => { chip.style.cssText = `display:inline-flex;gap:6px;align-items:center;padding:6px 12px;border-radius:16px;border:1px solid ${cb.checked ? '#b45309' : '#ddd'};background:${cb.checked ? '#fef3c7' : '#fff'};`; };
        cb.addEventListener('change', () => { cb.checked ? kindSet.add(k.id) : kindSet.delete(k.id); paint(); });
        paint();
        chip.append(cb, createElement('span', '', { textContent: k.label }));
        kindBox.appendChild(chip);
    });
    box.append(label('想要哪些類型的條目'), kindBox);

    const countSel = createElement('select', 'ios-input');
    COUNTS.forEach(n => countSel.appendChild(createElement('option', '', { value: String(n), textContent: `${n} 個條目` })));
    countSel.value = '8';
    countSel.style.cssText = FIELD;
    box.append(label('數量'), countSel);

    const extraInput = createElement('input', 'ios-input', { type: 'text', placeholder: '選填：氣氛、想避開的內容、一定要用的名字…' });
    extraInput.style.cssText = FIELD;
    box.append(label('補充'), extraInput);

    // ── 送出 ──
    const note = createElement('div', 'text-xs text-ios-muted', { textContent: '只有按下按鈕才會送出，會用掉一次你設定的 API 額度（條目越多越多）。' });
    note.style.marginTop = '12px';
    SettingsDB.getAll().then(s => {
        note.textContent = s.api_url && s.api_key
            ? `只有按下按鈕才會送出：簡介等內容會送到你設定的 API（${hostOf(s.api_url)}），並用掉一次額度（條目越多越多）。`
            : '還沒設定 API：請先到「設定 → 聊天 API 串接」填好，才能請 AI 撰寫。';
    }).catch(() => {});
    const GO_LABEL = '請 AI 撰寫';
    const go = createElement('button', 'px-4 py-2 rounded-lg bg-kakao-yellow text-kakao-brown font-medium', { textContent: GO_LABEL });
    go.style.cssText = 'margin-top:8px;width:100%;padding:12px;font-size:16px;';
    const status = createElement('div', 'text-sm', { style: 'margin-top:8px;color:#15803d;' });
    box.append(note, go, status);

    const makeMessages = brief => buildWorldbookMessages({ brief, kinds: KINDS.map(k => k.id).filter(id => kindSet.has(id)), count: Number(countSel.value), extra: extraInput.value, existing: existingNames() });

    // ── 沒有 API：複製指令去別的 AI，回覆貼回來 ──
    const manual = createElement('details', '');
    manual.style.cssText = 'background:#fff;border:1px solid #ddd;border-radius:8px;padding:10px 12px;margin-top:16px;';
    manual.appendChild(createElement('summary', '', { textContent: '沒有 API？用其他 AI 生成再貼回來', style: 'font-weight:600;font-size:15px;cursor:pointer;' }));
    manual.appendChild(createElement('div', 'text-sm text-ios-muted', { textContent: '1. 填好上面的簡介與選項，按「複製指令」。2. 貼到任何 AI（ChatGPT、Gemini、Claude…）的對話送出。3. 把它的回覆整段貼到下面，按「解析貼上的內容」。這個做法不會把任何內容送到你設定的 API。', style: 'margin-top:8px;' }));
    const copyBtn = createElement('button', 'ios-btn', { textContent: '複製指令' });
    copyBtn.style.cssText = BTN + 'margin-top:8px;';
    const replyInput = createElement('textarea', 'ios-input', { placeholder: '把其他 AI 的回覆貼在這裡' });
    replyInput.rows = 8;
    replyInput.style.cssText = FIELD + 'margin-top:8px;resize:vertical;';
    const parseBtn = createElement('button', 'ios-btn', { textContent: '解析貼上的內容' });
    parseBtn.style.cssText = BTN + 'margin-top:8px;';
    manual.append(copyBtn, replyInput, parseBtn);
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
