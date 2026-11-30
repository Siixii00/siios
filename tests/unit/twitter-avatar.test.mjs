import { test } from 'node:test';
import assert from 'node:assert/strict';
import { npcAvatarGradient } from '../../js/apps/twitter/avatar.js';

test('NPC 頭像：同一個名字永遠是同一個顏色', () => {
    assert.equal(npcAvatarGradient('AI_Weekly'), npcAvatarGradient('AI_Weekly'));
});

test('NPC 頭像：不同名字大多是不同顏色，且格式是合法的漸層', () => {
    const names = ['AI_Weekly', 'TechNews_Bot', 'World_News', 'Design_Daily', 'ScienceNow', 'GamingHub', 'Steam_Updates', 'GitHub_Developers', '小夜', '阿澄'];
    for (const name of names) assert.match(npcAvatarGradient(name), /^linear-gradient\(135deg, hsl\(\d+, 65%, 52%\), hsl\(\d+, 70%, 68%\)\)$/);
    assert.ok(new Set(names.map(npcAvatarGradient)).size >= 8);
});

test('NPC 頭像：空名字或非字串也不會出錯', () => {
    assert.match(npcAvatarGradient(''), /^linear-gradient/);
    assert.match(npcAvatarGradient(undefined), /^linear-gradient/);
});
