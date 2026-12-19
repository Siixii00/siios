import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SELF, selfPairs, selfUserId, selfPairRule } from '../../js/core/fanfic-pairing.js';

test('CP 清單只留「角色 × 我」，角色 × 角色不能用', () => {
    const mine = { top: '小夜', bottom: SELF };
    assert.deepEqual(selfPairs([{ top: '小夜', bottom: '蒼' }, mine, null, { bottom: SELF }]), [mine]);
    assert.deepEqual(selfPairs(null), []);
});

test('「我」用角色綁定的面具，沒綁用第一個', () => {
    assert.equal(selfUserId({ bound_user_id: 'u2' }, [{ id: 'u1' }]), 'u2');
    assert.equal(selfUserId({}, [{ id: 'u1' }, { id: 'u2' }]), 'u1');
    assert.equal(selfUserId({}, []), null);
});

test('提示詞寫明只寫角色和我', () => {
    const rule = selfPairRule('小夜', '小遙');
    assert.match(rule, /「小夜」和「我」（使用者本人，名字是 小遙）/);
    assert.match(rule, /不可以寫任何角色與角色之間/);
    assert.doesNotMatch(selfPairRule('小夜'), /名字是/);
});

test('AO3 與 LOFTER 的生成都帶這條限定', () => {
    for (const app of ['ao3', 'lofter']) {
        const src = fs.readFileSync(new URL(`../../js/apps/${app}/index.js`, import.meta.url), 'utf8');
        assert.match(src, /selfPairRule\(/, app);
        assert.match(src, /selfUserId\(/, app);
    }
});

// ───── 自訂 NPC × NPC（單純嗑 CP，不接角色）─────
import { addNpc, removeNpc, toggleNpcPick, npcPairOf, makeNpcCp, npcPairs, usablePairs, npcPairRule, npcInfo, NPC_MAX, NPC_NAME_MAX, NPC_DESC_MAX } from '../../js/core/fanfic-pairing.js';

test('新增 NPC：名字必填、不能叫「我」、不能重複、有上限，名字與簡介會被截短', () => {
    assert.match(addNpc([], { name: '  ' }).error, /名字/);
    assert.match(addNpc([], { name: SELF }).error, /我/);
    const a = addNpc([], { name: ' 沈 硯 ', desc: '冷靜的法醫' });
    assert.equal(a.npc.name, '沈 硯');
    assert.equal(a.npc.desc, '冷靜的法醫');
    assert.ok(a.npc.id.startsWith('npc_'));
    assert.match(addNpc(a.list, { name: '沈 硯' }).error, /已經有/);
    assert.match(addNpc([...Array(NPC_MAX)].map((_, i) => ({ id: 'n' + i, name: 'N' + i })), { name: '新' }).error, /最多/);
    const long = addNpc([], { name: 'x'.repeat(50), desc: 'y'.repeat(500) });
    assert.equal(long.npc.name.length, NPC_NAME_MAX);
    assert.equal(long.npc.desc.length, NPC_DESC_MAX);
    assert.equal(addNpc(null, { name: 'A' }).list.length, 1);
});

test('NPC 配對：點已選的取消、點第三位換掉最早的、剛好兩位才成對、被刪掉的算沒選', () => {
    assert.deepEqual(toggleNpcPick([], 'a'), ['a']);
    assert.deepEqual(toggleNpcPick(['a'], 'b'), ['a', 'b']);
    assert.deepEqual(toggleNpcPick(['a', 'b'], 'c'), ['b', 'c']);
    assert.deepEqual(toggleNpcPick(['a', 'b'], 'a'), ['b']);
    const list = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
    assert.deepEqual(npcPairOf(list, ['a', 'c']).map(n => n.name), ['A', 'C']);
    assert.equal(npcPairOf(list, ['a']), null);
    assert.equal(npcPairOf(list, ['a', 'zzz']), null);
    assert.equal(npcPairOf(null, null), null);
    assert.deepEqual(removeNpc(list, 'b').map(n => n.id), ['a', 'c']);
});

test('LOFTER 關注清單：能用的是「角色 × 我」和 NPC × NPC，舊的角色 × 角色還是不能用，順序不變', () => {
    const self = { top: '小夜', bottom: SELF };
    const npc = makeNpcCp({ name: '沈硯', desc: '法醫' }, { name: '顧燼' });
    assert.deepEqual(npc, { top: '沈硯', bottom: '顧燼', npc: true, a: { name: '沈硯', desc: '法醫' }, b: { name: '顧燼', desc: '' } });
    const oldCharChar = { top: '小夜', bottom: '蒼' };
    const fakeNpc = { top: 'A', bottom: 'B', npc: true }; // 缺 a／b 資料
    assert.deepEqual(usablePairs([oldCharChar, npc, self, fakeNpc, null]), [npc, self]);
    assert.deepEqual(npcPairs([self, npc]), [npc]);
    assert.deepEqual(usablePairs(undefined), []);
});

test('NPC 提示詞：只寫這兩位、沒有「我」、有簡介才帶簡介', () => {
    const a = { name: '沈硯', desc: '冷靜的法醫' }, b = { name: '顧燼', desc: '' };
    const rule = npcPairRule(a, b);
    assert.match(rule, /「沈硯」（冷靜的法醫）/);
    assert.match(rule, /「顧燼」/);
    assert.match(rule, /沒有「我」或使用者/);
    assert.equal(npcInfo(a, b), '【沈硯】\n冷靜的法醫');
    assert.equal(npcInfo(b), '');
});

test('AO3 與 LOFTER 的 NPC 生成不帶角色記憶：角色才存互動記憶、NPC 用空的 context', () => {
    const ao3 = fs.readFileSync(new URL('../../js/apps/ao3/index.js', import.meta.url), 'utf8');
    const lofter = fs.readFileSync(new URL('../../js/apps/lofter/index.js', import.meta.url), 'utf8');
    assert.equal((ao3.match(/if \(char\) await saveInteractionMemory/g) || []).length, 2);
    assert.match(lofter, /if \(char\) await saveInteractionMemory/);
    assert.match(lofter, /const context = cp\.npc \? \{\} : await buildAppContext/);
    assert.match(ao3, /context: \{\}, rule: npcPairRule\(a, b\)/);
});
