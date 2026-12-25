// 陪讀：在 LOFTER／AO3 的文章旁開「一起讀」浮動聊天窗。
// 和影片的「一起看」是同一個面板（co-watch.js），差別只在角色讀的是文章、而且只知道使用者「已經讀到」的部分。
import { createToast } from '../components.js';
import { mountCoWatchPanel } from './co-watch.js';

let panel = null;
let seq = 0;

// 離開頁面時呼叫：關掉視窗、結束一起讀（有說過話會寫進角色的記憶）
export function stopCoRead() {
    seq++;
    panel?.destroy();
    panel = null;
}

// 使用者讀到哪：文章被畫面蓋到的比例（0～1）。文章沒顯示（收合了）或量不到就回 null
export function readProgress(el) {
    if (!el?.isConnected) return null;
    const r = el.getBoundingClientRect();
    if (!r.height) return null;
    const frame = el.closest('[data-read-viewport], #app')?.getBoundingClientRect(); // 有自己捲動框的閱讀頁以框底為準；電腦版的手機外框比視窗小，以外框的底為準
    const bottom = Math.min(window.innerHeight, frame ? frame.bottom : window.innerHeight);
    return Math.min(1, Math.max(0, (bottom - r.top) / r.height));
}

// getText()：文章全文（AO3 是輸入框，每次現讀才是最新的）；textEl：畫面上顯示文章的元素，用來算讀到哪；host：任何已在頁面上的元素
// characterId：預選的角色；open=false 只放上 👀 按鈕、不打開視窗
export async function startCoRead({ platform, title, author, getText, textEl, host, characterId = '', open = true }) {
    if (!String(getText() || '').trim()) { createToast('這篇還沒有內容可以一起讀'); return; }
    stopCoRead();
    const mine = seq;
    const p = await mountCoWatchPanel(host, {
        platform,
        getVideo: () => ({ title, author, notes: getText() }),
        getProgress: () => readProgress(textEl),
        initialCharacterId: characterId
    });
    if (mine !== seq) { p.destroy(); return; } // 等載入的時候又按了一次或離開頁面
    panel = p;
    if (open) panel.open(); else panel.close(); // 有預選角色時面板會自己打開，不要開窗的情況要收起來
}
