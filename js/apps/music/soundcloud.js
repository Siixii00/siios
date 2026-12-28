// SoundCloud：只用官方的嵌入播放器，靠 postMessage 溝通。
// 不把它的腳本載進 App：那樣它讀得到同一個網域裡的聊天和金鑰。
export const WIDGET_ORIGIN = 'https://w.soundcloud.com';

// 從貼上的文字裡找出 SoundCloud 連結（手機分享出來的常常前後有字）；找不到回 null
export function soundcloudLink(text) {
    const m = String(text || '').match(/(?:^|[^\w.-])((?:https?:\/\/)?(?:(?:www|m|on)\.)?soundcloud\.com\/[^\s"'<>]+)/i);
    if (!m) return null;
    const url = new URL(/^https?:/i.test(m[1]) ? m[1] : 'https://' + m[1]);
    if (url.hostname === 'www.soundcloud.com' || url.hostname === 'm.soundcloud.com') url.hostname = 'soundcloud.com';
    url.protocol = 'https:';
    return url.href;
}

// oEmbed 回來的 html 裡取出播放器網址，改成清單樣式（看得到曲目）
export function widgetSrc(html) {
    const m = String(html || '').match(/src="(https:\/\/w\.soundcloud\.com\/player\/[^"]+)"/);
    if (!m) return null;
    const url = new URL(m[1].replace(/&amp;/g, '&'));
    url.searchParams.set('visual', 'false');
    return url.href;
}

// 用 SoundCloud 公開的 oEmbed 查連結：公開的歌曲或清單才查得到
export async function lookupSoundCloud(link) {
    const res = await fetch('https://soundcloud.com/oembed?format=json&url=' + encodeURIComponent(link));
    if (!res.ok) throw new Error(`oEmbed ${res.status}`);
    const data = await res.json();
    const src = widgetSrc(data.html);
    if (!src) throw new Error('oEmbed 沒有播放器');
    return { url: link, src, title: data.title || '' };
}

// 接上嵌入播放器。send() 可以下 toggle／pause／next／prev／seekTo
export function connectWidget(iframe, { onPlay, onPause, onProgress }) {
    const send = (method, value = null) => iframe.contentWindow?.postMessage(JSON.stringify({ method, value }), WIDGET_ORIGIN);
    const listener = e => {
        if (e.origin !== WIDGET_ORIGIN || e.source !== iframe.contentWindow) return;
        let d;
        try { d = JSON.parse(e.data); } catch { return; }
        if (d.method === 'ready') ['play', 'pause', 'finish', 'playProgress'].forEach(name => send('addEventListener', name));
        else if (d.method === 'play') send('getCurrentSound');
        else if (d.method === 'getCurrentSound' && d.value) onPlay({ title: d.value.title, artist: d.value.user?.username || 'SoundCloud', ms: d.value.duration });
        else if (d.method === 'pause' || d.method === 'finish') onPause();
        else if (d.method === 'playProgress') onProgress(d.value);
    };
    window.addEventListener('message', listener);
    return { send, disconnect: () => window.removeEventListener('message', listener) };
}
