import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

// 第一次開啟的年齡頁可以直接選 iOS 或 Android 外觀
test('年齡確認頁：有 iOS／Android 兩個選項，安卓裝置預先選 Android', () => {
    const gate = src('js/core/age-gate.js');
    assert.match(gate, /name="ag-ui" value="\$\{id\}"/);
    assert.match(gate, /UIS\.map\(/);
    assert.match(gate, /hasSystemBars\(navigator\.userAgent\) \? 'android' : 'ios'/);
});

test('年齡確認頁：按確認時把選的外觀存進外觀設定（其他外觀設定不動）', () => {
    const gate = src('js/core/age-gate.js');
    assert.match(gate, /saveAppearance\(\{ \.\.\.await loadAppearance\(\), ui \}\)/);
});

test('使用說明與新手導覽的「外觀」條目寫到第一次開啟就能選 iOS 或 Android', () => {
    const help = src('js/apps/help/help-data.js');
    const entry = help.slice(help.indexOf("id: 'appearance'"), help.indexOf("id: 'appearance'") + 1500);
    assert.match(entry, /第一次開啟[^']*iOS[^']*Android/);
});
