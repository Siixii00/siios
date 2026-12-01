// 角色零用錢與紅包的資料與錢包連動（需要瀏覽器）。純邏輯在 allowance.js。
// 關係階段與最近約會的時間來自約會 App 的資料（dating_relations）；約會是 18+ 內容，未成年就不會有零用錢。
import { SettingsDB, CharactersDB } from '../db.js';
import { credit } from './wallet.js';
import { loadBirthdate, getBirthdate, isRestricted } from './age-gate.js';
import { detectOccasions } from './gift-ideas.js';
import { relationStage, emptyRelation } from '../apps/dating/dating-data.js';
import { plan, claim, weeklyFor, isEligible, capLeft, emptyState, allowanceMemoryText, allowanceImportance } from './allowance.js';
import { rememberActivity } from './activity-memory.js';
import { normalizeIncome } from './char-income.js';

const KEY = 'allowance_state';
let queue = Promise.resolve();
const serial = fn => { const run = queue.then(fn); queue = run.catch(() => {}); return run; };

const loadState = async () => ({ ...emptyState(), ...((await SettingsDB.get(KEY)) || {}) });

async function loadChars(now) {
    await loadBirthdate();
    if (isRestricted('dating')) return [];
    const [chars, saved] = [await CharactersDB.getAll(), await SettingsDB.get('dating_relations')];
    const rels = saved && typeof saved === 'object' ? saved : {};
    const birthday = getBirthdate();
    return chars.filter(c => c.id).map(c => {
        const rel = { ...emptyRelation(), ...(rels[c.id] || {}) };
        return {
            id: c.id, name: c.name || '角色', stageId: relationStage(rel).id, lastDate: Number(rel.lastDate) || 0, income: normalizeIncome(c.monthly_income),
            occasions: detectOccasions({ now: new Date(now), userBirthday: birthday, anniversaryDate: c.anniversary_date || null, charName: c.name || '' })
        };
    });
}

// 目前可以收的零用錢與紅包，加上每個角色的狀態（給畫面顯示）。會順便把第一次符合資格的角色開始計時
export function loadDue(now = Date.now()) {
    return serial(async () => {
        const chars = await loadChars(now), before = await loadState();
        const { items, state } = plan(chars, before, now);
        if (JSON.stringify(state.next) !== JSON.stringify(before.next)) await SettingsDB.set(KEY, { ...before, next: state.next });
        const status = chars.map(c => ({ id: c.id, name: c.name, stageId: c.stageId, weekly: weeklyFor(c.stageId, c.income), eligible: isEligible(c, now), next: state.next[c.id] || null }));
        return { items, status, capLeft: capLeft(state, now) };
    });
}

// 收下一筆：先記下「已收」，再入帳（連點才不會收兩次）。item 來自 loadDue
export function claimItem(item, now = Date.now()) {
    return serial(async () => {
        const r = claim(await loadState(), item, now);
        await SettingsDB.set(KEY, r.state);
        const desc = item.kind === 'envelope' ? `${item.name} 的紅包（${item.label}）` : `${item.name} 給的零用錢`;
        await credit(r.amount, desc, { category: 'allowance', ref: item.charId });
        rememberActivity({ sourceApp: 'allowance', characterId: item.charId, content: allowanceMemoryText(item), importance: allowanceImportance(item) });
        return r;
    });
}
