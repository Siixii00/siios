import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    composeSong, resolveParams, normalizeSeed, songBars, songSeconds, defaultTitle, describeParams, chordName, coverGradient,
    MODES, TIMBRES, DRUM_STYLES, SECTIONS, LENGTHS, RHYTHM_POOLS, KEY_NAMES, BEATS_PER_BAR
} from '../../js/core/music-compose.js';
import { hashString } from '../../js/core/seeded.js';

const SEEDS = [1, 2, 42, 777, 12345, 99999, 4294967295];
const mod = (a, n) => ((a % n) + n) % n;

test('引擎是純函式：不用 Math.random、不碰瀏覽器 API', () => {
    const src = readFileSync(new URL('../../js/core/music-compose.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, ''); // 去掉註解再檢查
    assert.doesNotMatch(src, /Math\.random/);
    assert.doesNotMatch(src, /\b(window|document|AudioContext|localStorage|indexedDB|Date\.now)\b/);
});

test('同樣的種子與參數一定產生同樣的曲子；不同種子不一樣；字串種子也可重現', () => {
    assert.deepEqual(composeSong({ seed: 42, mode: 'minor' }), composeSong({ seed: 42, mode: 'minor' }));
    assert.notDeepEqual(composeSong({ seed: 42 }).melody, composeSong({ seed: 43 }).melody);
    assert.deepEqual(composeSong({ seed: '咖啡店的下雨天' }), composeSong({ seed: '咖啡店的下雨天' }));
    assert.equal(normalizeSeed('abc'), hashString('abc'));
    assert.equal(normalizeSeed(-1), 4294967295);
    assert.equal(normalizeSeed(NaN), 0);
});

test('指紋：固定參數的曲子不會被不小心改掉（改演算法會讓已存的曲子變調，確定要改再更新這個數字）', () => {
    const s = composeSong({ seed: 12345 });
    const fp = hashString(JSON.stringify([s.params, s.sections, s.chords, s.melody, s.harmony, s.bass, s.drums]));
    assert.equal(fp, GOLDEN_FINGERPRINT);
});
const GOLDEN_FINGERPRINT = 3958842075;

test('resolveParams：沒給的欄位由種子決定、壞值回到種子決定的值、結果完整且固定', () => {
    for (const seed of SEEDS) {
        const p = resolveParams({ seed });
        assert.ok(MODES[p.mode] && TIMBRES[p.timbre] && DRUM_STYLES[p.drums] && LENGTHS[p.length]);
        assert.ok(Number.isInteger(p.key) && p.key >= 0 && p.key < 12);
        assert.ok(p.bpm >= MODES[p.mode].bpm[0] && p.bpm <= MODES[p.mode].bpm[1], `bpm ${p.bpm}`);
        assert.ok(p.prog >= 0 && p.prog < MODES[p.mode].progressions.length);
        assert.deepEqual(resolveParams(p), p, '已完整的參數再解析一次不會變');
    }
    const bad = resolveParams({ seed: 5, mode: 'nope', key: 99, bpm: 'abc', timbre: 'x', drums: 7, length: '', prog: 99 });
    assert.deepEqual(bad, resolveParams({ seed: 5 }));
});

test('resolveParams：指定一個欄位，其他自動欄位不會跟著變；速度限制在 50～180', () => {
    const base = resolveParams({ seed: 321 });
    const other = base.mode === 'minor' ? 'major' : 'minor';
    const changed = resolveParams({ seed: 321, mode: other });
    assert.equal(changed.mode, other);
    assert.equal(changed.key, base.key);
    assert.equal(changed.timbre, base.timbre);
    assert.equal(changed.drums, base.drums);
    assert.equal(resolveParams({ seed: 1, bpm: 10 }).bpm, 50);
    assert.equal(resolveParams({ seed: 1, bpm: 999 }).bpm, 180);
    assert.equal(resolveParams({ seed: 1, bpm: '90.4' }).bpm, 90);
    assert.equal(resolveParams({ seed: 1, key: 3 }).key, 3);
    assert.equal(resolveParams({ seed: 1, key: 0 }).key, 0);
});

test('段落：前奏→主歌→副歌→…→尾奏，小節連續、總長與 seconds 一致', () => {
    for (const length of Object.keys(LENGTHS)) {
        const s = composeSong({ seed: 9, length });
        assert.deepEqual(s.sections.map(x => x.id), LENGTHS[length].form);
        assert.equal(s.sections[0].id, 'intro');
        assert.equal(s.sections.at(-1).id, 'outro');
        let bar = 0;
        for (const sec of s.sections) { assert.equal(sec.startBar, bar); assert.equal(sec.bars, SECTIONS[sec.id].bars); bar += sec.bars; }
        assert.equal(s.bars, bar);
        assert.equal(s.chords.length, bar);
        assert.equal(songBars({ seed: 9, length }), bar);
        assert.ok(Math.abs(s.seconds - songSeconds({ seed: 9, length })) < 1e-9);
        assert.ok(Math.abs(s.seconds - bar * BEATS_PER_BAR * 60 / s.params.bpm) < 1e-9);
    }
    assert.ok(songSeconds({ seed: 9, length: 'short' }) < songSeconds({ seed: 9, length: 'normal' }));
});

test('旋律：所有音都在所選的音階裡、在音域內、完整落在曲子之內', () => {
    for (const mode of Object.keys(MODES)) for (const seed of SEEDS) for (const key of [0, 5, 11]) {
        const s = composeSong({ seed, mode, key });
        assert.ok(s.melody.length > 60, `${mode} 旋律太少`);
        for (const n of s.melody) {
            assert.ok(MODES[mode].scale.includes(mod(n.pitch - key, 12)), `${mode} key${key} seed${seed}: ${n.pitch} 不在音階`);
            assert.ok(n.pitch >= 62 && n.pitch <= 83, `音域 ${n.pitch}`);
            assert.ok(n.t >= 0 && n.dur > 0 && n.t + n.dur <= s.bars * BEATS_PER_BAR + 1e-9);
            assert.ok(n.vel > 0 && n.vel <= 1);
        }
    }
});

test('每一段旋律的結尾：主歌／副歌的第二句、尾奏都停在主音；尾奏最後一個音延長到曲子結束', () => {
    for (const seed of SEEDS) {
        const s = composeSong({ seed });
        const key = s.params.key;
        const inRange = (a, b) => s.melody.filter(n => n.t >= a * 4 && n.t < b * 4);
        for (const sec of s.sections.filter(x => x.id === 'verse' || x.id === 'chorus')) {
            assert.equal(inRange(sec.startBar, sec.startBar + 4).length > 0, true);
            const secondHalf = inRange(sec.startBar + 4, sec.startBar + 8);
            assert.equal(secondHalf.at(-1).pitch % 12, key, `${sec.id} 第二句沒停在主音`);
        }
        const last = s.melody.at(-1);
        assert.equal(last.pitch % 12, key);
        assert.equal(last.t + last.dur, s.bars * BEATS_PER_BAR);
    }
});

test('第二次出現的主歌、副歌旋律與第一次完全相同（只有時間往後平移）', () => {
    const s = composeSong({ seed: 2024, length: 'normal' });
    const take = sec => s.melody.filter(n => n.t >= sec.startBar * 4 && n.t < (sec.startBar + sec.bars) * 4).map(n => ({ ...n, t: n.t - sec.startBar * 4 }));
    for (const id of ['verse', 'chorus']) {
        const [a, b] = s.sections.filter(x => x.id === id);
        assert.deepEqual(take(b), take(a));
    }
    const verse = s.sections.find(x => x.id === 'verse'), chorus = s.sections.find(x => x.id === 'chorus');
    assert.ok(Math.max(...take(chorus).map(n => n.pitch)) >= Math.max(...take(verse).map(n => n.pitch)), '副歌的音域不比主歌低');
});

test('和弦進行：每一小節的和弦符合所選的進行、和弦音都在調內；尾奏最後一個和弦是主和弦', () => {
    for (const mode of Object.keys(MODES)) {
        const def = MODES[mode];
        def.progressions.forEach((prog, pi) => {
            const key = 7;
            const s = composeSong({ seed: 3, mode, key, prog: pi });
            const intro = s.chords.slice(0, 4);
            intro.forEach((c, i) => assert.equal(c.root % 12, mod(key + def.harmony[prog[i]], 12), `${mode} prog${pi} 第 ${i} 和弦`));
            for (const c of s.chords) {
                assert.equal(c.notes.length, 3);
                assert.ok(c.root >= 53 && c.root <= 64);
                for (const n of c.notes) assert.ok(def.harmony.includes(mod(n - key, 12)), `${mode}: 和弦音 ${n} 不在調內`);
            }
            const lastChord = s.chords.at(-1);
            assert.equal(lastChord.root % 12, key);
        });
    }
});

test('chordName：大三和弦、小三和弦、減和弦', () => {
    assert.equal(chordName({ root: 57, notes: [57, 60, 64] }), 'Am');
    assert.equal(chordName({ root: 53, notes: [53, 57, 60] }), 'F');
    assert.equal(chordName({ root: 59, notes: [59, 62, 65] }), 'Bdim');
    assert.equal(composeSong({ seed: 1, mode: 'major', key: 0, prog: 0 }).chords.slice(0, 4).map(c => c.name).join(' '), 'C G Am F');
});

test('節奏表：每個小節都排得進 4 拍、音符不重疊', () => {
    for (const [name, pool] of Object.entries(RHYTHM_POOLS)) for (const bar of pool) {
        let end = 0;
        for (const [t, dur] of bar) { assert.ok(t >= end - 1e-9, `${name} 重疊`); end = t + dur; }
        assert.ok(end <= BEATS_PER_BAR, `${name} 超出小節`);
    }
    for (const bar of RHYTHM_POOLS.ending) assert.equal(bar.at(-1)[0] + bar.at(-1)[1], BEATS_PER_BAR, '結尾節奏要延長到小節末');
});

test('貝斯、伴奏：貝斯在低音域且是和弦的根音／五度／八度；伴奏的音就是該小節和弦', () => {
    const s = composeSong({ seed: 55, mode: 'major', key: 2 });
    for (const n of s.bass) {
        assert.ok(n.pitch >= 36 && n.pitch <= 59, `貝斯 ${n.pitch}`);
        const chord = s.chords[Math.floor(n.t / BEATS_PER_BAR)];
        assert.ok([0, 7, 12].includes(n.pitch - (36 + mod(chord.root - 36, 12))));
    }
    for (const h of s.harmony) {
        const chord = s.chords[Math.floor(h.t / BEATS_PER_BAR)];
        for (const n of h.notes) assert.ok(chord.notes.some(c => mod(c - n, 12) === 0), '伴奏音不在和弦內');
        assert.ok(h.t + h.dur <= s.bars * BEATS_PER_BAR + 1e-9);
    }
    assert.ok(s.bass.length > 100 && s.harmony.length > 60);
});

test('鼓：無鼓沒有任何鼓聲；有鼓時依時間排序、都在曲子內；密 > 穩 > 輕；尾奏最後一小節收在一下大鼓', () => {
    const count = drums => composeSong({ seed: 7, drums }).drums.length;
    assert.equal(count('off'), 0);
    assert.ok(count('light') > 0 && count('light') < count('steady') && count('steady') < count('busy'));
    for (const drums of ['light', 'steady', 'busy']) {
        const s = composeSong({ seed: 7, drums });
        let prev = -1;
        for (const d of s.drums) {
            assert.ok(['kick', 'snare', 'hat', 'crash'].includes(d.k));
            assert.ok(d.t >= prev && d.t < s.bars * BEATS_PER_BAR && d.v > 0 && d.v <= 1);
            prev = d.t;
        }
        const lastBarStart = (s.bars - 1) * BEATS_PER_BAR;
        assert.deepEqual(s.drums.filter(d => d.t >= lastBarStart).map(d => d.k).filter(k => k !== 'crash'), ['kick']);
    }
    const intro = composeSong({ seed: 7, drums: 'steady' }).drums.filter(d => d.t < 16);
    assert.ok(intro.length > 0 && intro.every(d => d.k === 'hat'), '前奏只有 hi-hat');
});

test('defaultTitle、describeParams：給人看的文字', () => {
    const p = { seed: 1234567, mode: 'minor', key: 9, bpm: 84, timbre: 'piano' };
    assert.equal(defaultTitle(p), 'A小調 #4567');
    assert.equal(describeParams(p), 'A 小調 · 84 BPM · 鋼琴');
    assert.equal(KEY_NAMES.length, 12);
});

test('coverGradient：同一個種子（或專輯代號）永遠同一張封面，不同的不一樣', () => {
    assert.equal(coverGradient(5), coverGradient(5));
    assert.equal(coverGradient('album-1'), coverGradient('album-1'));
    assert.notEqual(coverGradient(5), coverGradient(6));
    assert.match(coverGradient(5), /^linear-gradient\(135deg,hsl\(\d+,70%,58%\),hsl\(\d+,65%,45%\)\)$/);
});
