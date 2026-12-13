// 測試用的假 R2：行為和 Cloudflare R2 一樣——get／put／delete／list，put 支援 onlyIf（etagMatches／etagDoesNotMatch），條件不成立回 null
export function fakeR2() {
    const store = new Map();
    let n = 0;
    return {
        store,
        async get(key) {
            const o = store.get(key);
            if (!o) return null;
            return { key, etag: o.etag, size: o.body.length, body: new Blob([o.body]).stream(), text: async () => o.body };
        },
        async put(key, value, opts = {}) {
            const text = typeof value === 'string' ? value : await new Response(value).text();
            const cur = store.get(key), c = opts.onlyIf;
            if (c) {
                if (c.etagDoesNotMatch === '*' && cur) return null;
                if (c.etagMatches && (!cur || cur.etag !== c.etagMatches)) return null;
            }
            const etag = 'etag' + (++n);
            store.set(key, { body: text, etag });
            return { key, etag };
        },
        async delete(key) { store.delete(key); },
        async list({ prefix = '', cursor, limit = 1000 } = {}) {
            const keys = [...store.keys()].filter(k => k.startsWith(prefix)).sort();
            const from = cursor ? Number(cursor) : 0;
            const slice = keys.slice(from, from + limit);
            return { objects: slice.map(key => ({ key, size: store.get(key).body.length })), truncated: from + limit < keys.length, cursor: String(from + limit) };
        }
    };
}
