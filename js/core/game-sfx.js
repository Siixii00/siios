// 遊戲畫面的按鈕音效。檔案在 assets/sfx/（SoundWeaver，MIT）。用 WebAudio 播：不會把手機裡正在放的音樂停掉，靜音鍵也有效。
const KEY = 'game_sound';
export const SOUNDS = { tap: 'click-soft-tap', open: 'nav-forward', back: 'nav-back', pop: 'popover-pop' };

export const soundOn = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } };
export const setSound = on => { try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* 存不了就只在這次有效 */ } };

let ctx = null;
const buffers = new Map();
const load = file => {
    if (!buffers.has(file)) buffers.set(file, fetch(new URL(`../../assets/sfx/${file}.wav`, import.meta.url))
        .then(r => r.arrayBuffer()).then(data => ctx.decodeAudioData(data))
        .catch(() => { buffers.delete(file); return null; }));
    return buffers.get(file);
};

// 一定要在點擊事件裡呼叫第一次：瀏覽器不讓網頁自己出聲
export function sfx(name) {
    const file = SOUNDS[name], Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!file || !Audio || !soundOn()) return;
    try {
        ctx ||= new Audio();
        if (ctx.state === 'suspended') ctx.resume();
        load(file).then(buffer => {
            if (!buffer) return;
            const src = ctx.createBufferSource(), gain = ctx.createGain();
            src.buffer = buffer;
            gain.gain.value = 0.45;
            src.connect(gain).connect(ctx.destination);
            src.start();
        });
    } catch { /* 沒聲音不影響使用 */ }
}
