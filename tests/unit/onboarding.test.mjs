import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    STATE_KEY, LOOKS_KEY, offerDecision, stepsFor, tourGroups, validatePersona, validateApi, bindingRows, summaryLines, hintLines
} from '../../js/core/onboarding-core.js';
import { CATEGORIES, ENTRIES } from '../../js/apps/help/help-data.js';
import { lookBox, lookTabs, lookRows } from '../../js/apps/dating/look-editor.js';
import { LOOK_GROUPS, DEFAULT_LOOK } from '../../js/apps/dating/pixel.js';

test('第一次使用：全新的使用者才會自動出現引導', () => {
    assert.equal(offerDecision({}), 'offer');
    assert.equal(offerDecision({ state: undefined, characters: 0, users: 0, chats: 0, apiUrl: '', apiKey: '' }), 'offer');
    assert.equal(offerDecision({ apiUrl: '   ', apiKey: '  ' }), 'offer', '只有空白的網址不算填過');
});

test('舊使用者（已經有任何資料）不會被叫去跑引導，而是被記成已完成', () => {
    assert.equal(offerDecision({ characters: 1 }), 'existing');
    assert.equal(offerDecision({ users: 2 }), 'existing');
    assert.equal(offerDecision({ chats: 3 }), 'existing');
    assert.equal(offerDecision({ apiUrl: 'https://api.openai.com' }), 'existing');
    assert.equal(offerDecision({ apiKey: 'sk-test' }), 'existing');
});

test('看過或略過的就不再自動出現（不管現在有沒有資料）', () => {
    for (const how of ['shown', 'finished', 'skipped', 'existing']) {
        assert.equal(offerDecision({ state: { done: how !== 'shown', how, at: 1 } }), 'seen');
        assert.equal(offerDecision({ state: { done: true, how }, characters: 5 }), 'seen');
    }
    assert.equal(STATE_KEY, 'onboarding_state');
});

test('步驟：小人只給滿 18 歲的，綁定要有角色才有；功能導覽每個人都有、在 AI 服務之後；一定以歡迎開頭、完成結尾', () => {
    assert.deepEqual(stepsFor({ adult: true, hasCharacters: false }), ['welcome', 'persona', 'look', 'api', 'tour', 'done']);
    assert.deepEqual(stepsFor({ adult: false, hasCharacters: false }), ['welcome', 'persona', 'api', 'tour', 'done']);
    assert.deepEqual(stepsFor({ adult: true, hasCharacters: true }), ['welcome', 'persona', 'look', 'bind', 'api', 'tour', 'done']);
    assert.deepEqual(stepsFor({ adult: false, hasCharacters: true }), ['welcome', 'persona', 'bind', 'api', 'tour', 'done']);
    assert.deepEqual(stepsFor(), ['welcome', 'persona', 'api', 'tour', 'done']);
});

test('功能導覽：用的就是「使用說明」的資料，每個功能剛好出現一次，分類照使用說明的順序', () => {
    const groups = tourGroups();
    assert.deepEqual(groups.map(g => g.id), CATEGORIES.filter(c => ENTRIES.some(e => e.cat === c.id)).map(c => c.id));
    const shown = groups.flatMap(g => g.entries);
    assert.equal(shown.length, ENTRIES.length);
    assert.deepEqual(new Set(shown), new Set(ENTRIES), '導覽裡的每一筆就是使用說明裡的同一筆（不是另外抄一份）');
    for (const g of groups) assert.ok(g.name && g.entries.every(e => e.cat === g.id && e.name && e.what), g.id);
});

test('新手引導畫面：每個步驟都有對應的畫面，歡迎頁可以直接跳到功能導覽', () => {
    const src = readFileSync(new URL('../../js/core/onboarding.js', import.meta.url), 'utf8');
    for (const step of ['welcome', 'persona', 'look', 'bind', 'api', 'tour', 'done']) assert.match(src, new RegExp(`\\n        ${step}: `), step + ' 沒有畫面');
    assert.match(src, /data-ob="tour"/, '歡迎頁要有直接看功能導覽的按鈕');
    assert.match(src, /act === 'tour'/);
});

test('面具：什麼都沒填 = 略過；填了其他卻沒名字要補名字；網址要像網址', () => {
    assert.deepEqual(validatePersona({}), { ok: true, data: null });
    assert.deepEqual(validatePersona({ name: '  ', avatar: ' ', personality: '' }), { ok: true, data: null });
    assert.equal(validatePersona({ personality: '愛喝咖啡' }).ok, false);
    assert.equal(validatePersona({ avatar: 'https://example.com/a.png' }).ok, false);
    assert.equal(validatePersona({ name: '小明', avatar: 'javascript:alert(1)' }).ok, false);
    assert.equal(validatePersona({ name: '小明', avatar: 'example.com/a.png' }).ok, false);
    assert.deepEqual(validatePersona({ name: ' 小明 ', avatar: ' https://example.com/a.png ', personality: ' 愛喝咖啡 ' }).data,
        { name: '小明', avatar: 'https://example.com/a.png', personality: '愛喝咖啡' });
    assert.equal(validatePersona({ name: '小明', avatar: 'data:image/jpeg;base64,AAAA' }).ok, true, '從手機選的照片是 data URL');
    assert.equal(validatePersona({ name: 'x'.repeat(100) }).data.name.length, 30);
});

test('AI 服務：全空 = 略過；要有網址；金鑰可以空；模型空白就不蓋掉原本的設定', () => {
    assert.deepEqual(validateApi({}), { ok: true, data: null });
    assert.equal(validateApi({ key: 'sk-x' }).ok, false);
    assert.equal(validateApi({ url: 'api.openai.com' }).ok, false);
    assert.equal(validateApi({ url: 'ftp://x.com' }).ok, false);
    assert.deepEqual(validateApi({ url: ' https://api.openai.com/ ', key: ' sk-x ', model: ' gpt-4o-mini ' }).data,
        { api_url: 'https://api.openai.com/', api_key: 'sk-x', model: 'gpt-4o-mini' });
    const noModel = validateApi({ url: 'http://localhost:11434', key: '' }).data;
    assert.deepEqual(noModel, { api_url: 'http://localhost:11434', api_key: '' });
    assert.ok(!('model' in noModel));
});

test('綁定清單：已經綁了別的面具的角色預設不勾；綁到已刪除的面具視為沒綁', () => {
    const users = [{ id: 'u1', name: '小明' }, { id: 'u2', name: '' }];
    const rows = bindingRows([
        { id: 'c1', name: '阿森' },
        { id: 'c2', name: '小栗', bound_user_id: 'u1' },
        { id: 'c3', name: '', bound_user_id: 'u2' },
        { id: 'c4', name: '老王', bound_user_id: 'gone' }
    ], users);
    assert.deepEqual(rows.map(r => [r.id, r.preChecked, r.current]), [['c1', true, ''], ['c2', false, '小明'], ['c3', false, '未命名'], ['c4', true, '']]);
    assert.equal(rows[2].name, '未命名');
    assert.deepEqual(bindingRows(), []);
});

test('完成畫面：列出做了什麼；沒做的給提示，永遠提醒可以重來', () => {
    assert.deepEqual(summaryLines({}), []);
    assert.deepEqual(summaryLines({ persona: '小明', lookSaved: true, bound: 2, api: true }),
        ['已建立面具「小明」', '約會的小人已儲存', '已把 2 個角色綁定到這個面具', 'AI 服務設定已儲存']);
    const bare = hintLines({}).join('\n');
    assert.match(bare, /聊天 API 串接/);
    assert.match(bare, /免費聊天服務捷徑/, '新手要被指到免費捷徑');
    assert.match(bare, /Char 設定/);
    assert.match(bare, /Discord/);
    assert.match(bare, /開發者社群/, '新手要被指到開發者社群');
    assert.match(bare, /新手引導/);
    const ready = hintLines({ hasCharacters: true, hasApi: true }).join('\n');
    assert.doesNotMatch(ready, /聊天 API 串接/);
    assert.doesNotMatch(ready, /免費聊天服務捷徑/);
    assert.doesNotMatch(ready, /Char 設定/);
    assert.match(ready, /新手引導/);
    assert.match(ready, /設定 → 使用說明/, '忘了怎麼用要被指到使用說明');
});

test('小人存檔的鑰匙和約會用的是同一個（約會、引導各寫一份常數，不能不一致）', () => {
    const dating = readFileSync(new URL('../../js/apps/dating/index.js', import.meta.url), 'utf8');
    assert.match(dating, new RegExp(`const LOOKS_KEY = '${LOOKS_KEY}'`));
});

test('捏小人的編輯畫面（約會與引導共用）：每個分頁、每個部位的每個選項都在', () => {
    const tabs = lookTabs(0);
    for (const g of LOOK_GROUPS) assert.ok(tabs.includes(`>${g.name}</button>`), g.name);
    LOOK_GROUPS.forEach((g, tab) => {
        const html = lookRows(DEFAULT_LOOK, 'opt', tab);
        for (const [key, , list] of g.fields) {
            assert.equal(html.split(`data-opt="${key}"`).length - 1, list.length, key);
        }
    });
    const box = lookBox(DEFAULT_LOOK, 1);
    assert.match(box, /class="dt-sprite/);
    assert.match(box, /dt-ltab on" data-ltab="1"/);
});
