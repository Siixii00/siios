// 音樂 App 的「作曲室」：用種子＋參數作曲、看鋼琴卷軸、播放、下載 WAV。
// 聲音一律先渲染成 WAV（js/core/music-render.js）再交給 <audio> 播放——iPhone 的靜音鍵會擋掉 Web Audio，<audio> 不會。
import { createToast } from '../../components.js';
import { SettingsDB } from '../../db.js';
import { askForm, askConfirm } from '../../core/dialogs.js';
import {
    composeSong, resolveParams, describeParams, defaultTitle, coverGradient, songSeconds, normalizeSeed,
    MODES, TIMBRES, DRUM_STYLES, LENGTHS, KEY_NAMES
} from '../../core/music-compose.js';
import { renderWav, encodeWav } from '../../core/music-render.js';
import { SONGS_KEY, normalizeSongs, addSong, renameSong, removeSong } from '../../core/music-library.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const formatDuration = sec => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const randomSeed = () => globalThis.crypto?.getRandomValues ? crypto.getRandomValues(new Uint32Array(1))[0] : Date.now() >>> 0;
const nextTick = () => new Promise(r => setTimeout(r, 30)); // 渲染會占住主執行緒一陣子，先讓畫面更新「合成中…」

// ───────── 渲染與快取（要播放或下載時才合成；不存 WAV 位元組）─────────
const MAX_CACHED = 8;
const rendered = new Map(); // 參數 JSON → Promise<blob 網址>

export function urlForParams(params) {
    const p = resolveParams(params), key = JSON.stringify(p);
    if (!rendered.has(key)) {
        rendered.set(key, nextTick().then(() => URL.createObjectURL(new Blob([renderWav(composeSong(p))], { type: 'audio/wav' }))).catch(e => { rendered.delete(key); throw e; }));
        if (rendered.size > MAX_CACHED) { const [oldKey, old] = rendered.entries().next().value; rendered.delete(oldKey); old.then(u => URL.revokeObjectURL(u), () => {}); }
    }
    return rendered.get(key);
}
export const urlForTrack = track => urlForParams(track.song.params);
export function releaseUrls() { for (const p of rendered.values()) p.then(u => URL.revokeObjectURL(u), () => {}); rendered.clear(); }

// iPhone：<audio> 要在「使用者點擊的當下」開始播放過一次，之後程式才能自己換歌、連續播放。
// 合成要花一點時間，所以點下去先讓它播一段靜音（loop 起來，免得播完觸發「下一首」），合成好再換成真正的曲子。
let silentUrl = null;
export function unlockAudio(audio) {
    silentUrl ||= URL.createObjectURL(new Blob([encodeWav(new Float32Array(2205), 22050)], { type: 'audio/wav' }));
    audio.loop = true;
    audio.src = silentUrl;
    audio.play().catch(() => {});
}

const safeFile = name => String(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 60) || '未命名';
export async function downloadSong(name, params) {
    const a = document.createElement('a');
    a.href = await urlForParams(params);
    a.download = `${safeFile(name)}.wav`;
    document.body.appendChild(a);
    a.click();
    a.remove();
}

// 交給主播放器的曲目（url 先留空，播放前才合成）
export const trackOf = (name, params) => ({
    title: name, artist: '作曲室', duration: formatDuration(songSeconds(params)), mood: 'composed',
    cover: coverGradient(params.seed), url: null, song: { params: resolveParams(params) }
});

// ───────── 鋼琴卷軸 ─────────
function drawRoll(canvas, song) {
    const ctx = canvas.getContext('2d');
    const width = canvas.width = 600, height = canvas.height = 120;
    ctx.fillStyle = '#060a10';
    ctx.fillRect(0, 0, width, height);
    const px = width / (song.bars * 4);
    ctx.font = '10px sans-serif';
    song.sections.forEach((sec, i) => {
        ctx.fillStyle = i % 2 ? 'rgba(122,141,255,0.08)' : 'rgba(84,224,198,0.06)';
        ctx.fillRect(sec.startBar * 4 * px, 0, sec.bars * 4 * px, height);
        ctx.fillStyle = '#5b6b85';
        ctx.fillText(sec.label, sec.startBar * 4 * px + 3, 11);
    });
    const pitches = song.melody.map(n => n.pitch);
    if (!pitches.length) return;
    const lo = Math.min(...pitches), unit = (height - 18) / (Math.max(...pitches) - lo + 1);
    ctx.fillStyle = '#6366f1';
    for (const n of song.melody) ctx.fillRect(n.t * px, height - (n.pitch - lo + 1) * unit, Math.max(1, n.dur * px - 1), Math.max(2, unit));
}

const options = (map, first) => (first ? `<option value="">${first}</option>` : '') + Object.entries(map).map(([id, v]) => `<option value="${id}">${esc(v.label)}</option>`).join('');

export function mountStudio(root, host) {
    let seed = randomSeed();
    const choices = { mode: '', key: '', bpm: '', timbre: '', drums: '', length: 'normal' };
    let current = null;

    root.innerHTML = `
        <div class="card ai-lab-card studio-card">
            <div class="ai-lab-header">
                <h2>作曲室</h2>
                <span class="ai-badge">種子作曲</span>
            </div>
            <p class="hint">同一個種子加同樣的設定，一定是同一首曲子。設定留「自動」就由種子決定。</p>
            <div class="studio-grid">
                <div class="ai-tool-controls">
                    <label>種子 <input type="number" id="st-seed" min="0" step="1"></label>
                    <label>音階 <select id="st-mode">${options(MODES, '自動')}</select></label>
                    <label>調 <select id="st-key"><option value="">自動</option>${KEY_NAMES.map((k, i) => `<option value="${i}">${k}</option>`).join('')}</select></label>
                </div>
                <div class="ai-tool-controls">
                    <label>速度 <input type="number" id="st-bpm" min="50" max="180" step="1" placeholder="自動"></label>
                    <label>音色 <select id="st-timbre">${options(TIMBRES, '自動')}</select></label>
                    <label>鼓組 <select id="st-drums">${options(DRUM_STYLES, '自動')}</select></label>
                </div>
            </div>
            <div class="ai-tool-controls"><label>長度 <select id="st-length">${options(LENGTHS)}</select></label></div>
            <div class="studio-summary" id="st-summary"></div>
            <div class="ai-piano-roll">
                <div class="piano-roll-header"><span>鋼琴卷軸（旋律）</span></div>
                <canvas id="piano-roll-canvas"></canvas>
            </div>
            <label class="studio-name">曲名 <input type="text" id="st-name" maxlength="30"></label>
            <div class="studio-actions">
                <button class="ai-btn" id="st-roll-btn" type="button"><i class="fas fa-dice"></i> 換一首</button>
                <button class="ai-btn" id="st-play-btn" type="button"><i class="fas fa-play"></i> 播放</button>
                <button class="ai-btn" id="st-save-btn" type="button"><i class="fas fa-floppy-disk"></i> 存起來</button>
                <button class="ai-btn" id="st-dl-btn" type="button"><i class="fas fa-download"></i> 下載 WAV</button>
            </div>
        </div>
        <div class="card songs-card">
            <div class="queue-head"><h2>我的曲子</h2><span id="song-count"></span></div>
            <ul class="song-list" id="song-list"></ul>
        </div>`;
    const $ = sel => root.querySelector(sel);

    const currentName = () => $('#st-name').value.trim() || defaultTitle(current.params);

    function regenerate() {
        current = composeSong({ seed, ...choices, key: choices.key === '' ? '' : Number(choices.key) });
        $('#st-summary').innerHTML = `${esc(describeParams(current.params))} · ${formatDuration(current.seconds)}<br>和弦：${esc(current.chords.slice(0, 4).map(c => c.name).join(' – '))}`;
        $('#st-name').placeholder = defaultTitle(current.params);
        drawRoll($('#piano-roll-canvas'), current);
    }

    // ───── 存起來的曲子（存名稱＋種子＋參數，不存聲音）─────
    let songs = [];
    const ready = SettingsDB.get(SONGS_KEY).then(list => { songs = normalizeSongs(list); renderSongs(); }).catch(() => renderSongs());
    const persist = () => SettingsDB.set(SONGS_KEY, songs);

    function renderSongs() {
        $('#song-count').textContent = `${songs.length} 首`;
        $('#song-list').innerHTML = songs.length ? songs.map(s => `
            <li class="song-row" data-id="${esc(s.id)}">
                <span class="song-cover" style="background:${coverGradient(s.params.seed)}"></span>
                <div class="song-info"><div class="title">${esc(s.name)}</div><div class="meta">${esc(describeParams(s.params))} · ${formatDuration(songSeconds(s.params))}</div></div>
                <button class="ai-btn-small" data-act="play" type="button" title="播放"><i class="fas fa-play"></i></button>
                <button class="ai-btn-small" data-act="rename" type="button" title="改名"><i class="fas fa-pen"></i></button>
                <button class="ai-btn-small" data-act="dl" type="button" title="下載 WAV"><i class="fas fa-download"></i></button>
                <button class="ai-btn-small" data-act="del" type="button" title="刪除"><i class="fas fa-trash"></i></button>
            </li>`).join('') : '<li class="hint">還沒有存過曲子。作一首喜歡的，按「存起來」。</li>';
    }

    $('#st-save-btn').onclick = async () => {
        await ready;
        const r = addSong(songs, { name: $('#st-name').value, params: current.params });
        if (!r.added) { createToast(`這首已經存過了：《${r.song.name}》`); return; }
        songs = r.songs;
        try { await persist(); createToast('已存起來'); } catch (err) { createToast(`存檔失敗：${err.message}`, 'error'); }
        renderSongs();
    };

    $('#song-list').onclick = async e => {
        const btn = e.target.closest('[data-act]');
        const song = songs.find(s => s.id === btn?.closest('.song-row')?.dataset.id);
        if (!btn || !song) return;
        const act = btn.dataset.act;
        if (act === 'play') host.playTracks([trackOf(song.name, song.params)], 0); // 要在點擊事件裡直接呼叫
        else if (act === 'dl') {
            btn.disabled = true;
            try { await downloadSong(song.name, song.params); } catch (err) { createToast(`合成失敗：${err.message}`, 'error'); }
            btn.disabled = false;
        } else if (act === 'rename') {
            const res = await askForm({ title: '曲子改名', fields: [{ key: 'name', label: '曲名', value: song.name, required: true }] });
            if (!res) return;
            songs = renameSong(songs, song.id, res.name);
            await persist(); renderSongs();
        } else if (act === 'del') {
            if (!await askConfirm(`刪除《${song.name}》？
只會刪掉這首曲子的設定，之後想找回來要有同樣的種子與參數。`, { title: '刪除曲子', confirmLabel: '刪除' })) return;
            songs = removeSong(songs, song.id);
            await persist(); renderSongs();
        }
    };

    for (const [id, field] of [['st-mode', 'mode'], ['st-key', 'key'], ['st-bpm', 'bpm'], ['st-timbre', 'timbre'], ['st-drums', 'drums'], ['st-length', 'length']]) {
        $(`#${id}`).onchange = e => { choices[field] = e.target.value; regenerate(); };
    }
    $('#st-seed').onchange = e => { seed = normalizeSeed(e.target.value); e.target.value = seed; regenerate(); };
    $('#st-roll-btn').onclick = () => { seed = randomSeed(); $('#st-seed').value = seed; regenerate(); };
    $('#st-play-btn').onclick = () => host.playTracks([trackOf(currentName(), current.params)], 0);
    $('#st-dl-btn').onclick = async e => {
        const btn = e.currentTarget, label = btn.innerHTML;
        btn.disabled = true; btn.textContent = '合成中…';
        try { await downloadSong(currentName(), current.params); } catch (err) { createToast(`合成失敗：${err.message}`, 'error'); }
        btn.disabled = false; btn.innerHTML = label;
    };

    $('#st-seed').value = seed;
    $('#st-length').value = choices.length;
    regenerate();
    return { destroy: releaseUrls };
}
