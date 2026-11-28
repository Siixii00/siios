// 場景裡的「真的有東西可以選」：咖啡廳／餐廳／夜市的菜單、超市的食材、一起做飯的食譜、電視節目表。
// 每樣東西有口味標籤；角色依個性（風格）有喜歡與不喜歡的標籤，推薦與反應都靠它。純資料與純函式，不碰 DOM。
import { hashStr } from './pixel.js';
import { pickStyle, seeded } from './nails.js';
import { stageGroup } from './wardrobe.js';

// item(id, 名稱, 圖示, 價格, 標籤, 說明, 分類, 3D 擺盤 { kind, color })
const item = (group, id, name, icon, price, tags, desc, look = null) => ({ id, group, name, icon, price, tags, desc, look: look || { kind: 'plate', color: '#d9a441' } });

export const CAFE_MENU = [
    item('飲品', 'latte', '拿鐵', '☕', 120, ['熱', '濃郁'], '綿密的奶泡，咖啡香很柔和', { kind: 'cup', color: '#c8a58a' }),
    item('飲品', 'americano', '冰美式', '🧊', 90, ['冰', '清淡'], '乾淨清爽的黑咖啡', { kind: 'cup', color: '#3b2a22' }),
    item('飲品', 'matcha', '抹茶歐蕾', '🍵', 130, ['熱', '甜', '清淡'], '微苦的抹茶配上牛奶', { kind: 'cup', color: '#8fb58a' }),
    item('飲品', 'caramel', '焦糖瑪奇朵', '🥛', 140, ['熱', '甜', '濃郁'], '淋了一圈焦糖醬', { kind: 'cup', color: '#d9a07a' }),
    item('飲品', 'fruittea', '水果茶', '🍹', 120, ['冰', '甜', '清淡'], '滿滿的當季水果', { kind: 'cup', color: '#f08a78' }),
    item('飲品', 'cocoa', '熱可可', '🍫', 110, ['熱', '甜', '濃郁'], '上面有一朵棉花糖', { kind: 'cup', color: '#7a4a38' }),
    item('甜點', 'tiramisu', '提拉米蘇', '🍰', 160, ['甜', '濃郁'], '咖啡酒香的經典甜點', { kind: 'cake', color: '#c8a58a' }),
    item('甜點', 'strawberry', '草莓蛋糕', '🍓', 150, ['甜', '可愛'], '粉紅色的鮮奶油與草莓', { kind: 'cake', color: '#f7a8c4' }),
    item('甜點', 'cheesecake', '重乳酪蛋糕', '🧀', 150, ['濃郁', '甜'], '厚實的乳酪味', { kind: 'cake', color: '#f6e08a' }),
    item('甜點', 'scone', '司康', '🥐', 110, ['酥脆', '清淡'], '外酥內軟，配果醬', { kind: 'plate', color: '#d9a441' }),
    item('甜點', 'canele', '可麗露', '🍮', 100, ['酥脆', '甜'], '焦脆的外殼，裡面有蘭姆酒香', { kind: 'plate', color: '#7a4a38' }),
    item('甜點', 'waffle', '鬆餅', '🧇', 170, ['甜', '熱'], '現烤的，淋上楓糖漿', { kind: 'plate', color: '#e6c15a' }),
    item('輕食', 'sandwich', '起司火腿三明治', '🥪', 140, ['鹹', '熱'], '烤得微焦的吐司', { kind: 'plate', color: '#d9b36a' }),
    item('輕食', 'salad', '嫩雞沙拉', '🥗', 160, ['清淡', '肉'], '清爽的生菜與雞胸肉', { kind: 'plate', color: '#7bb77e' })
];

export const RESTAURANT_MENU = [
    item('前菜', 'greens', '清爽生菜沙拉', '🥗', 180, ['清淡', '素'], '和風醬汁，很開胃', { kind: 'plate', color: '#7bb77e' }),
    item('前菜', 'fry', '炸物拼盤', '🍤', 260, ['酥脆', '鹹'], '現炸的，可以分著吃', { kind: 'plate', color: '#d9a441' }),
    item('前菜', 'sashimi', '生魚片拼盤', '🐟', 380, ['海鮮', '清淡', '冰'], '當天現切的新鮮魚片', { kind: 'plate', color: '#f08a78' }),
    item('主餐', 'seabass', '香煎鱸魚', '🐟', 520, ['海鮮', '清淡'], '皮煎得很脆，配檸檬奶油醬', { kind: 'plate', color: '#e9e4da' }),
    item('主餐', 'beef', '紅酒燉牛肉', '🥩', 580, ['肉', '濃郁', '熱'], '燉了四個小時，入口即化', { kind: 'bowl', color: '#7a2f2f' }),
    item('主餐', 'pasta', '奶油蘑菇義大利麵', '🍝', 360, ['濃郁', '素', '熱'], '奶香很重的白醬', { kind: 'plate', color: '#f6e08a' }),
    item('主餐', 'hotpot', '麻辣小火鍋', '🍲', 420, ['辣', '熱', '肉'], '一人份的小鍋，很過癮', { kind: 'bowl', color: '#c0392b' }),
    item('主餐', 'karaage', '唐揚雞飯', '🍗', 330, ['酥脆', '鹹', '肉'], '外酥內多汁的炸雞配白飯', { kind: 'plate', color: '#d9a441' }),
    item('主餐', 'curry', '蔬菜咖哩', '🍛', 340, ['辣', '素', '熱'], '香料很足的蔬菜咖哩', { kind: 'bowl', color: '#c8923a' }),
    item('湯品', 'pumpkin', '南瓜濃湯', '🎃', 160, ['甜', '熱', '素'], '綿密香甜', { kind: 'bowl', color: '#e69a3a' }),
    item('湯品', 'miso', '味噌湯', '🍜', 120, ['清淡', '熱'], '很溫暖的一碗湯', { kind: 'bowl', color: '#c8a58a' }),
    item('甜點', 'pudding', '焦糖布丁', '🍮', 150, ['甜', '可愛'], '晃一晃會抖的那種', { kind: 'cake', color: '#e6c15a' }),
    item('甜點', 'lava', '熔岩巧克力蛋糕', '🍫', 220, ['甜', '濃郁', '熱'], '切開會流出巧克力', { kind: 'cake', color: '#5a3a2a' }),
    item('甜點', 'matchaice', '抹茶冰淇淋', '🍨', 140, ['甜', '冰', '清淡'], '微苦微甜', { kind: 'cake', color: '#8fb58a' }),
    item('飲品', 'sparkling', '氣泡水', '🫧', 80, ['冰', '清淡'], '加了一片檸檬', { kind: 'cup', color: '#cfe3f3' }),
    item('飲品', 'wine', '紅酒', '🍷', 320, ['濃郁'], '一杯就好，慢慢喝', { kind: 'cup', color: '#7a2f3f' }),
    item('飲品', 'lemontea', '檸檬紅茶', '🍋', 100, ['冰', '甜', '清淡'], '酸酸甜甜', { kind: 'cup', color: '#e6a43a' })
];

export const MARKET_MENU = [
    item('小吃', 'chicken', '鹽酥雞', '🍗', 80, ['酥脆', '鹹', '辣'], '撒滿胡椒粉，趁熱吃', { kind: 'plate', color: '#d9a441' }),
    item('小吃', 'corn', '烤玉米', '🌽', 50, ['鹹', '甜', '熱'], '刷了醬油，香味飄很遠', { kind: 'plate', color: '#f0c040' }),
    item('小吃', 'sausage', '大腸包小腸', '🌭', 70, ['肉', '鹹'], '糯米腸包香腸', { kind: 'plate', color: '#c8786a' }),
    item('小吃', 'oyster', '蚵仔煎', '🍳', 70, ['海鮮', '鹹'], '甜辣醬很搭', { kind: 'plate', color: '#e6c15a' }),
    item('小吃', 'tofu', '臭豆腐', '🧆', 60, ['辣', '鹹'], '聞起來臭、吃起來香', { kind: 'plate', color: '#8a5a3a' }),
    item('小吃', 'squid', '烤魷魚', '🦑', 90, ['海鮮', '鹹', '辣'], '烤到微焦', { kind: 'plate', color: '#c0392b' }),
    item('小吃', 'luwei', '滷味', '🍢', 100, ['鹹', '辣'], '自己夾，老闆秤重', { kind: 'bowl', color: '#7a4a2a' }),
    item('甜的', 'bubbletea', '珍珠奶茶', '🧋', 60, ['甜', '冰'], '珍珠 Q 彈', { kind: 'cup', color: '#c8a58a' }),
    item('甜的', 'sweetpotato', '地瓜球', '🍠', 50, ['甜', '酥脆'], '外酥內 Q', { kind: 'plate', color: '#e69a3a' }),
    item('甜的', 'candy', '糖葫蘆', '🍡', 50, ['甜', '可愛'], '紅通通的，晶瑩剔透', { kind: 'skewer', color: '#c8365a' }),
    item('甜的', 'eggcake', '雞蛋糕', '🥮', 40, ['甜', '熱'], '一小袋一小袋的', { kind: 'plate', color: '#f0c040' }),
    item('甜的', 'shavedice', '芒果冰沙', '🍧', 90, ['冰', '甜'], '堆得高高的', { kind: 'cake', color: '#f0a840' })
];

export const GROCERY = [
    item('蔬菜', 'cabbage', '高麗菜', '🥬', 30, ['清淡', '素'], ''), item('蔬菜', 'tomato', '番茄', '🍅', 40, ['清淡', '素'], ''),
    item('蔬菜', 'onion', '洋蔥', '🧅', 25, ['素'], ''), item('蔬菜', 'potato', '馬鈴薯', '🥔', 35, ['素'], ''),
    item('蔬菜', 'mushroom', '蘑菇', '🍄', 50, ['素', '濃郁'], ''), item('蔬菜', 'spinach', '菠菜', '🥬', 35, ['清淡', '素'], ''),
    item('肉品', 'chickenleg', '雞腿肉', '🍗', 120, ['肉'], ''), item('肉品', 'beefslice', '牛肉片', '🥩', 220, ['肉', '濃郁'], ''),
    item('肉品', 'porkbelly', '豬五花', '🥓', 150, ['肉', '濃郁'], ''), item('肉品', 'bacon', '培根', '🥓', 100, ['肉', '鹹'], ''),
    item('海鮮', 'salmon', '鮭魚', '🐟', 260, ['海鮮', '清淡'], ''), item('海鮮', 'shrimp', '蝦子', '🍤', 200, ['海鮮'], ''),
    item('主食', 'rice', '白米', '🍚', 80, ['清淡'], ''), item('主食', 'spaghetti', '義大利麵', '🍝', 60, [], ''),
    item('主食', 'egg', '雞蛋', '🥚', 60, [], ''), item('主食', 'flour', '麵粉', '🌾', 40, [], ''),
    item('調味', 'curryblock', '咖哩塊', '🍛', 70, ['辣'], ''), item('調味', 'cheese', '起司', '🧀', 90, ['濃郁'], ''), item('調味', 'butter', '奶油', '🧈', 70, ['濃郁'], ''),
    item('甜點料', 'strawberryfruit', '草莓', '🍓', 150, ['甜', '可愛'], ''), item('甜點料', 'chocolate', '巧克力', '🍫', 100, ['甜', '濃郁'], '')
];
const G = id => GROCERY.find(g => g.id === id);

// 食譜：needs 是每種食材要幾份（調味料像鹽、醬油家裡一定有，不算）
export const RECIPES = [
    { id: 'instant', name: '加蛋的泡麵', icon: '🍜', needs: {}, tags: ['鹹', '熱'], desc: '家裡永遠有的那一包，沒有食材的時候也能做' },
    { id: 'tomatoegg', name: '番茄炒蛋', icon: '🍳', needs: { tomato: 1, egg: 2 }, tags: ['清淡', '素'], desc: '最家常的一道，酸酸甜甜' },
    { id: 'curryrice', name: '咖哩雞飯', icon: '🍛', needs: { chickenleg: 1, onion: 1, potato: 1, curryblock: 1, rice: 1 }, tags: ['辣', '肉', '熱'], desc: '整間屋子都是咖哩香' },
    { id: 'creampasta', name: '奶油蘑菇義大利麵', icon: '🍝', needs: { spaghetti: 1, mushroom: 1, butter: 1, cheese: 1 }, tags: ['濃郁', '素'], desc: '奶香滿滿的白醬麵' },
    { id: 'salmon', name: '奶油煎鮭魚', icon: '🐟', needs: { salmon: 1, butter: 1, spinach: 1 }, tags: ['海鮮', '清淡'], desc: '外皮焦香，魚肉嫩嫩的' },
    { id: 'friedrice', name: '蛋炒飯', icon: '🍚', needs: { rice: 1, egg: 2 }, tags: ['鹹', '熱'], desc: '粒粒分明，一人一盤' },
    { id: 'pancake', name: '鬆餅', icon: '🧇', needs: { flour: 1, egg: 1, butter: 1 }, tags: ['甜', '熱'], desc: '假日早午餐' },
    { id: 'sweet', name: '巧克力草莓', icon: '🍫', needs: { chocolate: 1, strawberryfruit: 1 }, tags: ['甜', '可愛'], desc: '融化的巧克力沾上草莓' },
    { id: 'bacondish', name: '培根蛋義大利麵', icon: '🥓', needs: { spaghetti: 1, bacon: 1, egg: 1, cheese: 1 }, tags: ['鹹', '濃郁', '肉'], desc: '卡波納拉風' }
];
export const recipeNeeds = r => Object.entries(r.needs).map(([id, n]) => ({ id, n, name: G(id)?.name || id }));
export const canCook = (r, pantry) => Object.entries(r.needs).every(([id, n]) => (pantry?.[id] || 0) >= n);
export const missingFor = (r, pantry) => recipeNeeds(r).filter(x => (pantry?.[x.id] || 0) < x.n).map(x => `${x.name}×${x.n - (pantry?.[x.id] || 0)}`);
export function cook(pantry, r) { // 回傳用掉食材之後的儲藏
    const out = { ...pantry };
    for (const [id, n] of Object.entries(r.needs)) { out[id] = (out[id] || 0) - n; if (out[id] <= 0) delete out[id]; }
    return out;
}
export function addToPantry(pantry, cart) { // cart: { id: 份數 }
    const out = { ...pantry };
    for (const [id, n] of Object.entries(cart)) if (G(id) && n > 0) out[id] = (out[id] || 0) + Math.min(20, n);
    return out;
}
export const sanitizePantry = raw => Object.fromEntries(Object.entries(raw && typeof raw === 'object' ? raw : {}).filter(([id, n]) => G(id) && Number.isInteger(n) && n > 0).map(([id, n]) => [id, Math.min(99, n)]));

// ───── 電視節目表（每天、每個時段會換；節目名稱是虛構的）─────
const TV_GENRES = [
    { genre: '連續劇', tags: ['浪漫', '劇情'], titles: ['再一次遇見你', '雨天的車站', '三月的信', '隔壁的你'], desc: '一集接一集，會讓人忍不住看下去' },
    { genre: '綜藝', tags: ['喜劇', '輕鬆'], titles: ['週末大挑戰', '誰是美食王', '笑到不行', '猜猜我是誰'], desc: '輕鬆好笑，什麼都不用想' },
    { genre: '動畫', tags: ['動畫', '溫馨'], titles: ['森林裡的郵差', '雲上的小鎮', '魔法麵包店', '星星旅行社'], desc: '溫柔又有點療癒' },
    { genre: '紀錄片', tags: ['知識', '清淡'], titles: ['深海的聲音', '一座城市的夜', '麵包的故事', '候鳥的旅程'], desc: '安靜地看，順便聊聊感想' },
    { genre: '懸疑劇', tags: ['懸疑', '劇情'], titles: ['最後一班電車', '失蹤的第七天', '午夜來電', '鏡中人'], desc: '情節很緊，會忍不住靠近對方' },
    { genre: '電影台', tags: ['劇情', '浪漫'], titles: ['週日午後電影院', '經典重映夜', '深夜電影'], desc: '正在播一部老電影' }
];
export function tvGuide(day = '', slotId = '', n = 5) {
    const rng = seeded(hashStr(`${day}|${slotId}|tv`));
    const shuffled = [...TV_GENRES].sort(() => rng() - 0.5).slice(0, n);
    return shuffled.map((g, i) => ({ id: `tv${i}-${g.genre}`, group: g.genre, name: `《${g.titles[Math.floor(rng() * g.titles.length)]}》`, icon: '📺', price: 0, tags: g.tags, desc: g.desc }));
}

// ───── 口味：角色依風格喜歡與不喜歡的標籤 ─────
export const TASTES = {
    gentle: { like: ['甜', '清淡', '熱', '溫馨', '素'], dislike: ['辣', '酥脆'] },
    cool: { like: ['鹹', '肉', '濃郁', '劇情', '知識', '懸疑'], dislike: ['甜', '可愛'] },
    lively: { like: ['辣', '酥脆', '冰', '可愛', '喜劇', '輕鬆', '動畫'], dislike: ['清淡', '素'] },
    romantic: { like: ['甜', '可愛', '濃郁', '浪漫', '愛情'], dislike: ['辣', '知識'] },
    mystic: { like: ['辣', '鹹', '肉', '懸疑', '濃郁', '劇情'], dislike: ['可愛', '甜', '溫馨'] },
    artsy: { like: ['清淡', '素', '甜', '知識', '劇情', '動畫', '浪漫'], dislike: ['辣', '濃郁', '酥脆'] }
};
export const styleOf = personality => pickStyle(personality);

// 這幾樣東西合不合角色的口味：-1 到 1
export function tasteScore(items, style) {
    const t = TASTES[style.id] || TASTES.gentle;
    let s = 0, n = 0;
    for (const it of items) for (const tag of it.tags || []) { n++; if (t.like.includes(tag)) s += 1; else if (t.dislike.includes(tag)) s -= 1; }
    return n ? Math.max(-1, Math.min(1, s / Math.max(2, n * 0.6))) : 0;
}

// 沒有 AI 時，角色從選單裡挑 n 樣：口味分數高的優先，同一天固定；分類盡量不重複
export function recommend(items, style, n, { charId = '', day = '' } = {}) {
    const rng = seeded(hashStr(`${charId}|${day}|rec`));
    const scored = items.map(it => ({ it, s: tasteScore([it], style) + rng() * 0.4 })).sort((a, b) => b.s - a.s);
    const picks = [], groups = new Set();
    for (const { it } of scored) { if (picks.length >= n) break; if (!groups.has(it.group)) { picks.push(it); groups.add(it.group); } }
    for (const { it } of scored) { if (picks.length >= n) break; if (!picks.includes(it)) picks.push(it); }
    return picks;
}

// 你選了東西（為自己或為角色），角色的反應：{ text, delta }（沒有 AI 時）
export function fallbackReaction({ items, style, charName = '角色', stageId = 'friend', forChar = false, what = '這個' }) {
    const sc = tasteScore(items, style), liked = sc > 0.25, disliked = sc < -0.25, g = stageGroup(stageId);
    const names = items.map(i => i.name).join('、');
    const text = {
        stranger: liked ? `（${charName}微微點頭）「${names}……還不錯。」` : disliked ? `（${charName}頓了一下）「……我其實不太吃這個，不過沒關係。」` : `（${charName}看了看）「嗯，可以。」`,
        friend: liked ? `（${charName}眼睛一亮）「欸，你怎麼知道我喜歡${items[0].name}！」` : disliked ? `（${charName}笑著皺了皺眉）「${items[0].name}喔……我比較不行，下次我來點給你。」` : `（${charName}笑了笑）「好啊，就${what}吧。」`,
        close: liked ? `（${charName}有點開心）「你記得我喜歡這個……謝謝。」` : disliked ? `（${charName}小聲說）「其實我不太愛這個……但是你點的，我會吃。」` : `（${charName}靠近了一點）「跟你一起吃，什麼都好。」`,
        lover: liked ? `（${charName}笑得很溫柔）「你真的很懂我。這個我最喜歡了。」` : disliked ? `（${charName}捏了捏你的手）「這個我不太行，不過你想吃的話，我陪你。」` : `（${charName}看著你）「有你在，吃什麼都好吃。」`
    }[g];
    return { text, delta: liked ? 2 : disliked ? 0 : 1 };
}

// ───── 提示詞 ─────
const listText = items => items.map((it, i) => `${i + 1}. ${it.name}（${it.group}${it.tags?.length ? '・' + it.tags.join('、') : ''}${it.price ? `・$${it.price}` : ''}）${it.desc ? ' ' + it.desc : ''}`).join('\n');

export function buildRecommendPrompt({ charName, userName, what, items, n, stage, affection, scene = '' }) {
    return [
        `# 替對方${what}`,
        `你是「${charName}」，正和「${userName || '對方'}」在${scene || '約會'}。請依你的個性、口味與你們的關係，從下面的清單挑 ${n} 樣推薦給對方（可以挑你自己也想吃的）。`,
        `你們的關係：${stage.name}（好感度 ${affection}/100）。${stage.hint}`,
        '', '## 清單', listText(items), '',
        '## 輸出',
        '用（）描寫動作，用「」說一兩句推薦的話（不超過 70 字），貼近你的個性。',
        `最後另起一行輸出：<picks>你挑的編號，用逗號分開，共 ${n} 個</picks>`
    ].join('\n');
}

export function parsePicks(raw, items, n) {
    const text = String(raw ?? '');
    const m = /<picks>\s*([\d,，、\s]+)\s*<\/picks>/i.exec(text);
    const picked = [];
    if (m) for (const x of m[1].split(/[,，、\s]+/).filter(Boolean)) { const it = items[Number(x) - 1]; if (it && !picked.includes(it)) picked.push(it); }
    if (!picked.length) for (const it of items) if (text.includes(it.name) && !picked.includes(it)) picked.push(it);
    const line = text.replace(/<picks>[\s\S]*?<\/picks>/gi, '').replace(/<\/?picks>?\s*[\d,，、\s]*/gi, '').replace(/\n{3,}/g, '\n\n').trim();
    return { items: picked.slice(0, n), line };
}

export function buildReactPrompt({ charName, userName, what, items, stage, affection, forChar = false }) {
    return [
        forChar ? `# 對方替你選了${what}` : `# 對方選了${what}`,
        `「${userName || '對方'}」${forChar ? '替你' : ''}選了：${listText(items)}`,
        `你們的關係是${stage.name}（好感度 ${affection}/100）。${stage.hint}`,
        '依你的個性、口味與你們的關係，自然地反應：喜歡、不太愛、害羞都可以，要真心，不必每次都誇。',
        '', '## 輸出',
        `用（）描寫動作，用「」說話（不超過 60 字）；你是「${charName}」，描寫保持含蓄。`,
        '最後另起一行輸出：<affection>-1 到 3 的整數，這次選擇讓你們的關係進展多少</affection>'
    ].join('\n');
}
export function parseReaction(raw) {
    const text = String(raw ?? '');
    const a = /<affection>\s*([+-]?\d+)\s*<\/affection>/i.exec(text);
    const line = text.replace(/<(affection|mood)>[\s\S]*?<\/\1>/gi, '').replace(/<\/?(affection|mood)>?\s*[+-]?\d*/gi, '').replace(/\n{3,}/g, '\n\n').trim();
    return { line, delta: a ? Math.max(-1, Math.min(3, Number(a[1]))) : null };
}

export const total = items => items.reduce((n, it) => n + (it.price || 0), 0);
export const orderText = items => items.map(i => `${i.icon}${i.name}`).join('、');
