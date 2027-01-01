// 遊戲畫面的按鈕音效：檔案真的在、有授權聲明、開關存得住
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SOUNDS, soundOn, setSound, sfx } from '../../js/core/game-sfx.js';

const asset = name => new URL('../../assets/sfx/' + name, import.meta.url);

test('每個音效都有 WAV 檔，旁邊附授權', () => {
    assert.deepEqual(Object.keys(SOUNDS).sort(), ['back', 'open', 'pop', 'tap']);
    for (const file of Object.values(SOUNDS)) {
        const b = readFileSync(asset(file + '.wav'));
        assert.equal(b.toString('ascii', 0, 4), 'RIFF', file);
        assert.equal(b.toString('ascii', 8, 12), 'WAVE', file);
    }
    const license = readFileSync(asset('LICENSE.txt'), 'utf8');
    assert.match(license, /MIT License/);
    assert.match(license, /SoundWeaver/);
});

test('預設開著；關掉之後記得住', () => {
    const store = new Map();
    globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
    try {
        assert.equal(soundOn(), true);
        setSound(false);
        assert.equal(soundOn(), false);
        assert.doesNotThrow(() => sfx('tap'));
        setSound(true);
        assert.equal(soundOn(), true);
        assert.doesNotThrow(() => sfx('tap'), '沒有 AudioContext 的環境不能因此壞掉');
        assert.doesNotThrow(() => sfx('沒有這個音'));
    } finally { delete globalThis.localStorage; }
});
