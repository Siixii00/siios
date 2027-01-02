// 打工的畫面：場景＋徵人單＋打卡單
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JOB_VIEW, workHtml } from '../../js/apps/work/board.js';
import { JOBS, emptyWork, startShift, shiftStatus } from '../../js/core/jobs.js';
import { SPRITES } from '../../js/core/pixel-sprites.js';
import { sceneSpec } from '../../js/apps/dating/scene3d.js';

const DAY = '2027-1-1', NOW = Date.UTC(2027, 0, 1, 10);
const html = (state, extra = {}) => workHtml({ state, day: DAY, selected: 'cafe', balance: 1234, status: shiftStatus(state, extra.now ?? NOW), ...extra });

test('每份工作都有自己的場景和像素圖', () => {
    const custom = JSON.stringify(sceneSpec('沒有這個地點'));
    for (const j of JOBS) {
        assert.ok(SPRITES[JOB_VIEW[j.id].icon], j.id);
        assert.notEqual(JSON.stringify(sceneSpec(JOB_VIEW[j.id].scene)), custom, j.id);
    }
    assert.equal(new Set(JOBS.map(j => JOB_VIEW[j.id].scene)).size, JOBS.length);
});

test('沒在上班：三張徵人單、選到的那張亮著、開工鍵開的是它', () => {
    const out = html(emptyWork());
    for (const j of JOBS) assert.ok(out.includes(`data-job="${j.id}"`), j.id);
    assert.match(out, /data-job="cafe" aria-pressed="true"/);
    assert.match(out, /data-job="flyer" aria-pressed="false"/);
    assert.match(out, /class="gx-key main fx-beam" data-act="start" data-id="cafe">/);
    assert.match(out, /class="dt-stage3d"/);
    assert.match(out, /class="dt-view3d"/);
    assert.match(out, /1,234/);
});

test('今天班做完了：開工鍵按不下去', () => {
    const out = html({ ...emptyWork(), day: DAY, count: 2 });
    assert.match(out, /data-act="start" data-id="cafe" disabled/);
});

test('上班中：打卡單倒數、可以放棄；時間到才能領薪水', () => {
    const working = startShift(emptyWork(), 'cafe', NOW, DAY);
    const busy = html(working);
    assert.match(busy, /wk-clock/);
    assert.match(busy, /data-act="giveup"/);
    assert.ok(!busy.includes('data-act="start"') && !busy.includes('data-act="claim"'));
    const done = html(working, { now: NOW + 121 * 60000 });
    assert.match(done, /data-act="claim"/);
    assert.ok(!done.includes('data-act="giveup"'));
});

test('外觀設定自訂的配色照樣套得上（遊戲配色只是預設值）', () => {
    const css = readFileSync(new URL('../../js/apps/work/style.css', import.meta.url), 'utf8');
    for (const v of ['--sx-card', '--sx-ink', '--sx-accent', '--sx-on-accent']) assert.ok(css.includes(`var(${v},`), v);
});
