import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBundle, toMemoryContent } from '../../js/core/chat-bridge.js';

const character = { id: 'c1', name: '小依', personality: '溫柔', scenario: '同居', avatar: 'data:big' };

test('同步包只帶這個角色用得到的東西', () => {
    const b = buildBundle({
        platform: 'line', character,
        user: { name: '阿星', personality: '夜貓', speech_style: '短句', taboos: ['蟲'], avatar: 'data:big' },
        globalSettings: [{ name: '世界', content: '海上城市', enabled: true }, { name: '關掉的', content: 'x', enabled: false }],
        globalForbidden: [{ name: '禁詞', content: '寶子', enabled: true }],
        keywords: [{ name: '貓', content: '麻糬', keywords: ['貓'], enabled: true, priority: 'middle' }],
        worldInfo: [
            { name: '給他的', content: 'A', characterFilter: ['c1'], enabled: true },
            { name: '給別人的', content: 'B', characterFilter: ['c2'], enabled: true },
        ],
        memories: [
            { id: 'm1', character_id: 'c1', content: '一起看海', importance: 0.9, timestamp: 2 },
            { id: 'm2', character_id: 'c2', content: '別人的', timestamp: 3 },
            { id: 'm3', character_id: 'c1', content: '[LINE 聊天] 橋接裡本來就有', timestamp: 4 },
            { id: 'm4', character_id: 'c1', content: '[微信 聊天] 別的平台的要帶', timestamp: 1 },
        ],
        dislikes: '不要一直叫我早睡',
    });
    assert.deepEqual(b.character, { id: 'c1', name: '小依', personality: '溫柔', scenario: '同居' });
    assert.deepEqual(b.user, { name: '阿星', personality: '夜貓', speech_style: '短句', taboos: ['蟲'] });
    assert.deepEqual(b.entries.map(e => e.content), ['海上城市', '寶子', '麻糬', 'A']);
    assert.equal(b.entries[1].forbidden, true);
    assert.deepEqual(b.entries[2].keys, ['貓']);
    assert.deepEqual(b.memories.map(m => m.content), ['一起看海', '[微信 聊天] 別的平台的要帶']);
    assert.equal(b.dislikes, '不要一直叫我早睡');
});

test('拉回來的一輪對話變成一則記憶', () => {
    assert.equal(
        toMemoryContent({ user: '在嗎', reply: '在' }, { platform: 'line', userName: '阿星', characterName: '小依' }),
        '[LINE 聊天] 阿星：在嗎\n小依：在',
    );
});
