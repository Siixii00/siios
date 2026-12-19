import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUICK_START, CATEGORIES, ENTRIES, FAQ, searchHelp } from '../../js/apps/help/help-data.js';

test('說明資料：編號不重複、分類存在、每筆都有名稱與用途、路徑格式正確', () => {
    const ids = ENTRIES.map(e => e.id);
    assert.equal(new Set(ids).size, ids.length);
    const cats = new Set(CATEGORIES.map(c => c.id));
    for (const e of ENTRIES) {
        assert.ok(cats.has(e.cat), e.id + ' 分類不存在');
        assert.ok(e.name && e.what, e.id + ' 缺名稱或用途');
        assert.ok(Array.isArray(e.how) && Array.isArray(e.tips), e.id);
        if (e.path) assert.match(e.path, /^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/, e.id);
    }
    assert.ok(QUICK_START.length >= 4 && FAQ.length >= 5);
});

test('searchHelp：空白回傳全部；關鍵字比對名稱／步驟／提醒／常見問題；多個詞要都符合', () => {
    const all = searchHelp('');
    assert.equal(all.entries.length, ENTRIES.length);
    assert.ok(searchHelp('購物').entries.some(e => e.id === 'taobao'));
    assert.ok(searchHelp('備份').faq.length >= 1);
    assert.ok(searchHelp('三步驟').entries.some(e => e.id === 'mcp-market'));
    assert.ok(searchHelp('蝦皮 momo').entries.some(e => e.id === 'taobao'));
    assert.equal(searchHelp('蝦皮 完全不存在的詞').entries.length, 0);
    assert.equal(searchHelp('zzzzzz').entries.length + searchHelp('zzzzzz').faq.length + searchHelp('zzzzzz').quick.length, 0);
    assert.ok(searchHelp('SXIOS-NOT').entries.length === 0);
});

// 原本只有一句話（甚至沒有步驟）的 23 個條目，現在都要有實際的操作步驟；之後不要又退回一句話
const WERE_THIN = ['instagram', 'facebook', 'twitter', 'youtube', 'twitch', 'weverse', 'chrome', 'match-3', 'bubbles', 'theater', 'drift-bottle', 'exchange-diary', 'pomodoro', 'payment-code', 'emoji-shop', 'delivery', 'stay', 'weather', 'album', 'smart-painter', 'phone', 'passkey', 'touch'];

test('說明資料：每個條目至少兩句有用的話；原本只有一句話的 23 個都有三步以上的操作說明', () => {
    for (const e of ENTRIES) {
        assert.ok(e.how.length + e.tips.length >= 2, e.id + ' 只剩一句話');
        for (const s of [e.what, ...e.how, ...e.tips]) assert.ok(typeof s === 'string' && s.trim().length >= 4, e.id + ' 有空白的句子');
    }
    assert.equal(WERE_THIN.length, 23);
    for (const id of WERE_THIN) {
        const e = ENTRIES.find(x => x.id === id);
        assert.ok(e, id + ' 不見了');
        assert.ok(e.how.length >= 3, id + ' 的步驟少於 3 條');
        assert.ok(e.what.length >= 12, id + ' 的用途太短');
    }
});

test('說明資料：會花 token 的功能要把「會呼叫 AI／要先設 API」寫出來', () => {
    for (const id of ['instagram', 'facebook', 'twitter', 'youtube', 'twitch', 'weverse', 'chrome', 'bubbles', 'theater', 'exchange-diary']) {
        const text = [...ENTRIES.find(e => e.id === id).how, ...ENTRIES.find(e => e.id === id).tips].join('\n');
        assert.match(text, /API|AI/, id + ' 沒提到 API／AI');
    }
});
