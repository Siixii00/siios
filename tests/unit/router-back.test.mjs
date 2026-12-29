import test from 'node:test';
import assert from 'node:assert/strict';
import Router from '../../js/router.js';

let hash = '';
globalThis.window = { location: { get hash() { return hash; }, set hash(v) { hash = v ? '#' + String(v).replace(/^#/, '') : ''; } } };
const at = () => hash.slice(1);
const start = () => { Router.history = []; hash = '#/home'; };

test('子頁按返回回到上一層，再按返回回到主畫面，不會兩頁來回', () => {
    start();
    Router.navigate('/twitter');
    Router.navigate('/twitter/bookmarks');
    Router.up('/twitter');
    assert.equal(at(), '/twitter');
    Router.back();
    assert.equal(at(), '/home');
});

test('沒經過上一層就進到子頁：回上一層後再按返回，不會又跳回子頁', () => {
    start();
    Router.navigate('/settings/synth');
    Router.up('/settings');
    assert.equal(at(), '/settings');
    Router.back();
    assert.equal(at(), '/home');
});

test('用手機的返回鍵退回去之後，畫面上的返回鍵第一下就有反應', () => {
    start();
    Router.navigate('/twitter');
    Router.navigate('/twitter/thread/1');
    hash = '#/twitter'; // 手機返回鍵：網址退了，App 裡的紀錄沒有跟著退
    Router.back();
    assert.equal(at(), '/home');
});
