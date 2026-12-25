import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fold } from '../../js/core/zh-fold.js';
import { extractDislikes, sameThing } from '../../js/core/dislikes.js';
import { isAgeRestricted } from '../../js/core/age-restricted.js';

test('沒有載入轉換檔（繁體、英文介面）時照原樣比對', () => {
    assert.equal(fold('討厭香菜'), '討厭香菜');
    assert.deepEqual(extractDislikes('我討厭香菜').phrases, ['香菜']);
});

test('年齡限制：簡體商品名也擋得住，酒器不誤擋', () => {
    for (const name of ['红酒礼盒', '鸡尾酒组合', '香槟', '龙舌兰', '保险套', '润滑液']) assert.equal(isAgeRestricted(name), true, name);
    for (const name of ['开瓶器', '酒柜', '红酒杯']) assert.equal(isAgeRestricted(name), false, name);
});

test('簡體介面：打簡體也抓得到討厭的事，存的是原本打的字', () => {
    globalThis.OpenCC = createRequire(import.meta.url)('../../js/vendor/opencc-t2cn.js'); // 瀏覽器版由 i18n.js 載入後掛在全域
    assert.equal(fold('討厭'), '讨厌');
    assert.deepEqual(extractDislikes('我超讨厌香菜').phrases, ['香菜']);
    assert.deepEqual(extractDislikes('我很怕虫子').phrases, ['虫子']);
    assert.deepEqual(extractDislikes('你讨厌香菜吗？').phrases, []);
    assert.deepEqual(extractDislikes('我超討厭內臟').phrases, ['內臟']);
    assert.equal(sameThing('吃内脏', '吃內臟'), true);
});
