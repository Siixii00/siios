// 開發者社群的 Discord 邀請連結：繁體中文、简体中文各一個社群（分開管理）。
// 空字串＝還沒開放，App 裡不顯示那一顆「加入」按鈕；填了之後，「設定 → 開發者社群」才會出現。
// 格式一定要是 https://discord.gg/代碼 或 https://discord.com/invite/代碼（tests/unit/community.test.mjs 會檢查，避免貼錯連結）。
export const COMMUNITY_DISCORD = { tc: '', sc: '' };

export const DISCORD_INVITE_RE = /^https:\/\/(discord\.gg|discord\.com\/invite)\/[A-Za-z0-9-]+$/;
