import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearAppCode } from '../../js/core/force-update.js';

// 假的瀏覽器環境：記下被刪的快取和被取消註冊的 service worker
function fakeEnv({ cacheNames = [], scope = 'https://x.github.io/siios/', ok = true, hasReg = true } = {}) {
    const log = { deleted: [], unregistered: 0, fetched: [] };
    return {
        log,
        caches: { keys: async () => cacheNames, delete: async n => { log.deleted.push(n); return true; } },
        serviceWorker: { getRegistration: async () => hasReg ? { scope, unregister: async () => { log.unregistered++; return true; } } : undefined },
        fetch: async (url, opts) => { log.fetched.push([url, opts]); return { ok, status: ok ? 200 : 503 }; },
    };
}

test('clearAppCode：只刪 SIIOS 自己的程式快取，別人的快取不動', async () => {
    const env = fakeEnv({ cacheNames: ['sxios-v357', 'sxios-v358', 'other-site-v1', 'workbox-precache', 'sxios-data'] });
    await clearAppCode(env);
    assert.deepEqual(env.log.deleted.sort(), ['sxios-v357', 'sxios-v358']);
});

test('clearAppCode：取消 /siios/ 的 service worker', async () => {
    const env = fakeEnv();
    await clearAppCode(env);
    assert.equal(env.log.unregistered, 1);
});

test('clearAppCode：別的網站（根目錄）的 service worker 不取消', async () => {
    const env = fakeEnv({ scope: 'https://x.github.io/' });
    await clearAppCode(env);
    assert.equal(env.log.unregistered, 0);
});

test('clearAppCode：沒有註冊過 service worker 也能順利跑完', async () => {
    const env = fakeEnv({ hasReg: false, cacheNames: ['sxios-v1'] });
    await clearAppCode(env);
    assert.deepEqual(env.log.deleted, ['sxios-v1']);
});

test('clearAppCode：連不上線上版本就整個不動（清掉快取後離線會開不起來）', async () => {
    const env = fakeEnv({ ok: false, cacheNames: ['sxios-v358'] });
    await assert.rejects(() => clearAppCode(env), /連不上線上版本/);
    assert.deepEqual(env.log.deleted, []);
    assert.equal(env.log.unregistered, 0);
});

test('clearAppCode：網路直接斷掉（fetch 丟錯）也整個不動', async () => {
    const env = fakeEnv({ cacheNames: ['sxios-v358'] });
    env.fetch = async () => { throw new TypeError('Failed to fetch'); };
    await assert.rejects(() => clearAppCode(env), /Failed to fetch/);
    assert.deepEqual(env.log.deleted, []);
    assert.equal(env.log.unregistered, 0);
});

test('clearAppCode：檢查線上版本時不用快取', async () => {
    const env = fakeEnv();
    await clearAppCode(env);
    assert.equal(env.log.fetched[0][0], '/siios/sw.js');
    assert.equal(env.log.fetched[0][1].cache, 'no-store');
});
