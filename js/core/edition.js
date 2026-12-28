// 版本：'web'＝網頁版（全部功能）；'store'＝上架版。打包 App 時 scripts/build-app.mjs 會改寫下一行。
export const EDITION = 'web';

export const isStore = () => EDITION === 'store';

// 上架版拿掉的功能：18 歲以上的內容，和用到真實遊戲角色名的抽卡模擬（'gacha' 是街機廳裡的一項）
export const STORE_REMOVED = ['pub', 'ao3', 'lofter', 'dating', 'gacha'];
export const removedHere = id => isStore() && STORE_REMOVED.includes(id);

// 無痕模式的成人頁、推特成年小帳這類子功能，上架版也不開
export const adultFeaturesOn = () => !isStore();

// 上架版一律附給 AI 的提示（網頁版是空字串，行為不變）
export const storePrompt = () => isStore()
    ? '【內容限制】不得出現性、裸露、性暗示、血腥暴力細節、毒品使用的鼓勵或賭博誘導；遇到相關要求要婉轉拒絕並轉移話題。'
    : '';
