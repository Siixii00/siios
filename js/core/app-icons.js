// App 圖示自訂：每個 App 可以換圖示（內建圖示或自己的圖片）、底色、圖示顏色；也可以一組顏色套到全部。
// 存在設定庫的 app_icons：{ all: { bg, fg }, apps: { '/chats': { icon, image, bg, fg } } }，沒寫的欄位用原本的樣子。
// 這個檔案只有純函式（可在 node 測試）；畫圖示和編輯面板在 app-icon-editor.js。

export const ICON_KEY = 'app_icons';

export const SYMBOLS = [
    'chat_bubble', 'forum', 'mail', 'favorite', 'star', 'pets', 'cruelty_free', 'face',
    'mood', 'person', 'group', 'home', 'bed', 'cottage', 'castle', 'door_front',
    'menu_book', 'auto_stories', 'book', 'edit_note', 'photo_library', 'photo_camera', 'image', 'palette',
    'brush', 'music_note', 'headphones', 'play_circle', 'movie', 'videocam', 'sports_esports', 'casino',
    'shopping_bag', 'storefront', 'redeem', 'savings', 'cake', 'restaurant', 'local_cafe', 'icecream',
    'potted_plant', 'local_florist', 'park', 'sunny', 'dark_mode', 'cloud', 'water_drop', 'bolt',
    'auto_awesome', 'diamond', 'workspace_premium', 'psychology', 'schedule', 'calendar_month', 'timer', 'call',
    'tag', 'public', 'extension', 'settings'
];

export const TILE_COLORS = ['#ffffff', '#ffe4ec', '#ffd1dc', '#fff3c4', '#dcf5e3', '#d9ecff', '#e9e0ff', '#3a3a3c'];
export const SYMBOL_COLORS = ['#ffffff', '#b0506e', '#e0607e', '#a86b00', '#2e7d5b', '#2f6db5', '#6b4fb3', '#1c1c1e'];

const HEX = /^#[0-9a-fA-F]{6}$/;
const NAME = /^[a-z0-9_]{1,40}$/;
const IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const RULES = {
    icon: v => NAME.test(v),
    image: v => IMAGE.test(v) && v.length <= 400_000,
    bg: v => HEX.test(v),
    fg: v => HEX.test(v)
};

// 只留看得懂的欄位與值（備份匯入的資料可能是任何東西）
const pick = (src, keys) => Object.fromEntries(keys
    .filter(k => typeof src?.[k] === 'string' && RULES[k](src[k]))
    .map(k => [k, src[k]]));

export function normalizeIcons(v) {
    const apps = {};
    for (const [path, entry] of Object.entries(v?.apps || {})) {
        const clean = pick(entry, ['icon', 'image', 'bg', 'fg']);
        if (path.startsWith('/') && Object.keys(clean).length) apps[path] = clean;
    }
    return { all: pick(v?.all, ['bg', 'fg']), apps };
}

export function iconLook(prefs, app) {
    const own = prefs.apps[app.path] || {};
    return { icon: own.icon || app.icon, image: own.image || '', bg: own.bg || prefs.all.bg || '', fg: own.fg || prefs.all.fg || '' };
}

// patch 裡是空字串的欄位＝拿掉（回到原本）
export function setIcon(prefs, path, patch) {
    return normalizeIcons({ all: prefs.all, apps: { ...prefs.apps, [path]: { ...prefs.apps[path], ...patch } } });
}

export function colorAll(prefs, { bg, fg }) {
    const apps = Object.fromEntries(Object.entries(prefs.apps).map(([path, { bg: _bg, fg: _fg, ...rest }]) => [path, rest]));
    return normalizeIcons({ all: { bg, fg }, apps });
}
