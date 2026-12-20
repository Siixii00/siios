import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONSENT_LABEL, RULE_SHORT, LOCK_NOTE, NO_ST_CARD, refuseTavernCards, isTavernCardText, buildCardSource, isImportedCard, canExportCharacter, sourceLines, sourceBadge } from '../../js/core/card-source.js';
import { parseImport } from '../../js/core/importers/parse.js';
import { LEGAL } from '../../legal-site/text-tc.mjs';
import { LEGAL_SC } from '../../legal-site/text-sc.mjs';

const read = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
const NOW = Date.UTC(2026, 11, 13, 4, 0, 0);
const card = data => JSON.stringify({ spec: 'chara_card_v2', data });

test('匯入的 Tavern 角色卡：讀出原作者與卡片版本，v1（沒有 creator）是空字串', () => {
    const v2 = parseImport({ text: card({ name: 'A', description: '說明', creator: '  小王  ', character_version: 'v1.2' }) }).characters[0];
    assert.equal(v2.creator, '小王');
    assert.equal(v2.character_version, 'v1.2');
    const v1 = parseImport({ text: JSON.stringify({ name: 'B', description: 'x', first_mes: 'hi' }) }).characters[0];
    assert.equal(v1.creator, '');
    assert.equal(v1.character_version, '');
});

test('buildCardSource：記下來源種類、原作者、版本、檔名、時間與同意聲明', () => {
    const draft = parseImport({ text: card({ name: 'A', description: '說明', creator: '小王', character_version: '2' }) }).characters[0];
    assert.deepEqual(buildCardSource(draft, { file: 'a.json', format: 'tavern-card', now: NOW }), { kind: 'tavern-card', creator: '小王', version: '2', file: 'a.json', imported_at: NOW, consent: 'self-or-authorized' });
    assert.equal(buildCardSource(draft, { file: 'a.png', format: 'tavern-card-png', now: NOW }).kind, 'tavern-card-png');
    // AI 整理的角色（沒有 origin）：來源是貼上的文字
    const ai = { name: 'C', description: '貼上的設定', personality: '', scenario: '', first_message: '' };
    const s = buildCardSource(ai, { file: '貼上的文字', now: NOW });
    assert.equal(s.kind, 'ai-character');
    assert.equal(s.creator, '');
    assert.equal(s.file, '貼上的文字');
});

test('buildCardSource：欄位長度有上限、空白壓成一個，不會把一整張卡塞進去', () => {
    const s = buildCardSource({ origin: 'sillytavern', creator: ('作者 \n ' + 'x'.repeat(500)), character_version: 'v'.repeat(200) }, { file: 'f'.repeat(500), now: NOW });
    assert.ok(s.creator.length <= 100 && !/\n/.test(s.creator));
    assert.ok(s.version.length <= 40);
    assert.ok(s.file.length <= 120);
});

test('鎖定只看 card_source：匯入的卡不能匯出；自己建的角色、只用名字建出來的聊天角色、沒有角色都不受影響', () => {
    const imported = { id: '1', name: '匯入的', imported_from: 'import', card_source: buildCardSource({ origin: 'sillytavern', creator: '小王' }, { now: NOW }) };
    assert.equal(isImportedCard(imported), true);
    assert.equal(canExportCharacter(imported), false);
    const own = { id: '2', name: '我自己做的', description: '自己寫的', personality: '溫柔' };
    assert.equal(canExportCharacter(own), true);
    // 舊版匯入、或聊天紀錄匯入時只用名字建出來的角色：沒有 card_source，不會被誤鎖（之後使用者自己填的設定也是自己的）
    const nameOnly = { id: '3', name: '聊天角色', imported_from: 'import', personality: '我自己後來填的' };
    assert.equal(canExportCharacter(nameOnly), true);
    for (const v of [null, undefined, {}, { card_source: null }, { card_source: 'x' }]) assert.equal(canExportCharacter(v), true, JSON.stringify(v));
});

test('來源標記的顯示文字：列表一行、角色頁幾行；卡片沒註明作者要說清楚', () => {
    const withCreator = { card_source: { kind: 'tavern-card-png', creator: '小王', version: '3', file: 'x.png', imported_at: NOW } };
    assert.equal(sourceBadge(withCreator), '匯入的角色卡 · 小王');
    const lines = sourceLines(withCreator).map(l => `${l.label}：${l.value}`);
    assert.deepEqual(lines.slice(0, 4), ['來源：SillyTavern 角色卡（PNG）', '原作者：小王', '卡片版本：3', '檔案：x.png']);
    assert.match(lines[4], /^匯入時間：2026-12-1[34]$/); // 依時區是 13 或 14 號
    const noCreator = { card_source: { kind: 'tavern-card', creator: '', imported_at: NOW } };
    assert.equal(sourceBadge(noCreator), '匯入的角色卡');
    assert.ok(sourceLines(noCreator).some(l => l.label === '原作者' && l.value === '（卡片沒有註明）'));
    assert.deepEqual(sourceLines({ name: '自己的' }), []);
    assert.equal(sourceBadge({ name: '自己的' }), '');
});

test('規則文字：使用條款、README、說明、匯入畫面、Char 設定頁都寫了禁止照搬，而且用同一句同意文字', () => {
    const terms = JSON.stringify(LEGAL);
    assert.ok(terms.includes('禁止照搬別人的角色卡'), '使用條款要寫禁止照搬別人的角色卡');
    assert.ok(terms.includes(`「${CONSENT_LABEL}」`), '使用條款要引用匯入時勾選的那句話');
    assert.ok(terms.includes('不提供匯出或分享'));
    assert.ok(JSON.stringify(LEGAL_SC).includes('禁止照搬别人的角色卡'), '簡體版也要寫');
    assert.ok(read('legal-site/public/index.html').includes('禁止照搬別人的角色卡') && read('legal-site/public/legal-sc.html').includes('禁止照搬别人的角色卡'), 'legal-site/public 的兩頁是從使用條款產生的');
    assert.ok(read('README.md').includes('禁止照搬別人的角色卡') && read('README.md').includes(CONSENT_LABEL));
    assert.ok(read('js/apps/help/help-data.js').includes(CONSENT_LABEL));
    // 匯入畫面與 Char 設定頁用共用的文字，不各寫各的
    assert.ok(read('js/apps/settings/import-settings.js').includes('RULE_SHORT') && read('js/apps/settings/import-settings.js').includes('CONSENT_LABEL'));
    assert.ok(read('js/apps/settings/char-settings.js').includes('RULE_SHORT') && read('js/apps/settings/char-settings.js').includes('LOCK_NOTE'));
    assert.match(RULE_SHORT, /不要照搬別人的角色卡/);
    assert.match(LOCK_NOTE, /不能匯出或分享/);
});

test('匯入畫面接線：每張卡都要勾同意才能匯入、一開始都沒勾、匯入時把來源寫進角色', () => {
    const src = read('js/apps/settings/import-settings.js');
    assert.match(src, /const ready = c => c\.consent;/);
    assert.match(src, /checked: false, consent: false/, '所有角色卡一開始都不勾選');
    assert.match(src, /const importable = c => c\.checked && ready\(c\);/);
    assert.match(src, /cb\.disabled = !ready\(c\);/, '同意前不能勾選要匯入');
    assert.match(src, /const parsed = refuseTavernCards\(parseImport\(src\)\);/, '解析完一定先過濾酒館卡');
    assert.ok(!/image\/png|\.png/.test(src.match(/fileInput\.accept = '[^']*'/)[0]), '選檔不再列 PNG');
    assert.match(src, /textContent: CONSENT_LABEL/, '同意的那個勾選框顯示固定的那句話');
    assert.match(src, /card_source: buildCardSource\(/);
    const apply = read('js/core/importers/apply.js');
    assert.match(apply, /\.\.\.\(draft\.card_source \? \{ card_source: draft\.card_source \} : \{\}\)/, '只有帶來源的草稿才會有 card_source（名字空殼的聊天角色沒有）');
});

test('不能匯出的接線：聊天室 HTML 匯出對匯入的卡不帶頭像；其他會把角色資料帶出去的地方沒有被誤改', () => {
    const chat = read('js/apps/chats/chat.js');
    assert.match(chat, /const withAvatar = canExportCharacter\(char\.character_id \? await CharactersDB\.getById\(char\.character_id\) : null\);/);
    assert.match(chat, /\$\{withAvatar \? `<img class="avatar"/);
    // importMany 與備份還原都是整筆保留欄位（card_source 才不會在還原時掉掉）
    assert.match(read('js/db.js'), /created_at: c\.created_at \|\| Date\.now\(\),\s+\.\.\.c\s/);
    assert.match(read('js/core/backup-manager.js'), /const merged = \{ \.\.\.existing, \.\.\.char, updated_at: Date\.now\(\) \};/);
});

test('酒館角色卡不匯入：JSON（v1／v2）認出來後沒有任何角色，只留說明', () => {
    const v2 = parseImport({ text: card({ name: 'A', description: '說明' }) });
    const v1 = parseImport({ text: JSON.stringify({ name: 'B', description: 'x', first_mes: 'hi' }) });
    for (const parsed of [v2, v1, { ...v2, format: 'tavern-card-png' }]) {
        assert.equal(parsed.characters.length, 1, '前提：解析器仍然認得（書庫後台要用）');
        const out = refuseTavernCards(parsed);
        assert.deepEqual(out.characters, []);
        assert.deepEqual(out.warnings, [NO_ST_CARD]);
        assert.equal(out.formatLabel, parsed.formatLabel);
    }
});

test('酒館角色卡不匯入：聊天紀錄、人設設定檔、AI 整理的角色不受影響', () => {
    const chat = parseImport({ text: '{"user_name":"我","character_name":"A"}\n{"is_user":false,"mes":"hi","name":"A"}' });
    assert.equal(chat.format, 'st-chat');
    assert.equal(refuseTavernCards(chat), chat);
    const persona = parseImport({ text: JSON.stringify({ power_user: { personas: { 'a.png': '小明' } } }) });
    assert.equal(refuseTavernCards(persona), persona);
    const ai = { format: 'ai-character', characters: [{ name: 'C' }], warnings: [] };
    assert.equal(refuseTavernCards(ai), ai);
});

test('世界書匯入：整張酒館卡的 JSON 不收，Lorebook 與一般條目照收', () => {
    assert.equal(isTavernCardText(card({ name: 'A', description: '說明', character_book: { entries: [{ keys: ['x'], content: 'y' }] } })), true);
    assert.equal(isTavernCardText('\uFEFF' + JSON.stringify({ name: 'B', description: 'x', first_mes: 'hi' })), true);
    assert.equal(isTavernCardText(JSON.stringify({ name: '我的世界', description: '說明', entries: { 0: { key: ['x'], content: 'y' } } })), false, 'Lorebook');
    assert.equal(isTavernCardText(JSON.stringify([{ name: '王都', content: '很大' }])), false);
    assert.equal(isTavernCardText(JSON.stringify({ name: '王都', content: '很大' })), false);
    assert.equal(isTavernCardText('# 王都\n很大的城市'), false);
    assert.equal(isTavernCardText('null'), false);
    assert.match(read('js/apps/world-info/import-worldbook.js'), /if \(isTavernCardText\(text\)\) return/);
});
