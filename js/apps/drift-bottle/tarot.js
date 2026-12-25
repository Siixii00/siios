// 漂流瓶的占卜內容（沒有畫面、沒有資料庫，方便測試）：22 張大阿爾克那的內建牌義、AI 回覆的解讀、提示詞。
import { extractJson } from '../../core/json-extract.js';
import { stripReasoning } from '../../core/reasoning-filter.js';

// [牌名, 正位牌義, 正位建議, 逆位牌義, 逆位建議]
const TABLE = [
    ['愚者', '新的開始、冒險、相信直覺', '想試的事，先踏出一小步。', '衝動、猶豫不定、準備不足', '出發前先看一眼腳下，想清楚再走。'],
    ['魔術師', '行動力、手邊資源齊全', '需要的東西大多已在手上，動手做吧。', '分心、空有想法、被表象迷惑', '一次專心做一件事，先把它做完。'],
    ['女祭司', '直覺、沉靜、還沒揭曉的事', '先安靜觀察，答案會自己浮出來。', '忽略內心聲音、心事藏太深', '聽聽自己真正的感覺，也可以說給信任的人聽。'],
    ['皇后', '豐盛、滋養、享受生活', '好好照顧自己和身邊的人。', '照顧別人忘了自己、停滯', '今天先把一點時間留給自己。'],
    ['皇帝', '穩定、規劃、承擔責任', '訂好步驟，照著一步步做。', '控制欲、僵化、缺乏紀律', '放鬆一點掌控，或補上一條自己的小規矩。'],
    ['教皇', '傳統、指引、向前人學習', '找有經驗的人聊聊，會有收穫。', '框架束縛、想走自己的路', '想想哪些規矩是真的需要遵守的。'],
    ['戀人', '連結、契合、重要的選擇', '照著自己看重的價值做選擇。', '意見分歧、猶豫、價值觀不合', '先把彼此在意的事說清楚。'],
    ['戰車', '前進、意志力、掌握方向', '目標定了就往前走。', '失控、原地打轉、急躁', '停一下，重新確認方向。'],
    ['力量', '溫柔的勇氣、耐心', '用耐心和溫柔化解眼前的難題。', '自我懷疑、情緒起伏、逞強', '累了就休息，不必硬撐。'],
    ['隱者', '獨處思考、尋找答案', '給自己一段安靜的時間。', '孤立自己、鑽牛角尖', '找個人說說話，別一個人悶著。'],
    ['命運之輪', '轉機、時機到了', '機會來的時候接住它。', '時運不順、抗拒改變、重蹈覆轍', '看看哪件事一直重複，這次換個做法。'],
    ['正義', '公平、理性判斷、因果', '把事實攤開來，照道理決定。', '偏頗、逃避責任、不公', '檢查自己有沒有只看到一邊。'],
    ['倒吊人', '換個角度看、暫停、放下', '先不急著動，換個角度想。', '白白犧牲、拖延、不肯放手', '想想這份堅持還值不值得。'],
    ['死神', '結束與重生、告別舊事', '讓過去的事結束，新的才進得來。', '抗拒結束、拖著不放', '小小地整理一件早該結束的事。'],
    ['節制', '平衡、調和、耐心', '步調放穩，慢慢調整就好。', '失衡、過度、急於求成', '哪裡太多就減一點。'],
    ['惡魔', '誘惑、執著、被慾望牽著走', '留意讓你停不下來的事。', '掙脫束縛、看清問題', '你有能力放開，從一個小習慣開始。'],
    ['高塔', '突然的變化、舊結構崩解', '先穩住自己，變動之後能重新蓋起來。', '迴避崩壞、延後的變動', '早點面對，代價會比較小。'],
    ['星星', '希望、療癒、靈感', '保持期待，事情正在慢慢好起來。', '失望、信心不足', '回想一件做得好的事，給自己一點信心。'],
    ['月亮', '不安、模糊、潛意識', '看不清楚時，先別急著下結論。', '迷霧散去、看清真相', '疑慮正在解開，相信你看到的事實。'],
    ['太陽', '快樂、成功、坦率', '大方分享你的好心情。', '熱情降溫、過度樂觀', '期待放務實一點，快樂還在。'],
    ['審判', '覺醒、回顧、做出決定', '回頭看看走過的路，然後做決定。', '自我批判、遲遲不決', '對自己寬容一點，先做出第一個決定。'],
    ['世界', '完成、圓滿、新的循環', '好好慶祝完成的事，再開始下一段。', '差臨門一腳、尚未完成', '把最後那一步補上。']
];

export const CARDS = TABLE.map(([name, upM, upA, revM, revA]) => ({
    name,
    up: { meaning: upM, advice: upA },
    rev: { meaning: revM, advice: revA }
}));

export function cardReading(name, upright) {
    const card = CARDS.find(c => c.name === name) || CARDS[0];
    return { ...(upright ? card.up : card.rev) };
}

const asText = v => typeof v === 'string' ? v.trim() : Array.isArray(v) && v.every(x => typeof x === 'string') ? v.join('、').trim() : '';

// 把 AI 的回覆變成 { meaning, advice }；不能用（空的、只有思考過程、被截斷的 JSON）回傳 null
export function readingFromReply(content, name, upright) {
    const base = cardReading(name, upright);
    const json = extractJson(content);
    if (json && typeof json === 'object') {
        const meaning = asText(json.meaning), advice = asText(json.advice);
        if (!meaning && !advice) return null;
        return { meaning: meaning || base.meaning, advice: advice || base.advice };
    }
    const text = stripReasoning(content).replace(/```[\w-]*/g, '').trim();
    if (!text || /^[{[]|"(meaning|advice)"\s*:/.test(text)) return null;
    return { meaning: base.meaning, advice: text.slice(0, 300) };
}

export function userPromptFor(name, upright, characterName) {
    const who = characterName
        ? `角色名稱：${characterName}\n請為此角色提供個人化的占卜解讀。`
        : '沒有指定角色，請直接為抽牌的人解讀。';
    return `抽到了「${name}」牌，${upright ? '正位' : '逆位'}。\n${who}`;
}
