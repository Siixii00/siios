// SIIOS 資源包（副檔名 .siiosbook）：作者把世界書與角色卡加密成一個包，別人拿金鑰解開、匯入。
// 純函式、沒有網路與資料庫：格式、金鑰、加解密、驗證、指紋、風險掃描都在這裡。傳輸（檔案、貼上碼、書庫）不在這裡。
//
// 內層（解密後）：
//   { format: 'siios-package', version: 1, id: 'pkg_…', revision: 1, name, author, license, description, created_at, updated_at,
//     worldbook: { entries: [{ name, content, keywords: [], target: 'global'|'keyword'|'theater', priority: 'front'|'middle'|'back', enabled }] },
//     cards: [{ id: 'c1', name, description, personality, scenario, first_message, tags: [], creator, creator_notes, book?: { entries: [...] } }],
//     skins?: [聊天裝扮（chat-skin.js 的 shareFields）],
//     stickers?: [{ name, src: 'data:image/…;base64,…' }],
//     fonts?: [{ name, url: 'https://…' }] }   只放下載網址，不放字型檔。skins／stickers／fonts 沒有的包不寫這個欄位
//   除了 stickers，不放任何圖片（版權考量）：頭像等圖片欄位、文字裡的圖片（data:image、<img>、![](…)）驗證時一律自動拿掉；要頭像，讀者在自己的 App 設，只存在本機。
// 外層（檔案、貼上碼、雲端書庫存的）：{ format: 'siios-package-enc', version: 1, alg: 'AES-256-GCM', iv, data }（都是 Base64）
//
// 金鑰：256 位元隨機（WebCrypto），顯示成 SC1-XXXXX-XXXXX-… （Crockford Base32，含 2 位元組的 CRC 檢查碼，打錯一個字就能發現）。
// 書庫的「查詢碼」由金鑰單向算出（伺服器只看得到查詢碼，推不出金鑰）；作者的「管理碼」是另一組 MG1-… 的隨機值，伺服器只存它的雜湊。
// 加密沿用跨裝置同步用的 Encryption（AES-256-GCM）：GCM 的驗證標籤同時驗證「金鑰對不對」與「內容有沒有被改」，錯了就不會給出半成品。
import { Encryption } from './cross-device/encryption.js';
import { assessCardRisk } from './importers/parse.js';
import { checkSkinCss, shareFields } from './chat-skin.js';

export const FORMAT = 'siios-package';
export const ENC_FORMAT = 'siios-package-enc';
export const VERSION = 1;
export const EXT = '.siiosbook';
export const LIMITS = {
    entries: 2000, entryChars: 20000, bytes: 5 * 1024 * 1024, name: 80, author: 100, license: 200, description: 2000, keywords: 50, keywordChars: 80,
    cards: 200, cardChars: 20000, cardNotes: 2000, tags: 20, tagChars: 40, skins: 30,
    stickers: 100, stickerName: 20, stickerChars: 1_400_000, fonts: 20, fontName: 40, fontUrl: 500 // stickerChars：約 1 MB 的圖
};
const MAX_ENVELOPE_CHARS = Math.ceil(LIMITS.bytes * 4 / 3) + 4096; // 5 MiB 的內容加密再轉 Base64 的長度上限
const MAX_PASTE_CHARS = Math.ceil(MAX_ENVELOPE_CHARS * 4 / 3) + 16; // 貼上碼是外層再轉一次 Base64，又長 1/3
export const MAX_ENVELOPE_LENGTH = MAX_ENVELOPE_CHARS;

export class SiiosBookError extends Error {
    constructor(code, message, details = []) { super(message); this.name = 'SiiosBookError'; this.code = code; this.details = details; }
}

// ───── 雜湊與編碼 ─────
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford：沒有 I L O U
const utf8 = s => new TextEncoder().encode(s);
const b64ToBytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
const bytesToB64 = bytes => btoa(String.fromCharCode(...bytes));
const hex = bytes => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
async function sha256(...parts) {
    const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
    return new Uint8Array(await crypto.subtle.digest('SHA-256', all));
}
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

// ───── 金鑰（SC1-）與管理碼（MG1-）：同一種寫法，前綴不同 ─────
const SECRET_BYTES = 32;
const SECRET_CHARS = 55; // (32 + 2 位元組檢查碼) × 8 ÷ 5 = 54.4 → 55
const SECRETS = { key: { prefix: 'SC1', what: '金鑰' }, manage: { prefix: 'MG1', what: '管理碼' } };

function encodeSecret(kind, raw) {
    if (raw.length !== SECRET_BYTES) throw new SiiosBookError('bad-key', `${SECRETS[kind].what}長度不對`);
    const crc = crc16(raw);
    const chars = toBase32(Uint8Array.from([...raw, crc >> 8, crc & 255]));
    return `${SECRETS[kind].prefix}-${chars.match(/.{1,5}/g).join('-')}`;
}
// 使用者貼上或打的字串 → 原始位元組。大小寫、空白、連字號都不計，O 當 0、I／L 當 1
function decodeSecret(kind, text) {
    const { prefix, what } = SECRETS[kind], other = SECRETS[kind === 'key' ? 'manage' : 'key'];
    let s = String(text ?? '').toUpperCase().replace(/[\s-]+/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
    if (s.startsWith(other.prefix) && s.length === other.prefix.length + SECRET_CHARS) throw new SiiosBookError('bad-key', `這是${other.what}，不是${what}`);
    if (s.startsWith(prefix) && s.length === prefix.length + SECRET_CHARS) s = s.slice(prefix.length);
    if (!s) throw new SiiosBookError('bad-key', `還沒有填${what}`);
    const bad = [...s].find(ch => !ALPHABET.includes(ch));
    if (bad) throw new SiiosBookError('bad-key', `${what}裡有不認得的字元「${bad}」`);
    if (s.length !== SECRET_CHARS) throw new SiiosBookError('bad-key', `${what}長度不對（應該是 ${prefix} 開頭、共 ${SECRET_CHARS} 個字元，現在是 ${s.length} 個）`);
    const { bytes, leftover } = fromBase32(s);
    const raw = bytes.slice(0, SECRET_BYTES), crc = (bytes[SECRET_BYTES] << 8) | bytes[SECRET_BYTES + 1];
    if (leftover !== 0 || bytes.length !== SECRET_BYTES + 2 || crc16(raw) !== crc) throw new SiiosBookError('bad-key', `${what}有打錯的地方（檢查碼不符），請對照一次`);
    return raw;
}

// 產生一把新金鑰，回傳顯示用的字串（SC1-…）
export async function generateKey() {
    return formatKey(await Encryption.generateKey());
}
// Base64（32 位元組）→ SC1-XXXXX-XXXXX-…
export const formatKey = base64 => encodeSecret('key', b64ToBytes(base64));
// 使用者貼上或打的金鑰 → Base64（32 位元組）
export const parseKey = text => bytesToB64(decodeSecret('key', text));

// 書庫的「查詢碼」：金鑰單向算出來的 26 個字元（小寫）。伺服器只存得到它，推不出金鑰
export async function lookupId(key) {
    const digest = await sha256(utf8('siios-lookup:'), decodeSecret('key', key));
    return toBase32(digest.slice(0, 16)).toLowerCase();
}
export const LOOKUP_ID_RE = /^[a-z0-9]{26}$/;

// 管理碼：作者用它更新或刪除書庫裡的包。伺服器只存雜湊（hex）
export function generateManageToken() {
    return encodeSecret('manage', crypto.getRandomValues(new Uint8Array(SECRET_BYTES)));
}
export async function manageHash(token) {
    return hex(await sha256(utf8('siios-manage:'), decodeSecret('manage', token)));
}
// 要證明自己是作者時送給書庫的值（管理碼的原始 32 位元組，Base64）；書庫自己算雜湊來比對，所以建立時只送雜湊、之後才送這個
export const manageSecret = token => bytesToB64(decodeSecret('manage', token));

// ───── 圖片：世界書與角色卡不放圖片（版權考量） ─────
// 先拿 <img>，再拿 Markdown 圖片，最後才拿 data:image 網址（<img src="data:…"> 只算一張）
const IMAGE_PATTERNS = [/<img\b[^>]*>/gi, /!\[[^\]]*\]\([^)]*\)/g, /data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=_-]+/gi];
export function stripImages(text) {
    let t = String(text ?? ''), removed = 0;
    for (const re of IMAGE_PATTERNS) t = t.replace(re, () => { removed++; return ''; });
    return { text: t, removed };
}
const IMAGE_FIELDS = ['avatar', 'image', 'images', 'icon', 'picture', 'portrait', 'cover', 'banner'];

// ───── 包的內容與驗證 ─────
// 貼圖只收內嵌的點陣圖：外部網址會被用來追蹤，SVG 可以夾帶程式
const STICKER_SRC = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const httpsUrl = s => { try { const u = new URL(s); return /^https:\/\//i.test(s) && !u.username && !u.password; } catch { return false; } };

const TARGETS = ['global', 'keyword', 'theater'];
const PRIORITIES = ['front', 'middle', 'back'];
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const hasValue = v => (Array.isArray(v) ? v.length > 0 : typeof v === 'string' ? v.trim() !== '' : v != null && v !== false);

export function newPackageId() {
    return 'pkg_' + toBase32(crypto.getRandomValues(new Uint8Array(10))).toLowerCase();
}

// 檢查並整理一個包（解密後的內容、或編輯器要上傳的內容）。不合格就丟出 SiiosBookError('invalid-package', …, 問題清單)
// 回傳 { package, cardCount, warnings, imageRemoved }：package 是整理過的乾淨版本（多餘的欄位丟掉、圖片拿掉）
export function validatePackage(raw) {
    const errors = [], warnings = [];
    if (!isObj(raw)) throw new SiiosBookError('invalid-package', '這個包的內容不是正確的格式', ['不是物件']);
    if (raw.format !== FORMAT) throw new SiiosBookError('invalid-package', '這不是 SIIOS 資源包', [`format 是「${raw.format}」`]);
    if (!Number.isInteger(raw.version) || raw.version < 1) throw new SiiosBookError('invalid-package', '這個包沒有版本', ['version 不是正整數']);
    if (raw.version > VERSION) throw new SiiosBookError('unsupported-version', '這個包是比較新的格式，請先更新 App 再匯入', [`包的版本 ${raw.version}，這個 App 看得懂到 ${VERSION}`]);

    let imageRemoved = 0;
    const clean = s => { const r = stripImages(typeof s === 'string' ? s : ''); imageRemoved += r.removed; return r.text.trim(); };
    const dropImageFields = o => { for (const k of IMAGE_FIELDS) if (hasValue(o[k])) imageRemoved++; };
    dropImageFields(raw);

    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (!/^pkg_[a-z0-9]{8,40}$/.test(id)) errors.push('id 的格式不對');
    const revision = raw.revision === undefined ? 1 : raw.revision;
    if (!Number.isInteger(revision) || revision < 1) errors.push('revision 要是正整數');
    const name = clean(raw.name), author = clean(raw.author), license = clean(raw.license), description = clean(raw.description);
    if (!name) errors.push('書名是空的');
    if (name.length > LIMITS.name) errors.push(`書名超過 ${LIMITS.name} 字`);
    if (author.length > LIMITS.author) errors.push(`作者名超過 ${LIMITS.author} 字`);
    if (license.length > LIMITS.license) errors.push(`授權說明超過 ${LIMITS.license} 字`);
    if (description.length > LIMITS.description) errors.push(`簡介超過 ${LIMITS.description} 字`);

    let entryTotal = 0;
    // 一份條目清單（整個包的世界書，或某張卡附帶的書）；同一份清單裡同一種類型的名稱不能重複
    const checkEntries = (list, where) => {
        const out = [], seen = new Set();
        list.forEach((e, i) => {
            if (++entryTotal > LIMITS.entries) return;
            const at = `${where}第 ${i + 1} 條`;
            if (!isObj(e)) { errors.push(`${at}不是物件`); return; }
            dropImageFields(e);
            const ename = clean(e.name), content = clean(e.content), tag = ename.slice(0, 12);
            if (!ename) errors.push(`${at}沒有名稱`);
            else if (ename.length > LIMITS.name) errors.push(`${at}「${tag}…」名稱超過 ${LIMITS.name} 字`);
            if (!content) errors.push(`${at}「${tag}」沒有內容`);
            else if (content.length > LIMITS.entryChars) errors.push(`${at}「${tag}」內容超過 ${LIMITS.entryChars} 字（${content.length} 字）`);
            if (!TARGETS.includes(e.target)) errors.push(`${at}「${tag}」的類型不對（要是 global、keyword、theater 其中一種）`);
            const priority = e.priority === undefined ? (e.target === 'global' ? 'front' : 'middle') : e.priority;
            if (!PRIORITIES.includes(priority)) errors.push(`${at}「${tag}」的優先順序不對`);
            if (e.enabled !== undefined && typeof e.enabled !== 'boolean') errors.push(`${at}「${tag}」的 enabled 不是 true／false`);
            let keywords = [];
            if (e.keywords !== undefined) {
                if (!Array.isArray(e.keywords) || e.keywords.some(k => typeof k !== 'string')) errors.push(`${at}「${tag}」的關鍵字不是文字清單`);
                else keywords = [...new Set(e.keywords.map(k => k.trim()).filter(Boolean))];
            }
            if (keywords.length > LIMITS.keywords) errors.push(`${at}「${tag}」關鍵字超過 ${LIMITS.keywords} 個`);
            if (keywords.some(k => k.length > LIMITS.keywordChars)) errors.push(`${at}「${tag}」有關鍵字超過 ${LIMITS.keywordChars} 字`);
            if (e.target === 'keyword' && !keywords.length) errors.push(`${at}「${tag}」是關鍵字條目，卻沒有關鍵字`);
            const dupKey = `${e.target}:${ename}`;
            if (ename && seen.has(dupKey)) errors.push(`${at}「${tag}」和前面的條目同名（同一種類型裡名稱不能重複）`);
            seen.add(dupKey);
            out.push({ name: ename, content, keywords: e.target === 'keyword' ? keywords : [], target: e.target, priority, enabled: e.enabled !== false });
        });
        return out;
    };

    const rawEntries = raw.worldbook === undefined ? [] : isObj(raw.worldbook) && Array.isArray(raw.worldbook.entries) ? raw.worldbook.entries : null;
    if (rawEntries === null) errors.push('worldbook.entries 不是清單');
    const entries = rawEntries ? checkEntries(rawEntries, '') : [];

    const cards = [];
    if (raw.cards !== undefined) {
        if (!Array.isArray(raw.cards) || raw.cards.some(c => !isObj(c))) errors.push('cards 不是物件清單');
        else {
            if (raw.cards.length > LIMITS.cards) errors.push(`角色卡超過 ${LIMITS.cards} 張`);
            const ids = new Set();
            raw.cards.slice(0, LIMITS.cards).forEach((c, i) => {
                const at = `第 ${i + 1} 張角色卡`;
                dropImageFields(c);
                const cid = typeof c.id === 'string' ? c.id.trim() : '', cname = clean(c.name);
                if (!/^c[a-z0-9]{1,15}$/.test(cid)) errors.push(`${at}的 id 格式不對（要像 c1）`);
                else if (ids.has(cid)) errors.push(`${at}的 id「${cid}」重複`);
                ids.add(cid);
                if (!cname) errors.push(`${at}沒有名稱`);
                else if (cname.length > LIMITS.name) errors.push(`${at}「${cname.slice(0, 12)}…」名稱超過 ${LIMITS.name} 字`);
                const card = { id: cid, name: cname };
                for (const f of ['description', 'personality', 'scenario', 'first_message']) {
                    card[f] = clean(c[f]);
                    if (card[f].length > LIMITS.cardChars) errors.push(`${at}「${cname.slice(0, 12)}」的 ${f} 超過 ${LIMITS.cardChars} 字`);
                }
                if (!card.description && !card.personality && !card.scenario && !card.first_message) errors.push(`${at}「${cname.slice(0, 12)}」沒有任何內容`);
                card.creator = clean(c.creator); card.creator_notes = clean(c.creator_notes);
                if (card.creator.length > LIMITS.author) errors.push(`${at}的原作者名超過 ${LIMITS.author} 字`);
                if (card.creator_notes.length > LIMITS.cardNotes) errors.push(`${at}的作者備註超過 ${LIMITS.cardNotes} 字`);
                card.tags = [];
                if (c.tags !== undefined) {
                    if (!Array.isArray(c.tags) || c.tags.some(t => typeof t !== 'string')) errors.push(`${at}的標籤不是文字清單`);
                    else card.tags = [...new Set(c.tags.map(t => t.trim()).filter(Boolean))];
                }
                if (card.tags.length > LIMITS.tags || card.tags.some(t => t.length > LIMITS.tagChars)) errors.push(`${at}的標籤太多或太長（最多 ${LIMITS.tags} 個、每個 ${LIMITS.tagChars} 字）`);
                card.book = null;
                if (c.book !== undefined && c.book !== null) {
                    if (!isObj(c.book) || !Array.isArray(c.book.entries)) errors.push(`${at}附帶的世界書不是 { entries: [] }`);
                    else card.book = { entries: checkEntries(c.book.entries, `${at}附帶的世界書`) };
                }
                cards.push(card);
            });
        }
    }
    const skins = [];
    if (raw.skins !== undefined) {
        if (!Array.isArray(raw.skins) || raw.skins.some(s => !isObj(s))) errors.push('skins 不是物件清單');
        else {
            if (raw.skins.length > LIMITS.skins) errors.push(`聊天裝扮超過 ${LIMITS.skins} 套`);
            raw.skins.slice(0, LIMITS.skins).forEach((s, i) => {
                const at = `第 ${i + 1} 套聊天裝扮`;
                if (hasValue(s.bgImage)) imageRemoved++; // 裝扮的 avatar 是「頭像形狀」不是圖片，不用 dropImageFields
                const out = shareFields(s);
                if (!out.name) errors.push(`${at}沒有名稱`);
                const checked = checkSkinCss(out.css, { untrusted: true });
                if (!checked.ok) errors.push(`${at}的 CSS 不能用：${checked.error}`);
                skins.push(out);
            });
        }
    }
    // 貼圖與字體網址：兩種都是「名稱＋一個內容欄位」的清單
    const namedList = (key, label, unit, max, maxName, read) => {
        const list = raw[key], out = [];
        if (list === undefined) return out;
        if (!Array.isArray(list) || list.some(x => !isObj(x))) { errors.push(`${key} 不是物件清單`); return out; }
        if (list.length > max) errors.push(`${label}超過 ${max} ${unit}`);
        list.slice(0, max).forEach((x, i) => {
            const at = `第 ${i + 1} ${unit}${label}`, xname = clean(x.name);
            if (!xname) errors.push(`${at}沒有名稱`);
            else if (xname.length > maxName) errors.push(`${at}名稱超過 ${maxName} 字`);
            out.push({ name: xname, ...read(x, at) });
        });
        return out;
    };
    const stickers = namedList('stickers', '貼圖', '張', LIMITS.stickers, LIMITS.stickerName, (x, at) => {
        const src = typeof x.src === 'string' ? x.src : '';
        if (src.length > LIMITS.stickerChars) errors.push(`${at}太大（一張約 1 MB 以內）`);
        else if (!STICKER_SRC.test(src)) errors.push(`${at}不是可以用的圖片（PNG、JPG、GIF、WebP）`);
        return { src };
    });
    const fonts = namedList('fonts', '字體', '個', LIMITS.fonts, LIMITS.fontName, (x, at) => {
        const url = typeof x.url === 'string' ? x.url.trim() : '';
        if (url.length > LIMITS.fontUrl || !httpsUrl(url)) errors.push(`${at}的下載網址要是 https:// 開頭（最多 ${LIMITS.fontUrl} 字）`);
        return { url };
    });
    if (entryTotal > LIMITS.entries) errors.push(`條目超過 ${LIMITS.entries} 條（世界書加上角色卡附帶的書，共 ${entryTotal} 條）`);
    if (!entries.length && !cards.length && !skins.length && !stickers.length && !fonts.length && !errors.length) errors.push('這個包裡沒有任何條目或角色卡');
    if (imageRemoved) warnings.push(`已自動拿掉 ${imageRemoved} 張圖片：世界書和角色卡不放圖片（版權考量）。要頭像請在 SIIOS 的 Char 設定自己設，只存在你的手機上。`);

    const out = {
        format: FORMAT, version: VERSION, id, revision, name, author, license, description,
        created_at: Number.isFinite(raw.created_at) ? raw.created_at : 0,
        updated_at: Number.isFinite(raw.updated_at) ? raw.updated_at : 0,
        worldbook: { entries }, cards, ...(skins.length ? { skins } : {}), ...(stickers.length ? { stickers } : {}), ...(fonts.length ? { fonts } : {})
    };
    if (!errors.length) {
        const bytes = utf8(JSON.stringify(out)).length;
        if (bytes > LIMITS.bytes) errors.push(`整包超過 ${LIMITS.bytes / 1024 / 1024} MB（現在 ${(bytes / 1024 / 1024).toFixed(1)} MB）`);
    }
    if (errors.length) throw new SiiosBookError('invalid-package', `這個包有 ${errors.length} 個問題，不能使用`, errors.slice(0, 20));
    return { package: out, cardCount: cards.length, warnings, imageRemoved };
}

// ───── 內容指紋（撤下名單用） ─────
// 只看「內容」：條目（類型、名稱、內容、關鍵字）與角色卡（名稱、四個文字欄位、標籤、附帶的書）。排序後算 SHA-256（hex）。
// 書名、作者、授權、版本、id、優先順序、啟用與否都不算，所以改個作者名或版本號躲不掉；內容只要差一個字就是不同的指紋（「原封不動」才擋）
const nfc = s => String(s ?? '').normalize('NFC').trim();
const entryKey = e => JSON.stringify([e.target, nfc(e.name), nfc(e.content), [...e.keywords].map(nfc).sort()]);
const cardKey = c => JSON.stringify([nfc(c.name), nfc(c.description), nfc(c.personality), nfc(c.scenario), nfc(c.first_message), [...c.tags].map(nfc).sort(), c.book ? c.book.entries.map(entryKey).sort() : []]);
const skinKey = ({ name, ...look }) => JSON.stringify(Object.keys(look).sort().map(k => [k, look[k]]));
export async function contentFingerprint(pkg) {
    // 沒有裝扮、貼圖、字體的包不加這些鍵，指紋和以前算的一樣。貼圖只看圖、字體只看網址
    const canonical = JSON.stringify({ e: pkg.worldbook.entries.map(entryKey).sort(), c: pkg.cards.map(cardKey).sort(), ...(pkg.skins?.length ? { s: pkg.skins.map(skinKey).sort() } : {}),
        ...(pkg.stickers?.length ? { p: pkg.stickers.map(x => x.src).sort() } : {}), ...(pkg.fonts?.length ? { f: pkg.fonts.map(x => x.url).sort() } : {}) });
    return hex(await sha256(utf8(canonical)));
}

// ───── 加密與解密 ─────
// 把一個包加密成「外層」物件（寫成檔案、轉成貼上碼、或上傳到書庫）。key 是 SC1-… 字串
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

// 解開並驗證：回傳 { package, cardCount, warnings, imageRemoved }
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
    return assessCardRisk(packageTexts(pkg));
}
function packageTexts(pkg) {
    const texts = [pkg.name, pkg.description];
    const addEntries = list => { for (const e of list) texts.push(e.name, e.content, e.keywords.join(' ')); };
    addEntries(pkg.worldbook.entries);
    for (const c of pkg.cards) {
        texts.push(c.name, c.description, c.personality, c.scenario, c.first_message, c.tags.join(' '), c.creator_notes);
        if (c.book) addEntries(c.book.entries);
    }
    for (const s of pkg.skins || []) texts.push(s.name, s.css);
    for (const s of pkg.stickers || []) texts.push(s.name); // 只掃得到名稱，圖的內容看不出來
    for (const f of pkg.fonts || []) texts.push(f.name, f.url);
    return texts;
}

// ───── 內容提醒：只提醒、不擋（未滿 18 的性內容在上面擋）─────
// 上傳的人要再確認一次才放上書庫，讀者匯入前也看得到。用關鍵字判斷，會誤判也會漏掉。
const REMINDERS = [
    { id: 'misogyny', label: '可能有貶低、物化女性的字詞', re: /母豬|母猪|破麻(?!袋)|婊子|賤貨|贱货|肉便器|女奴|女人就[該该]|女人天生就|打老婆/g },
    { id: 'abuse', label: '提到性虐待或性暴力', re: /性虐待|性暴力|迷姦|迷奸|下藥性侵|下药性侵|輪姦|轮奸/g },
    { id: 'forced', label: '含「強制愛」題材', re: /強制愛|强制爱/g, mustAck: true },
    { id: 'trafficking', label: '提到人口販賣', re: /人口販賣|人口贩卖|人口販運|人口贩运|拐賣|拐卖/g },
    { id: 'politics', label: '可能帶有政治立場', re: /政黨|政党|政治宣傳|政治宣传|助選|助选|拉票(?!房)|(?<![人辦办])公投(?![影資资射放])/g }
];
export function contentReminders(pkg) {
    const text = packageTexts(pkg).join('\n');
    return REMINDERS.map(({ re, ...r }) => ({ ...r, hits: [...new Set(text.match(re) || [])] })).filter(r => r.hits.length);
}

// ───── SillyTavern 現有的角色卡：不收（書庫作者頁不給上傳、App 不匯入）─────
// 只認得寫明了的：提到 SillyTavern／酒館角色卡的字眼，或角色卡裡帶著它特有的代換標記。把那些字改掉就認不出來；
// 伺服器只拿得到密文，沒辦法代為檢查。「酒館」本身不算（奇幻世界觀常有酒館），要接著角色卡、卡、專用這類詞才算。
const ST_WORDS = /silly[\s_-]*tavern|tavern[\s_-]*ai|chara_card_v\d|\bfirst_mes\b|\bmes_example\b|(?<![a-z])st\s*角色卡|(?:酒館|酒馆)\s*的?\s*(?:角色|人物|人設|人设)\s*卡|(?:酒館|酒馆)卡(?![座布牌車车])|(?:酒館|酒馆)(?:專用|专用|通用)/i;
const ST_MARKERS = /\{\{\s*(?:char|user|original)\s*\}\}|<(?:start|bot|user)>/i;
const allText = v => typeof v === 'string' ? v : Array.isArray(v) || isObj(v) ? Object.values(v).map(allText).join('\n') : '';
// 回傳被擋的地方（空陣列＝沒事）。代換標記只看角色卡：世界書條目用 {{char}} 不算角色卡
export function findStContent(pkg) {
    const places = [];
    if (ST_WORDS.test(allText([pkg.name, pkg.author, pkg.license, pkg.description]))) places.push('書名、作者、授權或簡介');
    for (const e of pkg.worldbook.entries) if (ST_WORDS.test(allText(e))) places.push(`世界書「${e.name}」`);
    for (const c of pkg.cards) { const t = allText(c); if (ST_WORDS.test(t) || ST_MARKERS.test(t)) places.push(`角色卡「${c.name}」`); }
    return places;
}

// ───── 匯入的書與卡：來源紀錄與鎖（比照角色卡的 card_source）─────
export const BOOK_CONSENT_LABEL = '這本書是我自己的，或已取得作者同意';
export const BOOK_LOCK_NOTE = '依規則，匯入的世界書不能匯出或分享。';
export const BOOK_RULE_SHORT = '請不要照搬別人的世界書與角色卡：匯入前要取得作者同意。匯入進來的書與卡會標示來源與作者，而且不能匯出或分享。';
// 不是從 SIIOS 書庫取得的包（檔案、貼上碼）匯入前要先確認這句
export const OFFSITE_NOTICE = '這個檔案不是從 SIIOS 書庫取得，SIIOS 不維護也不負責，任何問題由你自行承擔責任和風險';
export const bookSourceKey = packageId => 'siiosbook:' + packageId;
export const cardBookSourceKey = (packageId, cardId) => `siiosbook:${packageId}:${cardId}`;

export function buildBookSource(pkg, { now = Date.now(), libraryKey = '', cardId = '' } = {}) {
    return {
        kind: 'siiosbook', package_id: pkg.id, ...(cardId ? { card_id: cardId } : {}), revision: pkg.revision, author: pkg.author, license: pkg.license, imported_at: now, consent: 'self-or-authorized',
        ...(libraryKey ? { library_key: libraryKey } : {}) // 從書庫取得的才記金鑰，之後「檢查更新」用
    };
}
// 有 package_source 就是匯入的書（鎖定）。自己建的書、內建世界書、角色卡附帶的書都沒有這個欄位，不受影響
export const isImportedBook = book => isObj(book?.package_source);
export const canExportBook = book => !isImportedBook(book);
export const findInstalledBook = (books, packageId) => (books || []).find(b => b.source === bookSourceKey(packageId)) || null;
export const findInstalledCardBook = (books, packageId, cardId) => (books || []).find(b => b.source === cardBookSourceKey(packageId, cardId)) || null;
// 這張卡以前匯入過嗎（用包 id＋卡 id 找；角色的 card_source 記著）
export const findImportedCard = (characters, packageId, cardId) => (characters || []).find(c => c.card_source?.package_id === packageId && c.card_source?.card_id === cardId) || null;
