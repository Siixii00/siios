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
