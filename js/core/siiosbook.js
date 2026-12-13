// SIIOS 資源包（副檔名 .siiosbook）：作者把一本世界書（以後也能附角色卡）加密成一個包，別人拿金鑰解開、匯入。
// 純函式、沒有網路與資料庫：格式、金鑰、加解密、驗證、風險掃描都在這裡。傳輸（檔案、貼上碼，以後是雲端書庫）不在這裡。
//
// 內層（解密後）：
//   { format: 'siios-package', version: 1, id: 'pkg_…', revision: 1, name, author, license, description,
//     created_at, updated_at, worldbook: { entries: [{ name, content, keywords: [], target: 'global'|'keyword'|'theater', priority: 'front'|'middle'|'back', enabled }] },
//     cards: [] }   ← 預留給角色卡（這個版本只讀得懂、不會匯入，看到會提醒）
// 外層（檔案或貼上碼）：{ format: 'siios-package-enc', version: 1, alg: 'AES-256-GCM', iv, data }（都是 Base64）
//
// 金鑰：256 位元隨機（WebCrypto），顯示成 SB1-XXXXX-XXXXX-… （Crockford Base32，含 2 位元組的 CRC 檢查碼，打錯一個字就能發現）。
// 加密沿用跨裝置同步用的 Encryption（AES-256-GCM）：GCM 的驗證標籤同時驗證「金鑰對不對」與「內容有沒有被改」，錯了就不會給出半成品。
import { Encryption } from './cross-device/encryption.js';
import { assessCardRisk } from './importers/parse.js';

export const FORMAT = 'siios-package';
export const ENC_FORMAT = 'siios-package-enc';
export const VERSION = 1;
export const EXT = '.siiosbook';
export const LIMITS = { entries: 2000, entryChars: 20000, bytes: 5 * 1024 * 1024, name: 80, author: 100, license: 200, description: 2000, keywords: 50, keywordChars: 80, cards: 200 };
const MAX_ENVELOPE_CHARS = Math.ceil(LIMITS.bytes * 4 / 3) + 4096; // 5 MiB 的內容加密再轉 Base64 的長度上限
const MAX_PASTE_CHARS = Math.ceil(MAX_ENVELOPE_CHARS * 4 / 3) + 16; // 貼上碼是外層再轉一次 Base64，又長 1/3

export class SiiosBookError extends Error {
    constructor(code, message, details = []) { super(message); this.name = 'SiiosBookError'; this.code = code; this.details = details; }
}

// ───── 金鑰 ─────
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford：沒有 I L O U
const KEY_BYTES = 32;
const KEY_CHARS = 55; // (32 + 2 位元組檢查碼) × 8 ÷ 5 = 54.4 → 55
const KEY_PREFIX = 'SB1';

function crc16(bytes) {
    let crc = 0xffff;
    for (const b of bytes) {
        crc ^= b << 8;
        for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
    return crc;
}
function toBase32(bytes) {
    let bits = 0, value = 0, out = '';
    for (const b of bytes) {
        value = (value << 8) | b; bits += 8;
        while (bits >= 5) { out += ALPHABET[(value >>> (bits - 5)) & 31]; bits -= 5; }
        value &= (1 << bits) - 1;
    }
    if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
    return out;
}
function fromBase32(str) {
    let bits = 0, value = 0;
    const out = [];
    for (const ch of str) {
        value = (value << 5) | ALPHABET.indexOf(ch); bits += 5;
        if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
        value &= (1 << bits) - 1;
    }
    return { bytes: Uint8Array.from(out), leftover: value }; // leftover 必須是 0（補齊用的位元）
}
const b64ToBytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
const bytesToB64 = bytes => btoa(String.fromCharCode(...bytes));

// 產生一把新金鑰，回傳顯示用的字串（SB1-…）
export async function generateKey() {
    return formatKey(await Encryption.generateKey());
}

// Base64（32 位元組）→ SB1-XXXXX-XXXXX-…
export function formatKey(base64) {
    const raw = b64ToBytes(base64);
    if (raw.length !== KEY_BYTES) throw new SiiosBookError('bad-key', '金鑰長度不對');
    const crc = crc16(raw);
    const chars = toBase32(Uint8Array.from([...raw, crc >> 8, crc & 255]));
    return `${KEY_PREFIX}-${chars.match(/.{1,5}/g).join('-')}`;
}

// 使用者貼上或打的金鑰 → Base64（32 位元組）。大小寫、空白、連字號都不計，O 當 0、I／L 當 1
export function parseKey(text) {
    let s = String(text ?? '').toUpperCase().replace(/[\s-]+/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
    if (s.startsWith(KEY_PREFIX) && s.length === KEY_PREFIX.length + KEY_CHARS) s = s.slice(KEY_PREFIX.length);
    if (!s) throw new SiiosBookError('bad-key', '還沒有填金鑰');
    const bad = [...s].find(ch => !ALPHABET.includes(ch));
    if (bad) throw new SiiosBookError('bad-key', `金鑰裡有不認得的字元「${bad}」`);
    if (s.length !== KEY_CHARS) throw new SiiosBookError('bad-key', `金鑰長度不對（應該是 ${KEY_PREFIX} 開頭、共 ${KEY_CHARS} 個字元，現在是 ${s.length} 個）`);
    const { bytes, leftover } = fromBase32(s);
    const raw = bytes.slice(0, KEY_BYTES), crc = (bytes[KEY_BYTES] << 8) | bytes[KEY_BYTES + 1];
    if (leftover !== 0 || bytes.length !== KEY_BYTES + 2 || crc16(raw) !== crc) throw new SiiosBookError('bad-key', '金鑰有打錯的地方（檢查碼不符），請對照一次');
    return bytesToB64(raw);
}

// ───── 包的內容與驗證 ─────
const TARGETS = ['global', 'keyword', 'theater'];
const PRIORITIES = ['front', 'middle', 'back'];
const str = v => (typeof v === 'string' ? v.trim() : '');
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

export function newPackageId() {
    return 'pkg_' + toBase32(crypto.getRandomValues(new Uint8Array(10))).toLowerCase();
}

// 檢查並整理一個包（解密後的內容、或編輯器要匯出的內容）。不合格就丟出 SiiosBookError('invalid-package', …, 問題清單)
// 回傳 { package, warnings }：package 是整理過的乾淨版本（多餘的欄位丟掉）
export function validatePackage(raw) {
    const errors = [], warnings = [];
    if (!isObj(raw)) throw new SiiosBookError('invalid-package', '這個包的內容不是正確的格式', ['不是物件']);
    if (raw.format !== FORMAT) throw new SiiosBookError('invalid-package', '這不是 SIIOS 資源包', [`format 是「${raw.format}」`]);
    if (!Number.isInteger(raw.version) || raw.version < 1) throw new SiiosBookError('invalid-package', '這個包沒有版本', ['version 不是正整數']);
    if (raw.version > VERSION) throw new SiiosBookError('unsupported-version', '這個包是比較新的格式，請先更新 App 再匯入', [`包的版本 ${raw.version}，這個 App 看得懂到 ${VERSION}`]);

    const id = str(raw.id);
    if (!/^pkg_[a-z0-9]{8,40}$/.test(id)) errors.push('id 的格式不對');
    const revision = raw.revision === undefined ? 1 : raw.revision;
    if (!Number.isInteger(revision) || revision < 1) errors.push('revision 要是正整數');
    const name = str(raw.name), author = str(raw.author), license = str(raw.license), description = str(raw.description);
    if (!name) errors.push('書名是空的');
    if (name.length > LIMITS.name) errors.push(`書名超過 ${LIMITS.name} 字`);
    if (author.length > LIMITS.author) errors.push(`作者名超過 ${LIMITS.author} 字`);
    if (license.length > LIMITS.license) errors.push(`授權說明超過 ${LIMITS.license} 字`);
    if (description.length > LIMITS.description) errors.push(`簡介超過 ${LIMITS.description} 字`);

    const rawEntries = raw.worldbook === undefined ? [] : isObj(raw.worldbook) && Array.isArray(raw.worldbook.entries) ? raw.worldbook.entries : null;
    if (rawEntries === null) errors.push('worldbook.entries 不是清單');
    const entries = [];
    if (rawEntries) {
        if (rawEntries.length > LIMITS.entries) errors.push(`條目超過 ${LIMITS.entries} 條（共 ${rawEntries.length} 條）`);
        const seen = new Set();
        rawEntries.slice(0, LIMITS.entries).forEach((e, i) => {
            const at = `第 ${i + 1} 條`;
            if (!isObj(e)) { errors.push(`${at}不是物件`); return; }
            const ename = str(e.name), content = str(e.content);
            if (!ename) errors.push(`${at}沒有名稱`);
            else if (ename.length > LIMITS.name) errors.push(`${at}「${ename.slice(0, 12)}…」名稱超過 ${LIMITS.name} 字`);
            if (!content) errors.push(`${at}「${ename.slice(0, 12)}」沒有內容`);
            else if (content.length > LIMITS.entryChars) errors.push(`${at}「${ename.slice(0, 12)}」內容超過 ${LIMITS.entryChars} 字（${content.length} 字）`);
            if (!TARGETS.includes(e.target)) errors.push(`${at}「${ename.slice(0, 12)}」的類型不對（要是 global、keyword、theater 其中一種）`);
            const priority = e.priority === undefined ? (e.target === 'global' ? 'front' : 'middle') : e.priority;
            if (!PRIORITIES.includes(priority)) errors.push(`${at}「${ename.slice(0, 12)}」的優先順序不對`);
            if (e.enabled !== undefined && typeof e.enabled !== 'boolean') errors.push(`${at}「${ename.slice(0, 12)}」的 enabled 不是 true／false`);
            let keywords = [];
            if (e.keywords !== undefined) {
                if (!Array.isArray(e.keywords) || e.keywords.some(k => typeof k !== 'string')) errors.push(`${at}「${ename.slice(0, 12)}」的關鍵字不是文字清單`);
                else keywords = [...new Set(e.keywords.map(k => k.trim()).filter(Boolean))];
            }
            if (keywords.length > LIMITS.keywords) errors.push(`${at}「${ename.slice(0, 12)}」關鍵字超過 ${LIMITS.keywords} 個`);
            if (keywords.some(k => k.length > LIMITS.keywordChars)) errors.push(`${at}「${ename.slice(0, 12)}」有關鍵字超過 ${LIMITS.keywordChars} 字`);
            if (e.target === 'keyword' && !keywords.length) errors.push(`${at}「${ename.slice(0, 12)}」是關鍵字條目，卻沒有關鍵字`);
            const dupKey = `${e.target}:${ename}`;
            if (ename && seen.has(dupKey)) errors.push(`${at}「${ename.slice(0, 12)}」和前面的條目同名（同一種類型裡名稱不能重複）`);
            seen.add(dupKey);
            entries.push({ name: ename, content, keywords: e.target === 'keyword' ? keywords : [], target: e.target, priority, enabled: e.enabled !== false });
        });
    }

    let cardCount = 0;
    if (raw.cards !== undefined) {
        if (!Array.isArray(raw.cards) || raw.cards.some(c => !isObj(c))) errors.push('cards 不是物件清單');
        else {
            cardCount = raw.cards.length;
            if (cardCount > LIMITS.cards) errors.push(`角色卡超過 ${LIMITS.cards} 張`);
            if (cardCount) warnings.push(`這個包還附了 ${cardCount} 張角色卡，這個版本的 App 還不能匯入角色卡，只會匯入世界書的部分。`);
        }
    }
    if (!entries.length && !cardCount && !errors.length) errors.push('這個包裡沒有任何條目');

    const out = {
        format: FORMAT, version: VERSION, id, revision, name, author, license, description,
        created_at: Number.isFinite(raw.created_at) ? raw.created_at : 0,
        updated_at: Number.isFinite(raw.updated_at) ? raw.updated_at : 0,
        worldbook: { entries }
    };
    if (!errors.length) {
        const bytes = new TextEncoder().encode(JSON.stringify(out)).length;
        if (bytes > LIMITS.bytes) errors.push(`整包超過 ${LIMITS.bytes / 1024 / 1024} MB（現在 ${(bytes / 1024 / 1024).toFixed(1)} MB）`);
    }
    if (errors.length) throw new SiiosBookError('invalid-package', `這個包有 ${errors.length} 個問題，不能使用`, errors.slice(0, 20));
    return { package: out, cardCount, warnings };
}

// ───── 加密與解密 ─────
// 把一個包加密成「外層」物件（寫成檔案或轉成貼上碼）。key 是 SB1-… 字串
export async function encryptPackage(pkg, key) {
    const { package: clean } = validatePackage(pkg);
    const sealed = await Encryption.encrypt(clean, parseKey(key));
    return { format: ENC_FORMAT, version: VERSION, alg: 'AES-256-GCM', iv: sealed.iv, data: sealed.data };
}

export const envelopeToText = envelope => JSON.stringify(envelope);
export const toPasteCode = envelope => btoa(JSON.stringify(envelope)); // 外層全是 ASCII，直接轉 Base64 就能貼在任何地方

// 檔案內容或貼上碼（JSON 文字或它的 Base64）→ 外層物件；不是這個格式就丟出 SiiosBookError
export function parseEnvelope(input) {
    let obj = input;
    if (typeof input === 'string') {
        const t = input.replace(/^﻿/, '').trim();
        if (t.length > (t.startsWith('{') ? MAX_ENVELOPE_CHARS : MAX_PASTE_CHARS)) throw new SiiosBookError('too-large', `內容太大（超過 ${LIMITS.bytes / 1024 / 1024} MB 的上限）`);
        if (!t) throw new SiiosBookError('bad-envelope', '還沒有選檔案或貼上內容');
        try { obj = JSON.parse(t.startsWith('{') ? t : atob(t.replace(/\s+/g, ''))); }
        catch { throw new SiiosBookError('bad-envelope', '這不是 .siiosbook 的內容（讀不出來）'); }
    }
    if (!isObj(obj) || obj.format !== ENC_FORMAT) throw new SiiosBookError('bad-envelope', '這不是 SIIOS 資源包（格式不對）');
    if (!Number.isInteger(obj.version) || obj.version < 1) throw new SiiosBookError('bad-envelope', '這個檔案沒有版本');
    if (obj.version > VERSION) throw new SiiosBookError('unsupported-version', '這個檔案是比較新的格式，請先更新 App 再匯入');
    if (obj.alg !== 'AES-256-GCM' || typeof obj.iv !== 'string' || typeof obj.data !== 'string' || !/^[A-Za-z0-9+/=]+$/.test(obj.iv + obj.data)) throw new SiiosBookError('bad-envelope', '這個檔案的內容不完整');
    if (obj.data.length > MAX_ENVELOPE_CHARS) throw new SiiosBookError('too-large', `內容太大（超過 ${LIMITS.bytes / 1024 / 1024} MB 的上限）`);
    return obj;
}

// 解開並驗證：回傳 { package, cardCount, warnings }
export async function decryptPackage(input, key) {
    const envelope = parseEnvelope(input);
    const raw = parseKey(key);
    let inner;
    try { inner = await Encryption.decrypt({ iv: envelope.iv, data: envelope.data }, raw); }
    catch { throw new SiiosBookError('wrong-key', '金鑰不對，或這個檔案被改過、損壞了'); }
    return validatePackage(inner);
}

// ───── 風險掃描（和匯入角色卡同一套規則）─────
// 回傳 { flags: [{ id, label, severe, excerpt? }], blocked }；涉及未成年的性內容會 blocked＝不提供匯入
export function assessPackageRisk(pkg) {
    const texts = [pkg.name, pkg.description];
    for (const e of pkg.worldbook.entries) texts.push(e.name, e.content, e.keywords.join(' '));
    return assessCardRisk(texts);
}

// ───── 匯入的書：來源紀錄與鎖（比照角色卡的 card_source）─────
export const BOOK_CONSENT_LABEL = '這本書是我自己的，或已取得作者同意';
export const BOOK_LOCK_NOTE = '依規則，匯入的世界書不能匯出或分享。';
export const BOOK_RULE_SHORT = '請不要照搬別人的世界書：匯入前要取得作者同意。匯入進來的書會標示來源與作者，而且不能匯出或分享。';
export const bookSourceKey = packageId => 'siiosbook:' + packageId;

export function buildBookSource(pkg, { now = Date.now() } = {}) {
    return { kind: 'siiosbook', package_id: pkg.id, revision: pkg.revision, author: pkg.author, license: pkg.license, imported_at: now, consent: 'self-or-authorized' };
}
// 有 package_source 就是匯入的書（鎖定）。自己建的書、內建世界書、角色卡附帶的書都沒有這個欄位，不受影響
export const isImportedBook = book => isObj(book?.package_source);
export const canExportBook = book => !isImportedBook(book);
export const findInstalledBook = (books, packageId) => (books || []).find(b => b.source === bookSourceKey(packageId)) || null;
