// 音樂 App 的專輯：把存好的曲子排成專輯（曲目表、封面、連續播放、整張下載成 zip）。
import { createToast } from '../../components.js';
import { askForm, askConfirm } from '../../core/dialogs.js';
import { songSeconds } from '../../core/music-compose.js';
import { zipParts } from '../../core/zip-store.js';
import {
    createAlbum, updateAlbum, removeAlbum, addToAlbum, removeFromAlbum, moveInAlbum, albumTracks, albumSeconds, coverBackground
} from '../../core/music-library.js';
import { esc, formatDuration, trackOf, renderBytes, safeFile, saveUrl } from './playback.js';
import { describeImage } from '../../core/vision-describe.js';

const albumFields = a => [
    { key: 'name', label: '專輯名稱', value: a?.name ?? '', required: true },
    { key: 'artist', label: '演出者（選填）', value: a?.artist ?? '', placeholder: '留空就顯示「作曲室」' },
    { key: 'cover', label: '封面圖片網址（選填）', value: a?.cover ?? '', placeholder: '留空就自動產生一張' },
    { key: 'coverDesc', label: '封面敘述（選填）', value: a?.coverDesc ?? '', placeholder: '陪聽時角色會讀這句；有封面網址的話，專輯上有「看封面」可以請 AI 寫' }
];

// api: { host, songs(), albums(), commit(nextAlbums)（存檔後會再叫 render） }
export function mountAlbums(root, api) {
    root.innerHTML = `
        <div class="card albums-card">
            <div class="queue-head"><h2>專輯</h2><span><span id="album-count"></span> <button class="ai-btn-small" id="album-new" type="button"><i class="fas fa-plus"></i> 新專輯</button></span></div>
            <ul class="album-list" id="album-list"></ul>
        </div>`;
    const $ = sel => root.querySelector(sel);

    const toTracks = a => albumTracks(a, api.songs()).map(s => trackOf(s.name, s.params, { artist: `${a.artist || '作曲室'}｜${a.name}`, cover: coverBackground(a.cover, a.id), coverDesc: a.coverDesc }));

    function render() {
        const songs = api.songs(), albums = api.albums();
        $('#album-count').textContent = `${albums.length} 張`;
        $('#album-list').innerHTML = albums.length ? albums.map(a => {
            const tracks = albumTracks(a, songs), free = songs.filter(s => !a.songIds.includes(s.id));
            return `
            <li class="album" data-album="${esc(a.id)}">
                <div class="album-head">
                    <span class="song-cover album-cover" style="background:${esc(coverBackground(a.cover, a.id))}"></span>
                    <div class="song-info"><div class="title">${esc(a.name)}</div><div class="meta">${esc(a.artist || '作曲室')} · ${tracks.length} 首 · ${formatDuration(albumSeconds(a, songs))}</div></div>
                </div>
                <div class="album-actions">
                    <button class="ai-btn-small" data-act="play" type="button"><i class="fas fa-play"></i> 播放整張</button>
                    <button class="ai-btn-small" data-act="zip" type="button"><i class="fas fa-download"></i> 整張下載</button>
                    ${a.cover ? '<button class="ai-btn-small" data-act="see" type="button"><i class="fas fa-eye"></i> 看封面</button>' : ''}
                    <button class="ai-btn-small" data-act="edit" type="button"><i class="fas fa-pen"></i> 編輯</button>
                    <button class="ai-btn-small" data-act="del" type="button"><i class="fas fa-trash"></i></button>
                </div>
                <ol class="album-tracks">${tracks.length ? tracks.map((s, i) => `
                    <li data-song="${esc(s.id)}">
                        <button class="album-track" data-act="track" type="button"><span class="no">${i + 1}</span><span class="title">${esc(s.name)}</span><span class="meta">${formatDuration(songSeconds(s.params))}</span></button>
                        <button class="ai-btn-small" data-act="up" type="button" title="往前"><i class="fas fa-arrow-up"></i></button>
                        <button class="ai-btn-small" data-act="down" type="button" title="往後"><i class="fas fa-arrow-down"></i></button>
                        <button class="ai-btn-small" data-act="out" type="button" title="移出專輯"><i class="fas fa-xmark"></i></button>
                    </li>`).join('') : '<li class="hint">還沒有曲子，從下面加進來。</li>'}</ol>
                ${free.length ? `<select class="album-add" data-act="add"><option value="">＋ 加入曲子…</option>${free.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select>` : (songs.length ? '' : '<p class="hint">先在上面存幾首曲子。</p>')}
            </li>`;
        }).join('') : '<li class="hint">還沒有專輯。按「新專輯」，再把存好的曲子加進去。</li>';
    }

    // 整張下載：逐首合成、打成一個 zip（一次點擊就好；iPhone 連續下載很多個檔案常被擋）
    async function downloadAlbum(a, btn) {
        const list = albumTracks(a, api.songs());
        if (!list.length) { createToast('這張專輯還沒有曲子'); return; }
        const label = btn.innerHTML;
        btn.disabled = true;
        try {
            const files = [];
            for (const [i, s] of list.entries()) {
                btn.textContent = `合成 ${i + 1}/${list.length}…`;
                files.push({ name: `${String(i + 1).padStart(2, '0')} ${safeFile(s.name)}.wav`, data: await renderBytes(s.params) });
            }
            const url = URL.createObjectURL(new Blob(zipParts(files), { type: 'application/zip' }));
            saveUrl(url, `${safeFile(a.name)}.zip`);
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (err) { createToast(`整張下載失敗：${err.message}`, 'error'); }
        btn.disabled = false; btn.innerHTML = label;
    }

    $('#album-new').onclick = async () => {
        const res = await askForm({ title: '新專輯', fields: albumFields() });
        if (res) await api.commit(createAlbum(api.albums(), res).albums);
    };

    $('#album-list').onclick = async e => {
        const btn = e.target.closest('button[data-act]');
        const album = api.albums().find(a => a.id === btn?.closest('.album')?.dataset.album);
        if (!btn || !album) return;
        const songId = btn.closest('[data-song]')?.dataset.song;
        const act = btn.dataset.act;
        if (act === 'play' || act === 'track') {
            const tracks = toTracks(album);
            if (!tracks.length) { createToast('這張專輯還沒有曲子'); return; }
            const start = act === 'track' ? albumTracks(album, api.songs()).findIndex(s => s.id === songId) : 0;
            api.host.playTracks(tracks, Math.max(0, start)); // 要在點擊事件裡直接呼叫；之後 <audio> 播完會自動接下一首
        } else if (act === 'zip') downloadAlbum(album, btn);
        else if (act === 'see') { // 請 AI 看封面寫一句敘述（按了才呼叫、結果存起來，之後陪聽時角色讀的是這句）
            const label = btn.innerHTML;
            btn.disabled = true; btn.textContent = 'AI 看圖中…';
            try {
                const coverDesc = await describeImage(album.cover);
                await api.commit(updateAlbum(api.albums(), album.id, { ...album, coverDesc }));
                createToast(`封面敘述：${coverDesc}`);
            } catch (err) { createToast(err?.message || '看圖失敗', 'error'); }
            btn.disabled = false; btn.innerHTML = label;
        } else if (act === 'edit') {
            const res = await askForm({ title: '編輯專輯', fields: albumFields(album) });
            if (res) await api.commit(updateAlbum(api.albums(), album.id, res));
        } else if (act === 'del') {
            if (await askConfirm(`刪除專輯《${album.name}》？\n曲子本身還在「我的曲子」裡，只是專輯不見了。`, { title: '刪除專輯', confirmLabel: '刪除' })) await api.commit(removeAlbum(api.albums(), album.id));
        } else if (act === 'up' || act === 'down') await api.commit(moveInAlbum(api.albums(), album.id, songId, act === 'up' ? -1 : 1));
        else if (act === 'out') await api.commit(removeFromAlbum(api.albums(), album.id, songId));
    };

    $('#album-list').onchange = async e => {
        const sel = e.target.closest('select[data-act="add"]');
        const albumId = sel?.closest('.album')?.dataset.album;
        if (sel && albumId && sel.value) await api.commit(addToAlbum(api.albums(), albumId, sel.value));
    };

    render();
    return { render };
}
