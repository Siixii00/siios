// 遊戲偵測：Discord 機器人記下使用者「正在玩什麼」（要使用者在 PWA 開啟，預設關閉），這裡把它拉回來變成「活動同步」的紀錄，
// 之後走和瀏覽器擴充功能一樣的規則：要開「活動同步」與「允許 AI 角色存取」，角色才看得到；隱私等級決定看得到多少。
import { SettingsDB, ActivityDB } from '../db.js';
import { workerFetch } from './discord-worker-client.js';

const MAX_SESSION_MS = 12 * 3600 * 1000; // 和 Worker 相同：沒收到結束通知時，一場最長算 12 小時
const MIN_PULL_GAP_MS = 3 * 60 * 1000;
const DAY_MS = 24 * 3600 * 1000;

const baseOf = url => String(url || '').trim().replace(/\/+$/, '');

function durationText(ms) {
    const m = Math.max(1, Math.round(ms / 60000));
    if (m < 60) return `玩了 ${m} 分鐘`;
    return `玩了 ${Math.round(m / 6) / 10} 小時`;
}

// Worker 回報的場次 → 活動紀錄。id 固定（同一場再拉一次會蓋掉舊的，不會重複）
export function presenceToActivities(sessions, now = Date.now()) {
    const out = [];
    for (const s of Array.isArray(sessions) ? sessions : []) {
        if (!s || typeof s !== 'object' || !s.name) continue;
        let end = s.ended_at ?? null;
        if (end == null && now - s.started_at > MAX_SESSION_MS) end = s.started_at + MAX_SESSION_MS;
        out.push({
            id: 'discord_game_' + s.id,
            platform: 'game',
            activity_type: end == null ? 'playing' : 'played',
            title: s.name,
            content: [durationText((end ?? now) - s.started_at), s.details, s.state].filter(Boolean).join(' · '),
            timestamp: end ?? s.started_at,
            source: 'discord_presence'
        });
    }
    return out;
}

async function getSessions(base, now, fetcher) {
    const res = await fetcher(`${base}/presence?since=${now - DAY_MS}`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { status: res.status });
    return res.json();
}

// 把 Worker 記到的場次存進活動紀錄，回傳存了幾筆。失敗一律靜默回 0（下次再試）；3 分鐘內不重複拉
export async function pullDiscordPresence({ force = false, now = Date.now(), settings = SettingsDB, activities = ActivityDB, fetcher = workerFetch } = {}) {
    try {
        if (!(await settings.get('discord_presence_enabled'))) return 0;
        const base = baseOf(await settings.get('discord_worker_url'));
        if (!base) return 0;
        if (!force && now - ((await settings.get('discord_presence_last_pull')) || 0) < MIN_PULL_GAP_MS) return 0;
        const data = await getSessions(base, now, fetcher);
        const list = presenceToActivities(data.sessions, now);
        for (const a of list) await activities.create(a);
        await settings.set('discord_presence_last_pull', now);
        return list.length;
    } catch (_) {
        return 0;
    }
}

// 開關：先通知 Worker（下次 Gateway 重連，約 2 分鐘內生效），成功才記下。失敗丟出說人話的錯誤
export async function setDiscordPresence(enabled, { workerUrl, settings = SettingsDB, fetcher = workerFetch } = {}) {
    const base = baseOf(workerUrl);
    if (!base) throw new Error('請先填 Worker 網址');
    let res;
    try {
        res = await fetcher(`${base}/presence/enable`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled }) });
    } catch (e) {
        throw new Error('連不到 Worker：' + e.message);
    }
    if (res.status === 401) throw new Error('存取密鑰不正確（要和 Worker 的 ACCESS_KEY 完全相同）');
    if (res.status === 404) throw new Error('Worker 的程式碼是舊版，還不支援遊戲偵測：請先更新 Worker（設定 → Discord 整合 → 教學 → 更新 Worker）');
    if (!res.ok) throw new Error('Worker 回應 ' + res.status);
    await settings.set('discord_presence_enabled', enabled);
}

// 目前狀態：Worker 有沒有開、有沒有被 Discord 擋下（沒打開 Presence Intent）、現在偵測到在玩什麼
export async function checkDiscordPresence({ workerUrl, now = Date.now(), fetcher = workerFetch } = {}) {
    const base = baseOf(workerUrl);
    if (!base) throw new Error('請先填 Worker 網址');
    const data = await getSessions(base, now, fetcher);
    const playing = presenceToActivities(data.sessions, now).filter(a => a.activity_type === 'playing').map(a => a.title);
    return { enabled: !!data.enabled, blocked: !!data.blocked, playing };
}
