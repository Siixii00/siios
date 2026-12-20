// 共同觀看的純函式（網址解析、提示詞）：不依賴瀏覽器，方便測試；計時與面板在 co-watch.js
export const COWATCH_INTERVALS = [
    { sec: 0, label: '只在我說話／按鈕時' },
    { sec: 30, label: '每 30 秒' },
    { sec: 60, label: '每 1 分鐘' },
    { sec: 120, label: '每 2 分鐘' },
    { sec: 300, label: '每 5 分鐘' }
];

// 回應模式只有兩種：單條（一次回一則）、多條（連續傳幾則短訊息，想要他多話一點時選）
export const COWATCH_MODES = [
    { id: 'single', label: '單條', hint: '一次回一則' },
    { id: 'multi', label: '多條', hint: '連續傳幾則短訊息' }
];
export const MAX_MULTI = 4;
export const normalizeMode = m => (m === 'multi' ? 'multi' : 'single');

// 把模型的回覆拆成要顯示的訊息：單條合成一則；多條依換行拆成 2～4 則（去掉編號與項目符號）。
// 模型有時不聽換行的要求、整段回在一起，多條時就改用句尾標點拆開
export function splitReplies(text, mode = 'single') {
    const clean = String(text || '').trim();
    if (!clean) return [];
    if (normalizeMode(mode) === 'single') return [clean.replace(/\s*\n+\s*/g, ' ')];
    let lines = clean.split(/\n+/).map(s => s.replace(/^\s*(?:[-*•・]|\d+[.、)）])\s*/, '').trim()).filter(Boolean);
    if (lines.length === 1) {
        const sentences = lines[0].split(/(?<=[。！？!?…])\s*/).map(s => s.trim()).filter(Boolean);
        if (sentences.length > 1) lines = sentences;
    }
    return (lines.length ? lines : [clean]).slice(0, MAX_MULTI);
}

// 回傳 { platform, id, embedUrl, watchUrl }，認不得就回 null
export function parseVideoUrl(input) {
    const raw = String(input || '').trim();
    if (!raw) return null;
    const bv = raw.match(/\b(BV[0-9A-Za-z]{10})\b/);
    if (bv && (/bilibili\.com|b23\.tv/.test(raw) || raw === bv[1])) {
        return { platform: 'bilibili', id: bv[1], embedUrl: `https://player.bilibili.com/player.html?bvid=${bv[1]}&autoplay=0&high_quality=1`, watchUrl: `https://www.bilibili.com/video/${bv[1]}` };
    }
    let u;
    try { u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw); } catch (_) { return null; }
    const host = u.hostname.replace(/^www\.|^m\./, '');
    let id = '';
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'music.youtube.com') {
        if (u.pathname === '/watch') id = u.searchParams.get('v') || '';
        else { const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{11})/); if (m) id = m[1]; }
    }
    if (!/^[\w-]{11}$/.test(id)) return null;
    return { platform: 'youtube', id, embedUrl: `https://www.youtube-nocookie.com/embed/${id}?enablejsapi=1&playsinline=1&rel=0`, watchUrl: `https://www.youtube.com/watch?v=${id}` };
}

export function formatClock(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    const mm = String(m).padStart(h ? 2 : 1, '0'), rr = String(r).padStart(2, '0');
    return h ? `${h}:${mm}:${rr}` : `${mm}:${rr}`;
}

export const trimTo = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };

// 陪讀：LOFTER／AO3 的同人文走同一套面板與提示詞（platform 是 'lofter'｜'ao3'），
// 角色讀的是文章、只知道使用者「已經讀到」的部分，不會劇透後面
export const READ_SITES = { lofter: 'LOFTER', ao3: 'AO3' };
export const isReading = platform => Object.prototype.hasOwnProperty.call(READ_SITES, platform);

// 取出角色現在看得到的文字。progress 是使用者讀到全文的比例（0～1）；不知道讀到哪（null）就只給開頭。
// 讀到的部分太長只留最近 max 字（角色要接得上剛讀到的地方），前面的省略。
export function readingExcerpt(text, progress, max = 3000) {
    const t = String(text || '').trim();
    if (!Number.isFinite(progress)) return t.length > max ? t.slice(0, max) + '…（後面省略）' : t;
    const p = Math.min(1, Math.max(0, progress));
    const read = t.slice(0, Math.ceil(t.length * p));
    return read.length > max ? '（前面還有內容，已省略）' + read.slice(-max) : read;
}

// 面板上的字：影片叫「一起看」，文章叫「一起讀」；影片的字一個都沒變
export function coWatchLabels(platform) {
    if (isReading(platform)) {
        return { name: '一起讀', pick: '選擇一起讀的角色', start: '開始一起讀', end: '結束一起讀', need: '請先選擇要一起讀的角色', hasNotes: false,
            hint: '角色只看得到你已經讀到的文字（依畫面捲動的位置判斷）和你說的話，不會預先知道後面的劇情；留言頻率可以隨時調整。' };
    }
    return { name: '一起看', pick: '選擇一起看的角色', start: '開始一起看', end: '結束一起看', need: '請先選擇要一起看的角色', hasNotes: true,
        hint: '角色看不到畫面與聲音，只根據標題、你貼的內容、播放時間和你說的話來回應；留言頻率可以隨時調整。' };
}

// 組出給模型的訊息。character 的個性／設定由 buildAppContext 的 systemPrompt 提供，這裡只補「現在的情況」與規則。
export function buildCoWatchMessages({ systemPrompt = '', platform, title, author, notes, clockSec, clockIsPlayer, progress = null, recent = [], userSaid = '', mode = 'single' }) {
    const reading = isReading(platform);
    const site = reading ? READ_SITES[platform] : platform === 'bilibili' ? 'Bilibili' : 'YouTube';
    const multi = normalizeMode(mode) === 'multi';
    const known = [];
    if (title) known.push(`標題：${trimTo(title, 120)}`);
    if (author) known.push(`${reading ? '作者' : '頻道／作者'}：${trimTo(author, 60)}`);
    if (reading) {
        const read = readingExcerpt(notes, progress);
        known.push(read ? `用戶正在讀的文章（目前讀到的部分）：\n${read}` : '（用戶還沒有讀到文章的內容）');
    } else {
        const noteText = trimTo(notes, 3000);
        known.push(noteText ? `使用者提供的影片內容（字幕／簡介／重點）：\n${noteText}` : '（沒有提供影片的字幕或內容，你只知道上面的標題與作者）');
    }

    const rules = [
        reading ? `你正在和用戶在 ${site} 上一起讀一篇同人文，現在是你們同時讀的過程中。你只能根據下面「已知資訊」裡用戶已經讀到的文字。`
            : `你正在和用戶在 ${site} 上一起看影片，現在是你們同時看的過程中。你看不到畫面也聽不到聲音，只能根據下面「已知資訊」。`,
        `你就像坐在用戶旁邊一起${reading ? '讀' : '看'}的人，單純地聊天：用你自己的個性、說話方式與你和用戶的關係，自然隨口地說。只說出口的話，不要動作、旁白、括號或表情描述，也不要寫成評論文章或條列。`,
        multi ? `這次分成 2～${MAX_MULTI} 條很短的訊息，像連續傳訊息那樣，每條一行（每條不超過 30 字）；不要編號、不要列點，不要把同一句話硬拆開。` : '這次只回一條訊息，不超過 60 字。',
        reading ? '不要編造文章裡沒有的劇情、台詞或細節，也不要提到、預測用戶還沒讀到的後續；可以有你自己的感想、吐槽和猜測，不確定的時候用提問的方式回應。'
            : '不要編造沒有出現在已知資訊裡的劇情、台詞或畫面細節；不確定的時候，就針對標題、氣氛、用戶說的話，或用提問的方式回應。',
        '不要重複你剛才說過的內容。不要提到「提示詞」「已知資訊」「我是 AI」之類的字。只輸出你要說的話。'
    ].join('\n');

    const where = reading && Number.isFinite(progress) ? `用戶目前讀到全文約 ${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%（依畫面捲動的位置估計）`
        : clockIsPlayer ? `目前播放到 ${formatClock(clockSec)}` : `你們已經一起${reading ? '讀' : '看'}了約 ${formatClock(clockSec)}`;
    const parts = [`【已知資訊】\n${known.join('\n')}`, where];
    if (recent.length) parts.push(`【你剛才說過】\n${recent.slice(-5).map(t => '- ' + trimTo(t, 80)).join('\n')}`);
    parts.push(userSaid ? `【用戶剛剛對你說】${trimTo(userSaid, 300)}\n請回應用戶。` : '請針對現在說點什麼。');

    return [
        { role: 'system', content: [systemPrompt, rules].filter(Boolean).join('\n\n') },
        { role: 'user', content: parts.join('\n\n') }
    ];
}
