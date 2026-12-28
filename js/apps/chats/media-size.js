// 聊天裡圖片和貼圖的顯示大小（聊天設定）。「大」＝原本的樣子（不蓋任何值），樣式見 css/kakao.css。
// 圖片貼圖原本是 120px（components.js），所以小和中都要比它小才看得出差別。
export const MEDIA_SIZE_KEY = 'chat_media_size';

const SIZES = {
    small: { '--chat-sticker-size': '72px', '--chat-photo-size': '140px', '--chat-emoji-size': '40px' },
    medium: { '--chat-sticker-size': '96px', '--chat-photo-size': '200px', '--chat-emoji-size': '52px' },
    large: {}
};

export function applyMediaSize(size) {
    const root = document.documentElement.style;
    for (const name of Object.keys(SIZES.small)) root.removeProperty(name);
    for (const [name, value] of Object.entries(SIZES[size] || {})) root.setProperty(name, value);
}
