import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requestWipe, wipePending, runPendingWipe } from '../../js/core/data-reset.js';

const storage = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), clear: () => m.clear(), get size() { return m.size; }, keys: () => [...m.keys()] }; };
// 假的 indexedDB：記下刪了哪些資料庫；blocked 的名稱先觸發 onblocked（模擬別的分頁佔住），等 release() 才完成
const fakeIdb = ({ listed, blocked = [], failing = [] } = {}) => {
    const deleted = [], waiting = [];
    return {
        deleted,
        release: () => waiting.splice(0).forEach(f => f()),
        ...(listed ? { databases: async () => listed.map(name => ({ name, version: 1 })) } : {}),
        deleteDatabase(name) {
            const req = {}, finish = () => { deleted.push(name); req.onsuccess?.(); };
            setTimeout(() => {
                if (blocked.includes(name)) { req.onblocked?.(); waiting.push(finish); return; }
                if (failing.includes(name)) { req.error = new Error('boom'); req.onerror?.(); } else finish();
            }, 0);
            return req;
        }
    };
};

test('沒有按過「清除所有資料」時什麼都不做', async () => {
    const local = storage({ a: '1' }), idb = fakeIdb({ listed: ['sxios'] });
    let reloaded = false;
    assert.equal(wipePending(local), false);
    assert.equal(await runPendingWipe({ idb, local, session: storage(), reload: () => { reloaded = true; } }), false);
    assert.deepEqual(idb.deleted, []);
    assert.equal(local.getItem('a'), '1');
    assert.equal(reloaded, false);
});

test('按過之後：列出的資料庫與備用名單全部刪掉、localStorage 與 sessionStorage 清空、旗標一起消失、然後重新載入', async () => {
    const local = storage({ siios_device_id: 'x', siios_encryption_key: 'k', sx_recent_thumbs: '{}' }), session = storage({ s: '1' });
    const idb = fakeIdb({ listed: ['sxios', 'something-else'] });
    requestWipe(local);
    assert.equal(wipePending(local), true);
    let reloaded = false;
    assert.equal(await runPendingWipe({ idb, local, session, reload: () => { reloaded = true; } }), true);
    assert.deepEqual([...idb.deleted].sort(), ['ios-classic-ai', 'siios-call-audio', 'siios-fonts', 'something-else', 'sxios']);
    assert.equal(local.size, 0, '旗標也要一起清掉，不然每次開啟都會再清一次');
    assert.equal(session.size, 0);
    assert.equal(reloaded, true);
});

test('訂製版和訂製機跟 SIIOS 共用同一個網址：原本的 SIIOS 清除資料不動到它們', async () => {
    const local = storage(), idb = fakeIdb({ listed: ['sxios', 'my:sxios', 'my:local', 'my:siios-maker', 'siios-maker'] });
    requestWipe(local);
    await runPendingWipe({ idb, local, session: storage(), reload: () => {} });
    assert.deepEqual([...idb.deleted].sort(), ['ios-classic-ai', 'siios-call-audio', 'siios-fonts', 'sxios']);
});

test('訂製版自己清除資料：它看到的資料庫（前綴已經拿掉）全部刪掉', async () => {
    const local = storage(), idb = fakeIdb({ listed: ['sxios', 'local', 'siios-maker'] });
    requestWipe(local);
    await runPendingWipe({ idb, local, session: storage(), reload: () => {}, build: 'my' });
    for (const name of ['sxios', 'local', 'siios-maker']) assert.ok(idb.deleted.includes(name), name);
});

test('瀏覽器不支援列出資料庫時，至少刪掉已知的資料庫（含上傳的字體）', async () => {
    const local = storage(), idb = fakeIdb();
    requestWipe(local);
    await runPendingWipe({ idb, local, session: storage(), reload: () => {} });
    assert.deepEqual([...idb.deleted].sort(), ['ios-classic-ai', 'siios-call-audio', 'siios-fonts', 'sxios']);
});

test('被其他分頁佔住：明講在等，不當成失敗；別的分頁放手後自己完成、清空儲存、重新載入', async () => {
    const local = storage({ keep: '1' }), session = storage({ s: '1' }), idb = fakeIdb({ listed: ['sxios'], blocked: ['sxios'] });
    requestWipe(local);
    const blockedNames = []; let reloaded = false, done = false, err = null;
    const run = runPendingWipe({ idb, local, session, onBlocked: n => blockedNames.push(n), onError: e => { err = e; }, reload: () => { reloaded = true; } }).then(r => { done = true; return r; });
    await new Promise(r => setTimeout(r, 30));
    assert.deepEqual(blockedNames, ['sxios'], '要通知使用者：資料庫被其他分頁佔住');
    assert.equal(done, false, '還沒放手之前不能算完成');
    assert.equal(local.getItem('keep'), '1', '還沒刪成功就不要先清掉 localStorage');
    assert.equal(session.size, 1);
    assert.equal(reloaded, false);
    idb.release();                                   // 其他分頁關掉了
    assert.equal(await run, true);
    assert.equal(err, null);
    assert.equal(local.size, 0); assert.equal(session.size, 0);
    assert.equal(reloaded, true);
});

test('刪除資料庫出錯：同樣回報並取消旗標', async () => {
    const local = storage(), idb = fakeIdb({ listed: ['sxios'], failing: ['sxios'] });
    requestWipe(local);
    let err = null;
    assert.equal(await runPendingWipe({ idb, local, session: storage(), onError: e => { err = e; }, reload: () => {} }), false);
    assert.equal(err.message, 'boom');
    assert.equal(wipePending(local), false);
});
