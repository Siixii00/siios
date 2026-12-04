// 作曲引擎：用「種子＋參數」決定整首曲子——調性與音階、和弦進行、段落（前奏／主歌／副歌／尾奏）、旋律、貝斯、鼓、音色。
// 純函式：不碰瀏覽器、不用 Math.random。同樣的參數永遠產生同樣的曲子，所以存檔只要存參數，要聽或下載時再用 music-render.js 渲染成聲音。
// 注意：改這裡的演算法，已存的曲子聽起來就會不一樣（tests/unit/music-compose.test.mjs 有一個「指紋」測試會擋住不小心的改動）。
import { seededRng, hashString } from './seeded.js';

export const KEY_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const BEATS_PER_BAR = 4;

// scale：旋律用的音；harmony：和弦用的七聲音階；progressions：和弦進行（harmony 的第幾級，0 起算）
const MAJOR_PROGS = [[0, 4, 5, 3], [0, 5, 3, 4], [0, 3, 4, 0], [5, 3, 0, 4], [0, 2, 3, 4]];
export const MODES = {
    major: { label: '大調', scale: [0, 2, 4, 5, 7, 9, 11], harmony: [0, 2, 4, 5, 7, 9, 11], bpm: [96, 132], progressions: MAJOR_PROGS },
    minor: { label: '小調', scale: [0, 2, 3, 5, 7, 8, 10], harmony: [0, 2, 3, 5, 7, 8, 10], bpm: [72, 108], progressions: [[0, 5, 2, 6], [0, 6, 5, 6], [0, 3, 6, 2], [0, 3, 4, 0]] },
    dorian: { label: '多利安', scale: [0, 2, 3, 5, 7, 9, 10], harmony: [0, 2, 3, 5, 7, 9, 10], bpm: [84, 112], progressions: [[0, 3, 0, 3], [0, 6, 3, 0], [0, 3, 6, 3], [0, 1, 3, 0]] },
    pentatonic: { label: '五聲', scale: [0, 2, 4, 7, 9], harmony: [0, 2, 4, 5, 7, 9, 11], bpm: [70, 100], progressions: [[0, 4, 5, 3], [0, 5, 3, 4], [5, 3, 0, 4], [0, 3, 0, 4]] },
    blues: { label: '藍調', scale: [0, 3, 5, 6, 7, 10], harmony: [0, 2, 3, 5, 7, 8, 10], bpm: [80, 116], progressions: [[0, 3, 0, 4], [0, 3, 4, 3], [0, 5, 3, 4]] }
};
export const TIMBRES = { piano: { label: '鋼琴' }, chip: { label: '電玩' }, bell: { label: '鈴音' }, pad: { label: '合成器' } };
export const DRUM_STYLES = { off: { label: '無鼓' }, light: { label: '輕' }, steady: { label: '穩' }, busy: { label: '密' } };
export const SECTIONS = { intro: { label: '前奏', bars: 4 }, verse: { label: '主歌', bars: 8 }, chorus: { label: '副歌', bars: 8 }, outro: { label: '尾奏', bars: 4 } };
export const LENGTHS = {
    short: { label: '短', form: ['intro', 'verse', 'chorus', 'outro'] },
    normal: { label: '標準', form: ['intro', 'verse', 'chorus', 'verse', 'chorus', 'outro'] }
};

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const mod = (a, n) => ((a % n) + n) % n;
const num = v => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v))) ? null : Number(v);

export function normalizeSeed(s) {
    if (typeof s === 'string') return hashString(s);
    const n = Math.floor(Number(s));
    return Number.isFinite(n) ? n >>> 0 : 0;
}

// 每個部分用自己的亂數流，改一個部分不會連帶改到別的部分
const stream = (seed, label) => seededRng(hashString(`${seed}|${label}`));

// 輸入可以只給部分欄位（沒給的由種子決定）；輸出是完整、固定的參數，存檔存這個
export function resolveParams(input = {}) {
    const seed = normalizeSeed(input.seed);
    const r = stream(seed, 'params');
    const pick = ids => ids[Math.floor(r() * ids.length)];
    // 先固定抽完所有欄位、再用輸入覆蓋：使用者指定一個欄位，其他「自動」的欄位不會跟著變
    const auto = { mode: pick(Object.keys(MODES)), key: Math.floor(r() * 12), bpm: r(), timbre: pick(Object.keys(TIMBRES)), drums: pick(Object.keys(DRUM_STYLES)), prog: r() };
    const mode = MODES[input.mode] ? input.mode : auto.mode;
    const m = MODES[mode];
    const key = Number.isInteger(input.key) && input.key >= 0 && input.key < 12 ? input.key : auto.key;
    const bpmIn = num(input.bpm);
    const bpm = bpmIn === null ? Math.round(m.bpm[0] + auto.bpm * (m.bpm[1] - m.bpm[0])) : clamp(Math.round(bpmIn), 50, 180);
    const prog = Number.isInteger(input.prog) && input.prog >= 0 && input.prog < m.progressions.length ? input.prog : Math.floor(auto.prog * m.progressions.length);
    return {
        seed, mode, key, bpm, prog,
        timbre: TIMBRES[input.timbre] ? input.timbre : auto.timbre,
        drums: DRUM_STYLES[input.drums] ? input.drums : auto.drums,
        length: LENGTHS[input.length] ? input.length : 'normal'
    };
}

const barsOf = p => LENGTHS[p.length].form.reduce((n, id) => n + SECTIONS[id].bars, 0);
export const songBars = params => barsOf(resolveParams(params));
// 不用真的作曲就能知道長度（專輯曲目表顯示時間用）
export const songSeconds = params => { const p = resolveParams(params); return barsOf(p) * BEATS_PER_BAR * 60 / p.bpm; };
export const defaultTitle = params => { const p = resolveParams(params); return `${KEY_NAMES[p.key]}${MODES[p.mode].label} #${p.seed % 10000}`; };
// 自動封面：色相由種子（或專輯代號等字串）決定，兩個色相疊成斜向漸層
export function coverGradient(seed) {
    const r = stream(normalizeSeed(seed), 'cover');
    const h = Math.floor(r() * 360), h2 = (h + 40 + Math.floor(r() * 80)) % 360;
    return `linear-gradient(135deg,hsl(${h},70%,58%),hsl(${h2},65%,45%))`;
}
export const describeParams = params => { const p = resolveParams(params); return `${KEY_NAMES[p.key]} ${MODES[p.mode].label} · ${p.bpm} BPM · ${TIMBRES[p.timbre].label}`; };

// ───────── 和弦 ─────────
// 和弦的根音放在 F3～E4（midi 53～64）、三和弦疊在上面
function chordAt(modeDef, key, degree) {
    const h = modeDef.harmony;
    const at = k => { const i = degree + k; return h[i % 7] + (i >= 7 ? 12 : 0); };
    const rel = [at(0), at(2), at(4)];
    const root = 53 + mod(key + rel[0] - 53, 12);
    const notes = rel.map(x => root + x - rel[0]);
    return { degree, root, notes, pcs: notes.map(n => n % 12) };
}
export function chordName(chord) {
    const third = chord.notes[1] - chord.notes[0], fifth = chord.notes[2] - chord.notes[0];
    return KEY_NAMES[chord.root % 12] + (fifth === 6 ? 'dim' : third === 3 ? 'm' : '');
}

// ───────── 旋律 ─────────
const VERSE_RHYTHMS = [
    [[0, 1], [1, 1], [2, 1], [3, 1]], [[0, 1.5], [1.5, 0.5], [2, 2]], [[0, 0.5], [0.5, 0.5], [1, 1], [2, 1], [3, 1]],
    [[0, 2], [2, 1], [3, 1]], [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1], [3, 1]], [[0.5, 1], [1.5, 1], [2.5, 1.5]]
];
const CHORUS_RHYTHMS = [
    [[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 1], [3, 1]], [[0, 1], [1, 0.5], [1.5, 0.5], [2, 0.5], [2.5, 0.5], [3, 1]],
    [[0, 0.75], [0.75, 0.75], [1.5, 0.5], [2, 1], [3, 0.5], [3.5, 0.5]], [[0, 0.5], [0.5, 0.5], [1, 1], [2, 0.5], [2.5, 0.5], [3, 1]],
    [[0, 1.5], [1.5, 0.5], [2, 0.5], [2.5, 0.5], [3, 1]]
];
const ENDING_RHYTHMS = [[[0, 1], [1, 1], [2, 2]], [[0, 1.5], [1.5, 0.5], [2, 2]], [[0, 2], [2, 2]]];
export const RHYTHM_POOLS = { verse: VERSE_RHYTHMS, chorus: CHORUS_RHYTHMS, ending: ENDING_RHYTHMS };
const REGISTERS = { verse: [62, 76], chorus: [67, 83] };
const STEP_SIZES = [[0, 0.12], [1, 0.46], [2, 0.24], [3, 0.12], [4, 0.06]];

function poolOf(modeDef, key, [lo, hi]) {
    const out = [];
    for (let p = lo; p <= hi; p++) if (modeDef.scale.includes(mod(p - key, 12))) out.push(p);
    return out;
}

// 在 idx 附近找屬於指定音高類別的音（同距離時抽籤），找不到就維持原位
function snap(pool, idx, pcs, r, bias = 4) {
    for (let d = 0; d <= bias; d++) {
        const lo = idx - d >= 0 && pcs.includes(pool[idx - d] % 12), hi = idx + d < pool.length && pcs.includes(pool[idx + d] % 12);
        if (lo && hi) return r() < 0.5 ? idx - d : idx + d;
        if (lo) return idx - d;
        if (hi) return idx + d;
    }
    return idx;
}

function randomStep(r, idx, size) {
    let x = r(), mag = 0;
    for (const [m, w] of STEP_SIZES) { mag = m; if ((x -= w) < 0) break; }
    const up = r() < clamp(0.5 + ((size - 1) / 2 - idx) * 0.06, 0.15, 0.85); // 太高就多往下、太低就多往上
    return up ? mag : -mag;
}

// 四小節的樂句。節奏是 A B A 結尾；第三小節沿用第一小節的音程走向（有動機重複的感覺）。ending: 'chord' 停在和弦音、'tonic' 停在主音
function makePhrase(r, { chords, pool, key, rhythms, ending }) {
    const pickIdx = list => Math.floor(r() * list.length);
    const a = rhythms[pickIdx(rhythms)];
    let b = rhythms[pickIdx(rhythms)];
    if (b === a) b = rhythms[(rhythms.indexOf(a) + 1) % rhythms.length];
    const closing = ENDING_RHYTHMS[pickIdx(ENDING_RHYTHMS)];
    const bars = [a, b, a, closing];
    let idx = Math.floor(pool.length / 2);
    const notes = [], motif = [];
    bars.forEach((bar, bi) => {
        bar.forEach(([t, dur], ni) => {
            const last = bi === 3 && ni === bar.length - 1;
            if (t === 0) idx = snap(pool, idx, chords[bi].pcs, r);
            else {
                const s = bi === 2 && motif[ni] !== undefined ? motif[ni] : randomStep(r, idx, pool.length);
                if (bi === 0) motif[ni] = s;
                idx = clamp(idx + s, 0, pool.length - 1);
            }
            if (last) idx = snap(pool, idx, ending === 'tonic' ? [key] : chords[bi].pcs, r, pool.length);
            const strong = Number.isInteger(t);
            notes.push({ t: bi * BEATS_PER_BAR + t, dur, pitch: pool[idx], vel: +((strong ? 0.85 : 0.7) + r() * 0.12).toFixed(3) });
        });
    });
    return notes;
}

// ───────── 伴奏、貝斯、鼓 ─────────
const COMP = {
    intro: { arp: true },
    verse: { hits: [[0, 2], [2, 2]], vel: 0.6 },
    chorus: { hits: [[0, 1.5], [1.5, 1], [2.5, 1.5]], vel: 0.7 },
    outro: { hits: [[0, 4]], vel: 0.55 }
};
const BASS = [
    [[0, 2, 0], [2, 1.5, 0], [3.5, 0.5, 7]],
    [[0, 1, 0], [1.5, 0.5, 0], [2, 1, 0], [3, 0.5, 7], [3.5, 0.5, 0]],
    [[0, 0.5, 0], [0.5, 0.5, 0], [1, 0.5, 12], [1.5, 0.5, 0], [2, 0.5, 0], [2.5, 0.5, 0], [3, 0.5, 12], [3.5, 0.5, 7]]
];
const BASS_ENERGY = { intro: 0, verse: 1, chorus: 2, outro: 0 };
const DRUM_PATTERNS = {
    light: { kick: 'x.......x.......', hat: '..x...x...x...x.' },
    steady: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
    busy: { kick: 'x..x..x.x..x..x.', snare: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx' }
};
const DRUM_PARTS = { intro: ['hat'], verse: ['kick', 'snare', 'hat'], chorus: ['kick', 'snare', 'hat'], outro: ['kick', 'hat'] };
const DRUM_VEL = { kick: 0.95, snare: 0.85, hat: 0.6 };

function drumBar(style, section, bar, barInSection, lastBarOfSection, nextSection) {
    const out = [];
    const pat = DRUM_PATTERNS[style];
    if (!pat) return out;
    const t0 = bar * BEATS_PER_BAR;
    const parts = section === 'outro' && barInSection === 3 ? [] : DRUM_PARTS[section];
    for (const part of parts) {
        if (!pat[part]) continue;
        [...pat[part]].forEach((c, step) => {
            if (c !== 'x') return;
            const v = part === 'hat' && style === 'busy' ? (step % 4 === 0 ? 0.9 : step % 2 === 0 ? 0.6 : 0.35) : DRUM_VEL[part];
            out.push({ t: t0 + step / 4, k: part, v });
        });
    }
    const full = style === 'steady' || style === 'busy';
    if (section === 'outro' && barInSection === 3) out.push({ t: t0, k: 'kick', v: 0.95 }, ...(full ? [{ t: t0, k: 'crash', v: 0.7 }] : []));
    if (full && section === 'chorus' && barInSection === 0) out.push({ t: t0, k: 'crash', v: 0.75 });
    if (full && lastBarOfSection && section === 'verse' && nextSection === 'chorus') [12, 13, 14, 15].forEach((step, i) => out.push({ t: t0 + step / 4, k: 'snare', v: 0.5 + i * 0.13 }));
    return out;
}

// ───────── 組成整首 ─────────
export function composeSong(input) {
    const params = resolveParams(input);
    const modeDef = MODES[params.mode];
    const prog = modeDef.progressions[params.prog];
    const form = LENGTHS[params.length].form;
    const chordOf = d => chordAt(modeDef, params.key, d);
    const progChords = prog.map(chordOf);
    const tonic = chordOf(0);

    // 主歌與副歌的旋律各做一次，第二次出現時原樣重複（歌才有「記得住」的段落）
    const melodies = {};
    for (const kind of ['verse', 'chorus']) {
        const spec = { chords: progChords, pool: poolOf(modeDef, params.key, REGISTERS[kind]), key: params.key, rhythms: RHYTHM_POOLS[kind] };
        melodies[kind] = [
            makePhrase(stream(params.seed, `melody|${kind}`), { ...spec, ending: 'chord' }),
            makePhrase(stream(params.seed, `melody|${kind}`), { ...spec, ending: 'tonic' }) // 同一串亂數：只有結尾音不同（回答句）
        ];
    }
    const outroChords = [progChords[1], progChords[2], progChords[3], tonic];
    melodies.outro = [makePhrase(stream(params.seed, 'melody|outro'), { chords: outroChords, pool: poolOf(modeDef, params.key, REGISTERS.chorus), key: params.key, rhythms: CHORUS_RHYTHMS, ending: 'tonic' })];

    const song = { params, sections: [], chords: [], melody: [], harmony: [], bass: [], drums: [], bars: 0 };
    const r = stream(params.seed, 'comp');
    let bar = 0;
    form.forEach((id, si) => {
        const sec = SECTIONS[id];
        song.sections.push({ id, label: sec.label, startBar: bar, bars: sec.bars });
        const energy = BASS_ENERGY[id];
        for (let i = 0; i < sec.bars; i++, bar++) {
            const chord = id === 'outro' ? outroChords[i] : progChords[i % 4];
            const t0 = bar * BEATS_PER_BAR;
            song.chords.push({ bar, section: id, name: chordName(chord), root: chord.root, notes: chord.notes });
            const comp = COMP[id];
            if (comp.arp) {
                const [n0, n1, n2] = chord.notes;
                [n0, n1, n2, n0 + 12, n2, n1, n2, n1].forEach((n, step) => song.harmony.push({ t: t0 + step / 2, dur: 1, notes: [n], vel: 0.5 }));
            } else comp.hits.forEach(([t, dur]) => song.harmony.push({ t: t0 + t, dur: dur - 0.05, notes: chord.notes, vel: comp.vel }));
            const bassRoot = 36 + mod(chord.root - 36, 12);
            BASS[energy].forEach(([t, dur, semis]) => song.bass.push({ t: t0 + t, dur: dur * 0.95, pitch: bassRoot + semis, vel: +(0.75 + r() * 0.1).toFixed(3) }));
            song.drums.push(...drumBar(params.drums, id, bar, i, i === sec.bars - 1, form[si + 1]));
        }
        const phrases = melodies[id];
        if (phrases) {
            const base = song.sections[si].startBar * BEATS_PER_BAR;
            for (let p = 0; p * 4 < sec.bars; p++) for (const n of phrases[p % phrases.length]) song.melody.push({ ...n, t: base + p * 4 * BEATS_PER_BAR + n.t });
        }
    });
    song.bars = bar;
    song.seconds = bar * BEATS_PER_BAR * 60 / params.bpm;
    song.drums.sort((a, b) => a.t - b.t);
    return song;
}
