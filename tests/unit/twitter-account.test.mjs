import { test } from 'node:test';
import assert from 'node:assert/strict';
import { effectiveAccount, scopedKey, accountPrompt, ADULT_ACCOUNT, ADULT_ACCOUNT_PROMPT } from '../../js/apps/twitter/account.js';

const DATA_KEYS = ['twitter_profile', 'twitter_user_tweets', 'twitter_npc_tweets', 'twitter_bookmarks',
    'twitter_notifications', 'twitter_pending_reactions', 'twitter_npc_follows', 'twitter_npc_unfollowed', 'twitter_memories'];

test('推特帳號：成年且選了小帳才是小帳，其他都是主帳', () => {
    assert.equal(effectiveAccount('adult', true), 'adult');
    assert.equal(effectiveAccount('main', true), 'main');
    assert.equal(effectiveAccount(undefined, true), 'main');
    assert.equal(effectiveAccount(null, true), 'main');
});

test('推特帳號：未成年就算設定裡存的是小帳，也一律是主帳', () => {
    assert.equal(effectiveAccount('adult', false), 'main');
});

test('推特資料：主帳的 key 不變，小帳的 key 全部不同於主帳', () => {
    for (const key of DATA_KEYS) {
        assert.equal(scopedKey(key, 'main'), key);
        assert.match(scopedKey(key, 'adult'), /^twitter_adult_/);
        assert.notEqual(scopedKey(key, 'adult'), key);
    }
    assert.equal(new Set(DATA_KEYS.map(k => scopedKey(k, 'adult'))).size, DATA_KEYS.length);
});

test('推特 AI 提示：小帳用成人提示；主帳沿用傳入的提示，不會多出成人提示', () => {
    assert.equal(accountPrompt('adult', 'M'), ADULT_ACCOUNT_PROMPT);
    assert.equal(accountPrompt('main', 'M'), 'M');
    assert.equal(accountPrompt('main'), '');
    assert.match(ADULT_ACCOUNT_PROMPT, /成年/);
    assert.match(ADULT_ACCOUNT_PROMPT, /未成年/);
});

test('推特安全：未成年無論存了什麼，讀寫的 key 都是主帳、拿到的提示都不是成人提示', () => {
    for (const stored of ['adult', 'main', undefined, 'whatever']) {
        const account = effectiveAccount(stored, false);
        for (const key of DATA_KEYS) assert.equal(scopedKey(key, account), key);
        assert.notEqual(accountPrompt(account, 'MINOR'), ADULT_ACCOUNT_PROMPT);
        assert.equal(accountPrompt(account, 'MINOR'), 'MINOR');
    }
    assert.notEqual(effectiveAccount('adult', false), ADULT_ACCOUNT);
});
