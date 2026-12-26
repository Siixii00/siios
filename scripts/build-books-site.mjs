// 組出書庫網頁（Cloudflare Pages 要部署的資料夾）：books-site/dist
// books-site/public 是網頁本身；網頁用到的幾支共用模組（和 App 同一份程式：金鑰、加解密、驗證、指紋、解析器）從 js/core 複製進去，
// 這樣網頁和 App 用的是同一份，不會各寫各的。用法：node scripts/build-books-site.mjs
// Cloudflare Pages 設定：Build command＝node scripts/build-books-site.mjs，Build output directory＝books-site/dist（根目錄用 repo 根）
import { cpSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SHARED = [
    'js/core/siiosbook.js', 'js/core/siiosbook-build.js', 'js/core/library-client.js', 'js/core/library-config.js',
    'js/core/chat-skin.js', 'js/core/appearance-css.js',
    'js/core/cross-device/encryption.js', 'js/core/importers/parse.js', 'js/core/worldbook-parser.js', 'js/core/community-config.js'
];

export function buildBooksSite(root, out = join(root, 'books-site', 'dist')) {
    rmSync(out, { recursive: true, force: true });
    cpSync(join(root, 'books-site', 'public'), out, { recursive: true });
    for (const f of SHARED) { mkdirSync(dirname(join(out, f)), { recursive: true }); copyFileSync(join(root, f), join(out, f)); }
    return out;
}

if (process.argv[1] && process.argv[1].endsWith('build-books-site.mjs')) {
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    console.log('已建置：', buildBooksSite(root));
}
