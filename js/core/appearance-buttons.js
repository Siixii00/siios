// 按鈕樣式（外觀 → 按鈕樣式）：套到主畫面的 App 圖示和共用的主要按鈕（.ios-btn-primary）。純函式，appearance.js 的 buildCss 會用。
// glass 是原本的樣子，不產生任何 CSS。不用 !important：使用者自己改的圖示底色、圖案顏色寫在元素上，照樣蓋過去。
export const BUTTON_STYLES = [
    { id: 'glass', name: '玻璃' },
    { id: 'outline', name: '外框' },
    { id: 'pill', name: '膠囊' },
    { id: 'paper', name: '手帳' }
];

const LOOKS = {
    outline: {
        tile: 'background: rgba(0, 0, 0, 0.18); border: 2px solid #fff; box-shadow: none;',
        ink: '#fff',
        button: 'background: transparent; color: #141413; border: 2px solid #141413; border-radius: 10px;'
    },
    pill: {
        tile: 'border-radius: 50%; background: #fff; border: none; box-shadow: 0 3px 10px rgba(0, 0, 0, 0.25);',
        ink: '#1a2a4a',
        button: 'border-radius: 999px;'
    },
    paper: {
        tile: 'border-radius: 10px; background: #f6f0e2; border: 2px solid #222; box-shadow: 4px 4px 0 rgba(0, 0, 0, 0.85);',
        ink: '#222',
        button: 'background: #f6f0e2; color: #222; border: 2px solid #222; border-radius: 8px; box-shadow: 3px 3px 0 #222;'
    }
};

// .home-screen 寫兩次、主要按鈕的 class 寫兩次，是為了蓋過安卓桌面和照片桌布原本的樣式
const HOME = 'html body .home-screen.home-screen .home-content';
// 「加 App」格子不是 App，保留自己的虛線框
const TILE = HOME + ' :is(.home-app-icon-bg, .home-dock-icon-bg):not(.home-add-tile > *)';
const BUTTON = 'html body .ios-btn-primary.ios-btn-primary';

export function buttonCss(id) {
    const look = LOOKS[id];
    if (!look) return '';
    return [
        `${TILE} { ${look.tile} }`,
        `${TILE} .text-white { color: ${look.ink}; }`,
        // 自己改過底色的圖示：圖案維持白色（淺色樣式的深色圖案放在深色底上會看不到）
        `${TILE}[style*="background"] .text-white { color: #fff; }`,
        `${BUTTON} { ${look.button} }`,
        `${BUTTON} .text-white { color: inherit; }`,
        ...(id === 'pill' ? [`${HOME} .home-add-tile .home-app-icon-bg { border-radius: 50%; }`] : [])
    ].join('\n');
}
