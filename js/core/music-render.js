// 把 composeSong() 的結果合成成聲音（單聲道、16 位元 WAV）。
// 用純 JavaScript 逐點取樣，不用 Web Audio：iPhone 的靜音鍵會擋掉 Web Audio，所以播放一律走 <audio>（把 WAV 做成 Blob 網址），
// 而且這裡不碰瀏覽器 API，可以在 Node 裡測試。同一首曲子渲染兩次得到逐位元相同的結果。
import { seededRng, hashString } from './seeded.js';
import { BEATS_PER_BAR, TIMBRES } from './music-compose.js';

export const SAMPLE_RATE = 22050; // 90 秒的曲子約 4 MB；手機喇叭本來就聽不到更高的細節
const TAIL_SECONDS = 2;           // 最後一個音要有時間自然消失
const TWO_PI = Math.PI * 2;

// ───────── 波形（c 是「圈數」＝頻率×時間；inc 是每個取樣前進的圈數，抗鋸齒用）─────────
const SIN_TABLE = new Float32Array(4097);
for (let i = 0; i <= 4096; i++) SIN_TABLE[i] = Math.sin(TWO_PI * i / 4096);
const frac = x => x - Math.floor(x);
function sin(c) {
    const x = frac(c) * 4096, i = x | 0;
    return SIN_TABLE[i] + (SIN_TABLE[i + 1] - SIN_TABLE[i]) * (x - i);
}
const tri = c => 4 * Math.abs(frac(c) - 0.5) - 1;
const blep = (p, inc) => p < inc ? (p /= inc, p + p - p * p - 1) : p > 1 - inc ? (p = (p - 1) / inc, p * p + p + p + 1) : 0;
const saw = (c, inc) => { const p = frac(c); return 2 * p - 1 - blep(p, inc); };
const pulse = (c, inc, w) => { const p = frac(c); return (p < w ? 1 : -1) + blep(p, inc) - blep(frac(p + 1 - w), inc); };

// a 起音、decay 衰減（秒）、sustain 持續音量、release 放開後消失（秒）、gain 音量
export const INSTRUMENTS = {
    epiano: { a: 0.004, decay: 0.9, sustain: 0.25, release: 0.22, gain: 0.47, wave: (c, t) => sin(c) + 0.4 * sin(2 * c) / (1 + 6 * t) + 0.15 * sin(3 * c) / (1 + 15 * t) },
    pulse: { a: 0.003, decay: 0.25, sustain: 0.55, release: 0.05, gain: 0.45, wave: (c, t, inc) => pulse(c, inc, 0.25) },
    tri: { a: 0.005, decay: 0.6, sustain: 0.5, release: 0.1, gain: 0.54, wave: c => tri(c) },
    bell: { a: 0.002, decay: 1.1, sustain: 0, release: 0.35, gain: 0.58, wave: (c, t) => sin(c + 0.4 * sin(3.5 * c) / (1 + 3 * t)) },
    pad: { a: 0.15, decay: 0.5, sustain: 0.8, release: 0.2, gain: 0.76, wave: c => (tri(c) + tri(c * 1.004) + tri(c * 0.996)) / 3 },
    saw: { a: 0.02, decay: 0.4, sustain: 0.6, release: 0.15, gain: 1.0, wave: (c, t, inc) => 0.5 * (saw(c, inc) + saw(c * 1.005, inc * 1.005)) },
    bass: { a: 0.006, decay: 0.5, sustain: 0.6, release: 0.08, gain: 0.6, wave: c => 0.7 * sin(c) + 0.45 * tri(2 * c) }
};
// 每種音色：主旋律用哪個樂器、和弦伴奏用哪個
export const TIMBRE_VOICES = {
    piano: { lead: 'epiano', chord: 'epiano' },
    chip: { lead: 'pulse', chord: 'tri' },
    bell: { lead: 'bell', chord: 'pad' },
    pad: { lead: 'saw', chord: 'pad' }
};
const MIX = { melody: 1, harmony: 0.55, bass: 0.9, drums: 1 };

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// 把一個音加到 buf：起音→衰減到持續音量→放開後指數消失
function addVoice(buf, sr, start, dur, freq, amp, inst) {
    const i0 = Math.round(start * sr), nOn = Math.round(dur * sr);
    const n = Math.min(buf.length - i0, nOn + Math.ceil(inst.release * 6 * sr));
    if (n <= 0) return;
    const na = Math.max(1, Math.round(inst.a * sr));
    const kd = Math.exp(-1 / (inst.decay * sr)), kr = Math.exp(-1 / (inst.release * sr));
    const dt = 1 / sr, inc = freq * dt, sus = inst.sustain, wave = inst.wave;
    let dec = 1, rel = 1;
    for (let k = 0; k < n; k++) {
        let e;
        if (k < na) e = k / na; else { dec *= kd; e = sus + (1 - sus) * dec; }
        if (k > nOn) { rel *= kr; e *= rel; }
        buf[i0 + k] += amp * e * wave(freq * k * dt, k * dt, inc);
    }
}

// ───────── 鼓 ─────────
function addKick(buf, sr, start, amp) {
    const i0 = Math.round(start * sr), n = Math.min(buf.length - i0, Math.round(0.4 * sr));
    for (let k = 0; k < n; k++) {
        const t = k / sr;
        buf[i0 + k] += amp * Math.exp(-9 * t) * sin(45 * t + (95 / 35) * (1 - Math.exp(-35 * t))) * 0.9;
    }
}
function addNoiseHit(buf, sr, start, amp, seconds, decay, tone, noise) {
    const i0 = Math.round(start * sr), n = Math.min(buf.length - i0, Math.round(seconds * sr));
    let prev = 0;
    for (let k = 0; k < n; k++) {
        const t = k / sr, nz = noise() * 2 - 1;
        const hp = nz - prev; prev = nz; // 一階高通：留下高頻的「沙」聲
        buf[i0 + k] += amp * Math.exp(-decay * t) * (tone ? 0.6 * nz + 0.5 * sin(190 * t) : 0.5 * hp);
    }
}

// 把各聲部加起來（還沒做母帶處理）
export function mixSong(song, sr = SAMPLE_RATE) {
    const spb = 60 / song.params.bpm;
    const beat = b => b * spb;
    const buf = new Float32Array(Math.ceil((song.bars * BEATS_PER_BAR * spb + TAIL_SECONDS) * sr));
    const voices = TIMBRE_VOICES[song.params.timbre] || TIMBRE_VOICES.piano;
    const lead = INSTRUMENTS[voices.lead], comp = INSTRUMENTS[voices.chord];

    for (const n of song.melody) addVoice(buf, sr, beat(n.t), beat(n.dur) * 0.95, mtof(n.pitch), MIX.melody * lead.gain * n.vel, lead);
    for (const h of song.harmony) h.notes.forEach((m, i) => addVoice(buf, sr, beat(h.t) + i * 0.008, beat(h.dur), mtof(m), MIX.harmony * comp.gain * h.vel, comp));
    for (const n of song.bass) addVoice(buf, sr, beat(n.t), beat(n.dur), mtof(n.pitch), MIX.bass * INSTRUMENTS.bass.gain * n.vel, INSTRUMENTS.bass);

    const noise = seededRng(hashString(`${song.params.seed}|noise`)); // 鼓的雜訊也用種子，渲染才會逐位元相同
    for (const d of song.drums) {
        const t = beat(d.t), amp = MIX.drums * d.v;
        if (d.k === 'kick') addKick(buf, sr, t, amp * 0.8);
        else if (d.k === 'snare') addNoiseHit(buf, sr, t, amp * 0.6, 0.25, 22, true, noise);
        else if (d.k === 'hat') addNoiseHit(buf, sr, t, amp * 0.35, 0.07, 70, false, noise);
        else if (d.k === 'crash') addNoiseHit(buf, sr, t, amp * 0.3, 1.2, 4, false, noise);
    }

    return buf;
}

export function renderSong(song, { sampleRate = SAMPLE_RATE } = {}) {
    const buf = mixSong(song, sampleRate), sr = sampleRate;
    // 母帶：柔軟削峰（大鼓和其他聲部撞在一起的尖峰壓下來，整體才夠大聲）→ 正規化到固定音量，頭尾各做一小段淡入淡出避免「啪」聲
    let peak = 0;
    for (let i = 0; i < buf.length; i++) { const x = Math.tanh(buf[i]); buf[i] = x; const a = Math.abs(x); if (a > peak) peak = a; }
    const g = peak > 0 ? 0.9 / peak : 1;
    const fi = Math.round(0.005 * sr), fo = Math.round(0.4 * sr);
    for (let i = 0; i < buf.length; i++) {
        let x = buf[i] * g;
        if (i < fi) x *= i / fi;
        if (i > buf.length - fo) x *= (buf.length - i) / fo;
        buf[i] = x;
    }
    return buf;
}

// 單聲道 16 位元 PCM 的 WAV 檔位元組
export function encodeWav(samples, sampleRate = SAMPLE_RATE) {
    const n = samples.length, bytes = new Uint8Array(44 + n * 2), v = new DataView(bytes.buffer);
    const text = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    text(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); text(8, 'WAVE'); text(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    text(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) { const s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, s < 0 ? s * 32768 : s * 32767, true); }
    return bytes;
}

export const renderWav = (song, opts) => encodeWav(renderSong(song, opts), opts?.sampleRate ?? SAMPLE_RATE);

// 每種音色都要有對應的樂器（測試用）
export const missingVoices = () => Object.keys(TIMBRES).filter(t => !TIMBRE_VOICES[t] || !INSTRUMENTS[TIMBRE_VOICES[t].lead] || !INSTRUMENTS[TIMBRE_VOICES[t].chord]);
