import { test } from 'node:test';
import assert from 'node:assert/strict';
import { soundcloudLink, widgetSrc, connectWidget, WIDGET_ORIGIN } from '../../js/apps/music/soundcloud.js';

test('soundcloudLink：一般網址、手機版、分享出來夾著文字的都認得', () => {
    assert.equal(soundcloudLink('https://soundcloud.com/forss/sets/soulhack'), 'https://soundcloud.com/forss/sets/soulhack');
    assert.equal(soundcloudLink('m.soundcloud.com/forss/flickermood'), 'https://soundcloud.com/forss/flickermood');
    assert.equal(soundcloudLink('聽聽看 http://www.soundcloud.com/forss/flickermood 很棒'), 'https://soundcloud.com/forss/flickermood');
    assert.equal(soundcloudLink('Listen on #SoundCloud https://on.soundcloud.com/AbC123'), 'https://on.soundcloud.com/AbC123');
});

test('soundcloudLink：別的網站或長得像的網域不算', () => {
    for (const text of ['', null, 'https://open.spotify.com/playlist/x', 'https://notsoundcloud.com/a', 'https://soundcloud.com.evil.example/a']) {
        assert.equal(soundcloudLink(text), null, String(text));
    }
});

test('widgetSrc：只收官方播放器網址，並改成看得到曲目的清單樣式', () => {
    const html = '<iframe src="https://w.soundcloud.com/player/?visual=true&url=https%3A%2F%2Fapi.soundcloud.com%2Fplaylists%2F18&show_artwork=true"></iframe>';
    const src = new URL(widgetSrc(html));
    assert.equal(src.origin, WIDGET_ORIGIN);
    assert.equal(src.searchParams.get('visual'), 'false');
    assert.equal(src.searchParams.get('url'), 'https://api.soundcloud.com/playlists/18');
    assert.equal(widgetSrc('<iframe src="https://evil.example/player/"></iframe>'), null);
    assert.equal(widgetSrc(undefined), null);
});

test('connectWidget：只理播放器自己傳來的訊息，播放時回報曲名與歌手', () => {
    let listener;
    globalThis.window = { addEventListener: (_, f) => { listener = f; }, removeEventListener: () => { listener = null; } };
    const sent = [];
    const iframe = { contentWindow: { postMessage: (data, origin) => sent.push([JSON.parse(data), origin]) } };
    const played = [];
    let paused = 0;
    const widget = connectWidget(iframe, { onPlay: t => played.push(t), onPause: () => paused++, onProgress: () => {} });
    const receive = (data, origin = WIDGET_ORIGIN, source = iframe.contentWindow) => listener({ origin, source, data: JSON.stringify(data) });

    receive({ method: 'play' }, 'https://evil.example');
    receive({ method: 'play' }, WIDGET_ORIGIN, {});
    assert.equal(sent.length, 0);

    receive({ method: 'ready' });
    assert.deepEqual(sent.map(([m]) => m.value), ['play', 'pause', 'finish', 'playProgress']);
    assert.ok(sent.every(([, origin]) => origin === WIDGET_ORIGIN));
    receive({ method: 'play', value: { soundId: 1 } });
    assert.equal(sent.at(-1)[0].method, 'getCurrentSound');
    receive({ method: 'getCurrentSound', value: { title: 'City Ports', duration: 142233, user: { username: 'Forss' } } });
    assert.deepEqual(played, [{ title: 'City Ports', artist: 'Forss', ms: 142233 }]);
    receive({ method: 'pause' });
    assert.equal(paused, 1);

    widget.disconnect();
    assert.equal(listener, null);
    delete globalThis.window;
});
