// 番茄鐘的陪伴場景：角色站在房間裡陪你（像素小人坐在書桌前）。有立繪網址用立繪，沒有就用約會那套像素小人（同一個角色長一樣）。
import { spriteUrl, sanitizeLook, lookFromSeed } from '../dating/pixel.js';
import { okUrl, portraitUrl } from '../dating/portrait.js';

export function companionArt({ charId, name, config, datingPortraits, datingRelations }) {
    const own = config?.portraits?.[charId];
    if (okUrl(own)) return { kind: 'portrait', url: own };
    const dating = portraitUrl(datingPortraits?.[charId] || {});
    if (dating) return { kind: 'portrait', url: dating };
    return { kind: 'chibi', look: sanitizeLook(datingRelations?.[charId]?.look || lookFromSeed(charId || name)) };
}

export const sceneState = (running, mode) => (mode !== 'focus' ? 'break' : running ? 'focus' : 'idle');

// 左上角的量表：每完成一個番茄填一格，填滿一輪（長休間隔）升一級；專注中那一格跟著時間長
export function gauge({ completed, longGap, mode, remaining, total }) {
    const now = mode === 'focus' && total ? 1 - remaining / total : 0;
    return { level: Math.floor(completed / longGap) + 1, ratio: (completed % longGap + now) / longGap };
}

// 點一下小人的回應：固定台詞，不花 token
export const TAP_LINES = {
    focus: ['嗯？我在看書，你也專心喔。', '再一下下就好。', '我陪著你。', '手機先放著啦。'],
    break: ['喝口水吧。', '起來伸個懶腰。', '眼睛休息一下。', '辛苦了。'],
    idle: ['要開始了嗎？', '我準備好了。', '按開始，我們一起。', '今天想讀什麼？']
};

export function tapLine(state, rng = Math.random) {
    const lines = TAP_LINES[state] || TAP_LINES.idle;
    return lines[Math.floor(rng() * lines.length)];
}

export function sceneHtml(art, state) {
    let who;
    if (art.kind === 'portrait') {
        who = `<img class="pm-portrait" src="${art.url}" alt="">`; // okUrl 不收引號和空白，不會跳出屬性
    } else {
        // 兩張疊在一起：平常睜眼，偶爾換成閉眼＝眨眼；休息時笑眼
        const open = state === 'break' ? { ...art.look, eyes: 1 } : art.look;
        who = `<span class="pm-sprite open" style="background-image:${spriteUrl(open)}"></span><span class="pm-sprite shut" style="background-image:${spriteUrl({ ...art.look, eyes: 2 })}"></span>`;
    }
    return `
        <div class="pm-room state-${state} ${art.kind}">
            <div class="pm-who">${who}</div>
            <div class="pm-desk">
                <div class="pm-book"><i></i><i></i><b></b></div>
                <div class="pm-cup"><i></i></div>
            </div>
        </div>`;
}
