// 農場的短音效：用 WebAudio 合成幾個音，不用音檔。可以關掉，開關記在這個瀏覽器。
const SOUND_KEY = 'farm_sound';

// 每個音效是幾個音：[頻率 Hz, 開始（秒）, 長度（秒）]
const SFX = {
    plant: [[300, 0, 0.1]],
    water: [[520, 0, 0.08], [390, 0.07, 0.12]],
    harvest: [[660, 0, 0.09], [880, 0.08, 0.12]],
    coin: [[988, 0, 0.07], [1319, 0.07, 0.16]],
    level: [[523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.1], [1047, 0.3, 0.25]]
};

export const soundOn = () => { try { return localStorage.getItem(SOUND_KEY) !== '0'; } catch { return true; } };
export const setSound = on => { try { localStorage.setItem(SOUND_KEY, on ? '1' : '0'); } catch { /* 存不了就只在這次有效 */ } };

let ctx = null;
const lastAt = {};

// 同一種音效 70 毫秒內只響一次（「全部收成」一次收很多株時不會變成一團噪音）
export function sfx(name) {
    if (!soundOn() || !SFX[name]) return;
    const now = Date.now();
    if (now - (lastAt[name] || 0) < 70) return;
    lastAt[name] = now;
    try {
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') ctx.resume();
        const t0 = ctx.currentTime;
        for (const [freq, at, len] of SFX[name]) {
            const osc = ctx.createOscillator(), gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.value = freq;
            gain.gain.setValueAtTime(0.0001, t0 + at);
            gain.gain.exponentialRampToValueAtTime(0.12, t0 + at + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len);
            osc.connect(gain).connect(ctx.destination);
            osc.start(t0 + at);
            osc.stop(t0 + at + len + 0.02);
        }
    } catch { /* 裝置不能發聲就算了 */ }
}
