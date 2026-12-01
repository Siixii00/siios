import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIN, DAILY_SHIFTS, JOBS, jobById, emptyWork, shiftsLeft, startShift, shiftStatus, claimShift, abandonShift, maxDailyPay } from '../../js/core/jobs.js';

const T0 = Date.UTC(2026, 11, 1, 9, 0);
const D1 = '2026-12-1', D2 = '2026-12-2';

test('開工之後倒數，時間到了才能領薪水，領完才能開下一班', () => {
    let s = startShift(emptyWork(), 'cafe', T0, D1);
    const st = shiftStatus(s, T0 + 60 * MIN);
    assert.equal(st.done, false);
    assert.equal(st.leftMs, 60 * MIN);
    assert.throws(() => claimShift(s, T0 + 60 * MIN), /還沒結束/);
    assert.throws(() => startShift(s, 'flyer', T0 + 60 * MIN, D1), /已經在上班/);
    const r = claimShift(s, T0 + 120 * MIN);
    assert.equal(r.pay, 850);
    assert.equal(r.state.current, null);
    assert.equal(r.state.earned, 850);
});

test('沒開 App 也照算：很久以後回來照樣領得到，薪水不會因為拖延變多或變少', () => {
    const s = startShift(emptyWork(), 'books', T0, D1);
    assert.equal(claimShift(s, T0 + 4 * 60 * MIN).pay, 1400);
    assert.equal(claimShift(s, T0 + 100 * 24 * 60 * MIN).pay, 1400);
});

test('每天最多 2 班，換一天重新算；進行中的班不受換日影響', () => {
    let s = emptyWork();
    for (let i = 0; i < DAILY_SHIFTS; i++) {
        s = startShift(s, 'flyer', T0 + i * 40 * MIN, D1);
        s = claimShift(s, T0 + i * 40 * MIN + 30 * MIN).state;
    }
    assert.equal(shiftsLeft(s, D1), 0);
    assert.throws(() => startShift(s, 'flyer', T0 + 200 * MIN, D1), /今天已經上過/);
    assert.equal(shiftsLeft(s, D2), DAILY_SHIFTS);
    s = startShift(s, 'books', T0 + 1440 * MIN, D2);
    assert.equal(shiftsLeft(s, D2), DAILY_SHIFTS - 1);
});

test('放棄沒有薪水，今天的班數也不退', () => {
    let s = startShift(emptyWork(), 'books', T0, D1);
    s = abandonShift(s);
    assert.equal(s.current, null);
    assert.equal(s.earned, 0);
    assert.equal(shiftsLeft(s, D1), DAILY_SHIFTS - 1);
    assert.throws(() => abandonShift(s), /沒有在上班/);
});

test('不能領兩次、沒有的工作會報錯', () => {
    const s = startShift(emptyWork(), 'flyer', T0, D1);
    const r = claimShift(s, T0 + 30 * MIN);
    assert.throws(() => claimShift(r.state, T0 + 31 * MIN), /沒有在上班/);
    assert.throws(() => startShift(emptyWork(), 'nope', T0, D1), /沒有這份工作/);
    assert.equal(jobById('nope'), null);
});

test('數字檢查：短班時薪最高、長班時薪最低；打工一天最多 $2,800', () => {
    const rate = j => j.pay / (j.minutes / 60);
    const sorted = [...JOBS].sort((a, b) => a.minutes - b.minutes);
    for (let i = 1; i < sorted.length; i++) assert.ok(rate(sorted[i]) < rate(sorted[i - 1]), sorted[i].id);
    assert.equal(maxDailyPay(), 2800);
    assert.ok(JOBS.every(j => j.lines.length >= 3 && j.icon && j.name));
});

import { workMemoryText } from '../../js/core/jobs.js';
import { MEMORY_SOURCE_IDS } from '../../js/core/memory-sources.js';

test('打工的記憶：寫出做了什麼、多久、領多少；記憶來源已登記', () => {
    assert.equal(workMemoryText(jobById('books'), 1400), '用戶打工：書店店員，做了 4 小時，領了 $1,400 的薪水。');
    assert.equal(workMemoryText(jobById('flyer'), 300), '用戶打工：發傳單，做了 30 分鐘，領了 $300 的薪水。');
    assert.ok(MEMORY_SOURCE_IDS.includes('work'));
});
