// 全球性的天象（流星雨、日月食），給「天象時約我一起看」用。純資料與純函式。
// 流星雨每年固定：高峰那晚依國際流星組織（IMO）的行事曆 https://www.imo.net/calendar/
// 日月食：NASA 十年表（食甚時間，世界時）https://eclipse.gsfc.nasa.gov/SEdecade/SEdecade2021.html 與 LEdecade2021.html
//   只收日全食、日環食和肉眼看得出來的月食；表到 2030 年底，之後只剩流星雨，要再補。
import { localParts, addDays } from './char-schedule.js';

// [id, 月, 日（高峰那晚）, 名稱, 備註]
const SHOWERS = [
    ['quadrantids', 1, 3, '象限儀座流星雨', '北半球比較看得到'],
    ['lyrids', 4, 21, '天琴座流星雨', '北半球比較看得到'],
    ['eta-aquariids', 5, 5, '寶瓶座η流星雨', '天亮前看，南半球比較看得到'],
    ['perseids', 8, 12, '英仙座流星雨', '北半球比較看得到'],
    ['orionids', 10, 21, '獵戶座流星雨', ''],
    ['leonids', 11, 16, '獅子座流星雨', ''],
    ['geminids', 12, 13, '雙子座流星雨', '']
];

// [食甚（世界時）, 名稱, 看得到的地區]
export const ECLIPSES = [
    ['2027-02-06T16:00', '日環食', '南美洲、南極洲、非洲西部和南部'],
    ['2027-08-02T10:07', '日全食', '非洲、歐洲、中東、西亞和南亞'],
    ['2028-01-26T15:08', '日環食', '北美洲東部、中南美洲、歐洲西部、非洲西北部'],
    ['2028-07-06T18:20', '月偏食', '歐洲、非洲、亞洲、澳洲'],
    ['2028-07-22T02:56', '日全食', '東南亞、澳洲、紐西蘭'],
    ['2028-12-31T16:53', '月全食', '歐洲、非洲、亞洲、澳洲、太平洋'],
    ['2029-06-26T03:23', '月全食', '美洲、歐洲、非洲、中東'],
    ['2029-12-20T22:43', '月全食', '美洲、歐洲、非洲、亞洲'],
    ['2030-06-01T06:29', '日環食', '歐洲、北非、中東、亞洲、北極、阿拉斯加'],
    ['2030-06-15T18:34', '月偏食', '歐洲、非洲、亞洲、澳洲'],
    ['2030-11-25T06:51', '日全食', '非洲南部、南印度洋、東印度群島、澳洲、南極洲']
];

// 當地日期 day 有沒有天象。offsetMin 沒給＝用裝置時區
function eventOfDay(day, offsetMin) {
    for (const [utc, name, where] of ECLIPSES) {
        const ts = Date.parse(utc + ':00Z');
        const p = localParts(ts, offsetMin);
        if (p.day === day) return { key: 'eclipse-' + utc.slice(0, 10), kind: 'eclipse', name, where, day, min: p.min, ts };
    }
    const [y, m, d] = day.split('-').map(Number);
    const s = SHOWERS.find(x => x[1] === m && x[2] === d);
    return s ? { key: `${s[0]}-${y}`, kind: 'shower', name: s[3], note: s[4], day } : null;
}

// 今天或明天有天象就回傳它（tonight：是不是今天）；日月食食甚過了一小時就不算
export function skyEventOn(now, offsetMin) {
    const today = localParts(now, offsetMin).day;
    for (const day of [today, addDays(today, 1)]) {
        const e = eventOfDay(day, offsetMin);
        if (e && !(e.ts && now > e.ts + 3600000)) return { ...e, tonight: day === today };
    }
    return null;
}

// 設定畫面顯示「下一次」用
export function nextSkyEvent(now, offsetMin) {
    let day = localParts(now, offsetMin).day;
    for (let i = 0; i < 400; i++, day = addDays(day, 1)) {
        const e = eventOfDay(day, offsetMin);
        if (e && !(e.ts && now > e.ts)) return e;
    }
    return null;
}
