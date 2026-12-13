// 測試用的 D1：介面和 Cloudflare D1 一樣（prepare／bind／all／run／batch），底下是 Node 內建的 SQLite，跑的是真的 SQL 和 books-site/schema.sql。
// 有照 D1 的兩個規矩：batch 是一個交易；單一值超過 2,000,000 位元組就拒絕。
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

const SCHEMA = readFileSync(new URL('../../books-site/schema.sql', import.meta.url), 'utf8');
const MAX_VALUE_BYTES = 2_000_000;

export function fakeD1() {
    const sql = new DatabaseSync(':memory:');
    sql.exec(SCHEMA);
    const run = (text, args) => {
        for (const a of args) if (typeof a === 'string' && Buffer.byteLength(a) > MAX_VALUE_BYTES) throw new Error('D1_ERROR: string or blob too big');
        const stmt = sql.prepare(text);
        if (/^\s*select/i.test(text)) return { results: stmt.all(...args), meta: { changes: 0 } };
        return { results: [], meta: { changes: Number(stmt.run(...args).changes) } };
    };
    const db = {
        sql,
        failAt: 0, // 設成 n：下一次 batch 執行到第 n 句時丟錯（模擬額度用完）
        prepare: text => ({
            bind: (...args) => {
                const s = { exec: () => run(text, args), all: async () => s.exec(), run: async () => s.exec() };
                return s;
            }
        }),
        async batch(statements) {
            sql.exec('BEGIN');
            try {
                const out = statements.map((s, i) => { if (i + 1 === db.failAt) { db.failAt = 0; throw new Error('D1_ERROR: daily limit exceeded'); } return s.exec(); });
                sql.exec('COMMIT');
                return out;
            } catch (e) { sql.exec('ROLLBACK'); throw e; }
        },
        // 給測試看裡面存了什麼：鍵 → 接好的整個值
        objects() {
            const map = new Map();
            for (const r of sql.prepare('SELECT key, value FROM objects ORDER BY key, part').all()) map.set(r.key, { body: (map.get(r.key)?.body ?? '') + r.value });
            return map;
        }
    };
    return db;
}
