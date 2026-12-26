// SIIOS 推播伺服器（部署在你自己的 Cloudflare 帳號）。它只是鬧鐘：存手機的推播訂閱和「幾點發什麼字」，
// 時間到就發出去、發完刪掉。不需要 AI 金鑰，也拿不到聊天紀錄或記憶。
import { sendPush, b64u } from './webpush.js';

const VERSION = '2026.12.26';
const MAX_ITEMS = 50, MAX_DEVICES = 5;
const CORS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS'
};
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
const clip = (s, n) => String(s ?? '').slice(0, n);

export default {
    async fetch(request, env) {
        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
        const path = new URL(request.url).pathname;
        if (path === '/') return json({ ok: true, name: 'siios-push', version: VERSION });
        if (!env.ACCESS_KEY) return json({ error: '推播伺服器還沒設定 ACCESS_KEY' }, 500);
        if (request.headers.get('Authorization') !== `Bearer ${env.ACCESS_KEY}`) return json({ error: '推播伺服器的密鑰不對' }, 401);
        return env.SCHEDULER.get(env.SCHEDULER.idFromName('main')).fetch(request);
    }
};

export class Scheduler {
    constructor(state) { this.storage = state.storage; }

    // 第一次用時自己產生推播簽章金鑰，之後一直用同一組
    async vapid() {
        let v = await this.storage.get('vapid');
        if (!v) {
            const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
            v = { privateJwk: await crypto.subtle.exportKey('jwk', pair.privateKey), publicKey: b64u(await crypto.subtle.exportKey('raw', pair.publicKey)) };
            await this.storage.put('vapid', v);
        }
        return v;
    }

    async fetch(request) {
        const path = new URL(request.url).pathname;
        if (path === '/key' && request.method === 'GET') return json({ publicKey: (await this.vapid()).publicKey });
        const body = await request.json().catch(() => null);
        const id = clip(body?.id, 64);
        if (!id) return json({ error: '缺少裝置代號' }, 400);
        const key = 'dev:' + id;
        if (path === '/device' && request.method === 'PUT') {
            const sub = body.subscription;
            if (!/^https:\/\//.test(sub?.endpoint || '') || !sub.keys?.p256dh || !sub.keys?.auth) return json({ error: '推播訂閱資料不完整' }, 400);
            if (!(await this.storage.get(key)) && (await this.storage.list({ prefix: 'dev:' })).size >= MAX_DEVICES) return json({ error: '登記的裝置太多了' }, 400);
            const items = (Array.isArray(body.items) ? body.items : []).filter(i => Number.isFinite(i?.at) && i.body).slice(0, MAX_ITEMS)
                .map(i => ({ id: clip(i.id, 64), at: i.at, title: clip(i.title, 80) || 'SIIOS', body: clip(i.body, 300), url: clip(i.url, 200) }));
            await this.storage.put(key, { subscription: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } }, items });
            await this.reschedule();
            return json({ ok: true, count: items.length });
        }
        if (path === '/device' && request.method === 'DELETE') {
            await this.storage.delete(key);
            await this.reschedule();
            return json({ ok: true });
        }
        if (path === '/test' && request.method === 'POST') {
            const dev = await this.storage.get(key);
            if (!dev) return json({ error: '這台裝置還沒登記' }, 404);
            const res = await sendPush(dev.subscription, { title: 'SIIOS', body: '推播設定成功', url: '' }, await this.vapid());
            return res.ok ? json({ ok: true }) : json({ error: `推播服務回應 ${res.status}` }, 502);
        }
        return json({ error: '沒有這個功能' }, 404);
    }

    async alarm() {
        const vapid = await this.vapid();
        for (const [key, dev] of await this.storage.list({ prefix: 'dev:' })) {
            const due = dev.items.filter(i => i.at <= Date.now());
            if (!due.length) continue;
            let gone = false;
            for (const item of due) {
                try {
                    const res = await sendPush(dev.subscription, { title: item.title, body: item.body, url: item.url, id: item.id }, vapid);
                    if (res.status === 404 || res.status === 410) { gone = true; break; } // 訂閱已失效
                    if (!res.ok) console.warn('推播服務回應', res.status);
                } catch (e) { console.warn('推播失敗', e?.message); }
            }
            if (gone) { await this.storage.delete(key); continue; }
            // 傳送途中手機可能又上傳了新清單：重讀一次，只拿掉剛剛發過的
            const current = await this.storage.get(key);
            if (current) await this.storage.put(key, { ...current, items: current.items.filter(i => !due.some(d => d.id === i.id && d.at === i.at)) });
        }
        await this.reschedule();
    }

    async reschedule() {
        const times = [...(await this.storage.list({ prefix: 'dev:' })).values()].flatMap(d => d.items.map(i => i.at));
        if (times.length) await this.storage.setAlarm(Math.min(...times));
        else await this.storage.deleteAlarm();
    }
}
