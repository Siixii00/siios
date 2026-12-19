import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('桌布：外觀設定最上面有「桌布」區塊，設定頁有「更換桌布」入口', () => {
    const ap = src('js/apps/appearance/index.js');
    assert.ok(ap.indexOf('<h2 class="section-title">桌布</h2>') < ap.indexOf('<h2 class="section-title">桌面風格</h2>'), '桌布要排在桌面風格前面');
    for (const k of ['ap-wall-pick', 'ap-wall-presets', 'ap-wall-shop', 'ap-wall-reset', 'setWallpaperImage', 'ownedThemes']) assert.ok(ap.includes(k), k);
    // 視覺編輯的按鈕用 querySelector('.ap-vstart') 找第一個，桌布的按鈕不能也叫 ap-vstart
    assert.ok(!/ap-wall-pick[^>]*ap-vstart|ap-vstart[^>]*ap-wall-pick/.test(ap));
    const settings = src('js/apps/settings/index.js');
    assert.match(settings, /title: '更換桌布',[\s\S]{0,120}path: '\/appearance'/);
});

test('桌布：選照片時主畫面、鎖定畫面用同一張並取消商店主題；只列出免費與買過的主題', () => {
    const w = src('js/core/wallpapers.js');
    const img = /export async function setWallpaperImage\(url\) \{([\s\S]*?)\n\}/.exec(w)[1];
    assert.ok(img.includes("'wallpaper_url', url") && img.includes("'lockscreen_url', url") && img.includes("'wallpaper_theme', null"));
    const owned = /export async function ownedThemes\(\) \{([\s\S]*?)\n\}/.exec(w)[1];
    assert.ok(owned.includes("'theme_owned'") && owned.includes('t.price === 0'));
    // 和主題商店用同一份「買過的」清單
    assert.ok(src('js/apps/theme-shop/index.js').includes("const OWNED_KEY = 'theme_owned'"));
});

test('主題商店：領取或購買後直接套用，不用再點一次', () => {
    const shop = src('js/apps/theme-shop/index.js');
    const buy = /list\.push\(t\.id\);([\s\S]*?)\} else \{/.exec(shop)[1];
    assert.ok(buy.includes('await setWallpaperTheme(t.id)'), '買／領完要套用');
    assert.ok(!shop.includes('購買後點「套用」'), '舊的說明文字要拿掉');
});
