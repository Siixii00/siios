// 查手機看「真實手機」（只有網頁版的安卓 App）：橋接原生外掛 PhoneData、把讀到的資料整理成查手機的畫面。
// 原生端在 native/android/。只在查手機當下讀一次，這裡不存任何讀到的內容。
import { isStore } from './edition.js';

export const REAL_PREFS_KEY = 'real_phone';
export const REAL_KINDS = [
    { key: 'usage', name: '使用時間', desc: '今天和昨天用最久的 App、用了多久、最後幾點用。看不到 App 裡面的內容。' },
    { key: 'calendar', name: '行事曆', desc: '接下來 7 天的行程名稱和時間，只讀不改。' },
    { key: 'notifications', name: '通知', desc: '查手機當下通知列上的前幾則，會包含別人傳給你的訊息。像驗證碼、密碼的會略過。' },
    { key: 'photos', name: '照片', desc: '最近 4 張照片的拍攝時間。聊天的「看圖」功能有開，才會把縮圖傳給 AI。' }
];

export function realPhoneAvailable(win = globalThis, store = isStore()) {
    const cap = win.Capacitor;
    return !store && !!cap?.isNativePlatform?.() && cap.getPlatform?.() === 'android';
}

export const phoneData = (method, options = {}) => globalThis.Capacitor.nativePromise('PhoneData', method, options);

export const enabledKinds = (prefs, granted) => REAL_KINDS.map(k => k.key).filter(k => prefs?.[k] === true && granted?.[k] === true);

const SECRET = /驗證碼|验证码|認證碼|認証コード|一次性密碼|密碼|密码|\bOTP\b|OTP|verification code|security code|passcode|password/i;
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const pad = n => String(n).padStart(2, '0');
const time = ms => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const day = ms => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()}`; };
// 整天行程的起點是 UTC 零點，要用 UTC 的日期
const eventLine = e => e.allDay
    ? `${new Date(e.begin).getUTCMonth() + 1}/${new Date(e.begin).getUTCDate()} 整天 ${clip(e.title, 40)}`
    : `${day(e.begin)} ${time(e.begin)} ${clip(e.title, 40)}`;
const duration = min => (min >= 60 ? `${Math.floor(min / 60)} 小時 ${min % 60} 分` : `${min} 分`);

/** data：原生端 read() 的回傳；vision：聊天的「看圖」有沒有開。回傳查手機的畫面和要附給 AI 的圖 */
export function realScreens(data, { vision = false } = {}) {
    const usage = (label, list) => (list || []).slice(0, 6).map(a => `${label} ${clip(a.app, 30)}：${duration(a.minutes)}（最後用到 ${time(a.last)}）`);
    const photos = (data?.photos || []).slice(0, 4);
    const images = vision ? photos.map(p => p.data).filter(Boolean) : [];
    const note = images.length ? '（附上的圖就是這幾張）' : '（看不到內容，不要編造照片裡有什麼）';
    const screens = [
        { key: 'real_usage', name: '手機使用時間', lines: [...usage('今天', data?.usage?.today), ...usage('昨天', data?.usage?.yesterday)] },
        { key: 'real_calendar', name: '手機行事曆', lines: (data?.calendar || []).slice(0, 10).map(eventLine) },
        {
            key: 'real_notifications', name: '手機通知',
            lines: (data?.notifications || []).filter(n => !SECRET.test(`${n.title} ${n.text}`)).slice(0, 8)
                .map(n => `${clip(n.app, 20)}｜${clip(n.title, 30)}：${clip(n.text, 80)}`)
        },
        { key: 'real_photos', name: '手機相簿', lines: photos.length ? [`最近 ${photos.length} 張：${photos.map(p => `${day(p.taken)} ${time(p.taken)}`).join('、')}${note}`] : [], images }
    ].filter(s => s.lines.length);
    return { screens, images };
}
