// 音樂 App 裡「合成、播放、下載」的共用工具（作曲室與專輯都用）。
// 聲音一律先渲染成 WAV（js/core/music-render.js）再交給 <audio> 播放——iPhone 的靜音鍵會擋掉 Web Audio，<audio> 不會。
import { composeSong, resolveParams, coverGradient, songSeconds } from '../../core/music-compose.js';
import { renderWav, encodeWav } from '../../core/music-render.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const formatDuration = sec => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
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

// 只要位元組、不進快取（整張專輯下載用，不會擠掉正在播的那首）
export const renderBytes = async params => { await nextTick(); return renderWav(composeSong(params)); };

// iPhone：<audio> 要在「使用者點擊的當下」開始播放過一次，之後程式才能自己換歌、連續播放。
// 合成要花一點時間，所以點下去先讓它播一段靜音（loop 起來，免得播完觸發「下一首」），合成好再換成真正的曲子。
let silentUrl = null;
export function unlockAudio(audio) {
    silentUrl ||= URL.createObjectURL(new Blob([encodeWav(new Float32Array(2205), 22050)], { type: 'audio/wav' }));
    audio.loop = true;
    audio.src = silentUrl;
    audio.play().catch(() => {});
}

export const safeFile = name => String(name).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 60) || '未命名';
export function saveUrl(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
}
export async function downloadSong(name, params) {
    saveUrl(await urlForParams(params), `${safeFile(name)}.wav`);
}

// 交給主播放器的曲目（url 先留空，播放前才合成）。extra 可蓋掉 artist、cover（專輯用）
export const trackOf = (name, params, extra = {}) => ({
    title: name, artist: '作曲室', duration: formatDuration(songSeconds(params)), mood: 'composed',
    cover: coverGradient(params.seed), url: null, song: { params: resolveParams(params) }, ...extra
});
