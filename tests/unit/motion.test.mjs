import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickTransition, pageBackdrop } from '../../js/core/motion.js';

const base = { prevKind: 'home', prevHash: '#/home', hash: '#/chats', lastNonHome: 'app', fromIcon: false };

test('動態效果：鎖定畫面不做轉場', () => {
    assert.equal(pickTransition({ ...base, kind: 'lock' }), 'none');
});

test('動態效果：從圖示開啟 App 是放大；不是從圖示就依層級滑動', () => {
    assert.equal(pickTransition({ ...base, kind: 'app', fromIcon: true }), 'zoom');
    assert.equal(pickTransition({ ...base, kind: 'app', prevKind: 'app', prevHash: '#/chats', hash: '#/chat/abc' }), 'slide-forward');
    assert.equal(pickTransition({ ...base, kind: 'app', prevKind: 'app', prevHash: '#/chat/abc', hash: '#/chats' }), 'slide-back');
});

test('動態效果：同一頁重新渲染（搜尋後重畫）不再動一次', () => {
    assert.equal(pickTransition({ ...base, kind: 'app', prevKind: 'app', prevHash: '#/memory', hash: '#/memory' }), 'none');
});

test('動態效果：主畫面——解鎖後是圖示依序進場，從 App 返回是縮回', () => {
    assert.equal(pickTransition({ ...base, kind: 'home', lastNonHome: 'lock' }), 'home-unlock');
    assert.equal(pickTransition({ ...base, kind: 'home', lastNonHome: 'app' }), 'home-return');
});

test('動態效果：淡入期間，後面的底色換成新頁面自己的底色（深色 App 才不會閃白），動畫結束就還原', async () => {
    const dark = 'rgb(11, 13, 17)', clear = 'rgba(0, 0, 0, 0)';
    const realGet = globalThis.getComputedStyle;
    try {
        globalThis.getComputedStyle = el => el._cs;
        const run = async (el, withAnim = true) => {
            const host = { style: { backgroundColor: 'rgb(1, 2, 3)' } };
            let done; const anim = withAnim ? { finished: new Promise(r => { done = r; }) } : null;
            pageBackdrop(host, el, anim);
            const during = host.style.backgroundColor;
            if (anim) { done(); await anim.finished; await Promise.resolve(); }
            return { during, after: host.style.backgroundColor };
        };
        assert.deepEqual(await run({ _cs: { backgroundColor: dark } }), { during: dark, after: 'rgb(1, 2, 3)' });
        // 頁面自己沒有底色（底色在第一層）→ 用第一層的
        assert.deepEqual(await run({ _cs: { backgroundColor: clear }, firstElementChild: { _cs: { backgroundColor: dark } } }), { during: dark, after: 'rgb(1, 2, 3)' });
        // 都沒有底色、或根本沒有動畫（減少動態效果）→ 不動
        assert.equal((await run({ _cs: { backgroundColor: clear } })).during, 'rgb(1, 2, 3)');
        assert.equal((await run({ _cs: { backgroundColor: dark } }, false)).during, 'rgb(1, 2, 3)');
    } finally { globalThis.getComputedStyle = realGet; }
});
