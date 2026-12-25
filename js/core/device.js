// 這台裝置要不要用全螢幕版面（false = 電腦：在視窗中間畫一個手機外框）。
// 不能只看寬度：摺疊機展開、平板都比 768px 寬，但一樣是用手指操作的裝置。
const MOBILE_UA = /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i;

export function isHandheld({ ua = '', width = 0, coarse = false } = {}) {
    // coarse：主要用手指操作（大螢幕安卓可能把自己說成電腦版、iPad 的 UA 是 Macintosh）
    return coarse || (MOBILE_UA.test(ua) && width < 768);
}
