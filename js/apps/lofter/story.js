// LOFTER 生文的提示詞與回覆整理（不碰畫面、好測試）。
import { stripReasoning } from '../../core/reasoning-filter.js';

export const STORY_FORMAT = '輸出格式：正文放在 <story> 和 </story> 之間，標籤外面什麼都不要寫。不要寫分析、大綱、自我檢查、思考過程、開場白或結語。';

// <content>、<正文> 是有些世界書預設要求模型用的包法
const WRAP = 'story|content|正文';

// 從模型回覆裡只拿正文：先拿掉思考過程，再取標籤裡的字（沒包標籤就整段）
export function storyFrom(content) {
    const text = stripReasoning(content);
    // 太短的不算（前言裡提到「放在 <story> 和 </story> 之間」）
    const blocks = [...text.matchAll(new RegExp('<(' + WRAP + ')>([\\s\\S]*?)</\\1>', 'gi'))].map(m => m[2].trim()).filter(b => b.length > 5);
    if (blocks.length) return blocks.join('\n\n');
    // 只有開頭標籤（被回覆長度上限截斷）：取最後一個開頭標籤之後的字
    const open = [...text.matchAll(new RegExp('<(' + WRAP + ')>', 'gi'))].pop();
    return (open ? text.slice(open.index + open[0].length) : text).replace(new RegExp('</?(' + WRAP + ')>', 'gi'), '').trim();
}

// 使用者這次親自挑的世界觀與互動梗：講清楚一定要寫進去、和角色原本的場景衝突時聽這裡的
export function pickedSettings(worlds, tropes) {
    const lines = [...worlds.map(w => `- 世界觀「${w.title}」：${w.desc}`), ...tropes.map(t => `- 互動梗「${t.title}」：${t.desc}`)];
    if (!lines.length) return '';
    return `本篇指定設定（使用者這次親自選的，每一項都一定要寫進劇情、而且看得出來）：\n${lines.join('\n')}\n如果和角色設定裡的場景、背景或其他世界設定不同，以這裡指定的為準（當作平行世界 AU）；人物的性格、說話方式和彼此的稱呼仍照角色設定。\n\n`;
}
