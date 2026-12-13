-- 書庫唯一的一張表（密文、狀態、撤下名單、次數計數都在這裡）。大的值分成幾段存（part 0、1、2…），見 worker/d1-store.js。
-- 建立：wrangler d1 execute siios-books --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS objects (
    key   TEXT    NOT NULL,
    part  INTEGER NOT NULL,
    etag  TEXT    NOT NULL,
    value TEXT    NOT NULL,
    PRIMARY KEY (key, part)
);
