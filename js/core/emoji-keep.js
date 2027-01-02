// 把文字切成「彩色表情」和「其他」兩種段落。深色模式是整頁反相，彩色表情要另外包起來不反相。
// 只挑一定用彩色畫的：預設就是表情的字，或後面接了表情變體符號（U+FE0F）的字。© ™ 這類用文字顏色畫的不能挑。
const RUN = /(?:(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F)(?:\p{Emoji_Modifier}|\uFE0F|\u200D\p{Extended_Pictographic}\uFE0F?)*)+/gu;

export function splitEmoji(text) {
    const parts = [];
    let end = 0;
    for (const m of text.matchAll(RUN)) {
        if (m.index > end) parts.push({ text: text.slice(end, m.index) });
        parts.push({ text: m[0], emoji: true });
        end = m.index + m[0].length;
    }
    if (end < text.length) parts.push({ text: text.slice(end) });
    return parts;
}
