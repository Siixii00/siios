// 角色自己寫 Wiki 的流程：算有沒有聊滿、問 AI、存成 Wiki 頁面、同步 Notion、通知。
// 不直接依賴資料庫與 AI（都由呼叫端傳進來），所以可以用假的資料庫與假的 AI 測試；真正的接線在 char-wiki-live.js。
import { localParts } from './char-schedule.js';
import { normalizeConfig, dueNow, nextCategory, buildMessages, parseEntry, toBlocks, pageData, CATEGORIES } from './char-wiki.js';

export const KEY_CONFIG = 'char_wiki_auto';   // 設定：總開關、幾則寫一篇、每天上限、哪些角色
export const KEY_STATE = 'char_wiki_state';   // 進度：{ day, runs, tries: { 角色 id: 次數 }, chars: { 角色 id: { since } } }

// deps：kv { get, set }、wiki { forChar(id), ensureCharPage(char), create(data), update(id, data) }、complete(messages, options) → 文字、
// hasApi()、contextFor(charId) → { systemPrompt, userName }、messagesFor(char) → 這個角色所有聊天室的訊息、
// push(record) → true（已同步）／false（沒連 Notion）／丟錯、notify(info)、clock()、offsetMin（測試用，固定時區）
export function createCharWiki({ kv, wiki, complete, hasApi = async () => true, contextFor = async () => ({}), messagesFor, push = async () => false, notify = () => {}, clock = () => Date.now(), offsetMin } = {}) {
    let busy = false;
    let queue = Promise.resolve();
    const serial = fn => { const run = queue.then(fn); queue = run.catch(() => {}); return run; };

    const loadState = async day => {
        const v = await kv.get(KEY_STATE);
        const old = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
        const chars = old.chars && typeof old.chars === 'object' ? old.chars : {};
        return old.day === day ? { day, runs: old.runs || 0, tries: old.tries || {}, chars } : { day, runs: 0, tries: {}, chars };
    };
    const mutate = (day, fn) => serial(async () => { const s = await loadState(day); fn(s); await kv.set(KEY_STATE, s); return s; });

    async function run(char, cfg) {
        const day = localParts(clock(), offsetMin).day;
        const st = await loadState(day);
        const since = st.chars[char.id]?.since || 0;
        const fresh = (await messagesFor(char))
            .filter(m => (m.role === 'user' || m.role === 'assistant') && (!m.type || m.type === 'text') && m.timestamp > since)
            .sort((a, b) => a.timestamp - b.timestamp);
        const due = dueNow({ cfg, state: st, charId: char.id, count: fresh.length, day });
        if (due !== 'ok') return { status: due };
        if (!(await hasApi())) return { status: 'no_api' }; // 沒設 API 不算失敗，設好之後就能寫

        let existing, category, parsed;
        try {
            existing = (await wiki.forChar(char.id)).filter(p => p.source_type === 'char-ai');
            category = nextCategory(existing);
            const ctx = await contextFor(char.id);
            const text = await complete(buildMessages({
                systemPrompt: ctx.systemPrompt, charName: char.name || '角色', userName: ctx.userName || '用戶', category, recent: fresh, existing
            }), { temperature: 0.85, maxTokens: 1800 });
            parsed = parseEntry(text);
            if (!parsed) throw new Error('這次沒有寫成條目');
        } catch (e) {
            await mutate(day, s => { s.tries[char.id] = (s.tries[char.id] || 0) + 1; }); // 對話沒有前進，下次還是同一批
            return { status: 'failed', error: e?.message || String(e) };
        }

        const blocks = toBlocks(parsed.body, { charName: char.name || '角色', day });
        const same = existing.find(p => p.title === parsed.title); // 同標題＝改寫舊頁
        let record;
        if (same) record = await wiki.update(same.id, { blocks });
        else {
            const parent = await wiki.ensureCharPage(char);
            record = await wiki.create(pageData({ char, category: CATEGORIES.find(c => c.id === category), title: parsed.title, blocks, parentId: parent?.id }));
        }
        const last = fresh[fresh.length - 1].timestamp; // 寫的過程中新來的對話留給下一輪
        await mutate(day, s => { s.runs++; s.tries[char.id] = 0; s.chars[char.id] = { since: last }; });

        let notion = 'off', notionError;
        try { notion = (await push(record)) ? 'ok' : 'off'; } catch (e) { notion = 'failed'; notionError = e?.message || String(e); }
        try { notify({ char, title: parsed.title, updated: !!same, notion, notionError }); } catch (_) { /* 通知失敗不影響寫好的頁面 */ }
        return { status: 'written', title: parsed.title, updated: !!same, category, notion, notionError };
    }

    return {
        getConfig: async () => normalizeConfig(await kv.get(KEY_CONFIG)),
        setConfig: async patch => { const next = normalizeConfig({ ...normalizeConfig(await kv.get(KEY_CONFIG)), ...patch }); await kv.set(KEY_CONFIG, next); return next; },

        // 每次聊天室回覆完呼叫一次：沒開、沒聊滿、超過每天上限、剛失敗過，都不會呼叫 AI。同一時間只寫一篇
        async maybeWrite(char) {
            if (!char?.id) return { status: 'off' };
            const cfg = normalizeConfig(await kv.get(KEY_CONFIG));
            if (!cfg.enabled) return { status: 'off' };
            if (!cfg.chars[char.id]) return { status: 'char_off' };
            if (busy) return { status: 'busy' };
            busy = true;
            try { return await run(char, cfg); } finally { busy = false; }
        }
    };
}
