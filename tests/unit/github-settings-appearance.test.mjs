import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../js/apps/settings/github-settings.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');

test('設定 › Github 設定的「預設外觀」深色／淺色真的切換外觀（走外觀系統，不是只寫聊天室主題用的 appearance_theme）', () => {
    assert.ok(src.includes("import { currentAppearance, saveAppearance } from '../../core/appearance-dom.js'"));
    assert.ok(src.includes("saveAppearance({ ...currentAppearance(), mode: 'dark' })"));
    assert.ok(src.includes("saveAppearance({ ...currentAppearance(), mode: 'light' })"));
    assert.ok(!src.includes("SettingsDB.set('appearance_theme'"), 'appearance_theme 是聊天室主題用的，不能拿來切外觀');
    assert.ok(src.includes("mode === 'dark'") && src.includes("mode === 'light'"), '勾選要看目前真正的外觀');
});
