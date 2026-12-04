import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { composeSong, MODES, TIMBRES, DRUM_STYLES, BEATS_PER_BAR } from '../../js/core/music-compose.js';
import { renderSong, renderWav, encodeWav, mixSong, missingVoices, SAMPLE_RATE } from '../../js/core/music-render.js';

const SR = 8000; // 測試用低取樣率（快）；行為與正式的 22050 相同
const rms = (a, from = 0, to = a.length) => { let s = 0; for (let i = from; i < to; i++) s += a[i] * a[i]; return Math.sqrt(s / Math.max(1, to - from)); };
const sameBuffer = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a.buffer), Buffer.from(b.buffer)) === 0;

test('渲染器是純 JS：不用 Web Audio、Math.random 或任何瀏覽器 API（iPhone 靜音鍵會擋 Web Audio，播放走 <audio>）', () => {
    const src = readFileSync(new URL('../../js/core/music-render.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(src, /Math\.random/);
    assert.doesNotMatch(src, /\b(window|document|AudioContext|OfflineAudioContext|createOscillator|localStorage|Blob)\b/);
});

test('每種音色都有對應的樂器', () => {
    assert.deepEqual(missingVoices(), []);
});

test('encodeWav：標準 44 位元組標頭（RIFF/WAVE、PCM、單聲道、16 位元），資料大小正確，超出範圍的取樣被夾住', () => {
    const wav = encodeWav(Float32Array.from([0, 0.5, -0.5, 1, -1, 2, -3]), 12345);
    const v = new DataView(wav.buffer);
    const text = (o, n) => String.fromCharCode(...wav.slice(o, o + n));
    assert.equal(text(0, 4), 'RIFF'); assert.equal(text(8, 4), 'WAVE'); assert.equal(text(12, 4), 'fmt '); assert.equal(text(36, 4), 'data');
    assert.equal(wav.length, 44 + 7 * 2);
    assert.equal(v.getUint32(4, true), wav.length - 8);
    assert.equal(v.getUint32(16, true), 16);
    assert.equal(v.getUint16(20, true), 1, 'PCM');
    assert.equal(v.getUint16(22, true), 1, '單聲道');
    assert.equal(v.getUint32(24, true), 12345);
    assert.equal(v.getUint32(28, true), 12345 * 2);
    assert.equal(v.getUint16(32, true), 2);
    assert.equal(v.getUint16(34, true), 16);
    assert.equal(v.getUint32(40, true), 14);
    const s = i => v.getInt16(44 + i * 2, true);
    assert.deepEqual([s(0), s(1), s(2), s(3), s(4), s(5), s(6)], [0, 16383, -16384, 32767, -32768, 32767, -32768]);
});

test('renderSong：長度＝曲長＋尾巴、沒有 NaN、峰值正規化到 0.9、頭尾沒有爆音', () => {
    const song = composeSong({ seed: 12345, length: 'short' });
    const buf = renderSong(song, { sampleRate: SR });
    assert.ok(buf instanceof Float32Array);
    assert.equal(buf.length, Math.ceil((song.seconds + 2) * SR));
    let peak = 0;
    for (const x of buf) { assert.ok(Number.isFinite(x)); peak = Math.max(peak, Math.abs(x)); }
    assert.ok(Math.abs(peak - 0.9) < 1e-3, `peak ${peak}`);
    assert.ok(Math.abs(buf[0]) < 1e-3 && Math.abs(buf.at(-1)) < 1e-3);
    assert.ok(rms(buf, buf.length - SR * 0.3) < rms(buf) * 0.2, '結尾要自然消失');
});

test('同一首曲子渲染兩次逐位元相同；不同種子、不同參數聽起來不同', () => {
    const base = composeSong({ seed: 5, length: 'short' });
    const a = renderSong(base, { sampleRate: SR });
    assert.ok(sameBuffer(a, renderSong(composeSong({ seed: 5, length: 'short' }), { sampleRate: SR })));
    assert.ok(!sameBuffer(a, renderSong(composeSong({ seed: 6, length: 'short' }), { sampleRate: SR })));
    const timbre = base.params.timbre === 'bell' ? 'chip' : 'bell';
    assert.ok(!sameBuffer(a, renderSong(composeSong({ seed: 5, length: 'short', timbre }), { sampleRate: SR })));
});

test('每個段落都有聲音（含前奏與尾奏），每種音色都不是靜音', () => {
    for (const timbre of Object.keys(TIMBRES)) {
        const song = composeSong({ seed: 31, timbre, drums: 'steady' });
        const buf = renderSong(song, { sampleRate: SR });
        const spb = 60 / song.params.bpm;
        for (const sec of song.sections) {
            const from = Math.round(sec.startBar * BEATS_PER_BAR * spb * SR), to = Math.round((sec.startBar + sec.bars) * BEATS_PER_BAR * spb * SR);
            assert.ok(rms(buf, from, to) > 0.02, `${timbre} ${sec.id}@${sec.startBar} 太小聲`);
        }
    }
});

test('各聲部都真的發出聲音：旋律、伴奏、貝斯、鼓；鼓開了比關掉更響', () => {
    const song = composeSong({ seed: 77, drums: 'busy', length: 'short' });
    for (const k of ['melody', 'harmony', 'bass', 'drums']) {
        const solo = { ...song, melody: [], harmony: [], bass: [], drums: [] }; solo[k] = song[k];
        assert.ok(rms(mixSong(solo, SR)) > 0.01, `${k} 沒聲音`);
    }
    const none = { ...song, melody: [], harmony: [], bass: [], drums: [] };
    assert.equal(rms(mixSong(none, SR)), 0, '全部拿掉就是靜音');
    assert.ok(rms(mixSong(song, SR)) > rms(mixSong({ ...song, drums: [] }, SR)));
});

test('每種音階與音色的組合（鼓組輪流換）都能渲染，沒有 NaN、不是靜音', () => {
    const drumIds = Object.keys(DRUM_STYLES);
    let n = 0;
    for (const mode of Object.keys(MODES)) for (const timbre of Object.keys(TIMBRES)) {
        const drums = drumIds[n++ % drumIds.length];
        const buf = renderSong(composeSong({ seed: 8, mode, timbre, drums, length: 'short' }), { sampleRate: 4000 });
        let bad = 0;
        for (const x of buf) if (!Number.isFinite(x)) bad++;
        assert.equal(bad, 0, `${mode}/${timbre}/${drums}`);
        assert.ok(rms(buf) > 0.02);
    }
});

test('renderWav：標頭記錄取樣率，資料長度對得上；預設取樣率 22050', () => {
    const song = composeSong({ seed: 3, length: 'short' });
    const wav = renderWav(song, { sampleRate: SR });
    const v = new DataView(wav.buffer);
    assert.equal(v.getUint32(24, true), SR);
    assert.equal(v.getUint32(40, true), Math.ceil((song.seconds + 2) * SR) * 2);
    assert.equal(SAMPLE_RATE, 22050);
    assert.equal(new DataView(renderWav(composeSong({ seed: 3, length: 'short', bpm: 180 })).buffer).getUint32(24, true), 22050);
});
