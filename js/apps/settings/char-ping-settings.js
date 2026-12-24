// Char 設定裡的「主動找你」區塊（只有畫面；邏輯在 core/char-ping.js）。
// 預設關閉：沒有開的角色完全不變、也不會呼叫 AI。read() 回傳要存進 char.ping 的物件（沒動過且沒開就回傳 undefined）。
import { createElement } from '../../components.js';
import { normalizePing, GAP_MIN, GAP_MAX, DAILY_CAP, MIN_MESSAGES } from '../../core/char-ping.js';
import { switchRow } from './char-work-settings.js';

const COST = `開啟時，你隔了一陣子沒聊，打開 App 時這個角色會傳一則訊息來，每則呼叫 1 次 AI（約 1,000～3,000 tokens，含角色設定與記憶）。每個角色每天最多 ${DAILY_CAP} 則；你還沒回覆上一則就不會再傳；入睡到起床之間（上面「睡眠時間」，沒設就是 23:00～07:00）不會傳；至少要聊過 ${MIN_MESSAGES} 則；需要先設定 API。`;

export function buildPingSection(char) {
    const saved = char.ping && typeof char.ping === 'object' ? normalizePing(char.ping) : null;
    const state = { enabled: saved?.enabled === true, gapHours: saved ? saved.gapHours : normalizePing(null).gapHours };

    const element = createElement('div');
    const head = createElement('div', 'mb-2 ml-8 mt-4');
    head.appendChild(createElement('p', 'ios-section-header', { textContent: '主動找你（選填）' }));
    element.appendChild(head);
    const group = createElement('div', 'ios-grouped-list mx-4');
    const cell = createElement('div', 'p-4');
    const body = createElement('div', 'mt-4');

    cell.appendChild(switchRow('讓角色主動找我', '開啟後，隔了一陣子沒聊，你打開 App 時他會先傳一則訊息來，聊天列表出現紅點。App 沒開的時候不會有訊息（沒有推播）。預設關閉，沒開的角色完全不變。', state.enabled, v => { state.enabled = v; body.style.display = v ? '' : 'none'; }));

    body.appendChild(createElement('label', 'text-sm text-ios-muted mb-1 block', { textContent: `隔多久沒聊才找你（小時，${GAP_MIN}～${GAP_MAX}）` }));
    const gapInput = createElement('input', 'ios-input w-full', { type: 'number', min: String(GAP_MIN), max: String(GAP_MAX), value: String(state.gapHours) });
    gapInput.oninput = () => { state.gapHours = gapInput.value; };
    body.appendChild(gapInput);
    body.appendChild(createElement('p', 'text-xs text-ios-muted mt-3', { textContent: COST }));

    body.style.display = state.enabled ? '' : 'none';
    cell.appendChild(body);
    group.appendChild(cell);
    element.appendChild(group);

    return {
        element,
        // 回傳要存的 char.ping；沒開過也沒開 → undefined（不動這個角色）。間隔會被限制在範圍內
        read() {
            if (!state.enabled) return saved ? { ...saved, enabled: false } : undefined;
            return normalizePing({ enabled: true, gapHours: state.gapHours });
        }
    };
}
