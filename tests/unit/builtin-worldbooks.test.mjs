// 內建世界書清單：每一本的檔案都在；象牙塔、月讀、蛾摩拉不內建，檔案也不留在倉庫。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import worldbookInstaller from '../../js/core/worldbook-installer.js';

const dir = new URL('../../worldbook/', import.meta.url);

test('內建清單裡的每一本都有檔案', async () => {
    const builtin = await worldbookInstaller.scanWorldbooks();
    assert.equal(builtin.length, 29);
    for (const w of builtin) assert.ok(existsSync(new URL(w.filename, dir)), w.filename);
});

test('象牙塔、月讀、蛾摩拉不在內建清單，也不在 worldbook/', async () => {
    const moved = /ivory|象牙塔|月讀|蛾摩拉/;
    assert.deepEqual((await worldbookInstaller.scanWorldbooks()).map(w => w.id).filter(id => moved.test(id)), []);
    assert.deepEqual(readdirSync(dir, { recursive: true }).map(String).filter(f => moved.test(f)), []);
});
