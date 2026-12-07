import Router from '../../router.js';
import { createElement, createIcon, createToast } from '../../components.js';
import { SettingsDB, CharactersDB } from '../../db.js';
import APIClient from '../../api.js';
import { buildAppContext } from '../../core/app-context-builder.js';
import { saveInteractionMemory } from '../../core/memory-saver.js';
import { mountStudio } from './studio.js';
import { urlForTrack, unlockAudio } from './playback.js';

// 這次開啟音樂 App 期間已經記過的（角色＋歌曲），避免重複存記憶
const listenedKeys = new Set();

async function generateTrackComment(characterId, track) {
    const context = await buildAppContext({ characterId, userMessage: track.title });
    const text = await APIClient.complete([
        { role: 'system', content: (context.systemPrompt || '') + '\n\n你正在陪使用者一起聽音樂。用第一人稱、符合角色性格，用一句 25 字內的口語說說對這首歌的感想，不要提到自己是 AI，只輸出那一句話。' },
        { role: 'user', content: `現在播放：《${track.title}》— ${track.artist}` }
    ], { temperature: 0.9, maxTokens: 80 });
    return text.replace(/^["「『]+|["」』]+$/g, '').trim();
}

const MOOD_CONFIGS = {
    calm: { tempo: 70, scale: 'pentatonic', noteDensity: 0.4, avgPitch: 62 },
    happy: { tempo: 120, scale: 'major', noteDensity: 0.7, avgPitch: 66 },
    sad: { tempo: 60, scale: 'minor', noteDensity: 0.3, avgPitch: 58 },
    energetic: { tempo: 140, scale: 'blues', noteDensity: 0.8, avgPitch: 68 },
    romantic: { tempo: 80, scale: 'major', noteDensity: 0.5, avgPitch: 64 },
    mysterious: { tempo: 90, scale: 'minor', noteDensity: 0.45, avgPitch: 60 }
};

const trackLibrary = {
    spotify: [
        { title: 'Neon Drive', artist: 'Synthia Lane', duration: '3:12', mood: 'energetic', cover: 'linear-gradient(135deg,#6f83ff,#4cd6ff)', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3' },
        { title: 'Cloud Letters', artist: 'Mika Harbor', duration: '4:01', mood: 'soft', cover: 'linear-gradient(135deg,#7e74ff,#be83ff)', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3' },
        { title: 'Pulse Bloom', artist: 'Rin Kairo', duration: '2:45', mood: 'hype', cover: 'linear-gradient(135deg,#4adfbe,#7f99ff)', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3' }
    ],
    apple: [
        { title: 'Moonlit Harbor', artist: 'Ari Moore', duration: '3:36', mood: 'soft', cover: 'linear-gradient(135deg,#5bb2ff,#77f3d6)', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3' },
        { title: 'Crystal Tape', artist: 'Nova Echo', duration: '3:58', mood: 'emotional', cover: 'linear-gradient(135deg,#6f7fff,#a176ff)', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3' },
        { title: 'Afterglow Sprint', artist: 'Kite Theory', duration: '2:52', mood: 'energetic', cover: 'linear-gradient(135deg,#5ec8ff,#4de3bc)', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3' }
    ]
};

let playlist = [];
let currentIndex = -1;
let isPlaying = false;
let activePlatform = 'spotify';
let currentCharacter = null;

function formatTime(sec = 0) {
    const value = Number.isFinite(sec) ? sec : 0;
    const mins = Math.floor(value / 60);
    const secs = Math.floor(value % 60);
    return `${mins}:${String(secs).padStart(2, '0')}`;
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function parseJSON(value, fallback) {
    try { return JSON.parse(value); } catch { return fallback; }
}

async function loadPlaylistFromStorage() {
    const data = await SettingsDB.get('music_playlist');
    if (Array.isArray(data) && data.length) playlist = data;
    const platform = await SettingsDB.get('music_platform');
    if (platform) activePlatform = platform;
}

async function savePlaylist() {
    await SettingsDB.set('music_playlist', playlist);
    await SettingsDB.set('music_platform', activePlatform);
}

async function loadCharacters() {
    const chars = await CharactersDB.getAll();
    return chars.length > 0 ? chars : [
        { id: 'default-sweet', name: '暖心療癒型', personality: '溫柔、會安撫情緒' },
        { id: 'default-sharp', name: '毒舌樂評型', personality: '直接、挑剔' },
        { id: 'default-poetic', name: '詩意感性型', personality: '文藝、意象化' }
    ];
}

function pushDanmaku(container, text) {
    if (!text) return;
    const msg = document.createElement('span');
    msg.className = 'danmaku-msg';
    msg.textContent = text;
    msg.style.top = `${Math.floor(Math.random() * 66) + 6}%`;
    msg.style.animationDuration = `${Math.random() * 4 + 7}s`;
    container.appendChild(msg);
    msg.addEventListener('animationend', () => msg.remove());
}

async function renderMusic(params) {
    const container = createElement('div', 'app-container music-app');
    await loadPlaylistFromStorage();
    const characters = await loadCharacters();

    container.innerHTML = `
        <header class="ios-header music-header">
            <button class="ios-back-btn"><i class="fas fa-chevron-left"></i> 返回</button>
            <h1 class="menu-title">音樂</h1>
            <div class="header-actions">
                <button class="header-action" id="refresh-btn" title="重新整理"><i class="fas fa-sync-alt"></i></button>
            </div>
        </header>

        <div class="music-main">
            <div class="card import-card">
                <h2>匯入歌單</h2>
                <div class="import-row">
                    <select id="platform-select">
                        <option value="spotify" ${activePlatform === 'spotify' ? 'selected' : ''}>Spotify</option>
                        <option value="apple" ${activePlatform === 'apple' ? 'selected' : ''}>Apple Music</option>
                    </select>
                    <input type="text" id="playlist-url" placeholder="貼上歌單連結（選填）">
                    <button id="import-btn">匯入</button>
                </div>
            </div>

            <div class="card player-card">
                <h2>正在播放</h2>
                <div class="now-playing">
                    <div class="cover" id="cover-art"></div>
                    <div>
                        <h3 id="track-title">尚未播放</h3>
                        <p id="track-meta">請先匯入歌單</p>
                    </div>
                </div>
                <div class="danmaku-layer" id="danmaku-layer"></div>
                <div class="progress-wrap">
                    <span id="current-time">0:00</span>
                    <input type="range" id="progress" value="0" min="0" max="100">
                    <span id="total-time">0:00</span>
                </div>
                <div class="controls">
                    <button class="ctrl" id="prev-btn"><i class="fas fa-backward-step"></i></button>
                    <button class="ctrl play" id="play-btn"><i class="fas fa-play"></i></button>
                    <button class="ctrl" id="next-btn"><i class="fas fa-forward-step"></i></button>
                </div>
            </div>

            <div class="card queue-card">
                <div class="queue-head">
                    <h2>播放佇列</h2>
                    <span id="queue-count">${playlist.length} 首</span>
                </div>
                <ul class="playlist" id="playlist-list"></ul>
            </div>

            <div class="card companion-card">
                <h2>角色陪伴</h2>
                <div class="companion-grid">
                    <label>選擇角色
                        <select id="char-select">
                            <option value="">-- 選擇角色 --</option>
                            ${characters.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
                        </select>
                    </label>
                    <label>使用者名稱
                        <input type="text" id="user-name" placeholder="你的名字">
                    </label>
                </div>
                <p class="char-desc" id="char-desc">選擇角色開始一起聽歌</p>
                <p class="listen-status" id="listen-status"></p>
            </div>

            <div id="studio-root"></div>
        </div>

        <audio id="audio-player" style="display:none"></audio>
    `;

    const audio = container.querySelector('#audio-player');
    const coverArt = container.querySelector('#cover-art');
    const trackTitle = container.querySelector('#track-title');
    const trackMeta = container.querySelector('#track-meta');
    const progressEl = container.querySelector('#progress');
    const currentTimeEl = container.querySelector('#current-time');
    const totalTimeEl = container.querySelector('#total-time');
    const playBtn = container.querySelector('#play-btn');
    const danmakuLayer = container.querySelector('#danmaku-layer');
    const playlistList = container.querySelector('#playlist-list');
    const queueCount = container.querySelector('#queue-count');
    let danmakuTimer = null;

    function updateTrackUI(track) {
        if (!track) {
            trackTitle.textContent = '尚未播放';
            trackMeta.textContent = '請先匯入歌單';
            coverArt.style.background = 'linear-gradient(135deg,#6f83ff,#52e0c8)';
            return;
        }
        trackTitle.textContent = track.title;
        trackMeta.textContent = `${track.artist} · ${track.duration}`;
        coverArt.style.background = track.cover;
    }

    function renderPlaylistUI() {
        queueCount.textContent = `${playlist.length} 首`;
        if (playlist.length === 0) {
            playlistList.innerHTML = '<li class="playlist-item"><div><div class="title">尚未匯入歌單</div></div></li>';
            return;
        }
        playlistList.innerHTML = playlist.map((track, index) => `
            <li><button class="playlist-item ${index === currentIndex ? 'active' : ''}" data-index="${index}" type="button">
                <div><div class="title">${esc(track.title)}</div><div class="meta">${esc(track.artist)} · ${track.duration}</div></div>
                <i class="fas ${index === currentIndex ? 'fa-volume-high' : 'fa-play'}"></i>
            </button></li>
        `).join('');
    }

    function stopDanmaku() {
        if (danmakuTimer) { clearInterval(danmakuTimer); danmakuTimer = null; }
    }

    function startDanmaku() {
        stopDanmaku();
        const charSelect = container.querySelector('#char-select');
        const charName = (charSelect?.value && charSelect.options[charSelect.selectedIndex]?.text) || 'AI';
        pushDanmaku(danmakuLayer, `${charName}：這首歌不錯呢！`);
        const charId = charSelect?.value;
        const track = playlist[currentIndex];
        const key = charId + '|' + (track?.title || '');
        if (charId && track && !listenedKeys.has(key)) {
            listenedKeys.add(key);
            saveInteractionMemory({
                characterId: charId, sourceApp: 'music', sourceType: 'interaction', sourceSubtype: 'listening',
                content: `和用戶一起聽了《${track.title}》（${track.artist}）`, importance: 0.35
            }).catch(() => {});
            generateTrackComment(charId, track).then(t => { if (t && isPlaying) pushDanmaku(danmakuLayer, `${charName}：${t}`); }).catch(() => {});
        }
        danmakuTimer = setInterval(() => {
            if (!isPlaying) return;
            const comments = ['旋律很棒', '節奏感很好', '喜歡這種風格', '讓人放鬆'];
            pushDanmaku(danmakuLayer, `${charName}：${comments[Math.floor(Math.random() * comments.length)]}`);
        }, 8000);
    }

    async function loadTrack(index, autoPlay = false) {
        if (!playlist[index]) return;
        currentIndex = index;
        const track = playlist[index];
        updateTrackUI(track);
        renderPlaylistUI();
        let src = track.url;
        if (!src) { // 作曲室的曲子：現在才合成成 WAV，聲音走 <audio>（iPhone 靜音鍵擋不到）
            if (autoPlay) unlockAudio(audio); // 要在點擊的當下就呼叫，不能等合成完
            trackMeta.textContent = '合成中…';
            try { src = await urlForTrack(track); } catch (e) {
                audio.pause(); audio.loop = false;
                trackMeta.textContent = '合成失敗';
                createToast(`合成失敗：${e.message}`, 'error');
                return;
            }
            if (currentIndex !== index) return; // 合成的時候使用者已經點了別首
            trackMeta.textContent = `${track.artist} · ${track.duration}`;
        }
        audio.loop = false; // 解鎖用的靜音有設 loop，換成真正的曲子前要關掉
        audio.src = src;
        audio.load();
        if (autoPlay) {
            try {
                await audio.play();
                isPlaying = true;
                playBtn.innerHTML = '<i class="fas fa-pause"></i>';
                startDanmaku();
                const upcoming = playlist[(index + 1) % playlist.length];
                if (upcoming?.song) urlForTrack(upcoming).catch(() => {}); // 連續播放：先把下一首合成好，換歌才不會空等
            } catch { pushDanmaku(danmakuLayer, '系統：請手動點擊播放'); }
        }
    }

    // 把一串曲目換成播放佇列並從 startIndex 開始播（要在點擊事件裡直接呼叫）
    function playTracks(tracks, startIndex = 0) {
        playlist = tracks;
        currentIndex = -1;
        renderPlaylistUI();
        loadTrack(startIndex, true);
    }

    function togglePlay() {
        if (currentIndex < 0 && playlist.length > 0) { loadTrack(0, true); return; }
        if (audio.paused) {
            audio.play().then(() => { isPlaying = true; playBtn.innerHTML = '<i class="fas fa-pause"></i>'; startDanmaku(); }).catch(() => {});
        } else {
            audio.pause();
            isPlaying = false;
            playBtn.innerHTML = '<i class="fas fa-play"></i>';
            stopDanmaku();
        }
    }

    function playNext() {
        if (playlist.length === 0) return;
        loadTrack((currentIndex + 1) % playlist.length, true);
    }

    function playPrev() {
        if (playlist.length === 0) return;
        loadTrack((currentIndex - 1 + playlist.length) % playlist.length, true);
    }

    async function importPlaylist() {
        const platform = container.querySelector('#platform-select').value;
        activePlatform = platform;
        playlist = (trackLibrary[platform] || []).map(track => ({ ...track }));
        await savePlaylist();
        currentIndex = -1;
        isPlaying = false;
        audio.pause();
        audio.removeAttribute('src');
        progressEl.value = 0;
        currentTimeEl.textContent = '0:00';
        totalTimeEl.textContent = '0:00';
        playBtn.innerHTML = '<i class="fas fa-play"></i>';
        renderPlaylistUI();
        updateTrackUI(null);
        stopDanmaku();
        pushDanmaku(danmakuLayer, `系統：已從 ${platform === 'spotify' ? 'Spotify' : 'Apple Music'} 匯入 ${playlist.length} 首`);
        if (playlist.length > 0) loadTrack(0, false);
    }

    container.querySelector('.ios-back-btn').onclick = () => Router.back();
    container.querySelector('#refresh-btn').onclick = importPlaylist;
    container.querySelector('#import-btn').onclick = importPlaylist;
    container.querySelector('#play-btn').onclick = togglePlay;
    container.querySelector('#prev-btn').onclick = playPrev;
    container.querySelector('#next-btn').onclick = playNext;

    playlistList.onclick = (e) => {
        const btn = e.target.closest('.playlist-item');
        if (!btn) return;
        const index = parseInt(btn.dataset.index, 10);
        if (index >= 0) loadTrack(index, true);
    };

    audio.onloadedmetadata = () => { totalTimeEl.textContent = formatTime(audio.duration); };
    audio.ontimeupdate = () => {
        if (!audio.duration) return;
        progressEl.value = (audio.currentTime / audio.duration) * 100;
        currentTimeEl.textContent = formatTime(audio.currentTime);
    };
    progressEl.oninput = () => { if (audio.duration) audio.currentTime = (progressEl.value / 100) * audio.duration; };
    audio.onended = playNext;

    renderPlaylistUI();
    if (playlist.length > 0) updateTrackUI(playlist[0]);
    const studio = mountStudio(container.querySelector('#studio-root'), {
        playTracks,
        getCharacter: async () => { // 「角色陪伴」選的角色（沒選就是 null）
            const sel = container.querySelector('#char-select');
            if (!sel.value) return null;
            return (await CharactersDB.getById(sel.value).catch(() => null)) || { name: sel.options[sel.selectedIndex].text };
        }
    });

    return { element: container, cleanup: () => { stopDanmaku(); audio.pause(); studio.destroy(); } };
}

export default {
    id: 'music',
    name: '音樂',
    icon: 'music_note',
    routes: [{ path: '/music', render: renderMusic }],
    navItem: { label: '音樂', icon: 'music_note', path: '/music', showInNav: true, order: 18 },
    stylesPath: 'js/apps/music/style.css'
};