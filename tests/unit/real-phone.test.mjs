// 查手機看真實安卓手機：什麼時候出現、讀到的資料怎麼整理給角色看。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { realPhoneAvailable, realScreens, enabledKinds, REAL_KINDS } from '../../js/core/real-phone.js';
import { buildCheckMessages } from '../../js/core/phone-check.js';

const app = platform => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => platform } });

test('只有網頁版的安卓 App 有真實手機', () => {
    assert.equal(realPhoneAvailable(app('android'), false), true);
    assert.equal(realPhoneAvailable(app('android'), true), false, '上架版不放');
    assert.equal(realPhoneAvailable(app('ios'), false), false);
    assert.equal(realPhoneAvailable({}, false), false, '瀏覽器');
});

test('要「有打開」而且「手機有授權」才算數，預設全關', () => {
    const granted = { usage: true, calendar: true, notifications: false, photos: true };
    assert.deepEqual(enabledKinds(null, granted), []);
    assert.deepEqual(enabledKinds({ usage: true, notifications: true }, granted), ['usage']);
    assert.deepEqual(REAL_KINDS.map(k => k.key), ['usage', 'calendar', 'notifications', 'photos']);
});

const at = (d, h, m = 0) => new Date(2027, 0, d, h, m).getTime();

test('使用時間、行事曆、通知、照片整理成畫面；沒資料的不列', () => {
    const { screens, images } = realScreens({
        usage: { today: [{ app: 'LINE', minutes: 135, last: at(1, 23, 5) }], yesterday: [] },
        calendar: [
            { title: '看牙醫', begin: at(2, 14, 30), allDay: false },
            { title: '跨年假', begin: Date.UTC(2027, 0, 3), allDay: true }
        ],
        notifications: [{ app: '訊息', title: '媽', text: '回家吃飯嗎' }],
        photos: [{ taken: at(1, 12), data: 'data:image/jpeg;base64,AAA' }]
    });
    assert.deepEqual(screens.map(s => s.key), ['real_usage', 'real_calendar', 'real_notifications', 'real_photos']);
    assert.deepEqual(screens[0].lines, ['今天 LINE：2 小時 15 分（最後用到 23:05）']);
    assert.deepEqual(screens[1].lines, ['1/2 14:30 看牙醫', '1/3 整天 跨年假']);
    assert.deepEqual(screens[2].lines, ['訊息｜媽：回家吃飯嗎']);
    assert.match(screens[3].lines[0], /1\/1 12:00/);
    assert.deepEqual(images, [], '沒開看圖不傳圖');
    assert.deepEqual(realScreens({ usage: { today: [], yesterday: [] }, calendar: [] }).screens, []);
});

test('看圖有開才附縮圖', () => {
    const data = { photos: [{ taken: at(1, 12), data: 'data:image/jpeg;base64,AAA' }] };
    const { screens, images } = realScreens(data, { vision: true });
    assert.deepEqual(images, ['data:image/jpeg;base64,AAA']);
    assert.doesNotMatch(screens[0].lines.join(''), /看不到/);
    assert.deepEqual(screens[0].images, images);
});

test('像驗證碼、密碼的通知整則丟掉', () => {
    const { screens } = realScreens({ notifications: [
        { app: '銀行', title: '驗證碼', text: '123456' },
        { app: 'Mail', title: 'Your verification code', text: '9999' },
        { app: '訊息', title: '系統', text: '您的OTP為 5566' },
        { app: '訊息', title: '朋友', text: '晚安' }
    ] });
    assert.deepEqual(screens[0].lines, ['訊息｜朋友：晚安']);
});

test('有縮圖時提示詞附上圖片，沒有時維持純文字', () => {
    const args = { systemPrompt: 's', charName: 'A', userName: 'B', screens: [{ key: 'real_photos', name: '手機相簿', lines: ['x'] }] };
    assert.equal(typeof buildCheckMessages(args)[1].content, 'string');
    const content = buildCheckMessages({ ...args, images: ['data:image/jpeg;base64,AAA'] })[1].content;
    assert.equal(content[0].type, 'text');
    assert.deepEqual(content[1], { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAA' } });
});
