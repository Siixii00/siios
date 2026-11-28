import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// 世界書放在公開的 repo，裡面不能出現 API 金鑰（曾經有 pollinations 的 sk_ 金鑰寫在圖片網址裡）
function jsonFiles(dir) {
    return readdirSync(dir).flatMap(name => {
        const p = join(dir, name);
        return statSync(p).isDirectory() ? jsonFiles(p) : name.endsWith('.json') ? [p] : [];
    });
}

test('世界書不含 API 金鑰', () => {
    const leaks = jsonFiles('worldbook').filter(f => /sk_[A-Za-z0-9]{16,}|[?&]key=[A-Za-z0-9_]{12,}/.test(readFileSync(f, 'utf8')));
    assert.deepEqual(leaks, []);
});
