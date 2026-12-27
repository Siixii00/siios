import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_FREQUENCY_PENALTY, DEFAULT_PRESENCE_PENALTY, penaltyParams, postChat, cleanStoredPenalties } from '../../js/core/penalty.js';

// 假的聊天服務：statusFor(body) 決定回什麼狀態碼，記下每次送出的內容
async function withFetch(statusFor, run) {
    const real = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, init) => {
        const body = JSON.parse(init.body);
        calls.push(body);
        return new Response('{}', { status: statusFor(body) });
    };
    try { return await run(calls); } finally { globalThis.fetch = real; }
}
const chatBody = () => ({ model: 'm', messages: [], ...penaltyParams({}) });

test('沒調過時，聊天帶預設的防重複數值（大於 0）', () => {
    assert.ok(DEFAULT_FREQUENCY_PENALTY > 0 && DEFAULT_PRESENCE_PENALTY > 0);
    assert.deepEqual(penaltyParams({}), { frequency_penalty: DEFAULT_FREQUENCY_PENALTY, presence_penalty: DEFAULT_PRESENCE_PENALTY });
});

test('使用者調的值照用；調成 0 的那一項整個不送', () => {
    assert.deepEqual(penaltyParams({ frequency_penalty: 1, presence_penalty: 0 }), { frequency_penalty: 1 });
    assert.deepEqual(penaltyParams({ frequency_penalty: 0, presence_penalty: 0 }), {});
});

test('服務不收 penalty（400）就拿掉重送，之後同一個服務＋模型直接不帶', async () => {
    await withFetch(b => ('frequency_penalty' in b ? 400 : 200), async calls => {
        const first = await postChat('https://a.test/v1/chat/completions', {}, chatBody());
        assert.equal(first.status, 200);
        assert.equal(calls.length, 2);
        assert.ok(!('frequency_penalty' in calls[1]) && !('presence_penalty' in calls[1]));
        await postChat('https://a.test/v1/chat/completions', {}, chatBody());
        assert.equal(calls.length, 3);
        assert.ok(!('frequency_penalty' in calls[2]));
    });
});

test('跟 penalty 無關的錯誤：401 不重送；400 重送也失敗就回報錯誤，下次照帶', async () => {
    await withFetch(() => 401, async calls => {
        assert.equal((await postChat('https://b.test/v1/chat/completions', {}, chatBody())).status, 401);
        assert.equal(calls.length, 1);
    });
    await withFetch(() => 400, async calls => {
        assert.equal((await postChat('https://c.test/v1/chat/completions', {}, chatBody())).status, 400);
        await postChat('https://c.test/v1/chat/completions', {}, chatBody());
        assert.equal(calls.length, 4);
        assert.ok('frequency_penalty' in calls[2]);
    });
});

test('frequency 預設要小：它按出現次數累加，長回覆裡標點和「的」會被壓掉', () => {
    assert.ok(DEFAULT_FREQUENCY_PENALTY <= 0.1);
});

test('讀出設定：舊預設 0.3 和沒調過的 null 都當成沒設定；使用者自己存的照用', () => {
    assert.deepEqual(cleanStoredPenalties({ frequency_penalty: 0.3, presence_penalty: null }), {});
    assert.deepEqual(cleanStoredPenalties({ frequency_penalty: 0.3, penalty_default_v2: true }), { frequency_penalty: 0.3, penalty_default_v2: true });
    assert.deepEqual(cleanStoredPenalties({ frequency_penalty: 1, presence_penalty: 0 }), { frequency_penalty: 1, presence_penalty: 0 });
});

test('要模型原樣重複、要模型輸出 JSON 的請求不帶 penalty', () => {
    const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
    const api = read('js/api.js');
    const at = api.indexOf('直接原樣重複一次');
    assert.ok(at > 0);
    assert.doesNotMatch(api.slice(at, api.indexOf('if (!response.ok)', at)), /penaltyParams/);
    assert.doesNotMatch(read('js/apps/instagram/index.js'), /penaltyParams/);
});
