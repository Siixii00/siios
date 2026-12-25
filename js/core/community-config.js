// 開發者社群的連結。Discord 只開一個伺服器，裡面分繁體中文、简体中文、English 三區，所以繁簡兩頁是同一個邀請。
// 空字串＝還沒開放，App 裡不顯示那一顆「加入」按鈕。
// 格式一定要是 https://discord.gg/代碼 或 https://discord.com/invite/代碼（tests/unit/community.test.mjs 會檢查，避免貼錯連結）。
const DISCORD_INVITE = 'https://discord.gg/mxUZHccaKv';
export const COMMUNITY_DISCORD = { tc: DISCORD_INVITE, sc: DISCORD_INVITE };

export const COMMUNITY_SOCIAL = [
    { url: 'https://r.rednote.com/m/1Lz0FVIjfYU', tc: '小紅書', sc: '小红书' },
    { url: 'https://x.com/altang_', tc: 'X（推特）', sc: 'X（推特）' }
];

export const DISCORD_INVITE_RE = /^https:\/\/(discord\.gg|discord\.com\/invite)\/[A-Za-z0-9-]+$/;
