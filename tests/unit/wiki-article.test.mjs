import test from 'node:test';
import assert from 'node:assert/strict';
import { plainText, isTitleHeading, tocFromBlocks, infoboxRows, categoriesOf, formatRevision, leadText } from '../../js/apps/personal-wiki/article.js';

const blk = (type, content, id = type + ':' + content) => ({ id, type, content });

test('純文字：去掉標籤與常見實體', () => {
    assert.equal(plainText('<b>你好</b>&amp;<i>再見</i>&nbsp;'), '你好&再見');
    assert.equal(plainText(undefined), '');
});

test('開頭和標題重複的大標題要認得出來（圖示、空白不影響）', () => {
    assert.ok(isTitleHeading(blk('heading1', '小夜'), '小夜'));
    assert.ok(isTitleHeading(blk('heading1', '小夜 聊天紀錄 #1'), '💬 小夜 聊天紀錄 #1'));
    assert.ok(!isTitleHeading(blk('heading1', '另一個標題'), '小夜'));
    assert.ok(!isTitleHeading(blk('heading2', '小夜'), '小夜'));
    assert.ok(!isTitleHeading(undefined, '小夜'));
});

test('目次：編號分兩層、跳過和標題重複的大標題、空標題不列', () => {
    const blocks = [
        blk('heading1', '小夜'),
        blk('text', '前言'),
        blk('heading2', '基本資料'),
        blk('heading3', '外表'),
        blk('heading3', '<b>個性</b>'),
        blk('heading2', '   '),
        blk('heading2', '聊天紀錄')
    ];
    assert.deepEqual(tocFromBlocks(blocks, '小夜').map(t => [t.number, t.level, t.text]), [
        ['1', 1, '基本資料'], ['1.1', 2, '外表'], ['1.2', 2, '個性'], ['2', 1, '聊天紀錄']
    ]);
    assert.equal(tocFromBlocks(blocks, '小夜')[0].id, 'heading2:基本資料');
});

test('目次：一開始就是小標題時當成第一層', () => {
    assert.deepEqual(tocFromBlocks([blk('heading3', '甲'), blk('heading2', '乙')], '丙').map(t => [t.number, t.level]), [['1', 1], ['2', 1]]);
});

const T = new Date(2026, 11, 25, 9, 5).getTime();

test('修訂時間：中文日期、星期與時分（本地時間）', () => {
    assert.equal(formatRevision(T), '2026年12月25日（週五）09:05');
    assert.equal(formatRevision(undefined), '');
});

const char = { id: 'c1', page_type: 'character', title: '小夜', character_id: 'a', created_at: T, updated_at: T };
const all = [
    char,
    { id: 'l1', page_type: 'chat-log', character_id: 'a' },
    { id: 'l2', page_type: 'chat-log', character_id: 'a' },
    { id: 'w1', page_type: 'char-wiki', character_id: 'a', tags: ['角色自己寫', '一起經歷'] },
    { id: 'w2', page_type: 'char-wiki', character_id: 'b' }
];

test('資訊框：角色頁列出紀錄與條目數量，只算自己的', () => {
    assert.deepEqual(infoboxRows(char, { records: all, charName: '小夜' }), [
        ['類型', '角色'], ['聊天紀錄', '2 篇'], ['自己寫的條目', '1 篇'], ['建立', '2026年12月25日'], ['最後修訂', '2026年12月25日']
    ]);
});

test('資訊框：角色寫的條目有作者與分類；筆記只有類型與時間', () => {
    const entry = { ...all[3], created_at: T, updated_at: T };
    assert.deepEqual(infoboxRows(entry, { records: all, charName: '小夜' }).slice(0, 3), [['類型', '角色自己寫的條目'], ['作者', '小夜'], ['分類', '一起經歷']]);
    assert.deepEqual(infoboxRows({ id: 'n', page_type: 'note', created_at: T, updated_at: T }, { records: all }), [['類型', '筆記'], ['建立', '2026年12月25日'], ['最後修訂', '2026年12月25日']]);
});

test('導言：角色頁用「描述」那一條；其他頁面沒有', () => {
    const blocks = [blk('heading1', '小夜'), blk('bulleted-list', '描述: <b>夜裡</b>最溫柔的聊天對象')];
    assert.equal(leadText({ page_type: 'character', blocks }), '夜裡最溫柔的聊天對象');
    assert.equal(leadText({ page_type: 'note', blocks }), '');
    assert.equal(leadText({ page_type: 'character', blocks: [] }), '');
});

test('分類：類型、角色名與標籤，不重複', () => {
    assert.deepEqual(categoriesOf(all[3], '小夜'), ['角色自己寫的條目', '小夜', '角色自己寫', '一起經歷']);
    assert.deepEqual(categoriesOf({ page_type: 'character', tags: ['角色'] }, '小夜'), ['角色', '小夜']);
    assert.deepEqual(categoriesOf({ page_type: 'unknown' }, ''), []);
});
