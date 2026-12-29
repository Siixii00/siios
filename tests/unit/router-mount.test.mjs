// 回主畫面／解鎖：新畫面好了才換掉舊的。讀資料卡住時不會變成整頁白色，太久會通知
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window = { location: { hash: '#/home' } };
globalThis.document = { body: { children: [] }, querySelectorAll: () => [] };
const { default: Router } = await import('../../js/router.js');

const screen = () => ({ kids: ['舊畫面'], set innerHTML(v) { this.kids = []; }, appendChild(el) { this.kids.push(el); } });
const wait = ms => new Promise(r => setTimeout(r, ms));
const never = () => new Promise(() => {});

test('新畫面還沒好之前，舊畫面留著；好了才換', async () => {
    const app = screen();
    let ready;
    const done = Router.mount(app, () => new Promise(r => { ready = r; }));
    await wait(0);
    assert.deepEqual(app.kids, ['舊畫面']);
    ready('主畫面');
    await done;
    assert.deepEqual(app.kids, ['主畫面']);
});

test('畫到一半已經換頁：不蓋掉新的那一頁', async () => {
    const app = screen();
    let ready;
    const done = Router.mount(app, () => new Promise(r => { ready = r; }));
    Router.seq++;
    ready('主畫面');
    await done;
    assert.deepEqual(app.kids, ['舊畫面']);
});

test('一直畫不出來會通知一次；很快好、出錯、已經換頁都不通知', async () => {
    let slow = 0;
    const onSlow = () => slow++;
    Router.mount(screen(), never, onSlow, 10);
    await wait(40);
    assert.equal(slow, 1);

    await Router.mount(screen(), async () => '主畫面', onSlow, 10);
    await assert.rejects(Router.mount(screen(), async () => { throw new Error('壞了'); }, onSlow, 10), /壞了/);
    Router.mount(screen(), never, onSlow, 10);
    Router.seq++;
    await wait(40);
    assert.equal(slow, 1);
});
