// 角色行程的存取與生成流程。不直接依賴資料庫與 AI（都由呼叫端傳進來），所以可以用假的資料庫與假的 AI 測試；
// 真正的接線在 char-schedule-live.js。資料：{ [角色 id]: { days: { 'YYYY-MM-DD': { entries, report, tries, genAt, carded, remembered } } } }
import {
    localParts, daysToGenerate, buildGenerateMessages, parseDays, mergeDay, pruneDays, normalizeWork, userEntry, toMin,
    buildSuggestMessages, parseSuggest, describeStatus, describeDay, cardOf, memoryText, MAX_TRIES
} from './char-schedule.js';

export const KEY = 'char_schedules';

// deps：kv { get, set }、complete(messages, options) → 文字、hasApi() → boolean、contextFor(charId) → { systemPrompt, userName }、
// remember({ characterId, text })、clock()、offsetMin（測試用，固定時區）
export function createSchedules({ kv, complete, hasApi = async () => true, contextFor = async () => ({}), remember = async () => {}, clock = () => Date.now(), offsetMin } = {}) {
    let queue = Promise.resolve();
    const serial = fn => { const run = queue.then(fn); queue = run.catch(() => {}); return run; };
    const inflight = new Map();

    const loadAll = async () => { const v = await kv.get(KEY); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; };
    const loadChar = async charId => { const r = (await loadAll())[charId]; return { ...(r && typeof r === 'object' ? r : {}), days: r?.days && typeof r.days === 'object' ? r.days : {} }; };
    const mutate = (charId, fn) => serial(async () => {
        const all = await loadAll(), rec = { ...(all[charId] || {}), days: { ...(all[charId]?.days || {}) } };
        const out = fn(rec);
        all[charId] = rec;
        await kv.set(KEY, all);
        return out;
    });
    const sleepOf = char => ({ start: char?.sleep_start, end: char?.sleep_end });

    async function run(char, force) {
        const work = normalizeWork(char?.work);
        if (!work) return { status: 'not_enabled', today: null };
        const now = clock(), today = localParts(now, offsetMin).day;
        const rec = await loadChar(char.id);
        if (!work.auto && !force) return { status: 'manual', days: [], today: rec.days[today] || null }; // 使用者關掉了自動生成：只有手動按鈕才會花 API
        const days = force ? [today] : daysToGenerate(rec, work, now, { offsetMin });
        if (!days.length) return { status: 'fresh', days: [], today: rec.days[today] || null };
        if (!(await hasApi())) return { status: 'no_api', days: [], today: rec.days[today] || null };

        const fixed = Object.fromEntries(days.map(d => [d, (rec.days[d]?.entries || []).filter(e => e.by === 'user')]));
        const recent = Object.entries(rec.days).filter(([d, v]) => v?.report && !days.includes(d)).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-3).map(([day, v]) => ({ day, report: v.report }));
        let parsed = null, error = '';
        try {
            const ctx = await contextFor(char.id);
            const messages = buildGenerateMessages({
                systemPrompt: ctx.systemPrompt, charName: char.name || '角色', userName: ctx.userName || '用戶', occupation: char.occupation || '',
                work, sleep: sleepOf(char), days: days.map(day => ({ day, fixed: fixed[day] })), now, offsetMin, recent
            });
            parsed = parseDays(await complete(messages, { temperature: 0.9, maxTokens: 600 + 450 * days.length }), { days, work, fixed });
            if (!parsed) error = '這次沒有排好';
        } catch (e) { error = e?.message || String(e); }

        // 寫回：成功的天存起來；失敗的天記一次（手動重新生成失敗不算）。使用者在生成途中加的行程要保留
        const got = await mutate(char.id, r => {
            const ok = [];
            for (const d of days) {
                const cur = r.days[d] || { entries: [], tries: 0 };
                const res = parsed?.[d];
                if (res) {
                    const mine = (cur.entries || []).filter(e => e.by === 'user');
                    r.days[d] = { ...cur, entries: mergeDay(res.entries.filter(e => !mine.some(u => toMin(e.start) < toMin(u.end) && toMin(u.start) < toMin(e.end))), mine), report: res.report, genAt: now, tries: 0 };
                    ok.push(d);
                } else r.days[d] = { ...cur, entries: cur.entries || [], tries: force ? cur.tries || 0 : (cur.tries || 0) + 1 };
            }
            r.days = pruneDays(r.days, today);
            return ok;
        });
        // 每天第一次生成才寫進角色記憶（重新生成不重複寫）
        for (const d of got) {
            if (rec.days[d]?.remembered) continue;
            const fresh = (await loadChar(char.id)).days[d];
            if (!fresh) continue;
            await remember({ characterId: char.id, text: memoryText(char.name || '角色', d, fresh) });
            await mutate(char.id, r => { if (r.days[d]) r.days[d] = { ...r.days[d], remembered: true }; });
        }
        return { status: got.length ? 'generated' : 'failed', days: got, error, today: (await loadChar(char.id)).days[today] || null };
    }

    // 補算：同一個角色同時只跑一次；force 是手動「重新生成今天」（會換掉 AI 排的、保留使用者加的）
    function ensure(char, { force = false } = {}) {
        const prev = inflight.get(char?.id);
        if (prev && !force) return prev;
        const p = (prev ? prev.catch(() => {}) : Promise.resolve()).then(() => run(char, force));
        const done = p.finally(() => { if (inflight.get(char?.id) === done) inflight.delete(char?.id); });
        inflight.set(char?.id, done);
        return done;
    }

    return {
        loadAll, loadChar, ensure,

        // 使用者替角色加一筆：時間重疊的 AI 行程會被取代，和另一筆使用者行程重疊就報錯
        addEntry: (charId, day, input) => mutate(charId, rec => {
            const r = userEntry(input);
            if (r.error) throw new Error(r.error);
            const a = toMin(r.entry.start), b = toMin(r.entry.end), cur = rec.days[day] || { entries: [], tries: 0 };
            const hit = e => toMin(e.start) < b && a < toMin(e.end);
            if ((cur.entries || []).some(e => e.by === 'user' && hit(e))) throw new Error('和你加的另一筆行程時間重疊了');
            rec.days[day] = { ...cur, entries: mergeDay((cur.entries || []).filter(e => e.by !== 'user' && !hit(e)), [...(cur.entries || []).filter(e => e.by === 'user'), r.entry]) };
            return r.entry;
        }),
        removeEntry: (charId, day, id) => mutate(charId, rec => {
            const cur = rec.days[day];
            if (!cur) return;
            const entries = (cur.entries || []).filter(e => e.id !== id);
            // 使用者把 AI 排的行程刪光了：下次進來不要又自動重排（要的話按「重新生成」，那個不受次數限制）
            const emptied = (cur.entries || []).some(e => e.id === id && e.by !== 'user') && !entries.some(e => e.by !== 'user');
            rec.days[day] = { ...cur, entries, ...(emptied ? { tries: MAX_TRIES } : {}) };
        }),
        markCarded: (charId, day) => mutate(charId, rec => { if (rec.days[day]) rec.days[day] = { ...rec.days[day], carded: true }; }),

        // 聊天室還沒給過的「今天的行程」卡片（會順便補算今天）。沒有就回傳 null
        async pendingCard(char) {
            const r = await ensure(char);
            const rec = r.today, day = localParts(clock(), offsetMin).day;
            return rec && rec.report && rec.entries?.length && !rec.carded ? { day, card: cardOf(char.name || '角色', rec) } : null;
        },

        // 給聊天室／約會的提示詞：用已經生成的行程，不呼叫 AI；沒設工作時間就是空字串
        async statusText(char) {
            const work = normalizeWork(char?.work);
            if (!work) return '';
            const now = clock(), rec = await loadChar(char.id);
            return describeStatus({ name: char.name || '角色', occupation: char.occupation || '', work, entries: rec.days[localParts(now, offsetMin).day]?.entries || [], now, offsetMin, sleep: sleepOf(char) });
        },

        // 給約會的提示詞：她今天的日常（約會時她人就在對方面前，所以不寫「現在在上班」）；不呼叫 AI，沒設工作時間就是空字串
        async dayText(char) {
            const work = normalizeWork(char?.work);
            if (!work) return '';
            const now = clock(), rec = await loadChar(char.id);
            return describeDay({ name: char.name || '角色', occupation: char.occupation || '', work, entries: rec.days[localParts(now, offsetMin).day]?.entries || [], now, offsetMin });
        },

        // 讓 AI 依角色建議工作時間（只回傳建議，不存檔）
        async suggestWork(char) {
            if (!(await hasApi())) return { status: 'no_api' };
            const ctx = await contextFor(char.id);
            const work = parseSuggest(await complete(buildSuggestMessages({ systemPrompt: ctx.systemPrompt, charName: char.name || '角色', occupation: char.occupation || '' }), { temperature: 0.7, maxTokens: 200 }));
            return work ? { status: 'ok', work } : { status: 'bad' };
        }
    };
}
