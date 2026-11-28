// 衣櫥的邏輯：能送哪些、角色怎麼挑、挑完怎麼說。純函式（不碰 DOM、不呼叫 API），方便測試。
import { CATEGORIES } from './wardrobe-items.js';
import {
    TOPS, BOTTOMS, SHOES, SOCKS, PATTERNS, HEADGEAR, NECKWEAR, BAGS, HAIR_STYLES, BANGS, EYES, BROWS, MOUTHS, BLUSH, MARKS,
    OUTFIT_COLOR_NAMES, SKIN_NAMES, HAIR_COLOR_NAMES, HAIR_TIP_NAMES, EYE_COLOR_NAMES, hashStr, sanitizeLook
} from './pixel.js';

export const categoryOf = key => CATEGORIES.find(c => c.key === key) || null;

// 存檔裡收到的東西：{ nails: [1, 3], hairpin: [], charm: [] }；壞掉的值丟掉、去重、排序
export function sanitizeOwned(raw) {
    const out = {};
    for (const c of CATEGORIES) {
        const list = Array.isArray(raw?.[c.key]) ? raw[c.key] : [];
        out[c.key] = [...new Set(list.map(Number).filter(i => Number.isInteger(i) && i >= 1 && i < c.items.length))].sort((a, b) => a - b);
    }
    return out;
}

// 現在能送的：好感度夠、而且對方還沒有
export function eligibleItems(key, owned, affection) {
    const c = categoryOf(key);
    if (!c) return [];
    const have = sanitizeOwned(owned)[key];
    return c.items.map((item, index) => ({ item, index }))
        .filter(({ item, index }) => index >= 1 && !have.includes(index) && (item.min || 0) <= affection);
}

// 還沒解鎖的下一件：好感度不夠、還沒有的裡面門檻最低的；沒有就是 null
export function nextLocked(key, owned, affection) {
    const c = categoryOf(key);
    if (!c) return null;
    const have = sanitizeOwned(owned)[key];
    return c.items.map((item, index) => ({ item, index }))
        .filter(({ item, index }) => index >= 1 && !have.includes(index) && (item.min || 0) > affection)
        .sort((a, b) => a.item.min - b.item.min)[0] || null;
}

// 身上戴著的東西：「美甲「裸粉」、髮飾「蝴蝶結」」；什麼都沒戴是空字串
export function wornNames(look) {
    const l = sanitizeLook(look);
    return CATEGORIES.filter(c => l[c.key] > 0).map(c => `${c.name}「${c.items[l[c.key]].name}」`).join('、');
}

// 這身衣服的文字描述（模型看不到小人的圖，只看得到這段字；畫面上也用它）：
// 「藍鼠條紋 T 恤、墨黑短裙、生成白球鞋、白短襪、朱紅棒球帽」
export function describeOutfit(look) {
    const l = sanitizeLook(look), col = i => OUTFIT_COLOR_NAMES[i];
    const dress = l.top === 2 || l.top === 6; // 浴衣、洋裝是一整件，沒有下身
    return [
        `${col(l.topColor)}${l.topPattern ? PATTERNS[l.topPattern] : ''}${TOPS[l.top]}`,
        dress ? '' : `${col(l.bottomColor)}${BOTTOMS[l.bottom]}`,
        `${col(l.shoeColor)}${SHOES[l.shoes]}${l.socks ? '、' + SOCKS[l.socks] : ''}`,
        l.headgear ? `${col(l.gearColor)}${HEADGEAR[l.headgear]}` : '', l.neckwear ? NECKWEAR[l.neckwear] : '', l.bag ? BAGS[l.bag] : ''
    ].filter(Boolean).join('、');
}

// 整個人的外貌與打扮（臉、髮、衣、飾）的文字描述
export function describeLook(look) {
    const l = sanitizeLook(look);
    return [
        `${SKIN_NAMES[l.skin]}膚色，${EYE_COLOR_NAMES[l.eyeColor]}色${EYES[l.eyes]}、${BROWS[l.brows]}眉、${MOUTHS[l.mouth]}${l.blush ? '、' + BLUSH[l.blush] + '腮紅' : ''}${l.mark ? '、' + MARKS[l.mark] : ''}`,
        `${HAIR_COLOR_NAMES[l.hairColor]}色${HAIR_STYLES[l.hair]}（${BANGS[l.bangs]}${l.hairTip ? '、髮尾挑染' + HAIR_TIP_NAMES[l.hairTip] : ''}）`,
        describeOutfit(l)
    ].join('；');
}

export const stageGroup = id => (['stranger', 'friend', 'close'].includes(id) ? id : 'lover'); // 訂婚、已婚和交往中一樣親密

// ───── 角色幫你挑禮物 ─────
export function buildPickPrompt({ charName, userName, category, choices, stage, affection, userLook = '' }) {
    return [
        '# 挑選禮物',
        `你是「${charName}」，現在要親手為「${userName || '對方'}」挑一份${category.name}當禮物。你們的關係是${stage.name}（好感度 ${affection}/100）。${stage.hint}`,
        userLook ? `對方現在的打扮：${userLook}。` : '',
        '只能從下面的清單挑一個；依你的個性、你們的關係、對方的樣子決定，不一定要挑最特別的。',
        choices.map((ch, i) => `${i + 1}. ${ch.item.name}（${ch.item.desc}）`).join('\n'),
        '',
        '## 輸出',
        '用（）描寫動作，用「」說一兩句送禮時的話（不超過 60 字），貼近你的個性；描寫保持含蓄。',
        '最後另起一行輸出兩個標籤（對方看不到）：',
        '<pick>你挑的編號</pick>',
        '<affection>0 到 3 的整數，這份禮物讓你們的關係進展多少</affection>'
    ].filter(Boolean).join('\n');
}

// 取出挑的是哪一個、送禮的話、好感增減（沒給就 +1）。編號對不上就用名字找；都找不到是 null
export function parsePick(raw, choices) {
    const text = String(raw ?? '');
    const tag = /<pick>\s*(\d+)\s*<\/pick>/i.exec(text);
    const choice = (tag && choices[Number(tag[1]) - 1]) || choices.find(ch => text.includes(ch.item.name)) || null;
    const a = /<affection>\s*([+-]?\d+)\s*<\/affection>/i.exec(text);
    const line = text.replace(/<(pick|affection|mood)>[\s\S]*?<\/\1>/gi, '')
        .replace(/<\/?(pick|affection)>?\s*[+-]?\d*/gi, '').replace(/<\/?mood>?/gi, '') // 被截斷的標籤連同裡面的數字一起清掉
        .replace(/\n{3,}/g, '\n\n').trim();
    return { choice, line, delta: a ? Math.max(0, Math.min(3, Number(a[1]))) : 1 };
}

// 沒有 AI（或 AI 沒挑出來）時：同一天固定挑同一個
export const fallbackPick = (charId, choices, day) => choices[hashStr(`${charId}|${day}`) % choices.length];

export function pickLine(stageId, charName, itemName) {
    return {
        stranger: `（${charName}別開視線，把東西遞過來）「這個……我覺得${itemName}很適合你。別誤會，只是剛好看到。」`,
        friend: `（${charName}笑著把${itemName}遞給你）「看到就想到你，收下吧？我覺得你一定適合。」`,
        close: `（${charName}耳根有點紅，小聲說）「我挑了很久……${itemName}，希望你喜歡。」`,
        lover: `（${charName}靠近一點，親手替你弄好${itemName}）「嗯，果然很適合你。以後也想繼續替你挑東西。」`
    }[stageGroup(stageId)];
}

// ───── 你幫角色挑衣服，角色的反應 ─────
// 每個角色有一個固定的「最喜歡的顏色」，沒有 AI 時拿來決定反應
export const favoriteColor = charId => hashStr(`${charId}|color`) % OUTFIT_COLOR_NAMES.length;

export function buildReactPrompt({ charName, userName, outfitText, stage, affection }) {
    return [
        '# 對方幫你挑了衣服',
        `「${userName || '對方'}」替你換了新的打扮：${outfitText}。你們的關係是${stage.name}（好感度 ${affection}/100）。${stage.hint}`,
        '依你的個性、喜好與你們的關係，自然地反應：喜歡、害羞、吐槽都可以，但要符合現在的關係，不必每次都誇。',
        '',
        '## 輸出',
        `用（）描寫動作，用「」說一兩句話（不超過 50 字）；你是「${charName}」，描寫保持含蓄。`,
        '最後另起一行輸出（對方看不到）：<affection>-2 到 3 的整數，你對這身打扮的喜歡程度</affection>'
    ].join('\n');
}

export function fallbackReaction(stageId, charName, liked) {
    const g = stageGroup(stageId);
    const text = {
        stranger: liked ? `（${charName}低頭看了看自己）「……這個顏色還不錯。謝謝你挑。」` : `（${charName}愣了一下）「嗯，這樣啊。……還行。」`,
        friend: liked ? `（${charName}轉了半圈）「哇，你的眼光不錯嘛！這件我很喜歡。」` : `（${charName}笑出聲）「你挑的我當然穿。不過下次我想自己選顏色喔。」`,
        close: liked ? `（${charName}臉有點紅）「你怎麼知道我喜歡這個顏色……」` : `（${charName}小聲說）「你挑的，我就穿著。……有點害羞。」`,
        lover: liked ? `（${charName}轉了一圈）「怎麼樣？你挑的，我最喜歡了。」` : `（${charName}笑著靠近）「只要是你挑的，我都喜歡。」`
    }[g];
    return { text, delta: liked ? 2 : g === 'stranger' ? 0 : 1 };
}
