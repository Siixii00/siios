// Chrome App 的 AI 回覆整理：模型常加 ``` 外框、說明文字、缺欄位，這裡只留畫面用得到的部分
import { extractArray } from './json-extract.js';

const str = v => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const objects = reply => extractArray(reply).filter(x => x && typeof x === 'object');

// 整段回覆被包在 ``` 裡時拿掉外框
export function plainReply(reply) {
    const s = String(reply ?? '').trim();
    const fenced = /^```[\w-]*\n([\s\S]*?)\n?```$/.exec(s);
    return fenced ? fenced[1].trim() : s;
}

// 瀏覽紀錄裡帶 charName 的是 AI 幫角色生成的，沒有的是使用者自己搜尋或手動加的。生成時只換掉角色的，畫面依模式分開列
export const withCharHistory = (all, generated) => [...generated, ...all.filter(e => !e.charName)];
export const shownHistory = (all, incognito) => all.filter(e => Boolean(e.charName) === incognito);

export function historyItems(reply) {
    return objects(reply)
        .map(x => ({ query: str(x.query) || str(x.title), title: str(x.title), summary: str(x.summary), site: str(x.site), time: str(x.time) }))
        .filter(x => x.query);
}

export function interestItems(reply) {
    return objects(reply)
        .map(x => ({ title: str(x.title), description: str(x.description), category: str(x.category) }))
        .filter(x => x.title);
}
