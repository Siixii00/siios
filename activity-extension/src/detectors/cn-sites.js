// B站、微博、小紅書、抖音的網頁版。只記「打開了哪一篇」和影片播滿 30 秒；按讚、留言不偵測。
// 一般 script：content script 不能用 import。
(() => {
  const SITES = [
    { platform: 'bilibili', host: /(^|\.)bilibili\.com$/, suffix: /[_-](番剧|bilibili|哔哩哔哩).*$/i,
      content: u => /^\/(video\/(BV|av)\w+|bangumi\/play\/\w+)/i.test(u.pathname) ? 'video' : null },
    { platform: 'weibo', host: /(^|\.)(weibo\.com|weibo\.cn)$/, suffix: /\s*-\s*微博.*$/,
      content: u => /^\/((detail|status)\/\w+|\d+\/\w+)$/.test(u.pathname) ? 'post' : null },
    { platform: 'xiaohongshu', host: /(^|\.)xiaohongshu\.com$/, suffix: /\s*-\s*小红书.*$/,
      content: u => /^\/(explore|discovery\/item)\/\w+/.test(u.pathname) ? 'post' : null },
    { platform: 'douyin', host: /(^|\.)douyin\.com$/, suffix: /\s*-\s*抖音.*$/,
      content: u => /^\/video\/\d+/.test(u.pathname) || u.searchParams.has('modal_id') ? 'video' : null }
  ];
  const STEP = 3; // 秒

  function pageOf(href) {
    const u = new URL(href);
    const site = SITES.find(s => s.host.test(u.hostname));
    const content = site?.content(u);
    return content ? { site, content, key: u.pathname + (u.searchParams.get('modal_id') || '') } : null;
  }

  let key = '', viewed = false, watched = false, seconds = 0;

  function send(page, activity_type, extra = {}) {
    chrome.runtime.sendMessage({
      type: 'ACTIVITY_DETECTED',
      data: {
        platform: page.site.platform,
        activity_type,
        content_type: page.content,
        title: document.title.replace(page.site.suffix, '').trim(),
        metadata: { ...extra, url: location.href }
      }
    }).catch(() => {});
  }

  // 這幾個網站換頁不重新載入，所以定時看網址
  setInterval(() => {
    const page = pageOf(location.href);
    if (!page) { key = ''; return; }
    if (page.key !== key) { // 剛換頁，標題可能還是上一頁的：下一次再記
      key = page.key; viewed = false; watched = false; seconds = 0;
      return;
    }
    if (!viewed) { viewed = true; send(page, 'view'); }
    if (page.content !== 'video' || watched) return;
    if (![...document.querySelectorAll('video')].some(v => !v.paused)) return;
    seconds += STEP;
    if (seconds >= 30) { watched = true; send(page, 'watch', { duration: seconds }); }
  }, STEP * 1000);
})();
