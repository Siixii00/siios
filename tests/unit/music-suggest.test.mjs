import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKey, parseSuggestion, personaOf, buildSuggestMessages } from '../../js/core/music-suggest.js';
import { resolveParams, composeSong, KEY_NAMES, MODES } from '../../js/core/music-compose.js';
import { MAX_NAME } from '../../js/core/music-library.js';

test('parseKey：調名（含升降記號、小寫、後面跟著文字）轉成 0～11；讀不懂回 null', () => {
    assert.deepEqual(['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].map(parseKey), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    assert.equal(parseKey(' f# 小調'), 6);
    assert.equal(parseKey('Db'), 1);
    assert.equal(parseKey('B♭'), 10);
    assert.equal(parseKey('Cb'), 11);
    assert.equal(parseKey('B#'), 0);
    assert.equal(parseKey('A♯'), 10);
    for (const bad of ['', null, undefined, 'H', '大調', '12', 5]) assert.equal(parseKey(bad), null, String(bad));
    assert.deepEqual(KEY_NAMES.map(parseKey), KEY_NAMES.map((_, i) => i), '我們自己的調名都讀得回來');
});

test('parseSuggestion：吃得下 JSON、```程式碼區塊、前後有說明的回覆；欄位轉成引擎的參數', () => {
    const want = { title: '雨天咖啡館', mode: 'minor', key: 9, bpm: 84, timbre: 'piano', drums: 'light' };
    const json = '{"title":"雨天咖啡館","mode":"minor","key":"A","bpm":84,"timbre":"piano","drums":"light"}';
    assert.deepEqual(parseSuggestion(json), want);
    assert.deepEqual(parseSuggestion('好的！給你：\n```json\n' + json + '\n```\n希望你喜歡'), want);
    assert.deepEqual(parseSuggestion('<think>想一想</think>' + json), want);
    // 中文名稱也認得；曲名的引號與書名號會拿掉；速度夾在 50～180
    assert.deepEqual(parseSuggestion('{"title":"《夜空》","mode":"小調","key":"Eb","bpm":300,"timbre":"鈴音","drums":"無鼓"}'), { title: '夜空', mode: 'minor', key: 3, bpm: 180, timbre: 'bell', drums: 'off' });
    assert.equal(parseSuggestion('{"bpm":"20"}').bpm, 50);
    assert.equal(parseSuggestion('{"key":"C"}').key, 0, 'C（0）是有效的調');
    assert.equal(parseSuggestion('{"title":"' + '長'.repeat(80) + '"}').title.length, MAX_NAME);
});

test('parseSuggestion：讀不懂的欄位丟掉、一個都沒有就回 null（不會亂改設定）', () => {
    assert.deepEqual(parseSuggestion('{"title":"好","mode":"lydian","key":"H","bpm":"fast","timbre":"guitar","drums":"loud"}'), { title: '好' });
    for (const bad of ['', '沒有 JSON', '[1,2]', '{}', '{"mode":"nope"}', null, undefined, '{"title":"   "}']) assert.equal(parseSuggestion(bad), null, String(bad));
});

test('parseSuggestion 的結果餵給作曲引擎一定得到合法的曲子', () => {
    const s = parseSuggestion('{"title":"x","mode":"blues","key":"F#","bpm":77,"timbre":"chip","drums":"busy"}');
    const { title, ...params } = s;
    const song = composeSong({ seed: 3, ...params });
    assert.deepEqual([song.params.mode, song.params.key, song.params.bpm, song.params.timbre, song.params.drums], ['blues', 6, 77, 'chip', 'busy']);
});

test('personaOf：只帶名稱、性格、說話風格（截短），沒有角色就用一般的音樂朋友', () => {
    assert.equal(personaOf(null), '你是一位愛音樂的朋友。');
    assert.equal(personaOf({}), '你是一位愛音樂的朋友。');
    const p = personaOf({ name: '小雨', personality: '溫柔'.repeat(200), speech_style: '輕聲', memories: ['不該出現'], api_key: 'sk-secret' });
    assert.match(p, /^你是「小雨」。性格：/);
    assert.ok(p.includes('說話風格：輕聲'));
    assert.ok(p.length < 330, `persona 長度 ${p.length}`);
    assert.doesNotMatch(p, /不該出現|sk-secret/);
});

test('buildSuggestMessages：兩則訊息、列出所有合法選項、帶上角色與想要的感覺與目前設定；沒說感覺時照角色喜好', () => {
    const params = resolveParams({ seed: 5, mode: 'minor', key: 9, bpm: 84, timbre: 'piano' });
    const msgs = buildSuggestMessages({ persona: personaOf({ name: '小雨' }), mood: '下雨天的咖啡店', params });
    assert.deepEqual(msgs.map(m => m.role), ['system', 'user']);
    assert.match(msgs[0].content, /小雨/);
    for (const id of [...Object.keys(MODES), 'piano', 'chip', 'bell', 'pad', 'off', 'light', 'steady', 'busy', ...KEY_NAMES]) assert.ok(msgs[0].content.includes(id), id);
    assert.match(msgs[1].content, /下雨天的咖啡店/);
    assert.match(msgs[1].content, /A 小調 · 84 BPM · 鋼琴/);
    assert.match(buildSuggestMessages({ params })[1].content, /沒有特別要求/);
    assert.ok(msgs.map(m => m.content).join('').length < 900, '提示詞很短（省 token）');
});

test('這個檔案沒有任何網路請求；studio.js 只在按鈕處理器裡呼叫一次 APIClient.complete（預設完全不呼叫 AI）', () => {
    const lib = readFileSync(new URL('../../js/core/music-suggest.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(lib, /fetch|APIClient|XMLHttpRequest/);
    const studio = readFileSync(new URL('../../js/apps/music/studio.js', import.meta.url), 'utf8');
    assert.equal(studio.match(/APIClient\.complete\(/g)?.length, 1);
    const at = studio.indexOf('APIClient.complete(');
    assert.ok(studio.lastIndexOf("$('#st-ai-btn').onclick", at) > studio.lastIndexOf('function regenerate', at), '呼叫在按鈕的 onclick 裡');
    for (const f of ['albums.js', 'playback.js']) assert.doesNotMatch(readFileSync(new URL(`../../js/apps/music/${f}`, import.meta.url), 'utf8'), /APIClient/, f);
});
