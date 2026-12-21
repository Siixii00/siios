// 路由器：導到目前這一頁要重畫（網址沒變不會有 hashchange），換頁編號用來丟掉過時的畫面
import test from 'node:test';
import assert from 'node:assert/strict';

const location = { hash: '#/memory-settings' };
globalThis.window = { location };
globalThis.document = { body: { children: [] }, querySelectorAll: () => [] };
const { default: Router } = await import('../../js/router.js');

let renders = 0;
Router.on('/memory-settings', async () => { renders++; });

test('導到目前這一頁會重畫，而且不多記一筆返回紀錄', async () => {
    const seq = Router.seq;
    Router.navigate('/memory-settings');
    await new Promise(r => setTimeout(r, 0));
    assert.equal(renders, 1);
    assert.equal(Router.history.length, 0);
    assert.equal(Router.seq, seq + 1);
    assert.equal(location.hash, '#/memory-settings');
});

test('換頁時會通知開著的底部面板（等待中的確認框才能回覆「取消」）', () => {
    let swept = 0;
    const overlay = new EventTarget();
    overlay.addEventListener('swept', () => swept++);
    document.querySelectorAll = sel => sel === '.kakao-bottom-sheet-overlay' ? [overlay] : [];
    Router.sweepOverlays();
    document.querySelectorAll = () => [];
    assert.equal(swept, 1);
});

test('導到別頁照舊只改網址、記一筆返回紀錄', () => {
    Router.navigate('/home');
    assert.equal(location.hash, '/home');
    assert.deepEqual(Router.history, ['/memory-settings']);
    assert.equal(renders, 1);
});
