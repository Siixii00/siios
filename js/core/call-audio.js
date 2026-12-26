// 通話錄音：另外放一個小資料庫（不動主資料庫的結構、不會進備份檔）
import { openDB } from '../vendor/idb.js';

const DB = 'siios-call-audio';
const open = () => openDB(DB, 1, {
    upgrade: db => db.createObjectStore('calls', { keyPath: 'id' }).createIndex('chatId', 'chatId')
});
async function use(run) {
    const db = await open();
    try { return await run(db); }
    finally { db.close(); }
}

/** record：{ id, chatId, voice, lang, clips: [{ who: 'them'|'me', text, audio: Blob|null }] } */
export const saveCall = record => use(db => db.put('calls', record));
export const getCall = id => use(db => db.get('calls', id));
export const deleteCall = id => use(db => db.delete('calls', id));
