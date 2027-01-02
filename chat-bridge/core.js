// SIIOS 聊天橋接的共用核心。每個平台一個小檔案呼叫 createBridge()，各自部署成獨立的 Worker。
// 部署在使用者自己的 Cloudflare：平台金鑰、角色、對話都存在自己的 D1。
// 設定頁：/?key=<ACCESS_KEY>　　SIIOS 同步：/sync/bundle、/sync/export（Authorization: Bearer <ACCESS_KEY>）

const HISTORY = 10;          // 帶進提示詞的最近對話輪數
const MEMORY_CHARS = 3000;   // 帶進提示詞的記憶字數上限

// ---------- 資料庫 ----------
export const load = async (env, k) => JSON.parse((await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind(k).first())?.v || 'null');
export const store = (env, k, v) => env.DB.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').bind(k, JSON.stringify(v)).run();
export const remove = (env, k) => env.DB.prepare('DELETE FROM kv WHERE k = ?').bind(k).run();
export async function init(env) {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)').run();
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS log (id TEXT PRIMARY KEY, at INTEGER, user TEXT, reply TEXT)').run();
}
export const config = async env => (await load(env, 'config')) || {};
export const fail = (env, e) => store(env, 'err', { at: Date.now(), message: e.message });

// 配對碼與網址密鑰，第一次用到時產生
export async function ids(env) {
    let v = await load(env, 'ids');
    if (!v) {
        v = { code: String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000), secret: crypto.randomUUID().replaceAll('-', '') };
        await store(env, 'ids', v);
    }
    return v;
}

// ---------- 提示詞：角色卡、面具、世界書、記憶 ----------
export function buildSystem(bundle, text, now = new Date()) {
    const { character = {}, user = {}, entries = [], memories = [], dislikes = '' } = bundle;
    const name = character.name || '角色';
    const said = text.toLowerCase();
    const active = entries.filter(e => e.content && (!e.keys?.length || e.keys.some(k => k && said.includes(String(k).toLowerCase()))));
    const book = priority => active.filter(e => (e.priority === 'front' ? 'front' : e.priority === 'back' ? 'back' : 'middle') === priority)
        .map(e => (e.forbidden ? `[FORBIDDEN]\n${e.content}\n[/FORBIDDEN]` : `[${e.name || '世界書'}]\n${e.content}`));
    const lines = [];
    let used = 0;
    for (const m of [...memories].sort((a, b) => (b.importance ?? 0.5) - (a.importance ?? 0.5))) {
        const line = '- ' + String(m.content || '').replace(/\s+/g, ' ').trim();
        if (used + line.length > MEMORY_CHARS) break;
        lines.push(line);
        used += line.length;
    }
    const about = [user.name && `名稱：${user.name}`, user.personality && `個性：${user.personality}`, user.speech_style && `說話風格：${user.speech_style}`, user.work_schedule && `上班時間／作息：${user.work_schedule}`, user.taboos?.length && `禁忌（避開即可，不要提到）：${[].concat(user.taboos).join('、')}`].filter(Boolean);
    return [
        ...book('front'),
        `你是「${name}」，正在用通訊軟體和對方私聊。像傳訊息一樣自然簡短地回，只說角色會打出來的話。\n現在時間：${now.toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false })}（UTC+8）`,
        character.personality,
        character.scenario && `場景設定：\n${character.scenario}`,
        about.length && `[對方的資料]\n${about.join('\n')}`,
        lines.length && `[相關記憶]\n${lines.join('\n')}`,
        ...book('middle'),
        ...book('back'),
        dislikes,
    ].filter(Boolean).join('\n\n');
}

const apiBase = url => {
    const base = url.replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
    return /\/v\d+[a-z]*$|\/openai$/.test(base) ? base : base + '/v1';
};

// 設定頁的「拉取模型」。已存的金鑰只會送到已存的那個網址
async function listModels(env, { api_url = '', api_key = '' }) {
    const cfg = await config(env), url = api_url.trim();
    const key = api_key.trim() || (url === cfg.api_url ? cfg.api_key : '');
    if (!url || !key) throw new Error('先填 API 網址和金鑰');
    const res = await fetch(apiBase(url) + '/models', { headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`供應商回應 HTTP ${res.status}`);
    const data = await res.json();
    return (data.data || data.models || []).map(m => m.id || m.name).filter(Boolean).sort();
}

async function generate(env, text) {
    const cfg = await config(env);
    if (!cfg.api_url || !cfg.api_key || !cfg.model) return '（還沒在設定頁填 API）';
    const bundle = (await load(env, 'bundle')) || {};
    const recent = (await env.DB.prepare('SELECT user, reply FROM log ORDER BY at DESC LIMIT ?').bind(HISTORY).all()).results.reverse();
    const res = await fetch(apiBase(cfg.api_url) + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + cfg.api_key },
        body: JSON.stringify({ model: cfg.model, messages: [
            { role: 'system', content: buildSystem(bundle, text) },
            ...recent.flatMap(r => [{ role: 'user', content: r.user }, { role: 'assistant', content: r.reply }]),
            { role: 'user', content: text },
        ] }),
        signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) throw new Error(`AI HTTP ${res.status}`);
    const reply = (await res.json()).choices?.[0]?.message?.content?.trim();
    if (!reply) throw new Error('AI 沒有回內容');
    await env.DB.prepare('INSERT INTO log (id, at, user, reply) VALUES (?, ?, ?, ?)').bind(crypto.randomUUID(), Date.now(), text, reply).run();
    return reply;
}

// 只回配對過的那個人：陌生人傳訊息不會花到你的 API 額度
export async function answer(env, user, text) {
    const owner = await load(env, 'owner');
    if (!owner) {
        if (text.trim() !== (await ids(env)).code) return null;
        await store(env, 'owner', user);
        return '配對成功，可以開始聊了。';
    }
    if (owner !== user) return null;
    try {
        return await generate(env, text);
    } catch (e) {
        await fail(env, e);
        return '（回覆失敗，請到設定頁看錯誤訊息）';
    }
}

// ---------- 小工具 ----------
export async function postJson(url, body, headers = {}) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json().catch(() => ({}));
}
export async function hmac(secret, body) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
}
export function same(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}
export const denied = () => new Response('unauthorized', { status: 401 });
export const ok = () => new Response('ok');
// 平台要求馬上回應，AI 回覆放到背景做
export const later = (env, ctx, work) => ctx.waitUntil(work().catch(e => fail(env, e)));

export const escape = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const time = t => new Date(t).toLocaleString('zh-TW', { timeZone: 'Asia/Taipei', hour12: false });
export const html = body => new Response(`<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="referrer" content="no-referrer"><title>SIIOS 聊天橋接</title>
<style>body{font-family:sans-serif;max-width:34rem;margin:auto;padding:1rem}input{width:100%;box-sizing:border-box;margin:.2rem 0 .8rem;padding:.4rem}fieldset{margin-bottom:1rem}code{word-break:break-all}</style><body>${body}`, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });

const modelPicker = q => `<script>
const f = document.querySelector('form'), model = f.elements.model;
const button = Object.assign(document.createElement('button'), { type: 'button', textContent: '拉取模型' });
const list = Object.assign(document.createElement('select'), { hidden: true });
list.style.cssText = 'width:100%;margin:.2rem 0 .8rem;padding:.4rem';
model.closest('fieldset').append(button, list);
list.onchange = () => { model.value = list.value; };
button.onclick = async () => {
    button.disabled = true; button.textContent = '拉取中…';
    try {
        const r = await (await fetch('/models?' + ${JSON.stringify(q)}, { method: 'POST', body: JSON.stringify({ api_url: f.elements.api_url.value, api_key: f.elements.api_key.value }) })).json();
        if (!r.success) throw new Error(r.error);
        if (!r.models.length) throw new Error('供應商沒有給模型清單，請自己打名稱');
        list.replaceChildren(new Option('選一個模型（' + r.models.length + ' 個）', ''), ...r.models.map(m => new Option(m, m)));
        list.hidden = false;
    } catch (e) { alert('拉取失敗：' + e.message); }
    button.disabled = false; button.textContent = '拉取模型';
};
</script>`;

// ---------- SIIOS 同步 ----------
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization' };
const json = (data, status = 200) => Response.json(data, { status, headers: CORS });

async function sync(platform, req, env, url) {
    if (url.pathname === '/sync/bundle' && req.method === 'POST') {
        const bundle = await req.json();
        if (!bundle?.character?.id) return json({ success: false, error: '缺少角色' }, 400);
        const previous = await load(env, 'bundle');
        // 換了角色，舊角色的對話就不能接著聊
        if (previous && previous.character.id !== bundle.character.id) await env.DB.prepare('DELETE FROM log').run();
        await store(env, 'bundle', bundle);
        return json({ success: true });
    }
    if (url.pathname === '/sync/export') {
        const since = Number(url.searchParams.get('since')) || 0;
        const items = (await env.DB.prepare('SELECT id, at, user, reply FROM log WHERE at > ? ORDER BY at LIMIT 200').bind(since).all()).results;
        return json({ success: true, platform, characterId: (await load(env, 'bundle'))?.character.id || '', items });
    }
    return json({ success: false, error: 'not found' }, 404);
}

// ---------- 組出一個平台的 Worker ----------
// adapter: { platform, name, fields: [[欄位, 標籤, 是否保密]], help(url, ids), webhook?(req, env, ctx, url),
//            send?(env, text), connected?(env), extra?(req, env, url, q), onSave?(env, url, form), scheduled?(env) }
export function createBridge(a) {
    const connected = a.connected || (env => load(env, 'owner'));

    async function settings(env, url, q, note = '') {
        const cfg = await config(env), keys = await ids(env), err = await load(env, 'err');
        const bundle = await load(env, 'bundle');
        const field = ([name, label, secret]) => `<label>${label}<input name="${name}" type="${secret ? 'password' : 'text'}" value="${secret ? '' : escape(cfg[name])}" placeholder="${secret && cfg[name] ? '已設定，留空＝不改' : ''}" autocomplete="off"></label>`;
        const linked = await connected(env);
        return html(`<h2>SIIOS × ${a.name}</h2>
${note ? `<p><b>${escape(note)}</b></p>` : ''}
<p>角色：${bundle ? `${escape(bundle.character.name)}（世界書 ${bundle.entries?.length || 0} 條、記憶 ${bundle.memories?.length || 0} 條）` : '還沒同步。到 SIIOS「設定 → 聊天橋接」填這個網頁的網址和密碼，按同步。'}</p>
<p>狀態：${linked ? '已連接' : '未連接'}${linked && a.send ? `　<a href="/send?${q}">傳主動訊息</a>` : ''}${linked ? `　<a href="/unpair?${q}">中斷連接</a>` : ''}</p>
<p>上次錯誤：${err ? `${time(err.at)}　${escape(err.message)}` : '沒有'}</p>
${a.help(url, keys, q)}
<form method="post" action="/save?${q}">
<fieldset><legend>AI</legend>${[['api_url', 'API 網址（有沒有寫 /v1 都可以）'], ['api_key', 'API 金鑰', true], ['model', '模型名稱']].map(field).join('')}</fieldset>
${a.fields.length ? `<fieldset><legend>${a.name}</legend>${a.fields.map(field).join('')}</fieldset>` : ''}
<button>儲存</button></form>
${modelPicker(q)}`);
    }

    async function handle(req, env, ctx) {
        const url = new URL(req.url), path = url.pathname;
        if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
        await init(env);
        if (a.webhook && (path === '/webhook' || path.startsWith('/webhook/'))) return a.webhook(req, env, ctx, url);

        const key = req.headers.get('authorization')?.replace(/^Bearer /, '') || url.searchParams.get('key') || '';
        if (!env.ACCESS_KEY || !same(key, env.ACCESS_KEY)) return json({ success: false, error: '需要正確的密碼' }, 401);
        if (path.startsWith('/sync/')) return sync(a.platform, req, env, url);

        const q = 'key=' + encodeURIComponent(key);
        try {
            const extra = await a.extra?.(req, env, url, q);
            if (extra) return extra;
            if (path === '/models' && req.method === 'POST') {
                try {
                    return json({ success: true, models: await listModels(env, await req.json()) });
                } catch (e) {
                    return json({ success: false, error: e.message });
                }
            }
            if (path === '/save' && req.method === 'POST') {
                const cfg = await config(env), form = new URLSearchParams(await req.text());
                const secrets = ['api_key', ...a.fields.filter(f => f[2]).map(f => f[0])];
                for (const [k, v] of form) if (v.trim() || !secrets.includes(k)) cfg[k] = v.trim();
                await store(env, 'config', cfg);
                await a.onSave?.(env, url, form);
                return await settings(env, url, q, '已儲存');
            }
            if (path === '/send') {
                await a.send(env, '主動測試訊息');
                return await settings(env, url, q, '平台接受了，請看手機有沒有收到');
            }
            if (path === '/unpair') {
                await remove(env, 'owner');
                await remove(env, 'wx_bot');
            }
            return await settings(env, url, q);
        } catch (e) {
            return await settings(env, url, q, '出錯了：' + e.message);
        }
    }

    return {
        fetch: handle,
        ...(a.scheduled ? { scheduled: (event, env, ctx) => ctx.waitUntil(init(env).then(() => a.scheduled(env))) } : {}),
    };
}
