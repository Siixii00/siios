// 角色月入的純邏輯：設定值檢查、每月分配（提示詞、解析 AI 的決定、壞掉時的預設比例）、給 AI 的背景描述、記憶文字。
// 不碰瀏覽器與資料庫（存取與 AI 呼叫在 char-income-store.js）。AI 只能「提議」分配，這裡負責把它夾成合法的：
// 每一項不能是負數、全部加總剛好等於月入。月入沒設（null）時整個功能不存在，其他系統完全不變。
import { extractJson } from './json-extract.js';

export const INCOME_MAX = 10000000;
export const OCCUPATION_MAX = 30;
export const STORY_MAX = 120;

export const CATEGORIES = [
    { id: 'rent', name: '房租水電', hint: '房租、水電瓦斯、網路與手機費' },
    { id: 'food', name: '吃飯日用', hint: '三餐、飲料、日用品' },
    { id: 'transport', name: '交通', hint: '通勤、車子、油錢' },
    { id: 'hobby', name: '興趣娛樂', hint: '興趣、遊戲、收藏，也包含逛谷子店' },
    { id: 'savings', name: '存錢投資', hint: '存款、投資、還債' },
    { id: 'gifts', name: '送禮請客', hint: '送禮與請客（給用戶、家人、朋友）' },
    { id: 'other', name: '雜項備用', hint: '醫藥、置裝、意外與備用金' }
];
const IDS = CATEGORIES.map(c => c.id);

// AI 讀不出來時的預設比例（總和 100%）
export const DEFAULT_RATIOS = { rent: 0.30, food: 0.20, transport: 0.05, hobby: 0.10, savings: 0.20, gifts: 0.05, other: 0.10 };

const fmt = n => '$' + Math.round(n).toLocaleString();
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const num = v => { const n = Number(String(v ?? '').replace(/[,，\s$＄]/g, '')); return Number.isFinite(n) ? n : 0; };

// 月入：空白或不合法 = null（不使用這個功能）；0 是「沒有收入」（合法）
export function normalizeIncome(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= 0 ? Math.min(INCOME_MAX, n) : null;
}
export const normalizeOccupation = v => clip(v, OCCUPATION_MAX);

export const monthKey = (now = Date.now()) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
export const monthLabel = (now = Date.now()) => { const d = new Date(now); return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月`; };

// 要不要（重新）分配：沒設月入不用；還沒有這個月的計畫、或月入改過，就要
export const needsPlan = (income, plan, now = Date.now()) => income !== null && (!plan || plan.month !== monthKey(now) || plan.income !== income);

// 這個月的計畫。source：'ai' AI 分配的、'default' 預設比例（AI 讀不出來）、'none' 沒有收入
export const makePlan = ({ income, alloc = null, story = '', source = 'ai', now = Date.now() }) => ({ month: monthKey(now), income, alloc, story, source, at: now });

// 把任意的分配夾成合法的：負數與讀不懂的當 0、全部加總超過月入就等比例縮小、不足的部分歸「雜項備用」，所以加總一定剛好等於月入。全部是 0 或讀不出來 → null
export function fitAllocation(raw, income) {
    if (!raw || typeof raw !== 'object' || !Number.isFinite(income) || income <= 0) return null;
    let vals = IDS.map(id => Math.max(0, Math.floor(num(raw[id]))));
    let sum = vals.reduce((a, b) => a + b, 0);
    if (sum <= 0) return null;
    if (sum > income) { vals = vals.map(v => Math.floor(v * income / sum)); sum = vals.reduce((a, b) => a + b, 0); }
    const out = Object.fromEntries(IDS.map((id, i) => [id, vals[i]]));
    out.other += income - sum;
    return out;
}

// 解析 AI 的回覆。讀不出來回傳 null
export function parsePlan(text, income) {
    const j = extractJson(text);
    if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
    const alloc = fitAllocation(j.alloc && typeof j.alloc === 'object' ? j.alloc : j, income);
    return alloc ? { alloc, story: clip(j.story, STORY_MAX) } : null;
}

// 預設比例的分配（加總剛好等於月入）
export function defaultAllocation(income) {
    const out = Object.fromEntries(IDS.map(id => [id, Math.floor(income * DEFAULT_RATIOS[id])]));
    out.other += income - IDS.reduce((s, id) => s + out[id], 0);
    return out;
}

// 請 AI 分配：complete 是「送出提示詞、回傳文字」的函式。回覆讀不出來最多再試一次，兩次都不行就用預設比例（source 'default'）。
// complete 本身丟錯（網路、額度）不處理，讓呼叫端知道這次沒做成、之後再試
export async function planWithAI({ income, complete, now = Date.now(), attempts = 2 }) {
    for (let i = 0; i < attempts; i++) {
        const parsed = parsePlan(await complete(), income);
        if (parsed) return makePlan({ income, ...parsed, source: 'ai', now });
    }
    return makePlan({ income, alloc: defaultAllocation(income), source: 'default', now });
}

// 谷子店每週零用錢的換算：興趣娛樂的三分之一花在谷子（其餘是遊戲、旅行之類），再 ÷ 一個月的週數（夾在谷子店自己的範圍由呼叫端處理；不先除三的話，幾乎每個人都會頂到上限）
export const GUZI_SHARE = 1 / 3;
export const hobbyWeekly = hobby => Math.round(Math.max(0, Number(hobby) || 0) * GUZI_SHARE * 12 / 52);

// 畫面用：有金額的類別，ratio 是占月入的比例
export const planRows = plan => (plan?.alloc && plan.income > 0
    ? CATEGORIES.filter(c => plan.alloc[c.id] > 0).map(c => ({ id: c.id, name: c.name, amount: plan.alloc[c.id], ratio: plan.alloc[c.id] / plan.income }))
    : []);

// 分配用的提示詞。stage：關係階段名稱（沒有就空字串）；giftWeekly：平常每週給用戶的零用錢（0 = 沒有）
export function buildPlanMessages({ systemPrompt = '', charName = '角色', userName = '用戶', income, occupation = '', stage = '', giftWeekly = 0, now = Date.now() }) {
    const rules = [
        '# 這個月的收支安排',
        `你是「${charName}」。${occupation ? `你的職業／處境：${occupation}。` : '沒有特別寫職業時，依你的角色設定推測。'}`,
        `${monthLabel(now)}，你的月入是 ${fmt(income)}。請依你的個性、職業、生活處境${stage ? `與你和「${userName}」的關係（目前是「${stage}」）` : ''}，決定這個月你怎麼運用這筆錢。`,
        giftWeekly > 0 ? `你平常每週會固定給「${userName}」零用錢，約 ${fmt(giftWeekly)}（約每月 ${fmt(giftWeekly * 52 / 12)}），這筆已經算在「送禮請客」裡面。` : '',
        '',
        '## 類別',
        ...CATEGORIES.map(c => `- ${c.id}：${c.name}（${c.hint}）`),
        '',
        '## 規則',
        `- 每一項是 0 到 ${income} 的整數，全部加總要剛好等於月入 ${income}。`,
        '- 要像這個角色真的會有的樣子：愛不愛存錢、會不會衝動消費、是不是月光族、家境、有沒有要養家或還款；不要每個人都一樣，也不用平均分配，有的項目可以是 0。',
        '- story：用第一人稱說一兩句這個月的錢怎麼花、心情如何（60 字內），要有你的個性，不用報出全部數字。',
        `- 這是虛擬的遊戲，不要把「${userName}」的真實金錢扯進來。`,
        '',
        '## 輸出格式（只輸出 JSON 物件，不要其他文字）',
        `{"alloc":{${IDS.map(id => `"${id}":0`).join(',')}},"story":"…"}`
    ].filter((l, i, a) => l !== '' || a[i - 1] !== '');
    return [
        { role: 'system', content: [systemPrompt, rules.join('\n')].filter(Boolean).join('\n\n') },
        { role: 'user', content: `請決定${monthLabel(now)}你怎麼運用月入。` }
    ];
}

// 給聊天、約會等的背景資訊（和共同基金一樣：自然帶到就好，不要求特地提起）。沒設月入就是空字串
export function describeIncome(char, plan, now = Date.now()) {
    const income = normalizeIncome(char?.monthly_income);
    if (income === null) return '';
    const lines = [];
    const occupation = normalizeOccupation(char?.occupation);
    if (occupation) lines.push(`職業／處境：${occupation}`);
    if (income === 0) lines.push('目前沒有固定收入（不要自己編出收入來源，依你的設定與處境自然處理）');
    else {
        lines.push(`月入約 ${fmt(income)}（這是你自己的錢，不是用戶的）`);
        if (plan?.alloc && plan.month === monthKey(now) && plan.income === income) {
            lines.push(`這個月的安排：${CATEGORIES.filter(c => plan.alloc[c.id] > 0).map(c => `${c.name} ${fmt(plan.alloc[c.id])}`).join('、')}`);
            if (plan.story) lines.push(`你自己的想法：「${plan.story}」`);
        }
    }
    lines.push('依這個財務狀況說話與做決定：寬裕或拮据、愛存錢或愛亂花，都要符合你的個性', '不要向用戶要錢，也不要自己承諾或發放真的金額給用戶（零用錢由遊戲另外處理）');
    return [`# ${char?.name || '角色'}的經濟狀況（背景資訊，自然帶到就好，不用特地提起，也不用報出確切數字）`, ...lines.map(l => '- ' + l)].join('\n');
}

// plans：char_income_plans 整包資料；char：角色。給聊天、各個 App 的提示用
export const incomePromptFor = (plans, char, now = Date.now()) => (char?.id ? describeIncome(char, plans?.[char.id], now) : '');

// 寫進角色記憶的一段話（每個月一筆，只有那個角色記得）
export function incomeMemoryText(charName, plan) {
    if (!plan || plan.income === null || plan.income === undefined) return '';
    const m = Number(plan.month.slice(5));
    if (!plan.alloc) return `${charName}${m} 月沒有固定收入。`;
    const parts = CATEGORIES.filter(c => plan.alloc[c.id] > 0).map(c => `${c.name} ${fmt(plan.alloc[c.id])}`);
    return `${charName}${m} 月月入約 ${fmt(plan.income)}，這個月的安排：${parts.join('、')}。${plan.story ? `${charName}說：「${plan.story}」` : ''}`.slice(0, 300);
}
export const incomeImportance = () => 0.4;
