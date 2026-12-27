import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripSecrets, settingsForRestore, mcpForRestore } from '../../js/core/backup-secrets.js';
import { FIELDS } from '../../js/core/voice-services.js';

// 每一把金鑰都用 SECRET- 開頭的假值，匯出結果裡一個都不能出現
const voiceKeys = Object.fromEntries(Object.entries(FIELDS).filter(([, f]) => f.secret).map(([k]) => [k, 'SECRET-' + k]));
const device = () => ({
    settings: {
        api_url: 'https://main.example', api_key: 'SECRET-main', model: 'm1',
        embedding_url: 'https://embed.example', embedding_model: 'e1', embedding_dimensions: 768, embedding_api_key: 'SECRET-embed',
        memory_api_url: 'https://digest.example', memory_model: 'd1', memory_api_key: 'SECRET-digest',
        vision_api_url: 'https://vision.example', vision_api_model: 'v1', vision_api_key: 'SECRET-vision',
        ziwei_api_key: 'SECRET-ziwei', tmdb_api_key: 'SECRET-tmdb', github_token: 'SECRET-github', google_drive_token: 'SECRET-drive',
        discord_bot_token: 'SECRET-bot', discord_worker_url: 'https://dc.example', discord_worker_key: 'SECRET-dcw', discord_backup_key: 'SECRET-dcb',
        bilibili_cookie: 'SECRET-cookie',
        cross_device_sync: { enabled: true, github_token: 'SECRET-sync', gist_id: 'g1' },
        wiki_notion_config: { token: 'SECRET-notion', databaseId: 'db1', mcpUrl: '' },
        synth_config: { url: 'https://synth.example', token: 'SECRET-synth', kinds: { tts: { provider: 'openai', providerUrl: 'https://p.example', key: 'SECRET-tts', voice: 'alloy' } } },
        voice_call: { tts: 'openai', openaiUrl: 'https://voice.example', ...voiceKeys },
        push_config: { enabled: true, url: 'https://push.example', key: 'SECRET-push', deviceId: 'dev1' },
        passkey_keys: [{ name: '我的筆電', key: 'abc123', created: 1 }],
        appearance: { theme: 'pink' }
    },
    mcpConfigs: [{ id: 'mcp1', name: '工具', endpoint: 'https://mcp.example', apiKey: 'SECRET-mcp', enabled: true }],
    characters: [{ id: 'c1', name: '角色' }]
});

test('備份檔裡沒有任何金鑰、權杖或 Cookie，其他資料照舊；原本的資料不會被改到', () => {
    const data = device();
    const out = stripSecrets(data);
    assert.deepEqual(JSON.stringify(out).match(/SECRET-[A-Za-z]+/g), null);
    assert.equal(out.settings.api_url, 'https://main.example');
    assert.equal(out.settings.model, 'm1');
    assert.equal(out.settings.wiki_notion_config.databaseId, 'db1');
    assert.equal(out.settings.synth_config.kinds.tts.voice, 'alloy');
    assert.equal(out.settings.voice_call.openaiUrl, 'https://voice.example');
    assert.deepEqual(out.settings.passkey_keys, data.settings.passkey_keys); // Passkey 是使用者自己產生的內容，不是服務金鑰
    assert.deepEqual(out.settings.push_config, { enabled: false, url: 'https://push.example', key: '' }); // 裝置 ID 是這台的，不能帶到別台
    assert.equal(out.mcpConfigs[0].endpoint, 'https://mcp.example');
    assert.deepEqual(out.characters, data.characters);
    assert.deepEqual(data, device());
});

test('有專用金鑰的嵌入／記憶消化服務，網址和模型也不放進備份（不然還原後主要金鑰會被送到那一家）', () => {
    const out = stripSecrets(device()).settings;
    for (const k of ['embedding_url', 'embedding_model', 'embedding_dimensions', 'memory_api_url', 'memory_model']) assert.ok(!(k in out), k);
    const shared = device();
    shared.settings.embedding_api_key = ''; // 本來就用主要金鑰的，網址照舊備份
    shared.settings.memory_api_key = '';
    const kept = stripSecrets(shared).settings;
    assert.equal(kept.embedding_url, 'https://embed.example');
    assert.equal(kept.memory_api_url, 'https://digest.example');
});

test('換到新手機：設定還原回來，金鑰是空的要自己填', () => {
    const backup = stripSecrets(device());
    const restored = settingsForRestore(backup.settings, {});
    assert.equal(restored.api_url, 'https://main.example');
    assert.ok(!('api_key' in restored));
    assert.equal(restored.synth_config.token, '');
    assert.equal(restored.push_config.enabled, false);
    assert.equal(mcpForRestore(backup.mcpConfigs[0], undefined).apiKey, '');
});

test('在同一支手機上還原：已經填好的金鑰不會被備份洗掉', () => {
    const local = device();
    const backup = stripSecrets(device());
    const restored = settingsForRestore(backup.settings, local.settings);
    assert.equal(restored.synth_config.token, 'SECRET-synth');
    assert.equal(restored.synth_config.kinds.tts.key, 'SECRET-tts');
    assert.equal(restored.voice_call.openaiKey, 'SECRET-openaiKey');
    assert.equal(restored.wiki_notion_config.token, 'SECRET-notion');
    assert.deepEqual(restored.push_config, local.settings.push_config);
    assert.equal(mcpForRestore(backup.mcpConfigs[0], local.mcpConfigs[0]).apiKey, 'SECRET-mcp');
});

test('備份裡的網址和現在的不一樣時，保留現在的網址和金鑰那一組，不把金鑰送到舊網址', () => {
    const local = device().settings;
    const old = stripSecrets(device());
    old.settings.api_url = 'https://old.example';
    old.settings.synth_config.url = 'https://old-synth.example';
    old.settings.voice_call.openaiUrl = 'https://old-voice.example';
    old.mcpConfigs[0].endpoint = 'https://old-mcp.example';
    const restored = settingsForRestore(old.settings, local);
    assert.ok(!('api_url' in restored));
    assert.equal(restored.synth_config.url, 'https://synth.example');
    assert.equal(restored.voice_call.openaiUrl, 'https://voice.example');
    assert.equal(mcpForRestore(old.mcpConfigs[0], device().mcpConfigs[0]).endpoint, 'https://mcp.example');
});

test('以前做的舊備份檔裡本來就有金鑰：照舊還原', () => {
    const restored = settingsForRestore(device().settings, {});
    assert.equal(restored.api_key, 'SECRET-main');
    assert.equal(restored.synth_config.token, 'SECRET-synth');
    assert.ok(!('deviceId' in restored.push_config)); // 舊備份裡的裝置 ID 不拿來用
    assert.equal(restored.push_config.enabled, false); // 這台沒訂閱過，要自己重新開啟
});

test('備份管理器匯出和匯入都有經過上面的處理', () => {
    const src = readFileSync(new URL('../../js/core/backup-manager.js', import.meta.url), 'utf8');
    assert.ok(src.includes('stripSecrets(data.data)') && src.includes('settingsForRestore(') && src.includes('mcpForRestore('));
});

test('舊備份帶著別台的裝置 ID：這台已經開過推播就繼續用自己的', () => {
    const local = { push_config: { enabled: true, url: 'https://push.example', key: 'k', deviceId: 'mine' } };
    assert.equal(settingsForRestore(device().settings, local).push_config.deviceId, 'mine');
});
