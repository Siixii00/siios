// 第一次使用的引導：純邏輯（沒有畫面、沒有資料庫），方便測試。畫面與存檔在 onboarding.js。
import { CATEGORIES, ENTRIES } from '../apps/help/help-data.js';

export const STATE_KEY = 'onboarding_state'; // { done, how: 'shown' | 'finished' | 'skipped' | 'existing', at }
export const LOOKS_KEY = 'dating_looks'; // 約會的小人存檔，和 apps/dating/index.js 的 LOOKS_KEY 是同一個（測試會檢查）

// 這次開啟要不要自動出現引導：
// 'offer'    全新的使用者：沒看過，也還沒有角色、面具、聊天室，API 也沒填
// 'existing' 舊使用者：已經有資料。呼叫端要把它記成已完成，之後就算資料刪光也不會冒出來
// 'seen'     看過或略過了：不再自動出現（想再看到「設定 → 新手引導」）
export function offerDecision({ state, characters = 0, users = 0, chats = 0, apiUrl = '', apiKey = '' } = {}) {
    if (state && typeof state === 'object') return 'seen';
    if (characters > 0 || users > 0 || chats > 0 || String(apiUrl ?? '').trim() || String(apiKey ?? '').trim()) return 'existing';
    return 'offer';
}

// 有哪些步驟：小人只用在約會（18 歲以上），所以未滿 18 歲不顯示；綁定要有角色才有東西可綁；功能導覽（tour）只讀不存，每個人都有
export function stepsFor({ adult = false, hasCharacters = false } = {}) {
    return ['welcome', 'persona', ...(adult ? ['look'] : []), ...(hasCharacters ? ['bind'] : []), 'api', 'tour', 'done'];
}

// 功能導覽的內容：直接用「使用說明」那一份（同一份資料，這裡只依分類分組），不另外維護
export function tourGroups({ CATEGORIES: cats, ENTRIES: list } = { CATEGORIES, ENTRIES }) {
    return cats.map(c => ({ id: c.id, name: c.name, entries: list.filter(e => e.cat === c.id) })).filter(g => g.entries.length);
}

const isImageSrc = s => /^https?:\/\/[^\s/]+/i.test(s) || /^data:image\//i.test(s);

// 面具（名字、大頭貼、一句自我介紹）：什麼都沒填 = 略過（data 是 null）；填了其他欄位卻沒有名字，要請使用者補名字
export function validatePersona({ name = '', avatar = '', personality = '' } = {}) {
    const n = String(name ?? '').trim(), a = String(avatar ?? '').trim(), p = String(personality ?? '').trim();
    if (!n && !a && !p) return { ok: true, data: null };
    if (!n) return { ok: false, error: '面具需要一個名字（不想建立的話，按「略過」）' };
    if (a && !isImageSrc(a)) return { ok: false, error: '大頭貼網址要以 http:// 或 https:// 開頭，或改用「從手機選照片」' };
    return { ok: true, data: { name: n.slice(0, 30), avatar: a, personality: p.slice(0, 500) } };
}

// AI 服務：全空 = 略過；金鑰可以空（自己架的服務有的不需要）；模型空白就不蓋掉原本的設定
export function validateApi({ url = '', key = '', model = '' } = {}) {
    const u = String(url ?? '').trim(), k = String(key ?? '').trim(), m = String(model ?? '').trim();
    if (!u && !k && !m) return { ok: true, data: null };
    if (!u) return { ok: false, error: '要先填 API 網址' };
    if (!/^https?:\/\/[^\s/]+/i.test(u)) return { ok: false, error: 'API 網址要以 https:// 開頭（例如 https://api.openai.com）' };
    return { ok: true, data: { api_url: u, api_key: k, ...(m ? { model: m } : {}) } };
}

// 綁定那一步的清單：已經綁了別的面具的角色預設不勾（不會被引導改掉）
export const bindingRows = (characters = [], users = []) => characters.map(c => {
    const bound = users.find(u => u.id === c.bound_user_id);
    return { id: c.id, name: c.name || '未命名', current: bound ? bound.name || '未命名' : '', preChecked: !bound };
});

// 完成畫面：這次做了什麼（什麼都沒做就是空陣列）
export function summaryLines({ persona = null, lookSaved = false, bound = 0, api = false } = {}) {
    const out = [];
    if (persona) out.push(`已建立面具「${persona}」`);
    if (lookSaved) out.push('約會的小人已儲存');
    if (bound > 0) out.push(`已把 ${bound} 個角色綁定到這個面具`);
    if (api) out.push('AI 服務設定已儲存');
    return out;
}

// 完成畫面：還沒做、之後可以補的事
export function hintLines({ hasCharacters = false, hasApi = false, combo = false } = {}) {
    const out = [];
    if (!hasApi) out.push('還沒有 AI 服務：到「設定 → 聊天 API 串接設定」填上網址、金鑰和模型，角色才會回覆。');
    if (!hasCharacters) out.push('還沒有角色：到「設定 → Char 設定」新增一個；想讓他用你的面具認識你，在角色頁的「綁定 User 面具」選它。');
    if (combo) out.push('桌面一開始只有聊天和設定：點桌面上的「加 App」挑你要的功能，之後也能到「設定 → App 目錄」加減。');
    out.push('忘了某個功能怎麼用：「設定 → 使用說明」可以搜尋，還能直接開啟那個 App。');
    out.push('想讓角色在 Discord 上說話：「設定 → Discord 整合」有教學。');
    out.push('想問問題、回報問題或和其他使用者聊聊：「設定 → 開發者社群」（Discord 分繁體中文、简体中文、English 區，另有小紅書和 X）。');
    out.push('這些都能隨時到「設定 → 新手引導」重新來過。');
    return out;
}
