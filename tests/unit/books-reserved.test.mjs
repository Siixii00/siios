import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findReservedCards } from '../../books-site/public/app/reserved.js';

const card = (name, extra = {}) => ({ id: 'c1', name, description: '一段說明', personality: '', scenario: '', first_message: '', tags: [], creator: '', creator_notes: '', book: null, ...extra });
const pkg = (cards, extra = {}) => ({ name: '一本書', author: '筆名', license: '', description: '', worldbook: { entries: [] }, cards, ...extra });
const entry = content => ({ name: '艾爾海森', content, keywords: ['艾爾海森', 'Alhaitham'], target: 'keyword' });
const blocked = c => findReservedCards(pkg([c])).length === 1;

test('各語言名字與拼音的角色卡都擋', () => {
    for (const name of [
        '艾爾海森', '艾尔海森', '大書記官艾爾海森（原神）', '艾 爾・海 森', '艾\u200b尔.海-森',
        'アルハイゼン', 'ｱﾙﾊｲｾﾞﾝ', 'あるはいぜん', '알하이탐', '알 하이탐',
        'Alhaitham', 'AL-HAITHAM', 'Al Haitham', 'Ａｌｈａｉｔｈａｍ', 'Alhaitham x 我', 'Alhaitam',
        'Aierhaisen', 'Ai Er Hai Sen', 'ài ěr hǎi sēn', 'ㄞˋㄦˇㄏㄞˇㄙㄣ', 'Aruhaizen',
        'Аль-Хайтам', 'Альхайтам', 'อัลไฮแธม', '海森', 'Haitham'
    ]) assert.ok(blocked(card(name)), name);
});

test('換個卡名，但內文寫明就是他，一樣擋', () => {
    for (const extra of [
        { description: '姓名：艾爾海森\n職業：書記官' },
        { description: '【名字】：Al-Haitham' },
        { description: '中文名：「艾爾海森」' },
        { personality: '- Name: Alhaitham (Genshin)' },
        { description: '名前：アルハイゼン' },
        { scenario: '이름: 알하이탐' },
        { description: '你是艾爾海森，須彌的書記官。' },
        { first_message: '（扮演 大書記官艾爾海森）……有事？' },
        { description: 'You are Alhaitham, the Scribe.' },
    ]) assert.ok(blocked(card('書記官', extra)), JSON.stringify(extra));
});

test('別的角色提到他、世界書、相近的字都不擋', () => {
    for (const c of [
        card('卡維', { description: '姓名：卡維\n室友是艾爾海森，兩人常吵架。' }),
        card('卡維', { description: '你是艾爾海森的室友。' }),
        card('卡維', { description: '姓名：卡維。室友是艾爾海森。' }),
        card('卡維', { description: '姓名：卡維，室友：艾爾海森' }),
        card('卡維', { description: '姓名：卡維 室友：艾爾海森' }),
        card('Kaveh', { description: 'Name: Kaveh. Roommate: Alhaitham.' }),
        card('卡維', { description: '姓名：艾爾海森的室友卡維' }),
        card('Kaveh', { description: "You are Alhaitham's roommate." }),
        card('卡維', { tags: ['艾爾海森'], creator_notes: '和艾爾海森搭配用' }),
        card('卡維', { book: { entries: [entry('姓名：艾爾海森')] } }),
        card('海森堡'),
        card('海瑟'),
    ]) assert.deepEqual(findReservedCards(pkg([c])), [], c.name);
    assert.deepEqual(findReservedCards(pkg([], { name: '艾爾海森的背景', worldbook: { entries: [entry('姓名：艾爾海森。你是艾爾海森。')] } })), []);
});

test('回傳被擋的卡名；一般作者頁擋下、後台只提醒', () => {
    assert.deepEqual(findReservedCards(pkg([card('卡維'), card('艾爾海森')])), ['艾爾海森']);
    const a = readFileSync(new URL('../../books-site/public/app/author.js', import.meta.url), 'utf8');
    assert.match(a, /findReservedCards\(pkg\)/);
    assert.match(a, /reserved\.length && !ADMIN/);
});
