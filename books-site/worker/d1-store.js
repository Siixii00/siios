// 書庫的儲存層：把 Worker 用到的那幾個動作（get／put／delete／list，put 可帶 onlyIf 做「比較再寫入」）做在 Cloudflare D1 上。
// D1 一列最多 2 MB，所以大的值切成幾段存；同一個值的每一段帶同一個 etag，一次寫入整批是一個交易（要嘛全成、要嘛全不動）。
const CHUNK = 500000; // 每段的字元數；就算全是中文（一字 3 位元組）也低於 D1 每列 2 MB 的上限

function split(text) {
    const parts = [];
    for (let at = 0; at < text.length;) {
        let end = Math.min(at + CHUNK, text.length);
        const last = text.charCodeAt(end - 1);
        if (end < text.length && last >= 0xd800 && last <= 0xdbff) end--; // 不把一個字（代理對）切成兩半
        parts.push(text.slice(at, end));
        at = end;
    }
    return parts.length ? parts : [''];
}

const INSERT = 'INSERT INTO objects (key, part, etag, value) VALUES (?1, 0, ?2, ?3) ON CONFLICT (key, part)';
// 第一段真的寫進去（part 0 帶著這次的 etag）時，後面的敘述才會生效
const WROTE = 'EXISTS (SELECT 1 FROM objects WHERE key = ?1 AND part = 0 AND etag = ?2)';

export function d1Store(db) {
    const q = (sql, ...args) => db.prepare(sql).bind(...args);
    return {
        async get(key) {
            const { results } = await q('SELECT etag, value FROM objects WHERE key = ?1 ORDER BY part', key).all();
            if (!results.length) return null;
            const body = results.map(r => r.value).join('');
            return { etag: results[0].etag, body, text: async () => body };
        },
        // 條件不成立回 null
        async put(key, value, { onlyIf } = {}) {
            const etag = crypto.randomUUID();
            const [first, ...rest] = split(value);
            let head;
            if (onlyIf?.etagMatches) head = q('UPDATE objects SET etag = ?2, value = ?3 WHERE key = ?1 AND part = 0 AND etag = ?4', key, etag, first, onlyIf.etagMatches);
            else if (onlyIf?.etagDoesNotMatch === '*') head = q(`${INSERT} DO NOTHING`, key, etag, first);
            else head = q(`${INSERT} DO UPDATE SET etag = excluded.etag, value = excluded.value`, key, etag, first);
            const [res] = await db.batch([
                head,
                q(`DELETE FROM objects WHERE key = ?1 AND part > 0 AND ${WROTE}`, key, etag),
                ...rest.map((part, i) => q(`INSERT INTO objects (key, part, etag, value) SELECT ?1, ?3, ?2, ?4 WHERE ${WROTE}`, key, etag, i + 1, part))
            ]);
            return res.meta.changes ? { etag } : null;
        },
        async delete(key) { await q('DELETE FROM objects WHERE key = ?1', key).run(); },
        // cursor 是上一頁最後一個鍵，翻頁途中刪資料不會跳號
        async list({ prefix = '', cursor = '', limit = 1000 } = {}) {
            const { results } = await q('SELECT key FROM objects WHERE part = 0 AND key >= ?1 AND key < ?1 || char(65535) AND key > ?2 ORDER BY key LIMIT ?3', prefix, cursor, limit + 1).all();
            const objects = results.slice(0, limit).map(r => ({ key: r.key }));
            return { objects, truncated: results.length > limit, cursor: objects.at(-1)?.key };
        }
    };
}
