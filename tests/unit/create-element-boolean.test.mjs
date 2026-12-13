import { test } from 'node:test';
import assert from 'node:assert/strict';

// 最小的假 DOM：模擬瀏覽器「布林屬性只看有沒有這個屬性」的行為——setAttribute('checked', 任何值) 都會變成已勾選
class FakeEl {
    constructor(tag) { this.tag = tag; this.attrs = {}; this.dataset = {}; this.listeners = []; this._bool = {}; }
    setAttribute(k, v) { this.attrs[k] = String(v); if (['checked', 'selected', 'disabled', 'hidden', 'readonly'].includes(k.toLowerCase())) this._bool[k.toLowerCase()] = true; }
    addEventListener(t, f) { this.listeners.push(t); }
    get checked() { return !!this._bool.checked; } set checked(v) { this._bool.checked = !!v; }
    get selected() { return !!this._bool.selected; } set selected(v) { this._bool.selected = !!v; }
    get disabled() { return !!this._bool.disabled; } set disabled(v) { this._bool.disabled = !!v; }
    get hidden() { return !!this._bool.hidden; } set hidden(v) { this._bool.hidden = !!v; }
    get readOnly() { return !!this._bool.readonly; } set readOnly(v) { this._bool.readonly = !!v; }
    get draggable() { return this._draggable ?? true; } set draggable(v) { this._draggable = !!v; }
    // 注意：沒有 contenteditable 這個屬性（真的 DOM 的屬性叫 contentEditable，而且是字串）
}
globalThis.document = { createElement: tag => new FakeEl(tag) };
const { createElement } = await import('../../js/components.js');

test('createElement：布林屬性傳 false 就是沒勾／沒選／沒停用（以前寫成 checked="false"，瀏覽器當成已勾選）', () => {
    assert.equal(createElement('input', '', { type: 'radio', checked: false }).checked, false);
    assert.equal(createElement('option', '', { value: '7', selected: false }).selected, false);
    assert.equal(createElement('button', '', { disabled: false }).disabled, false);
    assert.equal(createElement('input', '', { type: 'radio', checked: false }).attrs.checked, undefined, '不能留下 checked 屬性');
});

test('createElement：布林屬性傳 true 照樣有效；hidden、readOnly、draggable 這幾個現有用法不受影響', () => {
    assert.equal(createElement('input', '', { type: 'radio', checked: true }).checked, true);
    assert.equal(createElement('option', '', { selected: true }).selected, true);
    assert.equal(createElement('input', '', { type: 'file', hidden: true }).hidden, true);
    assert.equal(createElement('input', '', { type: 'text', readOnly: true }).readOnly, true);
    assert.equal(createElement('img', '', { draggable: false }).draggable, false);
});

test('createElement：不是 DOM 屬性的布林值（例如 contenteditable）、字串與數字照舊用 setAttribute', () => {
    const el = createElement('div', '', { contenteditable: true, 'data-x': 'y', tabindex: 0, 'aria-hidden': 'true', value: 'v' });
    assert.equal(el.attrs.contenteditable, 'true'); assert.equal(el.attrs.tabindex, '0'); assert.equal(el.attrs['aria-hidden'], 'true');
});

test('隱私設定頁的等級單選鈕與保留天數下拉：用 createElement 的 checked／selected 傳進布林運算式，現在選對了', () => {
    // activity-privacy-settings.js 的寫法：checked: savedSettings.global_level === level.id
    const saved = { global_level: 'basic', retention_days: 14 };
    const radios = ['basic', 'summary', 'detailed'].map(id => createElement('input', '', { type: 'radio', name: 'privacy-level', value: id, checked: saved.global_level === id }));
    assert.deepEqual(radios.map(r => r.checked), [true, false, false]);
    const opts = [7, 14, 30, 60, 90].map(d => createElement('option', '', { value: d, selected: saved.retention_days === d }));
    assert.deepEqual(opts.map(o => o.selected), [false, true, false, false, false]);
});
