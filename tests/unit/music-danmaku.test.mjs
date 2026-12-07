import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GENERIC_COMMENTS, parseComments } from '../../js/apps/music/danmaku-core.js';

test('parseComments：一行一句，去掉編號、項目符號與引號', () => {
    const text = '1. 「這旋律好溫柔」\n2) 慢慢聽就好\n- 『有點想睡了』\n• 這段我喜歡';
    assert.deepEqual(parseComments(text), ['這旋律好溫柔', '慢慢聽就好', '有點想睡了', '這段我喜歡']);
});

test('parseComments：空行、太長的句子丟掉；最多 5 句', () => {
    const long = '這是一句非常非常非常非常非常非常非常非常長的感想，長到不適合當彈幕';
    const text = ['一', '', '二', long, '三', '四', '五', '六', '七'].join('\n');
    assert.deepEqual(parseComments(text), ['一', '二', '三', '四', '五']);
});

test('parseComments：舊版只回一句也能用；不是字串回空陣列', () => {
    assert.deepEqual(parseComments('「這首歌真好聽」'), ['這首歌真好聽']);
    assert.deepEqual(parseComments(undefined), []);
    assert.deepEqual(parseComments(null), []);
    assert.deepEqual(parseComments('   \n  '), []);
});

test('GENERIC_COMMENTS：都是短句，第一句是原本的「這首歌不錯呢！」', () => {
    assert.equal(GENERIC_COMMENTS[0], '這首歌不錯呢！');
    assert.ok(GENERIC_COMMENTS.every(s => typeof s === 'string' && s.length > 0 && s.length <= 30));
});
