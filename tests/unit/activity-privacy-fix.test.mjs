import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fixBuggyPrivacyLevel, PRIVACY_FIX_KEY } from '../../js/core/activity-privacy-fix.js';

// 假的資料庫，行為跟真的一樣：SettingsDB 是 key-value；ActivitySettingsDB.set 是「整筆覆蓋」（隱私設定頁的「保存設定」就是這樣）
const fakeDbs = ({ activity, flag } = {}) => {
    const kv = new Map(flag ? [[PRIVACY_FIX_KEY, true]] : []);
    const state = { record: activity ?? undefined, writes: 0 };
    return {
        state, kv,
        settingsDB: { get: async k => kv.get(k), set: async (k, v) => { kv.set(k, v); } },
        activitySettingsDB: {
            get: async () => state.record,
            set: async s => { state.writes++; state.record = { id: 'global', ...s, updated_at: 1 }; return state.record; }
        }
    };
};
const run = d => fixBuggyPrivacyLevel(d.settingsDB, d.activitySettingsDB);
const old = (level, extra = {}) => ({ id: 'global', global_enabled: true, global_level: level, retention_days: 14, ai_access_enabled: true, platforms: { twitter: { enabled: false, level }, youtube: { enabled: true, level } }, ...extra });

test('被 bug 存成「詳細」的設定改回「基本」，其他欄位原封不動，並記下旗標', async () => {
    const d = fakeDbs({ activity: old('detailed') });
    assert.equal(await run(d), true);
    const r = d.state.record;
    assert.equal(r.global_level, 'basic');
    assert.equal(r.global_enabled, true);
    assert.equal(r.retention_days, 14);
    assert.equal(r.ai_access_enabled, true);
    assert.equal(r.platforms.twitter.enabled, false, '平台開關不能被動到');
    assert.equal(r.id, 'global');
    assert.equal(d.kv.get(PRIVACY_FIX_KEY), true);
});

test('「基本」與「包含摘要」不動（連寫入都不該發生），旗標照記', async () => {
    for (const level of ['basic', 'summary']) {
        const d = fakeDbs({ activity: old(level) });
        assert.equal(await run(d), false, level);
        assert.equal(d.state.record.global_level, level);
        assert.equal(d.state.writes, 0, `${level} 不該被重寫`);
        assert.equal(d.kv.get(PRIVACY_FIX_KEY), true);
    }
});

test('只跑一次：遷移之後使用者自己選「詳細」並保存，再開 App 不會被改回去', async () => {
    const d = fakeDbs({ activity: old('detailed') });
    assert.equal(await run(d), true);
    // 使用者到隱私設定頁選「詳細」按保存——整筆覆蓋，這裡刻意不帶任何旗標欄位
    await d.activitySettingsDB.set({ global_enabled: true, global_level: 'detailed', retention_days: 30, ai_access_enabled: true, platforms: {} });
    assert.equal(await run(d), false);
    assert.equal(d.state.record.global_level, 'detailed');
    assert.equal(d.state.writes, 2, '遷移一次＋使用者保存一次，之後沒有再寫');
});

test('新使用者（沒有任何設定紀錄）：不建立紀錄，但要記旗標——之後自己選的「詳細」才會留下', async () => {
    const d = fakeDbs();
    assert.equal(await run(d), false);
    assert.equal(d.state.record, undefined, '不能憑空建立設定紀錄');
    assert.equal(d.state.writes, 0);
    assert.equal(d.kv.get(PRIVACY_FIX_KEY), true);
    await d.activitySettingsDB.set({ global_enabled: true, global_level: 'detailed' });
    assert.equal(await run(d), false);
    assert.equal(d.state.record.global_level, 'detailed');
});

test('旗標已經記過就整個略過，連資料庫都不讀', async () => {
    const d = fakeDbs({ activity: old('detailed'), flag: true });
    let reads = 0;
    const spy = { ...d.activitySettingsDB, get: async () => { reads++; return d.state.record; } };
    assert.equal(await fixBuggyPrivacyLevel(d.settingsDB, spy), false);
    assert.equal(reads, 0);
    assert.equal(d.state.record.global_level, 'detailed');
});

test('讀取失敗會丟出去，而且不記旗標（下次啟動再試）', async () => {
    const d = fakeDbs({ activity: old('detailed') });
    d.activitySettingsDB.get = async () => { throw new Error('idb down'); };
    await assert.rejects(run(d), /idb down/);
    assert.equal(d.kv.has(PRIVACY_FIX_KEY), false);
});

test('寫入失敗會丟出去，而且不記旗標（不會變成「沒改到卻當成改過了」）', async () => {
    const d = fakeDbs({ activity: old('detailed') });
    d.activitySettingsDB.set = async () => { throw new Error('quota'); };
    await assert.rejects(run(d), /quota/);
    assert.equal(d.kv.has(PRIVACY_FIX_KEY), false);
    assert.equal(d.state.record.global_level, 'detailed');
});

test('接線：app.js 在 initDB 之後、背景同步啟動之前跑，有 try/catch，改到才提示；sw.js 有預先快取這支檔案', () => {
    const app = readFileSync(new URL('../../js/app.js', import.meta.url), 'utf8');
    const iInit = app.indexOf('await initDB()');
    const iFix = app.indexOf('fixBuggyPrivacyLevel(SettingsDB, ActivitySettingsDB)');
    const iSync = app.indexOf('startBackgroundSync()');
    assert.ok(iInit > 0 && iFix > iInit && iSync > iFix, '順序必須是 initDB → 遷移 → 背景同步');
    const block = app.slice(app.lastIndexOf('try', iFix), iFix + 400);
    assert.match(block, /catch/, '遷移失敗不能擋住啟動');
    assert.match(app, /import \{[^}]*\bActivitySettingsDB\b[^}]*\} from '\.\/db\.js'/);
    const sw = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
    assert.ok(sw.includes('/siios/js/core/activity-privacy-fix.js'), 'sw.js 的預先快取清單要有這支檔案');
});
