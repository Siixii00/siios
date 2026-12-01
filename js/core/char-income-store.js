// 角色月入的資料與 AI 分配（需要瀏覽器與 AI）。純邏輯在 char-income.js。
// 每個月第一次開 App（或在角色設定按「重新分配」）請 AI 依角色個性決定怎麼運用月入，存成這個月的計畫；
// 計畫會進聊天、約會等的提示詞（app-context-builder.js、api.js），也會把谷子店的每週零用錢換成「興趣娛樂」那一項。
// 月入沒設的角色什麼都不會發生。沒設 API 就略過；AI 回覆讀不出來，用預設比例。
import { SettingsDB, CharactersDB } from '../db.js';
import APIClient from '../api.js';
import { buildAppContext } from './app-context-builder.js';
import { loadBirthdate, isRestricted } from './age-gate.js';
import { relationStage, emptyRelation } from '../apps/dating/dating-data.js';
import { loadCharMap, patchChar } from '../apps/guzi-guide/store.js';
import { clampWeekly } from '../apps/guzi-guide/data.js';
import { rememberActivity } from './activity-memory.js';
import { weeklyFor } from './allowance.js';
import { normalizeIncome, normalizeOccupation, needsPlan, makePlan, planWithAI, buildPlanMessages, hobbyWeekly, incomeMemoryText, incomeImportance } from './char-income.js';

const KEY = 'char_income_plans';
export const MAX_PER_LAUNCH = 3; // 一次開 App 最多幫幾個角色分配，其餘下次再處理（不一次花掉太多 API）

let queue = Promise.resolve();
const serial = fn => { const run = queue.then(fn); queue = run.catch(() => {}); return run; };

export async function loadPlans() {
    const v = await SettingsDB.get(KEY);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}

// 關係階段（約會是 18+，未成年不讀）
async function stageOf(charId) {
    await loadBirthdate();
    if (isRestricted('dating')) return null;
    const saved = await SettingsDB.get('dating_relations');
    return relationStage({ ...emptyRelation(), ...(saved?.[charId] || {}) });
}

// 谷子店的每週零用錢：有月入的角色改由「興趣娛樂」換算（夾在谷子店自己的範圍），不另外有一套錢；設定 weeklyBy 讓谷子店知道不要再用 AI 自己填的數字
async function linkGuzi(charId, plan) {
    const weekly = clampWeekly(plan.alloc ? hobbyWeekly(plan.alloc.hobby) : 0);
    await patchChar(charId, () => ({ weekly, weeklyBy: 'income' }));
}
async function unlinkGuzi(charId) {
    if ((await loadCharMap())[charId]?.weeklyBy) await patchChar(charId, () => ({ weeklyBy: null }));
}

async function askAI(char, income, now) {
    const [ctx, stage] = [await buildAppContext({ characterId: char.id, userMessage: '這個月的收支安排', skipIncome: true }), await stageOf(char.id)];
    const messages = buildPlanMessages({
        systemPrompt: ctx.systemPrompt, charName: char.name || '角色', userName: ctx.user?.name || '用戶', income,
        occupation: normalizeOccupation(char.occupation), stage: stage?.name || '', giftWeekly: stage ? weeklyFor(stage.id, income) : 0, now
    });
    return planWithAI({ income, now, complete: () => APIClient.complete(messages, { temperature: 0.8, maxTokens: 600 }) });
}

// 替一個角色處理這個月的分配。force：不管這個月分配過沒有都重來（「重新分配」按鈕）。
// 回傳 { status: 'off' | 'fresh' | 'no_api' | 'planned', plan? }；AI 呼叫本身失敗（網路、額度）會丟錯，這次不存任何東西，之後再試
export function settleChar(charId, { force = false, now = Date.now() } = {}) {
    return serial(async () => {
        const char = await CharactersDB.getById(charId);
        const income = normalizeIncome(char?.monthly_income);
        const plans = await loadPlans();
        if (income === null) {
            if (plans[charId]) { delete plans[charId]; await SettingsDB.set(KEY, plans); await unlinkGuzi(charId); }
            return { status: 'off' };
        }
        if (!force && !needsPlan(income, plans[charId], now)) return { status: 'fresh', plan: plans[charId] };
        let plan;
        if (income === 0) plan = makePlan({ income: 0, source: 'none', now });
        else {
            const settings = await APIClient.getSettings();
            if (!settings.api_url || !settings.api_key) return { status: 'no_api' };
            plan = await askAI(char, income, now);
        }
        plans[charId] = plan;
        await SettingsDB.set(KEY, plans);
        await linkGuzi(charId, plan).catch(e => console.warn('[CharIncome] 谷子零用錢沒有更新：', e));
        if (plan.source === 'ai') rememberActivity({ sourceApp: 'income', characterId: charId, content: incomeMemoryText(char.name || '角色', plan), importance: incomeImportance() });
        return { status: 'planned', plan };
    });
}

// 開 App 時：幫還沒有這個月計畫的角色分配（沒設 API 就整批略過）。回傳這次分配了幾個
export async function settleAll(now = Date.now()) {
    const plans = await loadPlans();
    const due = (await CharactersDB.getAll()).filter(c => needsPlan(normalizeIncome(c.monthly_income), plans[c.id], now));
    let done = 0;
    for (const c of due) {
        if (done >= MAX_PER_LAUNCH) break;
        try {
            const r = await settleChar(c.id, { now });
            if (r.status === 'no_api') break;
            if (r.status === 'planned' && r.plan.source !== 'none') done++;
        } catch (e) { console.warn('[CharIncome] 這次沒有分配成功：', e?.message || e); }
    }
    return done;
}
