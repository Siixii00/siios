// NPC 沒有頭像時，用名字決定一個固定的顏色（同一個名字永遠是同一個顏色），畫面上再配名字的第一個字。
export function npcAvatarGradient(name) {
    let hash = 0;
    for (const ch of String(name)) hash = (hash * 31 + ch.codePointAt(0)) >>> 0;
    const hue = hash % 360;
    return `linear-gradient(135deg, hsl(${hue}, 65%, 52%), hsl(${(hue + 40) % 360}, 70%, 68%))`;
}
