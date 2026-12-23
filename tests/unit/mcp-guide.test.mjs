import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { GUIDE_SECTIONS, TROUBLESHOOTING, SECURITY_NOTES } from '../../js/apps/settings/mcp-guide-data.js';
import { TOOLS_CATALOG } from '../../js/apps/mcp-market/tools-catalog.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const allText = JSON.stringify([GUIDE_SECTIONS, TROUBLESHOOTING, SECURITY_NOTES]);
const steps = GUIDE_SECTIONS.flatMap(s => s.steps);

function jsFiles(dir) {
    return readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? jsFiles(p) : p.endsWith('.js') ? [p] : []; });
}

test('教學涵蓋：三大部分、MCP 是什麼、創建、部署、連回、出錯怎麼查', () => {
    assert.deepEqual(GUIDE_SECTIONS.map(s => s.heading.slice(0, 2)), ['一、', '二、', '三、']);
    assert.ok(steps.length >= 10);
    for (const need of ['MCP 是什麼', '生成程式碼', '三步驟上線', 'MCP_API_KEY', '測試並加入', '設定 → MCP 工具整合', '自定義 MCP 工具']) {
        assert.ok(allText.includes(need), '教學缺少：' + need);
    }
    assert.ok(TROUBLESHOOTING.length >= 10);
});

test('教學提到的 Secret 名稱和神秘門生成的 Worker 真正讀的名稱一致', () => {
    const secrets = ['NOTION_API_KEY', 'NOTION_DATABASE_ID', 'GOOGLE_SERVICE_ACCOUNT_JSON', 'MCP_API_KEY'];
    const helpers = readFileSync(join(root, 'js/apps/mcp-market/tool-helpers.js'), 'utf8');
    const templates = readFileSync(join(root, 'js/apps/mcp-market/code-templates.js'), 'utf8');
    for (const name of secrets) {
        assert.ok(allText.includes(name), '教學沒提到 ' + name);
        assert.ok(helpers.includes('env.' + name) || templates.includes('env.' + name), 'Worker 程式沒讀 ' + name);
    }
    // 教學裡「複製」按鈕的內容必須是真正的名稱
    const copies = steps.flatMap(s => (s.copy || []).map(c => c.text));
    assert.deepEqual(copies.filter(t => !secrets.includes(t)), []);
});

test('教學提到的工具名稱在神秘門目錄裡真的有', () => {
    const names = TOOLS_CATALOG.map(t => t.displayName);
    for (const n of ['建立 Notion 頁面', '搜尋 Google Drive 檔案', '讀取 Google Drive 檔案']) assert.ok(names.includes(n), '目錄沒有：' + n);
    for (const n of ['建立 Notion 頁面', '搜尋 Google Drive 檔案', '讀取 Google Drive 檔案']) assert.ok(allText.includes(n), '教學沒提到：' + n);
});

test('教學上的按鈕：App 內頁面都是已註冊的路由，外部連結是 https', () => {
    const src = jsFiles(join(root, 'js/apps')).map(f => readFileSync(f, 'utf8')).join('\n');
    for (const step of steps) {
        for (const g of step.go || []) assert.ok(src.includes(`path: '${g.path}'`) || src.includes(`path: "${g.path}"`), '沒有這個路由：' + g.path);
        for (const o of step.open || []) assert.match(o.url, /^https:\/\//);
    }
    assert.ok(src.includes("path: '/settings/mcp/guide'"));
});

test('教學頁有從神秘門、MCP 設定、使用說明三個地方連進去，舊的指令版說明框已移除', () => {
    const read = p => readFileSync(join(root, p), 'utf8');
    assert.ok(read('js/apps/mcp-market/index.js').includes("Router.navigate('/settings/mcp/guide')"));
    assert.ok(read('js/apps/settings/mcp-settings.js').includes("Router.navigate('/settings/mcp/guide')"));
    assert.ok(!read('js/apps/settings/mcp-settings.js').includes('showGuideSheet'));
    assert.ok(read('js/apps/help/help-data.js').includes('查看架設教學'));
    assert.ok(read('js/apps/registry.js').includes("./settings/mcp-guide.js"));
});

test('教學裡不能出現使用者所在地的地名', () => {
    assert.doesNotMatch(allText, /台北|臺北|台灣|臺灣|Taipei|Taiwan/i);
});

test('Google Drive 備份：列出備份檔要指定 spaces=appDataFolder（沒指定會看不到應用程式專用資料夾的檔案）', () => {
    const src = readFileSync(join(root, 'js/core/backup-manager.js'), 'utf8');
    const lists = src.match(/drive\/v3\/files\?[^']*q=/g) || [];
    assert.equal(lists.length, 3);
    for (const l of lists) assert.ok(l.includes('spaces=appDataFolder'), '漏了 spaces：' + l);
});

test('三步驟精靈加進去的 MCP 設定預設就是啟用（精靈沒有開關，不然角色永遠用不到工具）', () => {
    const src = readFileSync(join(root, 'js/apps/mcp-market/deploy-wizard.js'), 'utf8');
    assert.match(src, /MCPConfigDB\.update\(cfg\.id, \{[^}]*enabled: true/);
});

test('Notion 教學的主角是「角色自己寫 Wiki」：接法 A 標題與連接後的第一件事就是它；接法 B 不再教使用者下指令', () => {
    const a = steps.find(s => s.title.includes('接法 A'));
    const b = steps.find(s => s.title.includes('接法 B'));
    assert.ok(a.title.includes('角色自己寫'), '接法 A 標題沒提到角色自己寫 Wiki');
    assert.ok(a.html[1].includes('角色自己寫 Wiki') && a.html[1].includes('不用你開口'), '連接之後的第一件事應該是讓角色自己寫');
    const bText = b.html.join('');
    assert.ok(!bText.includes('對角色說'), '接法 B 不該要使用者對角色下指令');
    assert.ok(bText.includes('自己判斷'), '接法 B 應說明是角色自己判斷要不要記');
});
